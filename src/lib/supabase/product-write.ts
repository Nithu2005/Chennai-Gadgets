import type { SupabaseClient } from '@supabase/supabase-js';
import type { ProductInput } from '@/types/product';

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
