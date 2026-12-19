-- =============================================================================
-- Chennai Gadgets - Migration v3: Full Brand Store Schema
-- Run in Supabase SQL Editor (safe to re-run; idempotent).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Extend products table
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS mrp INTEGER CHECK (mrp IS NULL OR mrp >= 0),
  ADD COLUMN IF NOT EXISTS brand TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS extra_images TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS specifications JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS slug TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS sub_category TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS watch_gender TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS colour TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS stock_count INTEGER NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS warranty TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS offer_ends_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS popularity_score INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_placeholder BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS rating_avg NUMERIC(2,1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rating_count INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS products_slug_idx ON public.products (slug);
CREATE INDEX IF NOT EXISTS products_watch_gender_idx ON public.products (watch_gender);

-- 2. Hero Banners
CREATE TABLE IF NOT EXISTS public.hero_banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  cta_text TEXT NOT NULL DEFAULT 'Shop Now',
  cta_href TEXT NOT NULL DEFAULT '#new-arrivals',
  image_url TEXT NOT NULL,
  image_mobile_square TEXT NOT NULL DEFAULT '',
  image_desktop TEXT NOT NULL DEFAULT '',
  desktop_auto_generated BOOLEAN NOT NULL DEFAULT FALSE,
  object_position TEXT NOT NULL DEFAULT '50% 45%',
  bg_gradient TEXT NOT NULL DEFAULT 'cover',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.hero_banners ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.hero_banners TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.hero_banners TO authenticated;
GRANT ALL ON public.hero_banners TO service_role;

DROP POLICY IF EXISTS "Public can read active banners" ON public.hero_banners;
DROP POLICY IF EXISTS "Owner can manage banners" ON public.hero_banners;

CREATE POLICY "Public can read active banners"
  ON public.hero_banners FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_store_owner());

CREATE POLICY "Owner can manage banners"
  ON public.hero_banners FOR ALL TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

-- 3. Customer Reviews (owner approval required before public display)
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL CHECK (char_length(trim(customer_name)) >= 2),
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL CHECK (char_length(trim(comment)) >= 3),
  photo_url TEXT NOT NULL DEFAULT '',
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS reviews_product_idx ON public.reviews (product_id, is_approved);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.reviews TO anon, authenticated;
GRANT UPDATE, DELETE ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;

DROP POLICY IF EXISTS "Public can read approved reviews" ON public.reviews;
DROP POLICY IF EXISTS "Public can submit unapproved reviews" ON public.reviews;
DROP POLICY IF EXISTS "Owner can manage reviews" ON public.reviews;

CREATE POLICY "Public can read approved reviews"
  ON public.reviews FOR SELECT TO anon, authenticated
  USING (is_approved = true OR public.is_store_owner());

CREATE POLICY "Public can submit unapproved reviews"
  ON public.reviews FOR INSERT TO anon, authenticated
  WITH CHECK (is_approved = false);

CREATE POLICY "Owner can manage reviews"
  ON public.reviews FOR ALL TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

-- 4. Coupons
CREATE TABLE IF NOT EXISTS public.coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'flat')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  min_order INTEGER NOT NULL DEFAULT 0,
  max_discount INTEGER NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.coupons TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.coupons TO authenticated;
GRANT ALL ON public.coupons TO service_role;

DROP POLICY IF EXISTS "Public can read active coupons" ON public.coupons;
DROP POLICY IF EXISTS "Owner can manage coupons" ON public.coupons;

CREATE POLICY "Public can read active coupons"
  ON public.coupons FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_store_owner());

CREATE POLICY "Owner can manage coupons"
  ON public.coupons FOR ALL TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

-- 5. Serviceable Pincodes
CREATE TABLE IF NOT EXISTS public.serviceable_pincodes (
  pincode TEXT PRIMARY KEY CHECK (pincode ~ '^[0-9]{6}$'),
  city TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  delivery_days INTEGER NOT NULL DEFAULT 3 CHECK (delivery_days >= 1),
  cod_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.serviceable_pincodes ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.serviceable_pincodes TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.serviceable_pincodes TO authenticated;
GRANT ALL ON public.serviceable_pincodes TO service_role;

DROP POLICY IF EXISTS "Public can read serviceable pincodes" ON public.serviceable_pincodes;
DROP POLICY IF EXISTS "Owner can manage pincodes" ON public.serviceable_pincodes;

CREATE POLICY "Public can read serviceable pincodes"
  ON public.serviceable_pincodes FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_store_owner());

CREATE POLICY "Owner can manage pincodes"
  ON public.serviceable_pincodes FOR ALL TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

-- 6. Store Settings (singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.store_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  announcements TEXT[] NOT NULL DEFAULT ARRAY[
    'Extra 25% OFF on prepaid orders',
    'Order on WhatsApp 7305142434',
    'Fast Delivery across India'
  ],
  prepaid_discount_percent INTEGER NOT NULL DEFAULT 25 CHECK (prepaid_discount_percent >= 0 AND prepaid_discount_percent <= 90),
  prepaid_eligible_categories TEXT[] NOT NULL DEFAULT ARRAY[
    'Watches',
    'Smart Watches',
    'Earbuds',
    'Headphones',
    'Accessories',
    'Home Gadgets'
  ],
  prepaid_max_discount INTEGER NULL,
  shipping_charge INTEGER NOT NULL DEFAULT 49,
  free_shipping_limit INTEGER NOT NULL DEFAULT 499,
  whatsapp_number TEXT NOT NULL DEFAULT '7305142434',
  shop_address TEXT NOT NULL DEFAULT 'No.7, 1st Gandhi Street, Dr Kanu Nagar, Nesapakkam, Chennai 600078',
  support_email TEXT NOT NULL DEFAULT 'chennaigadgets4u@gmail.com',
  policies JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.store_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON public.store_settings TO authenticated;
GRANT ALL ON public.store_settings TO service_role;

DROP POLICY IF EXISTS "Public can read store settings" ON public.store_settings;
DROP POLICY IF EXISTS "Owner can manage store settings" ON public.store_settings;

CREATE POLICY "Public can read store settings"
  ON public.store_settings FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Owner can manage store settings"
  ON public.store_settings FOR ALL TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

INSERT INTO public.store_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 7. Customers (DPDP compliant - no public read!)
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL,
  name TEXT NOT NULL DEFAULT '',
  phone TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  pincode TEXT NOT NULL DEFAULT '',
  marketing_consent BOOLEAN NOT NULL DEFAULT FALSE,
  consent_timestamp TIMESTAMPTZ NULL,
  source TEXT NOT NULL DEFAULT 'checkout',
  total_orders INTEGER NOT NULL DEFAULT 0,
  total_spent INTEGER NOT NULL DEFAULT 0,
  last_order_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS customers_consent_idx ON public.customers (marketing_consent);

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customers TO authenticated;
GRANT ALL ON public.customers TO service_role;

DROP POLICY IF EXISTS "Owner can manage customers" ON public.customers;
DROP POLICY IF EXISTS "Authenticated user can view own customer record" ON public.customers;

CREATE POLICY "Owner can manage customers"
  ON public.customers FOR ALL TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

CREATE POLICY "Authenticated user can view own customer record"
  ON public.customers FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- 8. Orders
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT UNIQUE NOT NULL,
  customer_id UUID NULL REFERENCES public.customers(id) ON DELETE SET NULL,
  user_id UUID NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT NOT NULL DEFAULT '',
  shipping_address TEXT NOT NULL,
  pincode TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  items JSONB NOT NULL,
  subtotal INTEGER NOT NULL DEFAULT 0,
  coupon_code TEXT NOT NULL DEFAULT '',
  coupon_discount INTEGER NOT NULL DEFAULT 0,
  prepaid_discount INTEGER NOT NULL DEFAULT 0,
  shipping_charge INTEGER NOT NULL DEFAULT 0,
  total_amount INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('prepaid', 'whatsapp_cod')),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'cod')),
  order_status TEXT NOT NULL DEFAULT 'Placed' CHECK (order_status IN ('Placed', 'Packed', 'Shipped', 'Delivered', 'Cancelled')),
  razorpay_order_id TEXT NOT NULL DEFAULT '',
  razorpay_payment_id TEXT NOT NULL DEFAULT '',
  marketing_consent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS orders_number_phone_idx ON public.orders (order_number, customer_phone);
CREATE INDEX IF NOT EXISTS orders_created_idx ON public.orders (created_at DESC);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
GRANT SELECT, UPDATE, DELETE ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;

DROP POLICY IF EXISTS "Owner can manage orders" ON public.orders;
DROP POLICY IF EXISTS "Authenticated user can view own orders" ON public.orders;

CREATE POLICY "Owner can manage orders"
  ON public.orders FOR ALL TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

CREATE POLICY "Authenticated user can view own orders"
  ON public.orders FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- 9. Customer Wishlists (signed-in accounts; guests use localStorage)
CREATE TABLE IF NOT EXISTS public.wishlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, product_id)
);

ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON public.wishlists TO authenticated;
GRANT ALL ON public.wishlists TO service_role;

DROP POLICY IF EXISTS "Users can manage own wishlist" ON public.wishlists;

CREATE POLICY "Users can manage own wishlist"
  ON public.wishlists FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
