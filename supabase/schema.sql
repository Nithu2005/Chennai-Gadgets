-- =============================================================================
-- Chennai Gadgets - Supabase Database Schema, RLS Policies & Storage Setup
-- Run this entire script in the Supabase SQL Editor (Dashboard -> SQL Editor).
-- =============================================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Store Owner Allowlist Table
-- Only emails present in this table can write to products or upload images.
-- RLS is enabled with NO public policies so nobody can read or edit it via API.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_admins (
  email TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.store_admins ENABLE ROW LEVEL SECURITY;

-- IMPORTANT: Replace 'owner@chennaigadgets.com' with your actual Supabase Auth
-- owner email before running (or re-run this INSERT after creating the user).
INSERT INTO public.store_admins (email)
VALUES ('mgtraders.org@gmail.com')
ON CONFLICT (email) DO NOTHING;

-- Helper function used by RLS policies to verify the signed-in user is the owner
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

-- -----------------------------------------------------------------------------
-- 2. Products Table
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  price INTEGER NOT NULL CHECK (price >= 0),
  mrp INTEGER CHECK (mrp IS NULL OR mrp >= 0),
  category TEXT NOT NULL CHECK (
    category IN (
      'Watches',
      'Smart Watches',
      'Earbuds',
      'Headphones',
      'Accessories',
      'Home Gadgets'
    )
  ),
  brand TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL CHECK (char_length(trim(image_url)) > 0),
  extra_images TEXT[] NOT NULL DEFAULT '{}',
  specifications JSONB NOT NULL DEFAULT '{}'::jsonb,
  in_stock BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS products_category_idx ON public.products (category);
CREATE INDEX IF NOT EXISTS products_created_at_idx ON public.products (created_at DESC);

-- Enable Row Level Security on products
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

-- Ensure Postgres role privileges are granted (RLS still enforces owner-only writes)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.products TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;

-- Drop existing policies if re-running script
DROP POLICY IF EXISTS "Public can read products" ON public.products;
DROP POLICY IF EXISTS "Owner can insert products" ON public.products;
DROP POLICY IF EXISTS "Owner can update products" ON public.products;
DROP POLICY IF EXISTS "Owner can delete products" ON public.products;

-- Anyone (logged out customers or owner) can READ products
CREATE POLICY "Public can read products"
  ON public.products
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- ONLY the authenticated owner can INSERT products
CREATE POLICY "Owner can insert products"
  ON public.products
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_store_owner());

-- ONLY the authenticated owner can UPDATE products
CREATE POLICY "Owner can update products"
  ON public.products
  FOR UPDATE
  TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

-- ONLY the authenticated owner can DELETE products
CREATE POLICY "Owner can delete products"
  ON public.products
  FOR DELETE
  TO authenticated
  USING (public.is_store_owner());

-- -----------------------------------------------------------------------------
-- 3. Storage Bucket & Policies for Product Images
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public can view product images" ON storage.objects;
DROP POLICY IF EXISTS "Owner can upload product images" ON storage.objects;
DROP POLICY IF EXISTS "Owner can update product images" ON storage.objects;
DROP POLICY IF EXISTS "Owner can delete product images" ON storage.objects;

-- Everyone can view images in the product-images bucket
CREATE POLICY "Public can view product images"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'product-images');

-- Only the authenticated owner can upload, update, or delete product images
CREATE POLICY "Owner can upload product images"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'product-images'
    AND public.is_store_owner()
  );

CREATE POLICY "Owner can update product images"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND public.is_store_owner()
  )
  WITH CHECK (
    bucket_id = 'product-images'
    AND public.is_store_owner()
  );

CREATE POLICY "Owner can delete product images"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND public.is_store_owner()
  );
