import { formatINR } from '@/lib/format';
import {
  DEFAULT_STORE_SETTINGS,
  isOnlinePaymentMethod,
  normalizeOrderStatus,
  ORDER_STATUS_LABELS,
} from '@/lib/pricing';
import { SITE_CONFIG } from '@/lib/siteConfig';
import type { OrderItemSnapshot, OrderRecord } from '@/types/store';

export interface OrderInvoiceInput {
  order_number: string;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
  city: string;
  state: string;
  pincode: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  prepaid_discount?: number;
  coupon_discount?: number;
  discount_amount?: number;
  coupon_code?: string | null;
  delivery_charge?: number | null;
  shipping_charge?: number | null;
  total_amount?: number;
  total?: number;
  payment_method: string;
  payment_status: string;
  order_status: string;
  courier_name?: string | null;
  tracking_number?: string | null;
  estimated_delivery_date?: string | null;
}

function formatISTInvoiceDate(iso: string): string {
  try {
    return (
      new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata',
      }).format(new Date(iso)) + ' IST'
    );
  } catch {
    return iso;
  }
}

export function cleanIndianMobile10(raw: string): string {
  return String(raw || '')
    .replace(/\D/g, '')
    .slice(-10);
}

/**
 * Formats an itemized customer invoice message ready for WhatsApp.
 */
export function formatCustomerWhatsAppInvoiceText(
  order: OrderInvoiceInput,
  siteUrlOverride?: string
): string {
  const siteUrl = (siteUrlOverride || SITE_CONFIG.siteUrl).replace(/\/+$/, '');
  const isOnline = isOnlinePaymentMethod(order.payment_method);
  const totalAmount = order.total_amount ?? order.total ?? 0;
  const deliveryFee = order.delivery_charge ?? order.shipping_charge ?? 0;
  const prepaidDiscount = order.prepaid_discount ?? 0;
  const couponDiscount = order.coupon_discount ?? 0;
  const totalDiscount =
    order.discount_amount ?? prepaidDiscount + couponDiscount;
  const cleanPhone = cleanIndianMobile10(order.customer_phone);
  const normStatus = normalizeOrderStatus(order.order_status);
  const items = Array.isArray(order.items) ? order.items : [];

  const itemLines = items.map((item, idx) => {
    const unitPrice =
      isOnline && typeof item.prepaid_price === 'number' && item.prepaid_price > 0
        ? item.prepaid_price
        : item.price;
    const lineTotal = item.price * item.quantity;
    return `${idx + 1}. ${item.name} × ${item.quantity} = ${formatINR(lineTotal)}${
      isOnline && unitPrice < item.price
        ? ` (Prepaid: ${formatINR(unitPrice * item.quantity)})`
        : ''
    }`;
  });

  const lines = [
    `*${SITE_CONFIG.name.toUpperCase()} — ORDER INVOICE*`,
    `Order ID: *${order.order_number}*`,
    `Date: ${formatISTInvoiceDate(order.created_at)}`,
    `Status: ${ORDER_STATUS_LABELS[normStatus]}`,
    `Customer: ${order.customer_name}${cleanPhone ? ` (${cleanPhone})` : ''}`,
    `Payment: ${
      isOnline
        ? order.payment_status === 'paid'
          ? `PAID ONLINE (${formatINR(totalAmount)})`
          : `Online Payment (${order.payment_status.toUpperCase()})`
        : `Cash on Delivery — Pay ${formatINR(totalAmount)} on delivery`
    }`,
    order.estimated_delivery_date
      ? `Expected Delivery: ${order.estimated_delivery_date}`
      : '',
    '',
    '*Items Ordered:*',
    ...itemLines,
    '',
    `Subtotal: ${formatINR(order.subtotal)}`,
    prepaidDiscount > 0
      ? `Prepaid Discount: -${formatINR(prepaidDiscount)}`
      : '',
    couponDiscount > 0
      ? `Coupon${order.coupon_code ? ` (${order.coupon_code})` : ''}: -${formatINR(couponDiscount)}`
      : prepaidDiscount === 0 && totalDiscount > 0
        ? `Discount: -${formatINR(totalDiscount)}`
        : '',
    `Shipping: ${
      deliveryFee === 0
        ? `FREE (Saved ${formatINR(DEFAULT_STORE_SETTINGS.shipping_charge)})`
        : formatINR(deliveryFee)
    }`,
    `*Grand Total: ${formatINR(totalAmount)}*`,
    '',
    '*Delivery Address:*',
    `${order.shipping_address}, ${order.city}, ${order.state} - ${order.pincode}`,
    order.tracking_number
      ? `\nTracking: ${order.courier_name ? `${order.courier_name} · ` : ''}${order.tracking_number}`
      : '',
    '',
    `Track / View Order: ${siteUrl}/track-order?order=${encodeURIComponent(order.order_number)}`,
    `Need help? WhatsApp/Call ${SITE_CONFIG.phoneDisplay}`,
  ];

  return lines.filter((line) => line !== '').join('\n');
}

export function buildCustomerWhatsAppInvoiceHref(
  order: OrderInvoiceInput,
  options?: { isMobile?: boolean; siteUrl?: string }
): string {
  const cleanPhone = cleanIndianMobile10(order.customer_phone);
  const text = encodeURIComponent(
    formatCustomerWhatsAppInvoiceText(order, options?.siteUrl)
  );
  const base = options?.isMobile
    ? 'whatsapp://send'
    : 'https://api.whatsapp.com/send';
  if (/^[6-9][0-9]{9}$/.test(cleanPhone)) {
    return `${base}?phone=91${cleanPhone}&text=${text}`;
  }
  return `${base}?text=${text}`;
}

/**
 * Formats a courier-ready TO/FROM shipping label block for one-click copy or thermal print.
 */
export function formatSellerShippingLabelText(
  order: Pick<
    OrderRecord,
    | 'order_number'
    | 'customer_name'
    | 'customer_phone'
    | 'shipping_address'
    | 'city'
    | 'state'
    | 'pincode'
    | 'payment_method'
    | 'payment_status'
    | 'total_amount'
    | 'items'
  >
): string {
  const cleanPhone = cleanIndianMobile10(order.customer_phone);
  const isOnline = isOnlinePaymentMethod(order.payment_method);
  const items = Array.isArray(order.items) ? order.items : [];
  const itemSummary = items
    .map((i) => `${i.name} (x${i.quantity})`)
    .join(', ');

  return [
    'TO:',
    order.customer_name.toUpperCase(),
    order.shipping_address,
    `${order.city} - ${order.pincode}`,
    order.state,
    `Mobile: ${cleanPhone}`,
    '',
    `ORDER: ${order.order_number}`,
    `PAYMENT: ${
      isOnline
        ? 'PREPAID (DO NOT COLLECT CASH)'
        : `COD - COLLECT ${formatINR(order.total_amount)}`
    }`,
    `ITEMS: ${itemSummary}`,
    '',
    `FROM: ${SITE_CONFIG.name}`,
    SITE_CONFIG.address,
    `Ph: ${SITE_CONFIG.phoneDisplay}`,
  ].join('\n');
}

function escapeInvoiceHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a self-contained HTML invoice file linked to the customer's ordered mobile number.
 */
export function buildStandaloneInvoiceHtml(order: OrderInvoiceInput): string {
  const isOnline = isOnlinePaymentMethod(order.payment_method);
  const totalAmount = order.total_amount ?? order.total ?? 0;
  const deliveryFee = order.delivery_charge ?? order.shipping_charge ?? 0;
  const prepaidDiscount = order.prepaid_discount ?? 0;
  const couponDiscount = order.coupon_discount ?? 0;
  const totalDiscount =
    order.discount_amount ?? prepaidDiscount + couponDiscount;
  const cleanPhone = cleanIndianMobile10(order.customer_phone);
  const items = Array.isArray(order.items) ? order.items : [];

  const rowsHtml = items
    .map(
      (item, idx) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e5d5cf;">${idx + 1}</td>
        <td style="padding:8px;border-bottom:1px solid #e5d5cf;"><strong>${escapeInvoiceHtml(item.name)}</strong></td>
        <td style="padding:8px;border-bottom:1px solid #e5d5cf;text-align:center;">${item.quantity}</td>
        <td style="padding:8px;border-bottom:1px solid #e5d5cf;text-align:right;">${escapeInvoiceHtml(formatINR(item.price))}</td>
        <td style="padding:8px;border-bottom:1px solid #e5d5cf;text-align:right;font-weight:700;">${escapeInvoiceHtml(formatINR(item.price * item.quantity))}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Invoice ${escapeInvoiceHtml(order.order_number)} - ${escapeInvoiceHtml(SITE_CONFIG.name)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #3a1f1f; background: #fdf3ee; margin: 0; padding: 24px; }
  .sheet { max-width: 720px; margin: 0 auto; background: #fff; border: 1px solid #e5d5cf; border-radius: 12px; padding: 24px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #8c4650; padding-bottom: 14px; margin-bottom: 16px; gap: 16px; flex-wrap: wrap; }
  h1 { margin: 0 0 4px; color: #8c4650; font-size: 20px; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 13px; }
  th { background: #fbe6dd; color: #4a2a2a; text-align: left; padding: 8px; border-bottom: 1px solid #e5d5cf; }
  .totals { max-width: 300px; margin-left: auto; font-size: 13px; }
  .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
  .grand { border-top: 2px solid #8c4650; font-size: 16px; font-weight: 800; color: #8c4650; padding-top: 8px !important; margin-top: 4px; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: none; } }
</style>
</head>
<body>
<div class="sheet">
  <div class="header">
    <div>
      <h1>${escapeInvoiceHtml(SITE_CONFIG.name)}</h1>
      <div style="font-size:12px;color:#6b4b4b;">${escapeInvoiceHtml(SITE_CONFIG.address)}</div>
      <div style="font-size:12px;color:#6b4b4b;">Phone / WhatsApp: ${escapeInvoiceHtml(SITE_CONFIG.phoneDisplay)} · Email: ${escapeInvoiceHtml(SITE_CONFIG.email)}</div>
    </div>
    <div style="text-align:right;font-size:12px;">
      <div style="font-size:15px;font-weight:800;">RETAIL INVOICE</div>
      <div><strong>Invoice No:</strong> ${escapeInvoiceHtml(order.order_number)}</div>
      <div><strong>Date:</strong> ${escapeInvoiceHtml(formatISTInvoiceDate(order.created_at))}</div>
      <div><strong>Payment:</strong> ${isOnline ? 'Paid Online' : 'Cash on Delivery'}</div>
    </div>
  </div>
  <div style="background:#fdf3ee;border:1px solid #e5d5cf;border-radius:8px;padding:12px;font-size:13px;margin-bottom:14px;">
    <strong>Billed &amp; Shipped To:</strong><br/>
    <strong>${escapeInvoiceHtml(order.customer_name)}</strong> · Mobile: <strong>+91 ${escapeInvoiceHtml(cleanPhone)}</strong><br/>
    ${escapeInvoiceHtml(order.shipping_address)}, ${escapeInvoiceHtml(order.city)}, ${escapeInvoiceHtml(order.state)} - <strong>${escapeInvoiceHtml(order.pincode)}</strong>
    ${order.estimated_delivery_date ? `<br/><span style="color:#047857;font-weight:700;">Expected Delivery: ${escapeInvoiceHtml(order.estimated_delivery_date)}</span>` : ''}
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Product</th>
        <th style="text-align:center;">Qty</th>
        <th style="text-align:right;">Price</th>
        <th style="text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="totals">
    <div><span>Subtotal</span><span>${escapeInvoiceHtml(formatINR(order.subtotal))}</span></div>
    ${totalDiscount > 0 ? `<div style="color:#047857;"><span>Discount / Savings</span><span>-${escapeInvoiceHtml(formatINR(totalDiscount))}</span></div>` : ''}
    <div><span>Shipping</span><span>${deliveryFee === 0 ? 'FREE' : escapeInvoiceHtml(formatINR(deliveryFee))}</span></div>
    <div class="grand"><span>Grand Total</span><span>${escapeInvoiceHtml(formatINR(totalAmount))}</span></div>
  </div>
  <p style="margin-top:20px;font-size:11px;color:#6b4b4b;text-align:center;">Thank you for shopping with ${escapeInvoiceHtml(SITE_CONFIG.name)}!</p>
</div>
</body>
</html>`;
}
