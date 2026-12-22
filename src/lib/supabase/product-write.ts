import type { SupabaseClient } from '@supabase/supabase-js';
import {
  LEGACY_MAX_VIDEO_DURATION_SECONDS,
  MAX_TOTAL_VIDEOS,
} from '@/lib/constants';
import type { ProductInput, ProductVideo } from '@/types/product';

/**
 * Inserts or updates a product row, gracefully stripping any newly-added
 * schema columns if the database has not run the latest migration SQL yet
 * (while preserving core image_url + extra_images up to 5 photos).
 */
export async function saveProductRowWithFallback(
  supabase: SupabaseClient,
  data: ProductInput,
  existingId?: string
): Promise<{
  data: Record<string, unknown> | null;
  error: { message: string } | null;
}> {
  const payload: Record<string, unknown> = { ...data };
  // Videos are stored in public.product_videos, not as a column on products
  delete payload.videos;

  for (let attempt = 0; attempt < 16; attempt++) {
    const query = existingId
      ? supabase.from('products').update(payload).eq('id', existingId).select('*').maybeSingle()
      : supabase.from('products').insert(payload).select('*').single();

    const res = await query;
    if (!res.error) {
      return {
        data: (res.data as Record<string, unknown> | null) ?? null,
        error: null,
      };
    }

    const msg = res.error.message || '';
    const missingCol = /Could not find the '([^']+)' column/i.exec(msg);
    if (missingCol && missingCol[1] in payload) {
      const col = missingCol[1];
      if (!['name', 'price', 'category', 'image_url', 'in_stock'].includes(col)) {
        delete payload[col];
        continue;
      }
    }

    if (
      /products_category_check|violates check constraint/i.test(msg) &&
      (payload.category === "Men's Watches" || payload.category === "Women's Watches")
    ) {
      payload.category = 'Watches';
      continue;
    }

    return { data: null, error: { message: msg } };
  }

  return { data: null, error: { message: 'Failed to save product after retries.' } };
}

/**
 * Persist ordered ProductVideo records (0..3 total, max 2 uploads) in `public.product_videos`.
 */
export async function syncProductVideos(
  supabase: SupabaseClient,
  productId: string,
  videos: ProductVideo[]
): Promise<{ saved: ProductVideo[]; error: string | null }> {
  const trimmed = videos.slice(0, MAX_TOTAL_VIDEOS);

  const { error: delErr } = await supabase
    .from('product_videos')
    .delete()
    .eq('product_id', productId);

  if (delErr) {
    if (delErr.message?.includes('product_videos') || delErr.code === 'PGRST205') {
      return {
        saved: [],
        error:
          trimmed.length > 0
            ? 'product_videos table is missing. Run supabase/migration_v4.sql in Supabase SQL Editor.'
            : null,
      };
    }
    return { saved: [], error: delErr.message };
  }

  if (trimmed.length === 0) {
    return { saved: [], error: null };
  }

  const rows = trimmed.map((v, idx) => {
    const provider = v.provider || 'upload';
    const isUpload = provider === 'upload';
    return {
      product_id: productId,
      provider,
      external_id: provider === 'youtube' || provider === 'vimeo' ? v.external_id || null : null,
      external_url: provider === 'file' ? v.external_url || v.public_url || null : null,
      storage_path: isUpload ? v.storage_path || null : null,
      public_url: provider === 'youtube' || provider === 'vimeo' ? '' : v.public_url || '',
      poster_url: v.poster_url || '',
      duration_seconds:
        isUpload && v.duration_seconds !== null && v.duration_seconds !== undefined
          ? Math.max(0, Math.min(LEGACY_MAX_VIDEO_DURATION_SECONDS, Number(v.duration_seconds) || 0))
          : null,
      size_bytes:
        isUpload && v.size_bytes !== null && v.size_bytes !== undefined
          ? Math.max(1, Math.round(Number(v.size_bytes) || 1))
          : null,
      mime_type: isUpload || provider === 'file' ? v.mime_type || null : null,
      position: idx,
    };
  });

  const { data, error } = await supabase
    .from('product_videos')
    .insert(rows)
    .select('*')
    .order('position', { ascending: true });

  if (error) {
    if (
      /provider|external_id|external_url/i.test(error.message || '')
    ) {
      return {
        saved: [],
        error:
          'Database schema needs update for video links. Run the latest supabase/migration_v4.sql in Supabase SQL Editor.',
      };
    }
    return { saved: [], error: error.message };
  }

  return {
    saved: ((data ?? []) as ProductVideo[]).map((r) => ({
      ...r,
      provider: r.provider || 'upload',
    })),
    error: null,
  };
}

/**
 * Server-side magic-byte verification for uploaded video objects.
 * Blocks disguised non-video files (e.g. a PDF renamed to .mp4). Skips external links.
 */
export async function verifyUploadedVideoFiles(
  supabase: SupabaseClient,
  videos: ProductVideo[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { hasValidVideoMagicBytes } = await import('@/lib/validation/product');
  const { deleteUnusedProductVideos } = await import('@/lib/supabase/storage');

  for (let i = 0; i < videos.length; i += 1) {
    const v = videos[i];
    if ((v.provider || 'upload') !== 'upload') continue;
    if (!/^https?:\/\//i.test(v.public_url)) continue;
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(v.public_url, {
        headers: { Range: 'bytes=0-31' },
        signal: controller.signal,
      });
      clearTimeout(t);
      if (res.ok) {
        const buf = new Uint8Array(await res.arrayBuffer());
        if (buf.length >= 12 && !hasValidVideoMagicBytes(buf)) {
          await deleteUnusedProductVideos(supabase, [v]);
          return {
            ok: false,
            error: `Video #${i + 1} failed server file verification (not a valid MP4, WebM, or MOV video).`,
          };
        }
      }
    } catch {
      // Ignore transient network timeouts if signed upload just finished
    }
  }
  return { ok: true };
}

/**
 * Attach ordered `videos` arrays onto normalized products without touching product cards.
 */
export async function attachVideosToProducts(
  supabase: SupabaseClient,
  products: Array<import('@/types/product').Product>
): Promise<Array<import('@/types/product').Product>> {
  if (!products.length) return products;
  try {
    const ids = products.map((p) => p.id);
    const { data, error } = await supabase
      .from('product_videos')
      .select('*')
      .in('product_id', ids)
      .order('position', { ascending: true });

    if (error || !data) return products;
    const byProd = new Map<string, ProductVideo[]>();
    for (const row of data as ProductVideo[]) {
      if (!row.product_id) continue;
      const arr = byProd.get(row.product_id) ?? [];
      arr.push({
        ...row,
        provider: row.provider || 'upload',
      });
      byProd.set(row.product_id, arr);
    }
    return products.map((p) => ({
      ...p,
      videos: byProd.get(p.id) ?? [],
    }));
  } catch {
    return products;
  }
}
