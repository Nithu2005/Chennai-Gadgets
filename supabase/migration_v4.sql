-- =============================================================================
-- Chennai Gadgets - Migration v4:
-- 1. Split 'Watches' into 'Men''s Watches' and 'Women''s Watches'
-- 2. Add show_in_new_arrivals toggle (default TRUE) on products
-- 3. Add category_images JSONB on store_settings (Admin Settings > Categories)
-- Run in Supabase SQL Editor (safe to re-run; idempotent).
-- =============================================================================

-- 1. Add show_in_new_arrivals column
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS show_in_new_arrivals BOOLEAN NOT NULL DEFAULT TRUE;

-- 2. Drop old category check constraint so we can update existing rows cleanly
ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_category_check;

-- 3. Migrate existing 'Watches' rows into 'Men''s Watches' or 'Women''s Watches'
UPDATE public.products
SET
  category = 'Women''s Watches',
  sub_category = 'Women''s Watches',
  watch_gender = 'Women'
WHERE category = 'Watches'
  AND (
    watch_gender = 'Women'
    OR name ILIKE '%Rose Gold%'
    OR name ILIKE '%Women%'
  );

UPDATE public.products
SET
  category = 'Men''s Watches',
  sub_category = 'Men''s Watches',
  watch_gender = 'Men'
WHERE category = 'Watches';

-- 4. Apply new category CHECK constraint
ALTER TABLE public.products
  ADD CONSTRAINT products_category_check CHECK (
    category IN (
      'Men''s Watches',
      'Women''s Watches',
      'Smart Watches',
      'Earbuds',
      'Headphones',
      'Accessories',
      'Home Gadgets'
    )
  );

-- 5. Add category_images and update prepaid_eligible_categories defaults on store_settings
ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS category_images JSONB NOT NULL DEFAULT '{}'::jsonb;

UPDATE public.store_settings
SET prepaid_eligible_categories = ARRAY[
  'Men''s Watches',
  'Women''s Watches',
  'Smart Watches',
  'Earbuds',
  'Headphones',
  'Accessories',
  'Home Gadgets'
]
WHERE id = 1;

NOTIFY pgrst, 'reload schema';
