import { WHATSAPP_API_URL, WHATSAPP_APP_URL } from '@/lib/constants';
import { formatINR } from '@/lib/format';
import { SITE_CONFIG } from '@/lib/siteConfig';
import type { Product } from '@/types/product';

/**
 * Detect mobile browsers (Android or iOS) from User-Agent.
 */
export function isMobileUserAgent(userAgent?: string): boolean {
  const ua =
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  return /Android|iPhone|iPad|iPod/i.test(ua);
}

/**
 * Shared WhatsApp URL builder used across the entire storefront:
 * - Mobile (Android/iOS): `whatsapp://send?phone=917305142434&text=...`
 * - Desktop: `https://api.whatsapp.com/send?phone=917305142434&text=...`
 * Never uses wa.me links.
 */
export function buildWhatsAppUrl(
  message?: string,
  forceMobile?: boolean
): string {
  const mobile =
    typeof forceMobile === 'boolean' ? forceMobile : isMobileUserAgent();
  const base = mobile ? WHATSAPP_APP_URL : WHATSAPP_API_URL;
  if (!message) {
    return base;
  }
  return `${base}&text=${encodeURIComponent(message)}`;
}

/**
 * Explicit web fallback URL (`https://api.whatsapp.com/send...`) for devices
 * without the WhatsApp app installed.
 */
export function buildWhatsAppWebUrl(message?: string): string {
  return buildWhatsAppUrl(message, false);
}

/**
 * Build the short canonical product page URL.
 */
export function buildProductShareUrl(productId: string, origin?: string): string {
  const base =
    origin?.trim().replace(/\/$/, '') ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, '') ||
    SITE_CONFIG.siteUrl;
  return `${base}/product/${productId}`;
}

/**
 * Pre-filled WhatsApp enquiry message for product questions (no order flow).
 * Format: "Hi Chennai Gadgets, I am interested in this product: <name> - ₹<COD price> <url>"
 */
export function buildProductEnquiryWhatsAppMessage(
  product: Pick<Product, 'id' | 'name' | 'price'>,
  productLink?: string
): string {
  const link = productLink || buildProductShareUrl(product.id);
  return `Hi Chennai Gadgets, I am interested in this product: ${product.name} - ${formatINR(product.price)} ${link}`;
}

export const GENERAL_WHATSAPP_MESSAGE =
  'Hi Chennai Gadgets, I have an enquiry about a product.';
