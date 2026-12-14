import {
  PRODUCT_CATEGORIES,
  type Product,
  type ProductCategory,
  type ProductInput,
  type ProductSpecifications,
} from '@/types/product';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function isValidCategory(value: unknown): value is ProductCategory {
  return typeof value === 'string' && (PRODUCT_CATEGORIES as readonly string[]).includes(value);
}

export function isSafeImageUrl(url: string): boolean {
  return url.startsWith('/images/') || /^https?:\/\/.+/i.test(url);
}

/**
 * Normalize raw specifications object/array into a clean string-to-string map.
 */
export function normalizeSpecifications(raw: unknown): ProductSpecifications {
  const specs: ProductSpecifications = {};
  if (!raw) return specs;

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (entry && typeof entry === 'object') {
        const k = typeof (entry as Record<string, unknown>).key === 'string'
          ? (entry as Record<string, string>).key.trim()
          : '';
        const v = typeof (entry as Record<string, unknown>).value === 'string'
          ? (entry as Record<string, string>).value.trim()
          : '';
        if (k && v) {
          specs[k] = v;
        }
      }
    }
    return specs;
  }

  if (typeof raw === 'object') {
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      const k = key.trim();
      const v = typeof value === 'string' ? value.trim() : String(value ?? '').trim();
      if (k && v) {
        specs[k] = v;
      }
    }
  }

  return specs;
}

/**
 * Normalize a database row into a complete Product object (safe even before v2 migration).
 */
export function normalizeProductRow(row: Record<string, unknown>): Product {
  const rawCategory = row.category;
  const category: ProductCategory = isValidCategory(rawCategory)
    ? rawCategory
    : 'Watches';

  const rawMrp = row.mrp;
  const mrp =
    typeof rawMrp === 'number' && Number.isFinite(rawMrp) && rawMrp > 0
      ? Math.round(rawMrp)
      : null;

  const extra_images = Array.isArray(row.extra_images)
    ? row.extra_images.filter(
        (u): u is string => typeof u === 'string' && u.trim().length > 0
      )
    : [];

  return {
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    price: typeof row.price === 'number' ? Math.round(row.price) : 0,
    mrp,
    category,
    brand: typeof row.brand === 'string' ? row.brand : '',
    description: typeof row.description === 'string' ? row.description : '',
    image_url: String(row.image_url ?? ''),
    extra_images,
    specifications: normalizeSpecifications(row.specifications),
    in_stock: typeof row.in_stock === 'boolean' ? row.in_stock : true,
    created_at: String(row.created_at ?? ''),
  };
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
  const brand = typeof body.brand === 'string' ? body.brand.trim() : '';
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

  let mrp: number | null = null;
  if (body.mrp !== undefined && body.mrp !== null && body.mrp !== '') {
    const parsedMrp =
      typeof body.mrp === 'number'
        ? body.mrp
        : typeof body.mrp === 'string'
          ? Number(body.mrp)
          : NaN;
    if (!Number.isFinite(parsedMrp) || parsedMrp < 0 || parsedMrp > 10000000) {
      return { ok: false, error: 'MRP must be a valid non-negative INR amount.' };
    }
    if (parsedMrp > 0) {
      mrp = Math.round(parsedMrp);
    }
  }

  if (!isValidCategory(body.category)) {
    return {
      ok: false,
      error: `Category must be one of: ${PRODUCT_CATEGORIES.join(', ')}.`,
    };
  }

  if (!image_url) {
    return { ok: false, error: 'Main product image is required.' };
  }

  if (!isSafeImageUrl(image_url)) {
    return { ok: false, error: 'Image URL must be a valid http(s) URL or local /images path.' };
  }

  const extra_images: string[] = [];
  if (Array.isArray(body.extra_images)) {
    for (const item of body.extra_images) {
      if (typeof item === 'string') {
        const trimmed = item.trim();
        if (trimmed && isSafeImageUrl(trimmed) && !extra_images.includes(trimmed)) {
          extra_images.push(trimmed);
        }
      }
    }
  }

  if (brand.length > 100) {
    return { ok: false, error: 'Brand cannot exceed 100 characters.' };
  }

  if (description.length > 4000) {
    return { ok: false, error: 'Description cannot exceed 4000 characters.' };
  }

  const specifications = normalizeSpecifications(body.specifications);

  return {
    ok: true,
    data: {
      name,
      price: Math.round(parsedPrice),
      mrp,
      category: body.category,
      brand,
      description,
      image_url,
      extra_images: extra_images.slice(0, 8),
      specifications,
      in_stock,
    },
  };
}
