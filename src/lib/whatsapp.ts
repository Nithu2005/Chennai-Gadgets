import { WHATSAPP_BASE_URL } from '@/lib/constants';
import { formatINR } from '@/lib/format';
import type { CartItem, Product } from '@/types/product';

/**
 * Build a WhatsApp chat URL with an optional pre-filled message.
 */
export function buildWhatsAppUrl(message?: string): string {
  if (!message) {
    return WHATSAPP_BASE_URL;
  }
  return `${WHATSAPP_BASE_URL}?text=${encodeURIComponent(message)}`;
}

/**
 * Build the canonical product page URL when site origin is known.
 */
export function buildProductShareUrl(productId: string, origin?: string): string {
  const base =
    origin?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, '') ||
    '';
  return base ? `${base}/product/${productId}` : `/product/${productId}`;
}

/**
 * Build a pre-filled WhatsApp message for buying a product directly ("Buy Now").
 * Includes product name, price, quantity, product link, and "Name & delivery address:".
 */
export function buildSingleProductWhatsAppMessage(
  product: Pick<Product, 'id' | 'name' | 'price'>,
  quantity = 1,
  productLink?: string
): string {
  const safeQty = Math.max(1, Math.floor(quantity));
  const link = productLink || buildProductShareUrl(product.id);
  const total = product.price * safeQty;

  const lines = [
    'Hello Chennai Gadgets, I would like to buy:',
    '',
    `Product: ${product.name}`,
    `Price: ${formatINR(product.price)}`,
    `Quantity: ${safeQty}`,
  ];

  if (safeQty > 1) {
    lines.push(`Total: ${formatINR(total)}`);
  }

  lines.push(`Product Link: ${link}`, '', 'Name & delivery address:');
  return lines.join('\n');
}

/**
 * Build a pre-filled WhatsApp message for ordering all items in the cart.
 * Lists each product, quantity, price and the grand total, ending with
 * "Name & delivery address:".
 */
export function buildCartWhatsAppMessage(items: CartItem[]): string {
  const lines = items.map((item, idx) => {
    const lineTotal = item.product.price * item.quantity;
    return `${idx + 1}. ${item.product.name} x ${item.quantity} - ${formatINR(lineTotal)} (${formatINR(item.product.price)} each)`;
  });

  const grandTotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );

  return [
    'Hello Chennai Gadgets, I would like to place an order:',
    '',
    ...lines,
    '',
    `Grand Total: ${formatINR(grandTotal)}`,
    '',
    'Name & delivery address:',
  ].join('\n');
}

export function buildGeneralSupportWhatsAppUrl(): string {
  return buildWhatsAppUrl('Hello Chennai Gadgets! I have a question about your products.');
}
