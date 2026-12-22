import { unstable_noStore as noStore } from 'next/cache';
import { attachVideosToProducts } from '@/lib/supabase/product-write';
import { createPublicAnonClient } from '@/lib/supabase/server';
import { getSupabaseEnv } from '@/lib/supabase/env';
import { normalizeProductRow, slugifyProductName } from '@/lib/validation/product';
import type { Product, ProductCategory } from '@/types/product';
import type { Review } from '@/types/store';

export interface PublicProductsResult {
  products: Product[];
  error: string | null;
  configured: boolean;
}

export async function fetchPublicProducts(): Promise<PublicProductsResult> {
  noStore();
  const { isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return {
      products: [],
      error: 'Store configuration is pending. Please configure Supabase environment variables.',
      configured: false,
    };
  }

  const supabase = createPublicAnonClient();
  if (!supabase) {
    return {
      products: [],
      error: 'Unable to initialize store catalog client.',
      configured: false,
    };
  }

  const { data, error } = await supabase
    .from('products')
    .select('*')
    .order('created_at', { ascending: false })
    .order('id', { ascending: true });

  if (error) {
    return {
      products: [],
      error: 'Unable to load products right now. Please try again in a moment.',
      configured: true,
    };
  }

  return {
    products: (data ?? []).map((row) =>
      normalizeProductRow(row as Record<string, unknown>)
    ),
    error: null,
    configured: true,
  };
}

export interface PublicProductDetailResult {
  product: Product | null;
  error: string | null;
  notFound: boolean;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function fetchPublicProductById(
  id: string
): Promise<PublicProductDetailResult> {
  noStore();
  if (!UUID_REGEX.test(id)) {
    return { product: null, error: null, notFound: true };
  }

  const { isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return {
      product: null,
      error: 'Store configuration is pending.',
      notFound: false,
    };
  }

  const supabase = createPublicAnonClient();
  if (!supabase) {
    return {
      product: null,
      error: 'Unable to initialize store catalog client.',
      notFound: false,
    };
  }

  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    return {
      product: null,
      error: 'Failed to load product details.',
      notFound: false,
    };
  }

  if (!data) {
    return { product: null, error: null, notFound: true };
  }

  const baseProduct = normalizeProductRow(data as Record<string, unknown>);
  const [withVideos] = await attachVideosToProducts(supabase, [baseProduct]);

  return {
    product: withVideos,
    error: null,
    notFound: false,
  };
}

/**
 * Look up a product by clean URL slug (or UUID fallback).
 */
export async function fetchPublicProductBySlug(
  slugOrId: string
): Promise<PublicProductDetailResult> {
  if (UUID_REGEX.test(slugOrId)) {
    return fetchPublicProductById(slugOrId);
  }

  const { products, error } = await fetchPublicProducts();
  if (error) {
    return { product: null, error, notFound: false };
  }

  const normalized = slugOrId.trim().toLowerCase();
  const match = products.find(
    (p) =>
      p.slug.toLowerCase() === normalized ||
      slugifyProductName(p.name) === normalized
  );

  if (!match) {
    return { product: null, error: null, notFound: true };
  }

  const supabase = createPublicAnonClient();
  if (supabase) {
    const [withVideos] = await attachVideosToProducts(supabase, [match]);
    return { product: withVideos, error: null, notFound: false };
  }

  return { product: match, error: null, notFound: false };
}

export async function fetchSimilarProducts(
  category: ProductCategory,
  excludeId: string
): Promise<Product[]> {
  noStore();
  const supabase = createPublicAnonClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('category', category)
    .neq('id', excludeId)
    .order('created_at', { ascending: false })
    .limit(8);

  if (error || !data) return [];
  return data.map((row) => normalizeProductRow(row as Record<string, unknown>));
}

export async function fetchApprovedReviewsForProduct(
  productId: string
): Promise<Review[]> {
  noStore();
  const supabase = createPublicAnonClient();
  if (!supabase) return [];

  try {
    const { data, error } = await supabase
      .from('reviews')
      .select('*')
      .eq('product_id', productId)
      .eq('is_approved', true)
      .order('created_at', { ascending: false });

    if (error || !data) return [];
    return data as Review[];
  } catch {
    return [];
  }
}
