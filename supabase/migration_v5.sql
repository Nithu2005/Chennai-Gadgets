-- =============================================================================
-- Chennai Gadgets - Migration v5: Multi-Image Support (1 to 5 images per product)
-- Run this in Supabase Dashboard -> SQL Editor -> New Query -> Run.
-- Idempotent and safe to re-run.
-- =============================================================================

-- 1. Add the normalized images TEXT[] column (1..5 URLs, first image = main)
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS images TEXT[] NOT NULL DEFAULT '{}';

-- 2. Backfill existing products from image_url + extra_images without losing photos
UPDATE public.products
SET images = (
  SELECT COALESCE(array_agg(dedup.img ORDER BY dedup.first_ord), '{}')
  FROM (
    SELECT t.img, MIN(t.ord) AS first_ord
    FROM unnest(ARRAY[image_url] || COALESCE(extra_images, '{}')) WITH ORDINALITY AS t(img, ord)
    WHERE t.img IS NOT NULL AND btrim(t.img) <> ''
    GROUP BY t.img
    ORDER BY MIN(t.ord)
    LIMIT 5
  ) AS dedup
)
WHERE cardinality(COALESCE(images, '{}')) = 0
  AND image_url IS NOT NULL
  AND btrim(image_url) <> '';

-- Keep image_url and extra_images aligned with images[1] and images[2..5]
UPDATE public.products
SET
  image_url = images[1],
  extra_images = COALESCE(images[2:5], '{}')
WHERE cardinality(images) >= 1;

-- 3. Enforce 1 to 5 images at the database level
ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_images_count_check;
ALTER TABLE public.products
  ADD CONSTRAINT products_images_count_check
  CHECK (cardinality(images) >= 1 AND array_length(images, 1) <= 5);

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_extra_images_count_check;
ALTER TABLE public.products
  ADD CONSTRAINT products_extra_images_count_check
  CHECK (cardinality(extra_images) <= 4);

-- 4. Ask PostgREST to reload schema cache immediately
NOTIFY pgrst, 'reload schema';
