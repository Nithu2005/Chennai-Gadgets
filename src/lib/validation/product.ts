import { PRODUCT_CATEGORIES, type ProductCategory, type ProductInput } from '@/types/product';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function isValidCategory(value: unknown): value is ProductCategory {
  return typeof value === 'string' && (PRODUCT_CATEGORIES as readonly string[]).includes(value);
}

/**
 * Validate and normalize product payloads on the server before writing to Supabase.
 */
export function validateProductPayload(
  raw: unknown
): { ok: true; data: ProductInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid request body.' };
  }

  const body = raw as Record<string, unknown>;
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const image_url = typeof body.image_url === 'string' ? body.image_url.trim() : '';
  const in_stock = typeof body.in_stock === 'boolean' ? body.in_stock : true;

  if (name.length < 2 || name.length > 200) {
    return { ok: false, error: 'Product name must be between 2 and 200 characters.' };
  }

  const parsedPrice =
    typeof body.price === 'number'
      ? body.price
      : typeof body.price === 'string'
        ? Number(body.price)
        : NaN;

  if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 10000000) {
    return { ok: false, error: 'Price must be a valid non-negative INR amount.' };
  }

  if (!isValidCategory(body.category)) {
    return {
      ok: false,
      error: `Category must be one of: ${PRODUCT_CATEGORIES.join(', ')}.`,
    };
  }

  if (!image_url) {
    return { ok: false, error: 'Product image is required.' };
  }

  const isSafeLocalPath = image_url.startsWith('/images/');
  const isHttpUrl = /^https?:\/\/.+/i.test(image_url);
  if (!isSafeLocalPath && !isHttpUrl) {
    return { ok: false, error: 'Image URL must be a valid http(s) URL or local /images path.' };
  }

  if (description.length > 3000) {
    return { ok: false, error: 'Description cannot exceed 3000 characters.' };
  }

  return {
    ok: true,
    data: {
      name,
      price: Math.round(parsedPrice),
      category: body.category,
      description,
      image_url,
      in_stock,
    },
  };
}
