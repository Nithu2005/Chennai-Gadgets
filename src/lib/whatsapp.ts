import { WHATSAPP_API_URL, WHATSAPP_APP_URL } from '@/lib/constants';
import { formatINR } from '@/lib/format';
import type { CartItem, Product } from '@/types/product';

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
    origin?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, '') ||
    '';
  return base ? `${base}/product/${productId}` : `/product/${productId}`;
}

/**
 * Short, plain pre-filled WhatsApp message for "Buy Now" (no emojis/bloat).
 */
export function buildSingleProductWhatsAppMessage(
  product: Pick<Product, 'id' | 'name' | 'price'>,
  quantity = 1,
  productLink?: string
): string {
  const safeQty = Math.max(1, Math.floor(quantity));
  const link = productLink || buildProductShareUrl(product.id);

  return [
    'Hi Chennai Gadgets, I want to buy:',
    `${product.name} - ${formatINR(product.price)} x ${safeQty}`,
    `Link: ${link}`,
    'Name & address:',
  ].join('\n');
}

/**
 * Short, plain pre-filled WhatsApp message for ordering all items in the cart.
 */
export function buildCartWhatsAppMessage(items: CartItem[]): string {
  const lines = items.map((item, idx) => {
    const lineTotal = item.product.price * item.quantity;
    return `${idx + 1}. ${item.product.name} - ${formatINR(lineTotal)} x ${item.quantity}`;
  });

  const grandTotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );

  return [
    'Hi Chennai Gadgets, my order:',
    ...lines,
    `Total: ${formatINR(grandTotal)}`,
    'Name & address:',
  ].join('\n');
}

export const GENERAL_WHATSAPP_MESSAGE = 'Hi Chennai Gadgets, I have a question.';
