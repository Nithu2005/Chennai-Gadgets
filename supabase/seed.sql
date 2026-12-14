-- =============================================================================
-- Chennai Gadgets - Starter Products SQL Seed
-- Preferred: run `npm run seed` locally, which uploads the 3 cropped watch
-- images to Supabase Storage (`product-images`) and inserts these rows with
-- the Storage public URLs.
--
-- Alternatively, you can run this SQL after uploading the 3 images manually or
-- if you want them served from the local `/images/products/...` paths.
-- =============================================================================

INSERT INTO public.products (name, price, category, description, image_url, in_stock)
VALUES
  (
    'Men''s Silver Digital Sports Watch with Stainless Steel Strap',
    160,
    'Watches',
    'Retro-style digital watch with stainless steel strap. Free size.',
    '/images/products/silver-digital-watch.jpg',
    true
  ),
  (
    'Men Luxury Silver Stainless Steel Analog Watch with Black Dial',
    288,
    'Watches',
    'Chronograph-style dial with date display and stainless steel bracelet. Package weight 128g.',
    '/images/products/luxury-analog-watch.jpg',
    true
  ),
  (
    'Rose Gold Vintage Digital Watch',
    216,
    'Watches',
    'Vintage-style digital watch in rose gold. Free size.',
    '/images/products/rose-gold-digital-watch.jpg',
    true
  )
ON CONFLICT DO NOTHING;
