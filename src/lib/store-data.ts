import { unstable_noStore as noStore } from 'next/cache';
import { DEFAULT_STORE_SETTINGS } from '@/lib/pricing';
import { SITE_CONFIG } from '@/lib/siteConfig';
import { createPublicAnonClient } from '@/lib/supabase/server';
import type { HeroBanner, Review, StoreSettings } from '@/types/store';

export const DEFAULT_HERO_BANNERS: HeroBanner[] = [
  {
    id: 'default-slide-1',
    title: 'Chennai Gadgets — Smart living starts here. Best gadgets. Best prices.',
    subtitle: 'Trusted quality | Fast delivery | Great deals',
    cta_text: 'Shop now',
    cta_href: '#new-arrivals',
    image_url: '/hero/slide-1-mobile.webp',
    image_mobile_square: '/hero/slide-1-square.webp',
    image_desktop: '/hero/slide-1-desktop.webp',
    desktop_auto_generated: false,
    object_position: '50% 45%',
    bg_gradient: 'cover',
    sort_order: 1,
    is_active: true,
    created_at: '',
  },
  {
    id: 'default-slide-2',
    title: 'Chennai Gadgets — Feel Every Beat',
    subtitle: 'Deep Bass | Clear Sound | All-Day Comfort',
    cta_text: 'Shop Now',
    cta_href: '#new-arrivals',
    image_url: '/hero/slide-2-mobile.webp',
    image_mobile_square: '/hero/slide-2-square.webp',
    image_desktop: '/hero/slide-2-desktop.webp',
    desktop_auto_generated: false,
    object_position: '50% 45%',
    bg_gradient: 'cover',
    sort_order: 2,
    is_active: true,
    created_at: '',
  },
  {
    id: 'default-slide-3',
    title: 'Chennai Gadgets — See The Future Clearly',
    subtitle: 'Smart Glasses | Style Meets Technology',
    cta_text: 'Shop Now',
    cta_href: '#new-arrivals',
    image_url: '/hero/slide-3-mobile.webp',
    image_mobile_square: '/hero/slide-3-square.webp',
    image_desktop: '/hero/slide-3-desktop.webp',
    desktop_auto_generated: false,
    object_position: '50% 45%',
    bg_gradient: 'cover',
    sort_order: 3,
    is_active: true,
    created_at: '',
  },
  {
    id: 'default-slide-4',
    title: 'Chennai Gadgets — Track Every Step',
    subtitle: 'Heart Rate | Steps | Sleep | Fitness',
    cta_text: 'Shop Now',
    cta_href: '#new-arrivals',
    image_url: '/hero/slide-4-mobile.webp',
    image_mobile_square: '/hero/slide-4-square.webp',
    image_desktop: '/hero/slide-4-desktop.webp',
    desktop_auto_generated: false,
    object_position: '50% 45%',
    bg_gradient: 'cover',
    sort_order: 4,
    is_active: true,
    created_at: '',
  },
  {
    id: 'default-slide-5',
    title: 'Chennai Gadgets — Official Brand Store',
    subtitle: 'Watches | Mobile Accessories | Fitness Bands | AI Glasses',
    cta_text: 'Shop Now',
    cta_href: '#new-arrivals',
    image_url: '/hero/slide-5-mobile.webp',
    image_mobile_square: '/hero/slide-5-square.webp',
    image_desktop: '/hero/slide-5-desktop.webp',
    desktop_auto_generated: false,
    object_position: '50% 50%',
    bg_gradient: 'cover',
    sort_order: 5,
    is_active: true,
    created_at: '',
  },
];

function sanitizeLegacyAddress(addr: unknown): string {
  if (typeof addr !== 'string' || !addr.trim()) return SITE_CONFIG.address;
  if (/Ritchie Street|support@chennaigadgets/i.test(addr)) return SITE_CONFIG.address;
  return addr.trim();
}

function sanitizeLegacyEmail(email: unknown): string {
  if (typeof email !== 'string' || !email.trim()) return SITE_CONFIG.email;
  if (/support@chennaigadgets\.com/i.test(email)) return SITE_CONFIG.email;
  return email.trim();
}

export async function fetchStoreSettings(): Promise<StoreSettings> {
  noStore();
  const supabase = createPublicAnonClient();
  if (!supabase) return DEFAULT_STORE_SETTINGS;

  try {
    const { data, error } = await supabase
      .from('store_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (error || !data) return DEFAULT_STORE_SETTINGS;

    return {
      id: 1,
      announcements:
        Array.isArray(data.announcements) && data.announcements.length > 0
          ? data.announcements
          : DEFAULT_STORE_SETTINGS.announcements,
      prepaid_discount_percent:
        typeof data.prepaid_discount_percent === 'number'
          ? data.prepaid_discount_percent
          : DEFAULT_STORE_SETTINGS.prepaid_discount_percent,
      prepaid_eligible_categories: Array.isArray(data.prepaid_eligible_categories)
        ? data.prepaid_eligible_categories
        : DEFAULT_STORE_SETTINGS.prepaid_eligible_categories,
      prepaid_max_discount:
        typeof data.prepaid_max_discount === 'number'
          ? data.prepaid_max_discount
          : null,
      shipping_charge:
        typeof data.shipping_charge === 'number'
          ? data.shipping_charge
          : DEFAULT_STORE_SETTINGS.shipping_charge,
      free_shipping_limit:
        typeof data.free_shipping_limit === 'number'
          ? data.free_shipping_limit
          : DEFAULT_STORE_SETTINGS.free_shipping_limit,
      online_payment_enabled:
        typeof data.online_payment_enabled === 'boolean'
          ? data.online_payment_enabled
          : DEFAULT_STORE_SETTINGS.online_payment_enabled,
      cod_enabled:
        typeof data.cod_enabled === 'boolean'
          ? data.cod_enabled
          : DEFAULT_STORE_SETTINGS.cod_enabled,
      cod_max_order_value:
        typeof data.cod_max_order_value === 'number'
          ? data.cod_max_order_value
          : data.cod_max_order_value === null
            ? null
            : DEFAULT_STORE_SETTINGS.cod_max_order_value,
      whatsapp_number:
        typeof data.whatsapp_number === 'string' && data.whatsapp_number
          ? data.whatsapp_number
          : DEFAULT_STORE_SETTINGS.whatsapp_number,
      shop_address: sanitizeLegacyAddress(data.shop_address),
      support_email: sanitizeLegacyEmail(data.support_email),
      category_images:
        data.category_images && typeof data.category_images === 'object'
          ? data.category_images
          : {},
      policies:
        data.policies && typeof data.policies === 'object' ? data.policies : {},
      notification_settings:
        data.notification_settings && typeof data.notification_settings === 'object'
          ? {
              ...DEFAULT_STORE_SETTINGS.notification_settings!,
              ...data.notification_settings,
            }
          : DEFAULT_STORE_SETTINGS.notification_settings,
      post_purchase_coupon_settings:
        data.post_purchase_coupon_settings &&
        typeof data.post_purchase_coupon_settings === 'object'
          ? {
              ...DEFAULT_STORE_SETTINGS.post_purchase_coupon_settings!,
              ...data.post_purchase_coupon_settings,
            }
          : DEFAULT_STORE_SETTINGS.post_purchase_coupon_settings,
    };
  } catch {
    return DEFAULT_STORE_SETTINGS;
  }
}

export async function fetchActiveHeroBanners(): Promise<HeroBanner[]> {
  noStore();
  const supabase = createPublicAnonClient();
  if (!supabase) return DEFAULT_HERO_BANNERS;

  try {
    const { data, error } = await supabase
      .from('hero_banners')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (error || !data || data.length === 0) {
      return DEFAULT_HERO_BANNERS;
    }
    return data as HeroBanner[];
  } catch {
    return DEFAULT_HERO_BANNERS;
  }
}

export async function fetchApprovedReviews(limit = 12): Promise<Review[]> {
  noStore();
  const supabase = createPublicAnonClient();
  if (!supabase) return [];

  try {
    const { data, error } = await supabase
      .from('reviews')
      .select('*')
      .eq('is_approved', true)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error || !data) return [];
    return data as Review[];
  } catch {
    return [];
  }
}
