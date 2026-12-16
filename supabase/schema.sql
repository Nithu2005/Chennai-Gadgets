-- =============================================================================
-- Chennai Gadgets - Complete Supabase Database Schema, RLS & Storage Setup
-- Run in Supabase SQL Editor for fresh projects (for upgrades, run migration_v3.sql).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Store Owner Allowlist
CREATE TABLE IF NOT EXISTS public.store_admins (
  email TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.store_admins ENABLE ROW LEVEL SECURITY;

INSERT INTO public.store_admins (email)
VALUES ('mgtraders.org@gmail.com')
ON CONFLICT (email) DO NOTHING;

CREATE OR REPLACE FUNCTION public.is_store_owner()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.role() = 'authenticated'
    AND EXISTS (
      SELECT 1
      FROM public.store_admins
      WHERE lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    );
$$;

-- 2. Products
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  slug TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL CHECK (price >= 0),
  mrp INTEGER CHECK (mrp IS NULL OR mrp >= 0),
  category TEXT NOT NULL CHECK (
    category IN (
      'Men''s Watches',
      'Women''s Watches',
      'Smart Watches',
      'Earbuds',
      'Headphones',
      'Accessories',
      'Home Gadgets'
    )
  ),
  sub_category TEXT NOT NULL DEFAULT '',
  watch_gender TEXT NOT NULL DEFAULT '',
  brand TEXT NOT NULL DEFAULT '',
  colour TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL CHECK (char_length(trim(image_url)) > 0),
  extra_images TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(extra_images) <= 4),
  images TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(images) >= 1 AND array_length(images, 1) <= 5),
  specifications JSONB NOT NULL DEFAULT '{}'::jsonb,
  warranty TEXT NOT NULL DEFAULT '',
  tags TEXT[] NOT NULL DEFAULT '{}',
  offer_ends_at TIMESTAMPTZ NULL,
  popularity_score INTEGER NOT NULL DEFAULT 0,
  stock_count INTEGER NOT NULL DEFAULT 25,
  is_placeholder BOOLEAN NOT NULL DEFAULT FALSE,
  rating_avg NUMERIC(2,1) NOT NULL DEFAULT 0,
  rating_count INTEGER NOT NULL DEFAULT 0,
  show_in_new_arrivals BOOLEAN NOT NULL DEFAULT TRUE,
  in_stock BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS products_category_idx ON public.products (category);
CREATE INDEX IF NOT EXISTS products_created_at_idx ON public.products (created_at DESC);
CREATE INDEX IF NOT EXISTS products_slug_idx ON public.products (slug);
CREATE INDEX IF NOT EXISTS products_watch_gender_idx ON public.products (watch_gender);

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.products TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;

DROP POLICY IF EXISTS "Public can read products" ON public.products;
DROP POLICY IF EXISTS "Owner can insert products" ON public.products;
DROP POLICY IF EXISTS "Owner can update products" ON public.products;
DROP POLICY IF EXISTS "Owner can delete products" ON public.products;

CREATE POLICY "Public can read products"
  ON public.products FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Owner can insert products"
  ON public.products FOR INSERT TO authenticated WITH CHECK (public.is_store_owner());

CREATE POLICY "Owner can update products"
  ON public.products FOR UPDATE TO authenticated
  USING (public.is_store_owner()) WITH CHECK (public.is_store_owner());

CREATE POLICY "Owner can delete products"
  ON public.products FOR DELETE TO authenticated USING (public.is_store_owner());

-- 3. Storage Bucket & Policies
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public can view product images" ON storage.objects;
DROP POLICY IF EXISTS "Owner can upload product images" ON storage.objects;
DROP POLICY IF EXISTS "Owner can update product images" ON storage.objects;
DROP POLICY IF EXISTS "Owner can delete product images" ON storage.objects;

CREATE POLICY "Public can view product images"
  ON storage.objects FOR SELECT TO public USING (bucket_id = 'product-images');

CREATE POLICY "Owner can upload product images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'product-images' AND public.is_store_owner());

CREATE POLICY "Owner can update product images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'product-images' AND public.is_store_owner())
  WITH CHECK (bucket_id = 'product-images' AND public.is_store_owner());

CREATE POLICY "Owner can delete product images"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'product-images' AND public.is_store_owner());

