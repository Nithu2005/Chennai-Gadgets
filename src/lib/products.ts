import { unstable_noStore as noStore } from 'next/cache';
import { createPublicAnonClient } from '@/lib/supabase/server';
import { getSupabaseEnv } from '@/lib/supabase/env';
import { normalizeProductRow } from '@/lib/validation/product';
import type { Product, ProductCategory } from '@/types/product';

export interface PublicProductsResult {
  products: Product[];
  error: string | null;
  configured: boolean;
}

/**
 * Fetch all products for the public storefront using the read-only anon client.
 */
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
    .order('created_at', { ascending: false });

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

/**
 * Fetch a single product by UUID for the public product detail page.
 */
export async function fetchPublicProductById(
  id: string
): Promise<PublicProductDetailResult> {
  noStore();
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) {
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

  return {
    product: normalizeProductRow(data as Record<string, unknown>),
    error: null,
    notFound: false,
  };
}

/**
 * Fetch up to 8 similar products from the same category (excluding current product).
 */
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
