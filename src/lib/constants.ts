import { SITE_CONFIG } from '@/lib/siteConfig';

export const STORE_NAME = SITE_CONFIG.name;
export const STORE_TAGLINE = SITE_CONFIG.tagline;
export const WHATSAPP_DISPLAY_NUMBER = SITE_CONFIG.phoneDisplay;
export const WHATSAPP_E164_NUMBER = SITE_CONFIG.phoneE164;
export const WHATSAPP_APP_URL = `whatsapp://send?phone=${WHATSAPP_E164_NUMBER}`;
export const WHATSAPP_API_URL = `https://api.whatsapp.com/send?phone=${WHATSAPP_E164_NUMBER}`;
export const CART_STORAGE_KEY = 'chennai_gadgets_cart_v1';
export const PRODUCT_IMAGE_BUCKET = 'product-images';
export const MAX_PRODUCT_IMAGES = 5;
