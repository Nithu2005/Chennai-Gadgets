import { MAX_PRODUCT_IMAGES } from '@/lib/constants';
import {
  PRODUCT_CATEGORIES,
  PRODUCT_TAGS,
  type Product,
  type ProductCategory,
  type ProductInput,
  type ProductSpecifications,
  type WatchGender,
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

export function slugifyProductName(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

export function getCategoryPathFromName(category: ProductCategory): string {
  switch (category) {
    case "Men's Watches":
      return '/men-watches';
    case "Women's Watches":
      return '/women-watches';
    case 'Smart Watches':
      return '/smart-watches';
    case 'Earbuds':
      return '/earbuds';
    case 'Headphones':
      return '/headphones';
    case 'Accessories':
      return '/accessories';
    case 'Home Gadgets':
      return '/home-gadgets';
  }
}

export function getCategorySlugForProduct(
  product: Pick<Product, 'category' | 'watch_gender'>
): string {
  return getCategoryPathFromName(product.category).replace(/^\//, '');
}

export function getProductCanonicalPath(
  product: Pick<Product, 'id' | 'name' | 'slug' | 'category' | 'watch_gender'>
): string {
  const catSlug = getCategorySlugForProduct(product);
  const prodSlug = product.slug?.trim() || slugifyProductName(product.name);
  return prodSlug ? `/${catSlug}/${prodSlug}` : `/product/${product.id}`;
}

export function normalizeSpecifications(raw: unknown): ProductSpecifications {
  const specs: ProductSpecifications = {};
  if (!raw) return specs;

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (entry && typeof entry === 'object') {
        const k =
          typeof (entry as Record<string, unknown>).key === 'string'
            ? (entry as Record<string, string>).key.trim()
            : '';
        const v =
          typeof (entry as Record<string, unknown>).value === 'string'
            ? (entry as Record<string, string>).value.trim()
            : '';
        if (k && v) specs[k] = v;
      }
    }
    return specs;
  }

  if (typeof raw === 'object') {
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      const k = key.trim();
      const v = typeof value === 'string' ? value.trim() : String(value ?? '').trim();
      if (k && v) specs[k] = v;
    }
  }

  return specs;
}

/**
 * Resolve legacy 'Watches' rows gracefully into 'Men\'s Watches' or 'Women\'s Watches'.
 */
export function resolveCategory(
  rawCategory: unknown,
  rawGender?: unknown,
  name = ''
): ProductCategory {
  if (isValidCategory(rawCategory)) {
    return rawCategory;
  }
  if (rawCategory === 'Watches') {
    if (
      rawGender === 'Women' ||
      /rose gold|women/i.test(name)
    ) {
      return "Women's Watches";
    }
    return "Men's Watches";
  }
  return "Men's Watches";
}

export function normalizeProductRow(row: Record<string, unknown>): Product {
  const name = String(row.name ?? '');
  const category = resolveCategory(row.category, row.watch_gender, name);

  const watch_gender: WatchGender =
    category === "Men's Watches"
      ? 'Men'
      : category === "Women's Watches"
        ? 'Women'
        : '';

  const rawMrp = row.mrp;
  const mrp =
    typeof rawMrp === 'number' && Number.isFinite(rawMrp) && rawMrp > 0
      ? Math.round(rawMrp)
      : null;

  const rawMain = typeof row.image_url === 'string' ? row.image_url.trim() : '';
  const rawExtra = Array.isArray(row.extra_images)
    ? row.extra_images.filter(
        (u): u is string => typeof u === 'string' && u.trim().length > 0
      )
    : [];

  const combinedImages =
    Array.isArray(row.images) && row.images.length > 0
      ? row.images
      : [rawMain, ...rawExtra];

  const images = Array.from(
    new Set(
      combinedImages
        .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
        .map((u) => u.trim())
    )
  ).slice(0, MAX_PRODUCT_IMAGES);

  const image_url = images[0] ?? rawMain;
  const extra_images = images.slice(1);

  const tags = Array.isArray(row.tags)
    ? row.tags.filter(
        (t): t is string =>
          typeof t === 'string' && (PRODUCT_TAGS as readonly string[]).includes(t)
      )
    : [];

  return {
    id: String(row.id ?? ''),
    name,
    slug:
      typeof row.slug === 'string' && row.slug.trim()
        ? row.slug.trim()
        : slugifyProductName(name),
    price: typeof row.price === 'number' ? Math.round(row.price) : 0,
    mrp,
    category,
    sub_category:
      typeof row.sub_category === 'string' && row.sub_category.trim()
        ? row.sub_category
        : category,
    watch_gender,
    brand: typeof row.brand === 'string' ? row.brand : '',
    colour: typeof row.colour === 'string' ? row.colour : '',
    description: typeof row.description === 'string' ? row.description : '',
    image_url,
    extra_images,
    images,
    specifications: normalizeSpecifications(row.specifications),
    warranty: typeof row.warranty === 'string' ? row.warranty : '',
    tags,
    offer_ends_at:
      typeof row.offer_ends_at === 'string' && row.offer_ends_at
        ? row.offer_ends_at
        : null,
    popularity_score:
      typeof row.popularity_score === 'number' ? row.popularity_score : 0,
    stock_count: typeof row.stock_count === 'number' ? row.stock_count : 25,
    is_placeholder: Boolean(row.is_placeholder),
    rating_avg:
      typeof row.rating_avg === 'number' ? Number(row.rating_avg) : 0,
    rating_count:
      typeof row.rating_count === 'number' ? row.rating_count : 0,
    show_in_new_arrivals:
      typeof row.show_in_new_arrivals === 'boolean'
        ? row.show_in_new_arrivals
        : true,
    in_stock: typeof row.in_stock === 'boolean' ? row.in_stock : true,
    created_at: String(row.created_at ?? ''),
  };
}

export function validateProductPayload(
  raw: unknown
): { ok: true; data: ProductInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid request body.' };
  }

  const body = raw as Record<string, unknown>;
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const brand = typeof body.brand === 'string' ? body.brand.trim() : '';
  const colour = typeof body.colour === 'string' ? body.colour.trim() : '';
  const warranty = typeof body.warranty === 'string' ? body.warranty.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const image_url = typeof body.image_url === 'string' ? body.image_url.trim() : '';
  const in_stock = typeof body.in_stock === 'boolean' ? body.in_stock : true;
  const show_in_new_arrivals =
    typeof body.show_in_new_arrivals === 'boolean'
      ? body.show_in_new_arrivals
      : true;
  const is_placeholder =
    typeof body.is_placeholder === 'boolean' ? body.is_placeholder : false;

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
    if (parsedMrp > 0) mrp = Math.round(parsedMrp);
  }

  // Accept legacy 'Watches' string gracefully if sent, else validate against 7 categories
  let category: ProductCategory;
  if (isValidCategory(body.category)) {
    category = body.category;
  } else if (body.category === 'Watches') {
    category =
      body.watch_gender === 'Women' ? "Women's Watches" : "Men's Watches";
  } else {
    return {
      ok: false,
      error: `Category must be one of: ${PRODUCT_CATEGORIES.join(', ')}.`,
    };
  }

  const watch_gender: WatchGender =
    category === "Men's Watches"
      ? 'Men'
      : category === "Women's Watches"
        ? 'Women'
        : '';

  const rawImagesArray = Array.isArray(body.images)
    ? body.images
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
    : null;

  let images: string[] = [];

  if (rawImagesArray !== null && rawImagesArray.length > 0) {
    if (rawImagesArray.length > MAX_PRODUCT_IMAGES) {
      return {
        ok: false,
        error: `Maximum ${MAX_PRODUCT_IMAGES} photos per product.`,
      };
    }
    for (const img of rawImagesArray) {
      if (!isSafeImageUrl(img)) {
        return {
          ok: false,
          error: 'Image URL must be a valid http(s) URL or local /images path.',
        };
      }
      if (!images.includes(img)) images.push(img);
    }
  } else {
    if (!image_url) {
      return { ok: false, error: 'At least 1 product photo is required.' };
    }
    if (!isSafeImageUrl(image_url)) {
      return {
        ok: false,
        error: 'Image URL must be a valid http(s) URL or local /images path.',
      };
    }

    const rawExtras = Array.isArray(body.extra_images)
      ? body.extra_images
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

    for (const extra of rawExtras) {
      if (!isSafeImageUrl(extra)) {
        return {
          ok: false,
          error: 'Image URL must be a valid http(s) URL or local /images path.',
        };
      }
    }

    images = Array.from(new Set([image_url, ...rawExtras]));
    if (
      1 + rawExtras.length > MAX_PRODUCT_IMAGES ||
      images.length > MAX_PRODUCT_IMAGES
    ) {
      return {
        ok: false,
        error: `Maximum ${MAX_PRODUCT_IMAGES} photos per product.`,
      };
    }
  }

  if (images.length === 0) {
    return { ok: false, error: 'At least 1 product photo is required.' };
  }
  if (images.length > MAX_PRODUCT_IMAGES) {
    return {
      ok: false,
      error: `Maximum ${MAX_PRODUCT_IMAGES} photos per product.`,
    };
  }

  const primaryImage = images[0];
  const extra_images = images.slice(1);

  const tags = Array.isArray(body.tags)
    ? Array.from(
        new Set(
          body.tags.filter(
            (t): t is string =>
              typeof t === 'string' &&
              (PRODUCT_TAGS as readonly string[]).includes(t)
          )
        )
      )
    : [];

  const parsedStockCount =
    typeof body.stock_count === 'number'
      ? body.stock_count
      : typeof body.stock_count === 'string' && body.stock_count !== ''
        ? Number(body.stock_count)
        : 25;
  const stock_count =
    Number.isFinite(parsedStockCount) && parsedStockCount >= 0
      ? Math.round(parsedStockCount)
      : 25;

  const offer_ends_at =
    typeof body.offer_ends_at === 'string' && body.offer_ends_at.trim()
      ? body.offer_ends_at.trim()
      : null;

  const slug =
    typeof body.slug === 'string' && body.slug.trim()
      ? slugifyProductName(body.slug)
      : slugifyProductName(name);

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
      slug,
      price: Math.round(parsedPrice),
      mrp,
      category,
      sub_category: category,
      watch_gender,
      brand,
      colour,
      description,
      image_url: primaryImage,
      extra_images,
      images,
      specifications,
      warranty,
      tags,
      offer_ends_at,
      stock_count,
      is_placeholder,
      show_in_new_arrivals,
      in_stock,
    },
  };
}
