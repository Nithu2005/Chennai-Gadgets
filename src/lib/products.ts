import { unstable_noStore as noStore } from 'next/cache';
import { createPublicAnonClient } from '@/lib/supabase/server';
import { getSupabaseEnv } from '@/lib/supabase/env';
import type { Product } from '@/types/product';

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
    .select('id, name, price, category, description, image_url, in_stock, created_at')
    .order('created_at', { ascending: false });

  if (error) {
    return {
      products: [],
      error: 'Unable to load products right now. Please try again in a moment.',
      configured: true,
    };
  }

  return {
    products: (data ?? []) as Product[],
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
    .select('id, name, price, category, description, image_url, in_stock, created_at')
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

  return { product: data as Product, error: null, notFound: false };
}
