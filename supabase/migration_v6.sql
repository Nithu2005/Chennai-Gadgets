-- =============================================================================
-- Chennai Gadgets - Migration v6: Official Address, Support Email & Banners
-- Run in Supabase Dashboard -> SQL Editor -> New Query -> Run.
-- =============================================================================

ALTER TABLE public.store_settings
  ALTER COLUMN shop_address SET DEFAULT 'No.7, 1st Gandhi Street, Dr Kanu Nagar, Nesapakkam, Chennai 600078',
  ALTER COLUMN support_email SET DEFAULT 'chennaigadgets4u@gmail.com';

UPDATE public.store_settings
SET
  shop_address = 'No.7, 1st Gandhi Street, Dr Kanu Nagar, Nesapakkam, Chennai 600078',
  support_email = 'chennaigadgets4u@gmail.com',
  whatsapp_number = '7305142434'
WHERE id = 1;

-- Update Chennai serviceable pincode sample for Nesapakkam (600078)
INSERT INTO public.serviceable_pincodes (pincode, city, state, delivery_days, cod_available, is_active)
VALUES ('600078', 'Chennai', 'Tamil Nadu', 2, true, true)
ON CONFLICT (pincode) DO UPDATE SET
  city = EXCLUDED.city,
  state = EXCLUDED.state,
  delivery_days = EXCLUDED.delivery_days,
  cod_available = EXCLUDED.cod_available,
  is_active = true;
