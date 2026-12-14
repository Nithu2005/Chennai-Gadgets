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
 * Build a pre-filled WhatsApp message for ordering a single product directly.
 */
export function buildSingleProductWhatsAppMessage(product: Pick<Product, 'name' | 'price'>): string {
  return [
    'Hello Chennai Gadgets, I would like to buy:',
    '',
    `Product: ${product.name}`,
    `Price: ${formatINR(product.price)}`,
    '',
    'Name & delivery address:',
  ].join('\n');
}

/**
 * Build a pre-filled WhatsApp message for ordering all items in the cart.
 * Lists each product, quantity, line price and grand total, ending with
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
