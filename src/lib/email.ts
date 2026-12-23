import nodemailer from 'nodemailer';
import { formatINR } from '@/lib/format';
import {
  DEFAULT_STORE_SETTINGS,
  isOnlinePaymentMethod,
  normalizeOrderStatus,
  ORDER_STATUS_LABELS,
} from '@/lib/pricing';
import { SITE_CONFIG } from '@/lib/siteConfig';
import type { OrderItemSnapshot, PaymentMethod } from '@/types/store';

export function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatISTDateTime(isoString?: string | null): string {
  const dt = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(dt.getTime())) return 'Just now';
  return (
    new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    }).format(dt) + ' IST'
  );
}

export function buildResendFromAddress(): string {
  return (
    process.env.RESEND_FROM_EMAIL?.trim() ||
    `${SITE_CONFIG.name} <onboarding@resend.dev>`
  );
}

export function isEmailDeliveryConfigured(): boolean {
  const smtpUser = process.env.SMTP_USER?.trim() || '';
  const smtpPass = process.env.SMTP_PASS?.trim() || '';
  if (smtpUser && smtpPass) return true;

  const apiKey = process.env.RESEND_API_KEY?.trim() || '';
  return Boolean(apiKey) && !apiKey.includes('your_resend_api_key');
}

export async function sendEmailViaResend(payload: {
  to: string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}): Promise<{ sent: true; id?: string } | { sent: false; reason: string }> {
  const recipients = Array.from(
    new Set(
      payload.to
        .map((e) => e.trim())
        .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    )
  );

  if (recipients.length === 0) {
    return { sent: false, reason: 'no_valid_recipients' };
  }

  const smtpUser = process.env.SMTP_USER?.trim() || '';
  const smtpPass = process.env.SMTP_PASS?.trim() || '';
  if (smtpUser && smtpPass) {
    const port = Number(process.env.SMTP_PORT || 465);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST?.trim() || 'smtp.gmail.com',
      port,
      secure: port === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM_EMAIL?.trim() || `${SITE_CONFIG.name} <${smtpUser}>`,
      to: recipients.join(', '),
      replyTo: payload.replyTo || SITE_CONFIG.email,
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
    });
    return { sent: true, id: info.messageId };
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || apiKey.includes('your_resend_api_key')) {
    console.info(
      `[Email skipped: SMTP_USER/SMTP_PASS or RESEND_API_KEY not configured] To: ${recipients.join(', ')} | Subject: ${payload.subject}`
    );
    return {
      sent: false,
      reason: 'SMTP_USER/SMTP_PASS or RESEND_API_KEY not configured',
    };
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: buildResendFromAddress(),
      to: recipients,
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
      reply_to: payload.replyTo || SITE_CONFIG.email,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Resend HTTP ${res.status}: ${errText}`);
  }

  const json = (await res.json()) as { id?: string };
  return { sent: true, id: json.id };
}

function buildItemsTableHtml(items: OrderItemSnapshot[]): string {
  return items
    .map(
      (item) =>
        `<tr>
          <td style="padding:10px 0;border-bottom:1px solid #f0d5cb;color:#4a2a2a;">
            <strong>${escapeHtml(item.name)}</strong><br/>
            <span style="font-size:12px;color:#6b4b4b;">Qty: ${item.quantity} × ${escapeHtml(formatINR(item.price))}</span>
          </td>
          <td style="padding:10px 0;border-bottom:1px solid #f0d5cb;text-align:right;font-weight:700;color:#4a2a2a;">${escapeHtml(formatINR(item.price * item.quantity))}</td>
        </tr>`
    )
    .join('');
}

function buildItemsPlainText(items: OrderItemSnapshot[]): string {
  return items
    .map(
      (item) =>
        `- ${item.name} × ${item.quantity} @ ${formatINR(item.price)} = ${formatINR(item.price * item.quantity)}`
    )
    .join('\n');
}

export interface OwnerOrderEmailInput {
  orderId: string;
  orderNumber: string;
  createdAt: string;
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
  configuredShippingCharge?: number;
  freeShippingLimit?: number;
  totalAmount: number;
  paymentMethod: PaymentMethod | string;
  paymentStatus: string;
  recipients: string[];
}

export async function sendOwnerNewOrderEmail(params: OwnerOrderEmailInput) {
  const isOnline = isOnlinePaymentMethod(params.paymentMethod);
  const siteUrl = SITE_CONFIG.siteUrl;
  const adminOrderUrl = `${siteUrl}/admin/orders/${encodeURIComponent(params.orderId)}`;
  const istTime = formatISTDateTime(params.createdAt);
  const cleanPhone = params.customerPhone.replace(/\D/g, '').slice(-10);

  const subject = isOnline
    ? `New order ${params.orderNumber} - ${formatINR(params.totalAmount)} (Paid online)`
    : `New order ${params.orderNumber} - ${formatINR(params.totalAmount)} (Cash on Delivery)`;

  const highlightBanner = isOnline
    ? `<div style="background:#dcfce7;border:1px solid #86efac;color:#166534;padding:12px 14px;border-radius:10px;font-weight:800;font-size:15px;margin:14px 0;">
        PAID ONLINE · ${escapeHtml(formatINR(params.totalAmount))}
      </div>`
    : `<div style="background:#fef3c7;border:1px solid #fcd34d;color:#92400e;padding:12px 14px;border-radius:10px;font-weight:800;font-size:15px;margin:14px 0;">
        COLLECT ${escapeHtml(formatINR(params.totalAmount))} ON DELIVERY (COD)
      </div>`;

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#4a2a2a;background:#ffffff;border:1px solid #f0d5cb;border-radius:14px;padding:22px;">
      <p style="margin:0 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:0.6px;color:#8c4650;font-weight:700;">${escapeHtml(SITE_CONFIG.name)} Seller Alert</p>
      <h2 style="margin:0 0 6px;color:#4a2a2a;font-size:22px;">Order ${escapeHtml(params.orderNumber)}</h2>
      <p style="margin:0;font-size:13px;color:#6b4b4b;">Placed on ${escapeHtml(istTime)} · Status: <strong>${escapeHtml(params.paymentStatus.toUpperCase())}</strong></p>

      ${highlightBanner}

      <div style="background:#fdf3ee;border:1px solid #f0d5cb;border-radius:10px;padding:14px;margin:14px 0;font-size:13px;line-height:1.5;">
        <p style="margin:0 0 6px;font-weight:800;color:#8c4650;">Customer &amp; Delivery Address</p>
        <p style="margin:0;"><strong>${escapeHtml(params.customerName)}</strong></p>
        <p style="margin:2px 0;">Mobile: <a href="tel:+91${escapeHtml(cleanPhone)}" style="color:#a24f5a;font-weight:700;text-decoration:none;">+91 ${escapeHtml(cleanPhone)}</a></p>
        ${params.customerEmail ? `<p style="margin:2px 0;">Email: ${escapeHtml(params.customerEmail)}</p>` : ''}
        <p style="margin:6px 0 0;">${escapeHtml(params.shippingAddress)}<br/>${escapeHtml(params.city)}, ${escapeHtml(params.state)} - <strong>${escapeHtml(params.pincode)}</strong></p>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:13px;margin:14px 0;">
        ${buildItemsTableHtml(params.items)}
        <tr>
          <td style="padding:8px 0;color:#6b4b4b;">Subtotal</td>
          <td style="padding:8px 0;text-align:right;">${escapeHtml(formatINR(params.subtotal))}</td>
        </tr>
        ${
          params.discountAmount > 0
            ? `<tr><td style="padding:8px 0;color:#047857;">Discount / Savings</td><td style="padding:8px 0;text-align:right;color:#047857;">-${escapeHtml(formatINR(params.discountAmount))}</td></tr>`
            : ''
        }
        <tr>
          <td style="padding:8px 0;color:#6b4b4b;">Delivery Charge</td>
          <td style="padding:8px 0;text-align:right;">${
            params.deliveryCharge === 0
              ? `<span style="background:#dcfce7;color:#166534;padding:2px 8px;border-radius:999px;font-weight:800;font-size:11px;">FREE SHIPPING</span> <span style="color:#047857;font-weight:700;">(You saved ${escapeHtml(formatINR(params.configuredShippingCharge ?? DEFAULT_STORE_SETTINGS.shipping_charge))})</span>`
              : `${escapeHtml(formatINR(params.deliveryCharge))} <span style="font-size:11px;color:#6b4b4b;">(Free on orders ₹${params.freeShippingLimit ?? DEFAULT_STORE_SETTINGS.free_shipping_limit} and above)</span>`
          }</td>
        </tr>
        <tr>
          <td style="padding:12px 0 4px;font-weight:800;font-size:16px;border-top:2px solid #f0d5cb;">Total</td>
          <td style="padding:12px 0 4px;text-align:right;font-weight:800;font-size:16px;color:#a24f5a;border-top:2px solid #f0d5cb;">${escapeHtml(formatINR(params.totalAmount))}</td>
        </tr>
      </table>

      <div style="text-align:center;margin:20px 0 8px;">
        <a href="${adminOrderUrl}" style="display:inline-block;background:#8c4650;color:#ffffff;font-weight:700;font-size:14px;padding:14px 26px;border-radius:10px;text-decoration:none;">
          Open order in admin
        </a>
      </div>
    </div>
  `;

  const text = [
    `${SITE_CONFIG.name} — New Order ${params.orderNumber}`,
    `Date: ${istTime}`,
    isOnline
      ? `Payment: PAID ONLINE (${formatINR(params.totalAmount)})`
      : `Payment: COLLECT ${formatINR(params.totalAmount)} ON DELIVERY (COD)`,
    '',
    'Items:',
    buildItemsPlainText(params.items),
    '',
    `Subtotal: ${formatINR(params.subtotal)}`,
    params.discountAmount > 0 ? `Discount: -${formatINR(params.discountAmount)}` : '',
    `Delivery: ${params.deliveryCharge === 0 ? 'FREE' : formatINR(params.deliveryCharge)}`,
    `Total: ${formatINR(params.totalAmount)}`,
    '',
    `Customer: ${params.customerName}`,
    `Mobile: +91 ${cleanPhone}`,
    params.customerEmail ? `Email: ${params.customerEmail}` : '',
    `Address: ${params.shippingAddress}, ${params.city}, ${params.state} - ${params.pincode}`,
    '',
    `Open order in admin: ${adminOrderUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  return sendEmailViaResend({
    to: params.recipients,
    subject,
    html,
    text,
    replyTo: params.customerEmail || SITE_CONFIG.email,
  });
}

export async function sendCustomerOrderConfirmationEmail(params: {
  orderNumber: string;
  createdAt?: string;
  customerName: string;
  customerEmail?: string;
  shippingAddress: string;
  city: string;
  state: string;
  pincode: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  discountAmount: number;
  deliveryCharge: number;
  configuredShippingCharge?: number;
  freeShippingLimit?: number;
  totalAmount: number;
  paymentMethod: PaymentMethod | string;
  paymentStatus: string;
  estimatedDeliveryDate?: string;
  earnedCoupon?: {
    code: string;
    discountType: 'flat' | 'percent';
    discountValue: number;
    minOrder: number;
    expiresAt?: string | null;
    status?: string;
  } | null;
}) {
  if (!params.customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.customerEmail)) {
    return { sent: false, reason: 'no_customer_email' };
  }

  const isOnline = isOnlinePaymentMethod(params.paymentMethod);
  const siteUrl = SITE_CONFIG.siteUrl;
  const trackUrl = `${siteUrl}/track-order?order=${encodeURIComponent(params.orderNumber)}`;
  const istTime = formatISTDateTime(params.createdAt);
  const paymentSummary = isOnline
    ? `Paid Online: ${formatINR(params.totalAmount)}${
        params.discountAmount > 0 ? ` (You saved ${formatINR(params.discountAmount)})` : ''
      }`
    : `Cash on Delivery — Pay ${formatINR(params.totalAmount)} on delivery`;

  const earnedCouponValText = params.earnedCoupon
    ? params.earnedCoupon.discountType === 'percent'
      ? `${params.earnedCoupon.discountValue}% OFF`
      : `${formatINR(params.earnedCoupon.discountValue)} OFF`
    : '';
  const earnedExpiryText = params.earnedCoupon?.expiresAt
    ? new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      }).format(new Date(params.earnedCoupon.expiresAt))
    : '';

  const earnedCouponHtml = params.earnedCoupon
    ? `<div style="margin:16px 0 0;background:#ecfdf5;border:1px dashed #059669;border-radius:12px;padding:14px;text-align:center;">
        <p style="margin:0 0 4px;font-size:12px;font-weight:800;color:#065f46;text-transform:uppercase;">Reward Unlocked for Your Next Order</p>
        <p style="margin:4px 0;font-size:20px;font-family:monospace;font-weight:800;color:#047857;letter-spacing:1px;">${escapeHtml(params.earnedCoupon.code)}</p>
        <p style="margin:4px 0 0;font-size:12px;color:#065f46;">Get <strong>${escapeHtml(earnedCouponValText)}</strong> (min order ${escapeHtml(formatINR(params.earnedCoupon.minOrder))}${earnedExpiryText ? `, valid till ${escapeHtml(earnedExpiryText)}` : ''}). Linked to your mobile number.</p>
      </div>`
    : '';

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#4a2a2a;background:#fdf3ee;border:1px solid #f0d5cb;border-radius:14px;padding:22px;">
      <h2 style="margin:0 0 8px;color:#8c4650;">Thank you for ordering from ${escapeHtml(SITE_CONFIG.name)}!</h2>
      <p style="margin:0 0 12px;font-size:14px;">Hi ${escapeHtml(params.customerName)}, your order <strong>${escapeHtml(params.orderNumber)}</strong> (${escapeHtml(istTime)}) is confirmed.</p>
      <div style="background:#ffffff;border-radius:12px;padding:16px;border:1px solid #f0d5cb;">
        <p style="margin:0 0 8px;font-size:14px;font-weight:700;color:#047857;">${escapeHtml(paymentSummary)}</p>
        ${params.estimatedDeliveryDate ? `<p style="margin:0 0 12px;font-size:12px;">Estimated Delivery: <strong>${escapeHtml(params.estimatedDeliveryDate)}</strong></p>` : ''}
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          ${buildItemsTableHtml(params.items)}
          ${
            params.discountAmount > 0
              ? `<tr><td style="padding:6px 0;color:#047857;">Discounts / Coupon</td><td style="padding:6px 0;text-align:right;color:#047857;">-${escapeHtml(formatINR(params.discountAmount))}</td></tr>`
              : ''
          }
          <tr><td style="padding:8px 0;">Shipping</td><td style="padding:8px 0;text-align:right;">${
            params.deliveryCharge === 0
              ? `<span style="background:#dcfce7;color:#166534;padding:2px 8px;border-radius:999px;font-weight:800;font-size:11px;">FREE SHIPPING</span> <strong style="color:#047857;">FREE</strong> <span style="font-size:11px;color:#047857;">(You saved ${escapeHtml(formatINR(params.configuredShippingCharge ?? DEFAULT_STORE_SETTINGS.shipping_charge))})</span>`
              : `${escapeHtml(formatINR(params.deliveryCharge))} <span style="font-size:11px;color:#6b4b4b;">(Free on orders ₹${params.freeShippingLimit ?? DEFAULT_STORE_SETTINGS.free_shipping_limit} and above)</span>`
          }</td></tr>
          <tr><td style="padding:10px 0;font-weight:800;font-size:15px;">Total</td><td style="padding:10px 0;text-align:right;font-weight:800;font-size:15px;color:#a24f5a;">${escapeHtml(formatINR(params.totalAmount))}</td></tr>
        </table>
        <p style="margin:12px 0 0;font-size:12px;color:#6b4b4b;">
          <strong>Delivery Address:</strong><br/>
          ${escapeHtml(params.shippingAddress)}, ${escapeHtml(params.city)}, ${escapeHtml(params.state)} - ${escapeHtml(params.pincode)}
        </p>
      </div>
      ${earnedCouponHtml}
      <div style="text-align:center;margin:18px 0 8px;">
        <a href="${trackUrl}" style="display:inline-block;background:#8c4650;color:#ffffff;font-weight:700;font-size:13px;padding:11px 22px;border-radius:10px;text-decoration:none;">
          Track Your Order
        </a>
      </div>
      <p style="font-size:12px;margin:12px 0 0;color:#6b4b4b;">Questions? WhatsApp or call us on ${escapeHtml(SITE_CONFIG.phoneDisplay)}.</p>
    </div>
  `;

  const text = [
    `Hi ${params.customerName}, thank you for ordering from ${SITE_CONFIG.name}!`,
    `Order Number: ${params.orderNumber}`,
    `Date: ${istTime}`,
    paymentSummary,
    params.estimatedDeliveryDate ? `Estimated Delivery: ${params.estimatedDeliveryDate}` : '',
    '',
    'Items:',
    buildItemsPlainText(params.items),
    params.discountAmount > 0 ? `Discounts / Coupon: -${formatINR(params.discountAmount)}` : '',
    `Shipping: ${
      params.deliveryCharge === 0
        ? `FREE (FREE SHIPPING — You saved ${formatINR(params.configuredShippingCharge ?? DEFAULT_STORE_SETTINGS.shipping_charge)})`
        : `${formatINR(params.deliveryCharge)} (Free on orders ₹${params.freeShippingLimit ?? DEFAULT_STORE_SETTINGS.free_shipping_limit} and above)`
    }`,
    `Total: ${formatINR(params.totalAmount)}`,
    params.earnedCoupon
      ? `\nYou earned coupon ${params.earnedCoupon.code} for ${earnedCouponValText} on your next order (min ${formatINR(params.earnedCoupon.minOrder)}${earnedExpiryText ? `, valid till ${earnedExpiryText}` : ''}).`
      : '',
    '',
    `Track your order: ${trackUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    return await sendEmailViaResend({
      to: [params.customerEmail],
      subject: `Order Confirmed: ${params.orderNumber} — ${SITE_CONFIG.name}`,
      html,
      text,
    });
  } catch (err) {
    console.error('[Customer confirmation email error]', err);
    return { sent: false, reason: err instanceof Error ? err.message : 'error' };
  }
}

export async function sendCustomerStatusUpdateEmail(params: {
  orderNumber: string;
  customerName: string;
  customerEmail?: string;
  orderStatus: string;
  courierName?: string | null;
  trackingNumber?: string | null;
}) {
  if (!params.customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.customerEmail)) {
    return { sent: false, reason: 'no_customer_email' };
  }

  const normalized = normalizeOrderStatus(params.orderStatus);
  const label = ORDER_STATUS_LABELS[normalized] || params.orderStatus;
  const trackUrl = `${SITE_CONFIG.siteUrl}/track-order?order=${encodeURIComponent(params.orderNumber)}`;
  const courier = (params.courierName ?? '').trim();
  const tracking = (params.trackingNumber ?? '').trim();

  const trackingBlockHtml =
    courier || tracking
      ? `<div style="margin:0 0 14px;font-size:13px;background:#ffffff;padding:12px;border-radius:8px;border:1px solid #f0d5cb;line-height:1.5;">
          ${courier ? `<p style="margin:0 0 4px;">Courier: <strong>${escapeHtml(courier)}</strong></p>` : ''}
          ${tracking ? `<p style="margin:0;">Tracking Number: <strong>${escapeHtml(tracking)}</strong></p>` : ''}
        </div>`
      : '';

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#4a2a2a;background:#fdf3ee;border:1px solid #f0d5cb;border-radius:14px;padding:22px;">
      <h2 style="margin:0 0 8px;color:#8c4650;">Order Update: ${escapeHtml(params.orderNumber)}</h2>
      <p style="margin:0 0 12px;font-size:14px;">Hi ${escapeHtml(params.customerName)}, your order status is now <strong>${escapeHtml(label)}</strong>.</p>
      ${trackingBlockHtml}
      <a href="${trackUrl}" style="display:inline-block;background:#8c4650;color:#ffffff;font-weight:700;font-size:13px;padding:11px 22px;border-radius:10px;text-decoration:none;">
        View Live Order Status
      </a>
    </div>
  `;

  const text = [
    `Hi ${params.customerName}, your Chennai Gadgets order ${params.orderNumber} is now: ${label}.`,
    courier ? `Courier: ${courier}` : '',
    tracking ? `Tracking Number: ${tracking}` : '',
    `Track here: ${trackUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    return await sendEmailViaResend({
      to: [params.customerEmail],
      subject: `Order ${params.orderNumber} is ${label} — ${SITE_CONFIG.name}`,
      html,
      text,
    });
  } catch (err) {
    console.error('[Customer status update email error]', err);
    return { sent: false, reason: err instanceof Error ? err.message : 'error' };
  }
}

export async function sendContactMessageEmailToOwner(params: {
  name: string;
  phone: string;
  message: string;
  createdAt?: string;
}) {
  const istTime = formatISTDateTime(params.createdAt);
  const recipients = [
    SITE_CONFIG.email,
    ...(process.env.OWNER_EMAIL ? [process.env.OWNER_EMAIL] : []),
  ];

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#4a2a2a;background:#fdf3ee;border:1px solid #f0d5cb;border-radius:14px;padding:22px;">
      <h2 style="margin:0 0 8px;color:#8c4650;">New Store Contact Enquiry — ${escapeHtml(SITE_CONFIG.name)}</h2>
      <p style="margin:0 0 12px;font-size:13px;color:#6b4b4b;">Received on ${escapeHtml(istTime)}</p>
      <div style="background:#ffffff;border-radius:12px;padding:16px;border:1px solid #f0d5cb;font-size:14px;line-height:1.6;">
        <p style="margin:0 0 6px;"><strong>Name:</strong> ${escapeHtml(params.name)}</p>
        <p style="margin:0 0 10px;"><strong>Mobile:</strong> +91 ${escapeHtml(params.phone)}</p>
        <p style="margin:0 0 4px;"><strong>Message:</strong></p>
        <p style="margin:0;white-space:pre-line;">${escapeHtml(params.message)}</p>
      </div>
    </div>
  `;

  const text = [
    `New Store Contact Enquiry — ${SITE_CONFIG.name}`,
    `Time: ${istTime}`,
    `Name: ${params.name}`,
    `Mobile: +91 ${params.phone}`,
    '',
    'Message:',
    params.message,
  ].join('\n');

  try {
    return await sendEmailViaResend({
      to: recipients,
      subject: `Contact Enquiry from ${params.name} (+91 ${params.phone}) — ${SITE_CONFIG.name}`,
      html,
      text,
    });
  } catch (err) {
    console.error('[Owner contact email error]', err);
    return { sent: false, reason: err instanceof Error ? err.message : 'error' };
  }
}
