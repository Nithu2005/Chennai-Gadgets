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
  announcements JSONB NOT NULL DEFAULT '["FREE shipping on orders ₹599 and above", "Extra 25% OFF on Online Prepaid Orders (UPI, Cards, Netbanking)", "Need help? WhatsApp Enquiry 7305142434"]'::jsonb,
  prepaid_discount_percent INTEGER NOT NULL DEFAULT 25 CHECK (prepaid_discount_percent >= 0 AND prepaid_discount_percent <= 90),
  prepaid_eligible_categories TEXT[] NOT NULL DEFAULT ARRAY['Men''s Watches', 'Women''s Watches', 'Smart Watches', 'Earbuds', 'Headphones', 'Accessories', 'Home Gadgets'],
  prepaid_max_discount INTEGER NULL,
  shipping_charge INTEGER NOT NULL DEFAULT 90 CHECK (shipping_charge >= 0),
  free_shipping_limit INTEGER NOT NULL DEFAULT 599 CHECK (free_shipping_limit >= 0),
  cod_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  cod_max_order_value INTEGER NULL DEFAULT 5000 CHECK (cod_max_order_value IS NULL OR cod_max_order_value >= 0),
  whatsapp_number TEXT NOT NULL DEFAULT '7305142434',
  shop_address TEXT NOT NULL DEFAULT 'No.7, 1st Gandhi Street, Dr Kanu Nagar, Nesapakkam, Chennai 600078',
  support_email TEXT NOT NULL DEFAULT 'chennaigadgets4u@gmail.com',
  category_images JSONB NOT NULL DEFAULT '{}'::jsonb,
  policies JSONB NOT NULL DEFAULT '{}'::jsonb,
  notification_settings JSONB NOT NULL DEFAULT '{"email_enabled": true, "owner_emails": ["chennaigadgets4u@gmail.com"], "live_alerts_enabled": true, "push_enabled": true, "telegram_enabled": true}'::jsonb,
  post_purchase_coupon_settings JSONB NOT NULL DEFAULT '{"enabled": true, "threshold": 500, "discount_type": "flat", "discount_value": 50, "max_discount": 150, "min_order": 500, "validity_days": 30, "activation_timing": "immediately", "combine_with_prepaid": true, "whatsapp_enabled": true, "sms_enabled": true, "message_template": "Thank you for your order {{2}} at Chennai Gadgets! Use code {{3}} for ₹{{4}} off your next order (min ₹{{5}}, valid till {{6}}). Shop: {{7}}"}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS online_payment_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS cod_max_order_value INTEGER NULL DEFAULT 5000 CHECK (cod_max_order_value IS NULL OR cod_max_order_value >= 0),
  ADD COLUMN IF NOT EXISTS notification_settings JSONB NOT NULL DEFAULT '{"email_enabled": true, "owner_emails": ["chennaigadgets4u@gmail.com"], "live_alerts_enabled": true, "push_enabled": true, "telegram_enabled": true}'::jsonb,
  ADD COLUMN IF NOT EXISTS post_purchase_coupon_settings JSONB NOT NULL DEFAULT '{"enabled": true, "threshold": 500, "discount_type": "flat", "discount_value": 50, "max_discount": 150, "min_order": 500, "validity_days": 30, "activation_timing": "immediately", "combine_with_prepaid": true, "whatsapp_enabled": true, "sms_enabled": true, "message_template": "Thank you for your order {{2}} at Chennai Gadgets! Use code {{3}} for ₹{{4}} off your next order (min ₹{{5}}, valid till {{6}}). Shop: {{7}}"}'::jsonb;

INSERT INTO public.store_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Update legacy default shipping settings (49/499) -> (90/599) safely without overwriting custom admin values
UPDATE public.store_settings
  SET shipping_charge = CASE WHEN shipping_charge = 49 THEN 90 ELSE shipping_charge END,
      free_shipping_limit = CASE WHEN free_shipping_limit = 499 THEN 599 ELSE free_shipping_limit END
  WHERE id = 1
    AND (shipping_charge = 49 OR free_shipping_limit = 499);

ALTER TABLE public.store_settings
  ALTER COLUMN shipping_charge SET DEFAULT 90,
  ALTER COLUMN free_shipping_limit SET DEFAULT 599;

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
REVOKE ALL ON public.coupons FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coupons TO authenticated;
GRANT ALL ON public.coupons TO service_role;
DROP POLICY IF EXISTS "Public can read active coupons" ON public.coupons;
DROP POLICY IF EXISTS "Owner can manage coupons" ON public.coupons;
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

-- 5. Sequential Order Numbers (CG-10001, CG-10002, ...) generated ONLY by Postgres
CREATE SEQUENCE IF NOT EXISTS public.order_seq START 10001 INCREMENT 1;
GRANT USAGE, SELECT, UPDATE ON SEQUENCE public.order_seq TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.order_seq TO authenticated;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO service_role;

CREATE OR REPLACE FUNCTION public.next_order_number()
RETURNS TEXT
LANGUAGE SQL
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 'CG-' || nextval('public.order_seq')::TEXT;
$$;

REVOKE ALL ON FUNCTION public.next_order_number() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.next_order_number() TO service_role, authenticated;

-- 6. Orders Table (full checkout, Razorpay, COD, tracking, owner notes & notification locks)
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT UNIQUE NOT NULL DEFAULT public.next_order_number(),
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
  owner_notes TEXT NOT NULL DEFAULT '',
  notified_at TIMESTAMPTZ NULL,
  seen_at TIMESTAMPTZ NULL,
  estimated_delivery_date TEXT NOT NULL DEFAULT '',
  stock_deducted BOOLEAN NOT NULL DEFAULT FALSE,
  marketing_consent BOOLEAN NOT NULL DEFAULT FALSE,
  created_ip TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Safely upgrade existing orders table
ALTER TABLE public.orders
  ALTER COLUMN order_number SET DEFAULT public.next_order_number(),
  ADD COLUMN IF NOT EXISTS house_street TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS area_landmark TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS discount_amount INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS delivery_charge INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS razorpay_signature TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS courier_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tracking_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS owner_notes TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS notified_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS estimated_delivery_date TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS stock_deducted BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS marketing_consent BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS coupon_id UUID NULL REFERENCES public.coupons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS consent_messages BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS consent_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS created_ip TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

SELECT setval(
  'public.order_seq',
  GREATEST(
    10000,
    COALESCE(
      (SELECT MAX(NULLIF(REGEXP_REPLACE(order_number, '^CG-', ''), '')::BIGINT)
       FROM public.orders
       WHERE order_number ~ '^CG-[0-9]+$'),
      10000
    )
  ),
  true
);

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

-- 7b. Order Events Timeline Table
CREATE TABLE IF NOT EXISTS public.order_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  event TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS order_events_order_idx ON public.order_events (order_id, created_at ASC);

ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_events FROM anon;
GRANT SELECT, INSERT ON public.order_events TO authenticated;
GRANT ALL ON public.order_events TO service_role;

DROP POLICY IF EXISTS "Owner can manage order events" ON public.order_events;
CREATE POLICY "Owner can manage order events"
  ON public.order_events FOR ALL TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

-- Backfill missing "Order placed" timeline events for existing orders using their original created_at
INSERT INTO public.order_events (order_id, event, detail, created_at)
SELECT
  o.id,
  'order_placed',
  CASE
    WHEN o.payment_method IN ('online', 'prepaid') THEN 'Order placed (Online Payment)'
    ELSE 'Order placed (Cash on Delivery)'
  END,
  o.created_at
FROM public.orders o
WHERE NOT EXISTS (
  SELECT 1
  FROM public.order_events e
  WHERE e.order_id = o.id
    AND e.event IN ('placed', 'order_placed')
);

-- 7c. Owner Web Push Subscriptions Table (PWA Seller Alerts)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_email TEXT NOT NULL DEFAULT '',
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ NULL
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_subscriptions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;

DROP POLICY IF EXISTS "Owner can manage push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Owner can manage push subscriptions"
  ON public.push_subscriptions FOR ALL TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

-- Enable Realtime on orders for instant admin seller alerts
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'orders'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
  END IF;
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;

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

-- 10. Product Videos (max 3 total per product: up to 2 uploads @ 20 MB / 30s + external links, public read / owner write)
CREATE TABLE IF NOT EXISTS public.product_videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'upload' CHECK (provider IN ('upload', 'youtube', 'vimeo', 'file')),
  external_id TEXT NULL,
  external_url TEXT NULL,
  storage_path TEXT NULL,
  public_url TEXT NOT NULL DEFAULT '',
  poster_url TEXT NOT NULL DEFAULT '',
  duration_seconds NUMERIC(6,2) NULL CHECK (duration_seconds IS NULL OR (duration_seconds >= 0 AND duration_seconds <= 60)),
  size_bytes BIGINT NULL CHECK (size_bytes IS NULL OR (size_bytes > 0 AND size_bytes <= 52428800)),
  mime_type TEXT NULL CHECK (mime_type IS NULL OR mime_type IN ('video/mp4', 'video/webm', 'video/quicktime')),
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0 AND position < 3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Safely upgrade existing product_videos table if created before v5 (links + 20 MB / 30s limits)
ALTER TABLE public.product_videos
  ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'upload',
  ADD COLUMN IF NOT EXISTS external_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS external_url TEXT NULL,
  ALTER COLUMN storage_path DROP NOT NULL,
  ALTER COLUMN duration_seconds DROP NOT NULL,
  ALTER COLUMN size_bytes DROP NOT NULL,
  ALTER COLUMN mime_type DROP NOT NULL;

ALTER TABLE public.product_videos DROP CONSTRAINT IF EXISTS product_videos_provider_check;
ALTER TABLE public.product_videos ADD CONSTRAINT product_videos_provider_check
  CHECK (provider IN ('upload', 'youtube', 'vimeo', 'file'));

ALTER TABLE public.product_videos DROP CONSTRAINT IF EXISTS product_videos_public_url_check;
ALTER TABLE public.product_videos DROP CONSTRAINT IF EXISTS product_videos_position_check;
ALTER TABLE public.product_videos ADD CONSTRAINT product_videos_position_check
  CHECK (position >= 0 AND position < 3);

ALTER TABLE public.product_videos DROP CONSTRAINT IF EXISTS product_videos_duration_seconds_check;
ALTER TABLE public.product_videos ADD CONSTRAINT product_videos_duration_seconds_check
  CHECK (duration_seconds IS NULL OR (duration_seconds >= 0 AND duration_seconds <= 60));

ALTER TABLE public.product_videos DROP CONSTRAINT IF EXISTS product_videos_size_bytes_check;
ALTER TABLE public.product_videos ADD CONSTRAINT product_videos_size_bytes_check
  CHECK (size_bytes IS NULL OR (size_bytes > 0 AND size_bytes <= 52428800));

ALTER TABLE public.product_videos DROP CONSTRAINT IF EXISTS product_videos_mime_type_check;
ALTER TABLE public.product_videos ADD CONSTRAINT product_videos_mime_type_check
  CHECK (mime_type IS NULL OR mime_type IN ('video/mp4', 'video/webm', 'video/quicktime'));

CREATE INDEX IF NOT EXISTS product_videos_product_idx
  ON public.product_videos (product_id, position ASC);

CREATE OR REPLACE FUNCTION public.enforce_product_video_limits()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_total_count INTEGER;
  v_upload_count INTEGER;
BEGIN
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE provider = 'upload')
  INTO v_total_count, v_upload_count
  FROM public.product_videos
  WHERE product_id = NEW.product_id
    AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID);

  IF v_total_count >= 3 THEN
    RAISE EXCEPTION 'MAX_THREE_PRODUCT_VIDEOS';
  END IF;

  IF NEW.provider = 'upload' AND v_upload_count >= 2 THEN
    RAISE EXCEPTION 'MAX_TWO_UPLOADED_VIDEOS';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_max_two_product_videos ON public.product_videos;
DROP TRIGGER IF EXISTS trg_enforce_product_video_limits ON public.product_videos;
CREATE TRIGGER trg_enforce_product_video_limits
  BEFORE INSERT OR UPDATE ON public.product_videos
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_product_video_limits();

ALTER TABLE public.product_videos ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.product_videos TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.product_videos TO authenticated;
GRANT ALL ON public.product_videos TO service_role;

DROP POLICY IF EXISTS "Public can read product videos" ON public.product_videos;
DROP POLICY IF EXISTS "Owner can insert product videos" ON public.product_videos;
DROP POLICY IF EXISTS "Owner can update product videos" ON public.product_videos;
DROP POLICY IF EXISTS "Owner can delete product videos" ON public.product_videos;

CREATE POLICY "Public can read product videos"
  ON public.product_videos FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Owner can insert product videos"
  ON public.product_videos FOR INSERT TO authenticated
  WITH CHECK (public.is_store_owner());

CREATE POLICY "Owner can update product videos"
  ON public.product_videos FOR UPDATE TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

CREATE POLICY "Owner can delete product videos"
  ON public.product_videos FOR DELETE TO authenticated
  USING (public.is_store_owner());

-- Storage Bucket for Product Videos (public read, owner-only write/delete, 20 MB limit)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-videos',
  'product-videos',
  true,
  20971520,
  ARRAY['video/mp4', 'video/webm', 'video/quicktime']
)
ON CONFLICT (id) DO UPDATE
  SET public = true,
      file_size_limit = 20971520,
      allowed_mime_types = ARRAY['video/mp4', 'video/webm', 'video/quicktime'];

DROP POLICY IF EXISTS "Public can read product-videos" ON storage.objects;
DROP POLICY IF EXISTS "Owner can upload product-videos" ON storage.objects;
DROP POLICY IF EXISTS "Owner can update product-videos" ON storage.objects;
DROP POLICY IF EXISTS "Owner can delete product-videos" ON storage.objects;

CREATE POLICY "Public can read product-videos"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'product-videos');

CREATE POLICY "Owner can upload product-videos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'product-videos' AND public.is_store_owner());

CREATE POLICY "Owner can update product-videos"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'product-videos' AND public.is_store_owner())
  WITH CHECK (bucket_id = 'product-videos' AND public.is_store_owner());

CREATE POLICY "Owner can delete product-videos"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'product-videos' AND public.is_store_owner());

-- =============================================================================
-- 11. Category Hierarchy (parent_id), Post-Purchase Coupons, Message Logs & Consent
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.categories (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  parent_id TEXT NULL REFERENCES public.categories(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

INSERT INTO public.categories (id, slug, name, parent_id, sort_order) VALUES
  ('watches', 'watches', 'Watches', NULL, 1),
  ('men-watches', 'men-watches', 'Men''s Watches', 'watches', 2),
  ('women-watches', 'women-watches', 'Women''s Watches', 'watches', 3),
  ('smart-watches', 'smart-watches', 'Smart Watches', 'watches', 4),
  ('analog-watches', 'analog-watches', 'Analog Watches', 'watches', 5),
  ('digital-watches', 'digital-watches', 'Digital Watches', 'watches', 6),
  ('earbuds-headphones', 'earbuds-headphones', 'Earbuds & Headphones', NULL, 7),
  ('earbuds', 'earbuds', 'Earbuds', 'earbuds-headphones', 8),
  ('headphones', 'headphones', 'Headphones', 'earbuds-headphones', 9),
  ('accessories', 'accessories', 'Accessories', NULL, 10),
  ('home-gadgets', 'home-gadgets', 'Home Gadgets', NULL, 11)
ON CONFLICT (id) DO UPDATE
  SET slug = EXCLUDED.slug,
      name = EXCLUDED.name,
      parent_id = EXCLUDED.parent_id,
      sort_order = EXCLUDED.sort_order;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT ALL ON public.categories TO service_role;

DROP POLICY IF EXISTS "Public can read categories" ON public.categories;
DROP POLICY IF EXISTS "Owner can manage categories" ON public.categories;
CREATE POLICY "Public can read categories"
  ON public.categories FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Owner can manage categories"
  ON public.categories FOR ALL TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

-- Extend customers with messaging opt-out flag
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS opted_out BOOLEAN NOT NULL DEFAULT FALSE;

-- Extend coupons for post-purchase issuance, single-use reservation & tracking
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS source_order_id UUID NULL REFERENCES public.orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_phone TEXT NULL,
  ADD COLUMN IF NOT EXISTS customer_name TEXT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS valid_from TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS used_order_id UUID NULL REFERENCES public.orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS reserved_order_id UUID NULL REFERENCES public.orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reserved_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS usage_limit INTEGER NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS used_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS created_by TEXT NOT NULL DEFAULT 'owner';

ALTER TABLE public.coupons DROP CONSTRAINT IF EXISTS coupons_status_check;
ALTER TABLE public.coupons ADD CONSTRAINT coupons_status_check
  CHECK (status IN ('active', 'reserved', 'used', 'expired', 'voided', 'scheduled'));

ALTER TABLE public.coupons DROP CONSTRAINT IF EXISTS coupons_created_by_check;
ALTER TABLE public.coupons ADD CONSTRAINT coupons_created_by_check
  CHECK (created_by IN ('auto', 'owner'));

-- Unique source_order_id guarantees at most 1 post-purchase coupon per order even under concurrent webhooks
CREATE UNIQUE INDEX IF NOT EXISTS coupons_source_order_unique_idx
  ON public.coupons (source_order_id)
  WHERE source_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS coupons_phone_idx ON public.coupons (customer_phone);

-- Message Logs for WhatsApp Cloud API & Indian DLT SMS with retry metadata (owner/server only)
CREATE TABLE IF NOT EXISTS public.message_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NULL REFERENCES public.orders(id) ON DELETE SET NULL,
  coupon_id UUID NULL REFERENCES public.coupons(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'sms')),
  to_phone TEXT NOT NULL,
  template TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'delivered', 'failed', 'skipped')),
  provider_message_id TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS message_logs_order_idx ON public.message_logs (order_id);
CREATE INDEX IF NOT EXISTS message_logs_coupon_idx ON public.message_logs (coupon_id);
CREATE INDEX IF NOT EXISTS message_logs_retry_idx ON public.message_logs (status, next_retry_at);

ALTER TABLE public.message_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.message_logs FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.message_logs TO authenticated;
GRANT ALL ON public.message_logs TO service_role;

DROP POLICY IF EXISTS "Owner can manage message logs" ON public.message_logs;
CREATE POLICY "Owner can manage message logs"
  ON public.message_logs FOR ALL TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

-- 12. Contact Form Submissions (for customer & payment-gateway verification inquiries)
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  message TEXT NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'replied', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS contact_messages_created_idx
  ON public.contact_messages (created_at DESC);

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_messages FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contact_messages TO authenticated;
GRANT ALL ON public.contact_messages TO service_role;

DROP POLICY IF EXISTS "Owner can manage contact messages" ON public.contact_messages;
CREATE POLICY "Owner can manage contact messages"
  ON public.contact_messages FOR ALL TO authenticated
  USING (public.is_store_owner())
  WITH CHECK (public.is_store_owner());

-- 13. Pending Online Checkouts (holds Razorpay attempt until payment is verified; no order row is created on cancel)
CREATE TABLE IF NOT EXISTS public.pending_online_checkouts (
  razorpay_order_id TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.pending_online_checkouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pending_online_checkouts FROM anon, authenticated;
GRANT ALL ON public.pending_online_checkouts TO service_role;
