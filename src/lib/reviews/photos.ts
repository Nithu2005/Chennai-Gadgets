import type { SupabaseClient } from '@supabase/supabase-js';
import { PRODUCT_IMAGE_BUCKET } from '@/lib/constants';
import { extractProductStoragePath } from '@/lib/supabase/storage';

export const MAX_REVIEW_PHOTOS = 4;

function isSafePhotoUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  return /^https?:\/\//i.test(trimmed);
}

/**
 * Reads either a single photo URL string or a JSON-encoded string[] from `reviews.photo_url`.
 * Keeps 100% compatibility with existing single-column `photo_url TEXT` schema.
 */
export function parseReviewPhotoUrls(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(
        raw
          .filter((item): item is string => typeof item === 'string')
          .map((s) => s.trim())
          .filter(isSafePhotoUrl)
      )
    ).slice(0, MAX_REVIEW_PHOTOS);
  }
  if (typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        return Array.from(
          new Set(
            parsed
              .filter((item): item is string => typeof item === 'string')
              .map((s) => s.trim())
              .filter(isSafePhotoUrl)
          )
        ).slice(0, MAX_REVIEW_PHOTOS);
      }
    } catch {
      return [];
    }
  }
  return isSafePhotoUrl(trimmed) ? [trimmed] : [];
}

/**
 * Serializes 0..4 review photo URLs cleanly into the `reviews.photo_url` column.
 */
export function serializeReviewPhotoUrls(urls: unknown): string {
  const list = parseReviewPhotoUrls(urls);
  if (list.length === 0) return '';
  if (list.length === 1) return list[0];
  return JSON.stringify(list);
}

/**
 * Recompute product `rating_avg` & `rating_count` from all currently approved reviews.
 */
export async function recomputeProductRating(
  db: SupabaseClient,
  productId: string
): Promise<{ avg: number; count: number }> {
  const { data: approvedList } = await db
    .from('reviews')
    .select('rating')
    .eq('product_id', productId)
    .eq('is_approved', true);

  const count = approvedList?.length ?? 0;
  const avg =
    count > 0
      ? Number(
          (
            approvedList!.reduce((sum, r) => sum + Number(r.rating), 0) / count
          ).toFixed(1)
        )
      : 0;

  await db
    .from('products')
    .update({ rating_avg: avg, rating_count: count })
    .eq('id', productId);

  return { avg, count };
}

/**
 * Delete review photo files stored under `product-images/reviews/...`.
 */
export async function deleteReviewStoragePhotos(
  db: SupabaseClient,
  rawPhotoField: unknown
): Promise<void> {
  const urls = parseReviewPhotoUrls(rawPhotoField);
  if (urls.length === 0) return;

  const paths = urls
    .map((u) => extractProductStoragePath(u))
    .filter((p): p is string => Boolean(p && p.startsWith('reviews/')));

  if (paths.length === 0) return;
  try {
    await db.storage.from(PRODUCT_IMAGE_BUCKET).remove(paths);
  } catch {
    // Non-fatal storage cleanup
  }
}
