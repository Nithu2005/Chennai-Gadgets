-- =============================================================================
-- Chennai Gadgets - Migration v2: MRP, Brand, Extra Images & Specifications
-- Run this in Supabase SQL Editor (Dashboard -> SQL Editor -> New Query).
-- Safe to run multiple times (idempotent).
-- =============================================================================

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS mrp INTEGER CHECK (mrp IS NULL OR mrp >= 0),
  ADD COLUMN IF NOT EXISTS brand TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS extra_images TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS specifications JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Refresh PostgREST schema cache immediately so API calls see the new columns
NOTIFY pgrst, 'reload schema';
