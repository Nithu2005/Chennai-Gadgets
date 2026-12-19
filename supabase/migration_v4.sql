-- =============================================================================
-- Chennai Gadgets - Migration v4: Full Checkout, Razorpay + COD, Atomic Stock,
-- Order Items, Dual Pricing Settings, and Owner-Only Security (Standalone & Idempotent)
-- Run in Supabase SQL Editor.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Store Owner Allowlist (idempotent)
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

-- 2. Extend Products with stock_count and full catalog fields
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS mrp INTEGER CHECK (mrp IS NULL OR mrp >= 0),
  ADD COLUMN IF NOT EXISTS brand TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS extra_images TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS images TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS specifications JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS slug TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS sub_category TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS watch_gender TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS colour TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS stock_count INTEGER NOT NULL DEFAULT 25 CHECK (stock_count >= 0),
  ADD COLUMN IF NOT EXISTS warranty TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS offer_ends_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS popularity_score INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_placeholder BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS rating_avg NUMERIC(2,1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rating_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS show_in_new_arrivals BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS products_slug_idx ON public.products (slug);
CREATE INDEX IF NOT EXISTS products_watch_gender_idx ON public.products (watch_gender);

-- 3. Store Settings (with prepaid discount % and COD fraud protection controls)
CREATE TABLE IF NOT EXISTS public.store_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  announcements JSONB NOT NULL DEFAULT '["Extra 25% OFF on Online Prepaid Orders (UPI, Cards, Netbanking)", "Need help? WhatsApp Enquiry 7305142434", "Fast Delivery Across India"]'::jsonb,
  prepaid_discount_percent INTEGER NOT NULL DEFAULT 25 CHECK (prepaid_discount_percent >= 0 AND prepaid_discount_percent <= 90),
  prepaid_eligible_categories TEXT[] NOT NULL DEFAULT ARRAY['Men''s Watches', 'Women''s Watches', 'Smart Watches', 'Earbuds', 'Headphones', 'Accessories', 'Home Gadgets'],
  prepaid_max_discount INTEGER NULL,
  shipping_charge INTEGER NOT NULL DEFAULT 49 CHECK (shipping_charge >= 0),
  free_shipping_limit INTEGER NOT NULL DEFAULT 499 CHECK (free_shipping_limit >= 0),
  cod_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  cod_max_order_value INTEGER NULL DEFAULT 5000 CHECK (cod_max_order_value IS NULL OR cod_max_order_value >= 0),
  whatsapp_number TEXT NOT NULL DEFAULT '7305142434',
  shop_address TEXT NOT NULL DEFAULT 'No.7, 1st Gandhi Street, Dr Kanu Nagar, Nesapakkam, Chennai 600078',
  support_email TEXT NOT NULL DEFAULT 'chennaigadgets4u@gmail.com',
  category_images JSONB NOT NULL DEFAULT '{}'::jsonb,
  policies JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS cod_max_order_value INTEGER NULL DEFAULT 5000 CHECK (cod_max_order_value IS NULL OR cod_max_order_value >= 0);

INSERT INTO public.store_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.store_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.store_settings TO authenticated;
GRANT ALL ON public.store_settings TO service_role;

DROP POLICY IF EXISTS "Public can read store settings" ON public.store_settings;
DROP POLICY IF EXISTS "Owner can update store settings" ON public.store_settings;

CREATE POLICY "Public can read store settings"
  ON public.store_settings FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Owner can update store settings"
  ON public.store_settings FOR ALL TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

-- 4. Hero Banners & Reviews & Coupons & Serviceable Pincodes & Customers (idempotent base)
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
CREATE POLICY "Public can read active banners" ON public.hero_banners FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_store_owner());
CREATE POLICY "Owner can manage banners" ON public.hero_banners FOR ALL TO authenticated USING (public.is_store_owner()) WITH CHECK (public.is_store_owner());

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

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.reviews TO anon, authenticated;
GRANT UPDATE, DELETE ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;

DROP POLICY IF EXISTS "Public can read approved reviews" ON public.reviews;
DROP POLICY IF EXISTS "Public can submit unapproved reviews" ON public.reviews;
DROP POLICY IF EXISTS "Owner can manage reviews" ON public.reviews;
CREATE POLICY "Public can read approved reviews" ON public.reviews FOR SELECT TO anon, authenticated USING (is_approved = true OR public.is_store_owner());
CREATE POLICY "Public can submit unapproved reviews" ON public.reviews FOR INSERT TO anon, authenticated WITH CHECK (is_approved = false);
CREATE POLICY "Owner can manage reviews" ON public.reviews FOR ALL TO authenticated USING (public.is_store_owner()) WITH CHECK (public.is_store_owner());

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
CREATE POLICY "Public can read active coupons" ON public.coupons FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_store_owner());
CREATE POLICY "Owner can manage coupons" ON public.coupons FOR ALL TO authenticated USING (public.is_store_owner()) WITH CHECK (public.is_store_owner());

CREATE TABLE IF NOT EXISTS public.serviceable_pincodes (
  pincode TEXT PRIMARY KEY CHECK (pincode ~ '^[0-9]{6}$'),
  city TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  delivery_days INTEGER NOT NULL DEFAULT 3 CHECK (delivery_days >= 1),
  cod_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO public.serviceable_pincodes (pincode, city, state, delivery_days, cod_available, is_active) VALUES
  ('600001', 'Chennai', 'Tamil Nadu', 2, true, true),
  ('600024', 'Chennai', 'Tamil Nadu', 2, true, true),
  ('600040', 'Chennai', 'Tamil Nadu', 2, true, true),
  ('600078', 'Chennai', 'Tamil Nadu', 1, true, true),
  ('600083', 'Chennai', 'Tamil Nadu', 1, true, true),
  ('641001', 'Coimbatore', 'Tamil Nadu', 3, true, true),
  ('625001', 'Madurai', 'Tamil Nadu', 3, true, true),
  ('560001', 'Bengaluru', 'Karnataka', 3, true, true),
  ('500001', 'Hyderabad', 'Telangana', 4, true, true),
  ('400001', 'Mumbai', 'Maharashtra', 5, true, true),
  ('110001', 'New Delhi', 'Delhi', 5, true, true)
ON CONFLICT (pincode) DO NOTHING;

ALTER TABLE public.serviceable_pincodes ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.serviceable_pincodes TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.serviceable_pincodes TO authenticated;
GRANT ALL ON public.serviceable_pincodes TO service_role;
DROP POLICY IF EXISTS "Public can read active pincodes" ON public.serviceable_pincodes;
DROP POLICY IF EXISTS "Owner can manage pincodes" ON public.serviceable_pincodes;
CREATE POLICY "Public can read active pincodes" ON public.serviceable_pincodes FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_store_owner());
CREATE POLICY "Owner can manage pincodes" ON public.serviceable_pincodes FOR ALL TO authenticated USING (public.is_store_owner()) WITH CHECK (public.is_store_owner());

CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL,
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL UNIQUE,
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

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customers FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customers TO authenticated;
GRANT ALL ON public.customers TO service_role;
DROP POLICY IF EXISTS "Owner can manage customers" ON public.customers;
CREATE POLICY "Owner can manage customers" ON public.customers FOR ALL TO authenticated USING (public.is_store_owner()) WITH CHECK (public.is_store_owner());

-- 5. Sequential Order Numbers (CG-10001, CG-10002, ...)
CREATE SEQUENCE IF NOT EXISTS public.order_number_seq START 10001 INCREMENT 1;

CREATE OR REPLACE FUNCTION public.next_order_number()
RETURNS TEXT
LANGUAGE SQL
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 'CG-' || nextval('public.order_number_seq')::TEXT;
$$;

REVOKE ALL ON FUNCTION public.next_order_number() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.next_order_number() TO service_role;

-- 6. Orders Table (full checkout, Razorpay, COD, tracking)
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT UNIQUE NOT NULL,
  customer_id UUID NULL REFERENCES public.customers(id) ON DELETE SET NULL,
  user_id UUID NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT NOT NULL DEFAULT '',
  house_street TEXT NOT NULL DEFAULT '',
  area_landmark TEXT NOT NULL DEFAULT '',
  shipping_address TEXT NOT NULL,
  pincode TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal INTEGER NOT NULL,
  coupon_code TEXT NOT NULL DEFAULT '',
  coupon_discount INTEGER NOT NULL DEFAULT 0,
  prepaid_discount INTEGER NOT NULL DEFAULT 0,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  shipping_charge INTEGER NOT NULL DEFAULT 0,
  delivery_charge INTEGER NOT NULL DEFAULT 0,
  total_amount INTEGER NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('online', 'cod', 'prepaid', 'whatsapp_cod')),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded', 'cod_pending', 'cod_collected', 'cod')),
  order_status TEXT NOT NULL DEFAULT 'placed' CHECK (order_status IN ('placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'Placed', 'Packed', 'Shipped', 'Delivered', 'Cancelled')),
  razorpay_order_id TEXT NOT NULL DEFAULT '',
  razorpay_payment_id TEXT NOT NULL DEFAULT '',
  razorpay_signature TEXT NOT NULL DEFAULT '',
  tracking_number TEXT NOT NULL DEFAULT '',
  estimated_delivery_date TEXT NOT NULL DEFAULT '',
  stock_deducted BOOLEAN NOT NULL DEFAULT FALSE,
  marketing_consent BOOLEAN NOT NULL DEFAULT FALSE,
  created_ip TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Safely upgrade existing orders table if upgrading from v3
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS house_street TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS area_landmark TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS discount_amount INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS delivery_charge INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS razorpay_signature TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tracking_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS estimated_delivery_date TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS stock_deducted BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS created_ip TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Drop old restrictive constraints if present from v3 and replace with v4 constraints
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_method_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_payment_method_check
  CHECK (payment_method IN ('online', 'cod', 'prepaid', 'whatsapp_cod'));

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_payment_status_check
  CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded', 'cod_pending', 'cod_collected', 'cod'));

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_order_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_order_status_check
  CHECK (order_status IN ('placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'Placed', 'Packed', 'Shipped', 'Delivered', 'Cancelled'));

CREATE INDEX IF NOT EXISTS orders_number_idx ON public.orders (order_number);
CREATE INDEX IF NOT EXISTS orders_phone_idx ON public.orders (customer_phone);
CREATE INDEX IF NOT EXISTS orders_razorpay_idx ON public.orders (razorpay_order_id);
CREATE INDEX IF NOT EXISTS orders_created_idx ON public.orders (created_at DESC);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.orders FROM anon;
GRANT SELECT, UPDATE ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;

DROP POLICY IF EXISTS "Owner can manage orders" ON public.orders;
CREATE POLICY "Owner can manage orders"
  ON public.orders FOR ALL TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

-- 7. Normalized Order Items Table
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID NULL REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  prepaid_unit_price INTEGER NOT NULL DEFAULT 0 CHECK (prepaid_unit_price >= 0),
  line_total INTEGER NOT NULL CHECK (line_total >= 0),
  image_url TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS order_items_order_idx ON public.order_items (order_id);

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_items FROM anon;
GRANT SELECT ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;

DROP POLICY IF EXISTS "Owner can read order items" ON public.order_items;
CREATE POLICY "Owner can read order items"
  ON public.order_items FOR SELECT TO authenticated
  USING (public.is_store_owner());

-- 8. Rate Limit Table (COD anti-spam)
CREATE TABLE IF NOT EXISTS public.checkout_rate_limits (
  rate_key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 1,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.checkout_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.checkout_rate_limits FROM anon, authenticated;
GRANT ALL ON public.checkout_rate_limits TO service_role;

-- 9. Atomic Stock Management RPCs (prevents race condition overselling)
CREATE OR REPLACE FUNCTION public.deduct_order_stock(p_items JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_pid UUID;
  v_qty INTEGER;
  v_row RECORD;
  v_new_stock INTEGER;
BEGIN
  IF jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_ITEMS';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_pid := (v_item ->> 'product_id')::UUID;
    v_qty := GREATEST(1, COALESCE((v_item ->> 'quantity')::INTEGER, 1));

    SELECT id, name, stock_count, in_stock
      INTO v_row
      FROM public.products
      WHERE id = v_pid
      FOR UPDATE;

    IF NOT FOUND OR v_row.in_stock IS DISTINCT FROM TRUE THEN
      RAISE EXCEPTION 'OUT_OF_STOCK:%', COALESCE(v_row.name, 'Product');
    END IF;

    IF COALESCE(v_row.stock_count, 0) < v_qty THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK:%:%', v_row.name, COALESCE(v_row.stock_count, 0);
    END IF;

    v_new_stock := v_row.stock_count - v_qty;

    UPDATE public.products
      SET stock_count = v_new_stock,
          in_stock = (v_new_stock > 0),
          popularity_score = COALESCE(popularity_score, 0) + v_qty
      WHERE id = v_pid;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_order_stock(p_items JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_pid UUID;
  v_qty INTEGER;
BEGIN
  IF jsonb_typeof(p_items) <> 'array' THEN
    RETURN;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_pid := NULLIF(v_item ->> 'product_id', '')::UUID;
    v_qty := GREATEST(1, COALESCE((v_item ->> 'quantity')::INTEGER, 1));

    IF v_pid IS NOT NULL THEN
      UPDATE public.products
        SET stock_count = COALESCE(stock_count, 0) + v_qty,
            in_stock = TRUE
        WHERE id = v_pid;
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.deduct_order_stock(JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.restore_order_stock(JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.deduct_order_stock(JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.restore_order_stock(JSONB) TO service_role;
