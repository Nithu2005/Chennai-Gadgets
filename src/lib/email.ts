import { formatINR } from '@/lib/format';
import { SITE_CONFIG } from '@/lib/siteConfig';
import type { OrderItemSnapshot, PaymentMethod } from '@/types/store';

interface SendOrderEmailsParams {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress: string;
  city: string;
  state: string;
  pincode: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  discountAmount: number;
  deliveryCharge: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: string;
  estimatedDeliveryDate?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendViaResend(payload: {
  to: string[];
  subject: string;
  html: string;
  replyTo?: string;
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    `${SITE_CONFIG.name} <orders@chennaigadgets.in>`;

  if (!apiKey || apiKey.includes('your_resend_api_key')) {
    console.info(
      `[Email skipped: RESEND_API_KEY not configured] To: ${payload.to.join(', ')} | Subject: ${payload.subject}`
    );
    return { sent: false, reason: 'unconfigured' as const };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        reply_to: payload.replyTo || SITE_CONFIG.email,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error('[Resend API error]', res.status, errText);
      return { sent: false, reason: 'provider_error' as const };
    }
    return { sent: true as const };
  } catch (err) {
    console.error('[Email delivery error]', err);
    return { sent: false, reason: 'network_error' as const };
  }
}

function buildItemsTableHtml(items: OrderItemSnapshot[]): string {
  return items
    .map(
      (item) =>
        `<tr>
          <td style="padding:8px 0;border-bottom:1px solid #f0d5cb;">${escapeHtml(item.name)} × ${item.quantity}</td>
          <td style="padding:8px 0;border-bottom:1px solid #f0d5cb;text-align:right;font-weight:700;">${escapeHtml(formatINR(item.price * item.quantity))}</td>
        </tr>`
    )
    .join('');
}

/**
 * Send confirmation email to customer (when email provided) and instant order alert to owner.
 * Never throws so order confirmation never fails because of email delivery.
 */
export async function sendOrderConfirmationEmails(params: SendOrderEmailsParams) {
  const isOnline = params.paymentMethod === 'online';
  const paymentSummary = isOnline
    ? `Paid Online: ${formatINR(params.totalAmount)}${
        params.discountAmount > 0 ? ` (You saved ${formatINR(params.discountAmount)})` : ''
      }`
    : `Cash on Delivery — Pay ${formatINR(params.totalAmount)} on delivery`;

  const siteUrl = SITE_CONFIG.siteUrl;
  const rowsHtml = buildItemsTableHtml(params.items);

  const ownerHtml = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#4a2a2a;background:#fff;border:1px solid #f0d5cb;border-radius:12px;padding:20px;">
      <h2 style="margin:0 0 8px;color:#8c4650;">New Order Received: ${escapeHtml(params.orderNumber)}</h2>
      <p style="margin:0 0 14px;font-size:14px;"><strong>${escapeHtml(paymentSummary)}</strong></p>
      <p style="margin:0 0 12px;font-size:13px;">
        <strong>Customer:</strong> ${escapeHtml(params.customerName)}<br/>
        <strong>Phone:</strong> <a href="tel:+91${escapeHtml(params.customerPhone)}">${escapeHtml(params.customerPhone)}</a><br/>
        <strong>Address:</strong> ${escapeHtml(params.shippingAddress)}, ${escapeHtml(params.city)}, ${escapeHtml(params.state)} - ${escapeHtml(params.pincode)}
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin:12px 0;">
        ${rowsHtml}
        <tr><td style="padding:8px 0;">Delivery Charge</td><td style="padding:8px 0;text-align:right;">${params.deliveryCharge === 0 ? 'FREE' : escapeHtml(formatINR(params.deliveryCharge))}</td></tr>
        ${params.discountAmount > 0 ? `<tr><td style="padding:8px 0;color:#047857;">Discount / Savings</td><td style="padding:8px 0;text-align:right;color:#047857;">-${escapeHtml(formatINR(params.discountAmount))}</td></tr>` : ''}
        <tr><td style="padding:10px 0;font-weight:800;font-size:15px;">Order Total</td><td style="padding:10px 0;text-align:right;font-weight:800;font-size:15px;color:#a24f5a;">${escapeHtml(formatINR(params.totalAmount))}</td></tr>
      </table>
      <p style="font-size:12px;color:#666;">Manage orders in <a href="${siteUrl}/admin">${siteUrl}/admin</a></p>
    </div>
  `;

  const jobs: Promise<unknown>[] = [
    sendViaResend({
      to: [SITE_CONFIG.email],
      subject: `[New Order ${params.orderNumber}] ${formatINR(params.totalAmount)} (${isOnline ? 'Paid Online' : 'COD'}) — ${params.customerName}`,
      html: ownerHtml,
      replyTo: params.customerEmail || SITE_CONFIG.email,
    }),
  ];

  if (params.customerEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.customerEmail)) {
    const customerHtml = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#4a2a2a;background:#fdf3ee;border:1px solid #f0d5cb;border-radius:12px;padding:20px;">
        <h2 style="margin:0 0 8px;color:#8c4650;">Thank you for ordering from ${SITE_CONFIG.name}!</h2>
        <p style="margin:0 0 12px;font-size:14px;">Hi ${escapeHtml(params.customerName)}, your order <strong>${escapeHtml(params.orderNumber)}</strong> is confirmed.</p>
        <div style="background:#fff;border-radius:10px;padding:14px;border:1px solid #f0d5cb;">
          <p style="margin:0 0 10px;font-size:13px;font-weight:700;color:#047857;">${escapeHtml(paymentSummary)}</p>
          ${params.estimatedDeliveryDate ? `<p style="margin:0 0 10px;font-size:12px;">Estimated Delivery: <strong>${escapeHtml(params.estimatedDeliveryDate)}</strong></p>` : ''}
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            ${rowsHtml}
            <tr><td style="padding:10px 0;font-weight:800;">Total</td><td style="padding:10px 0;text-align:right;font-weight:800;color:#a24f5a;">${escapeHtml(formatINR(params.totalAmount))}</td></tr>
          </table>
          <p style="margin:12px 0 0;font-size:12px;color:#6b4b4b;">
            <strong>Delivery Address:</strong><br/>
            ${escapeHtml(params.shippingAddress)}, ${escapeHtml(params.city)}, ${escapeHtml(params.state)} - ${escapeHtml(params.pincode)}
          </p>
        </div>
        <p style="font-size:12px;margin:14px 0 0;">Track anytime at <a href="${siteUrl}/track-order">${siteUrl}/track-order</a> or WhatsApp us on ${SITE_CONFIG.phoneDisplay}.</p>
      </div>
    `;

    jobs.push(
      sendViaResend({
        to: [params.customerEmail],
        subject: `Order Confirmed: ${params.orderNumber} — ${SITE_CONFIG.name}`,
        html: customerHtml,
      })
    );
  }

  await Promise.allSettled(jobs);
}
