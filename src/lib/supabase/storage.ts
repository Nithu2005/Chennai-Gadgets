import type { SupabaseClient } from '@supabase/supabase-js';
import { PRODUCT_IMAGE_BUCKET, PRODUCT_VIDEO_BUCKET } from '@/lib/constants';
import { getSupabaseEnv } from '@/lib/supabase/env';
import type { ProductVideo } from '@/types/product';

/**
 * Extract the bucket-relative object path from a public Supabase Storage URL
 * for this project's `product-images` bucket. Returns null for local `/images/*`
 * or external URLs.
 */
export function extractProductStoragePath(url: string): string | null {
  if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
    return null;
  }

  try {
    const parsed = new URL(url);
    const { url: configuredUrl } = getSupabaseEnv();
    if (configuredUrl) {
      const configuredHost = new URL(configuredUrl).hostname;
      if (parsed.hostname !== configuredHost) {
        return null;
      }
    }

    const marker = `/storage/v1/object/public/${PRODUCT_IMAGE_BUCKET}/`;
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return null;

    const rawPath = parsed.pathname.slice(idx + marker.length);
    const decoded = decodeURIComponent(rawPath).replace(/^\/+/, '');
    return decoded || null;
  } catch {
    return null;
  }
}

/**
 * Remove candidate image URLs from Supabase Storage if they belong to our
 * `product-images` bucket and are no longer referenced by any product row.
 */
export async function deleteUnusedProductImages(
  supabase: SupabaseClient,
  candidateUrls: string[]
): Promise<{ deletedPaths: string[]; error: string | null }> {
  const uniqueUrls = Array.from(
    new Set(candidateUrls.map((u) => u.trim()).filter(Boolean))
  );
  if (uniqueUrls.length === 0) {
    return { deletedPaths: [], error: null };
  }

  // Filter down to URLs actually stored in our Supabase Storage bucket
  const urlToPath = new Map<string, string>();
  for (const url of uniqueUrls) {
    const storagePath = extractProductStoragePath(url);
    if (storagePath) urlToPath.set(url, storagePath);
  }
  if (urlToPath.size === 0) {
    return { deletedPaths: [], error: null };
  }

  // Check if any remaining product still uses any of these URLs (e.g. starter/shared assets)
  const referencedUrls = new Set<string>();
  const { data: rows } = await supabase
    .from('products')
    .select('image_url, extra_images');

  for (const row of (rows ?? []) as Array<Record<string, unknown>>) {
    if (typeof row.image_url === 'string' && row.image_url) {
      referencedUrls.add(row.image_url);
    }
    if (Array.isArray(row.extra_images)) {
      for (const u of row.extra_images) {
        if (typeof u === 'string' && u) referencedUrls.add(u);
      }
    }
  }

  const pathsToRemove = Array.from(urlToPath.entries())
    .filter(([url]) => !referencedUrls.has(url))
    .map(([, storagePath]) => storagePath);

  if (pathsToRemove.length === 0) {
    return { deletedPaths: [], error: null };
  }

  const { error } = await supabase.storage
    .from(PRODUCT_IMAGE_BUCKET)
    .remove(pathsToRemove);

  return {
    deletedPaths: error ? [] : pathsToRemove,
    error: error?.message ?? null,
  };
}

/**
 * Extract relative path inside `product-videos` bucket from either a raw storage path
 * or a Supabase public Storage URL.
 */
export function extractProductVideoPath(pathOrUrl: string): string | null {
  if (!pathOrUrl || typeof pathOrUrl !== 'string') return null;
  const trimmed = pathOrUrl.trim();
  if (!trimmed) return null;

  if (!/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^\/+/, '');
  }

  try {
    const parsed = new URL(trimmed);
    const { url: configuredUrl } = getSupabaseEnv();
    if (configuredUrl) {
      const configuredHost = new URL(configuredUrl).hostname;
      if (parsed.hostname !== configuredHost) {
        return null;
      }
    }
    const marker = `/storage/v1/object/public/${PRODUCT_VIDEO_BUCKET}/`;
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return null;
    return decodeURIComponent(parsed.pathname.slice(idx + marker.length)).replace(/^\/+/, '') || null;
  } catch {
    return null;
  }
}

/**
 * Remove removed/orphaned product videos from `product-videos` AND their cover posters
 * from `product-images` so zero orphan files remain in Storage.
 */
export async function deleteUnusedProductVideos(
  supabase: SupabaseClient,
  videos: Array<
    Pick<ProductVideo, 'storage_path' | 'public_url' | 'poster_url'> & {
      provider?: ProductVideo['provider'];
    }
  >
) {
  if (!videos.length) return;

  let stillReferencedPaths = new Set<string>();
  let stillReferencedPosters = new Set<string>();

  try {
    const { data: rows } = await supabase
      .from('product_videos')
      .select('storage_path, poster_url');
    for (const r of (rows ?? []) as Array<{ storage_path?: string | null; poster_url?: string }>) {
      if (r.storage_path) stillReferencedPaths.add(r.storage_path);
      if (r.poster_url) stillReferencedPosters.add(r.poster_url);
    }
  } catch {
    stillReferencedPaths = new Set();
    stillReferencedPosters = new Set();
  }

  // Only uploaded videos own files inside the product-videos bucket (links never touch Storage video files)
  const videoPathsToRemove = Array.from(
    new Set(
      videos
        .filter((v) => !v.provider || v.provider === 'upload')
        .map((v) => v.storage_path || extractProductVideoPath(v.public_url) || '')
        .filter((p) => Boolean(p) && !stillReferencedPaths.has(p))
    )
  );

  if (videoPathsToRemove.length > 0) {
    await supabase.storage.from(PRODUCT_VIDEO_BUCKET).remove(videoPathsToRemove);
  }

  const posterUrlsToRemove = videos
    .map((v) => v.poster_url?.trim() || '')
    .filter((u) => Boolean(u) && !stillReferencedPosters.has(u));

  if (posterUrlsToRemove.length > 0) {
    await deleteUnusedProductImages(supabase, posterUrlsToRemove);
  }
}
