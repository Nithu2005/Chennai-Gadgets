import type { SupabaseClient } from '@supabase/supabase-js';
import { PRODUCT_IMAGE_BUCKET } from '@/lib/constants';
import { getSupabaseEnv } from '@/lib/supabase/env';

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
