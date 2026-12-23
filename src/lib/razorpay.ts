import crypto from 'crypto';

export interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export function getRazorpayConfig() {
  const keyId =
    process.env.RAZORPAY_KEY_ID?.trim() ||
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() ||
    '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '';
  const mode: 'live' | 'test' | 'unconfigured' = !keyId || !keySecret
    ? 'unconfigured'
    : keyId.startsWith('rzp_live_')
      ? 'live'
      : 'test';

  return {
    keyId,
    keySecret,
    webhookSecret,
    mode,
    isConfigured:
      Boolean(keyId) &&
      Boolean(keySecret) &&
      !keyId.includes('your_key_id') &&
      !keySecret.includes('your_razorpay_key_secret'),
  };
}

/**
 * Create a Razorpay order via official REST API (server-side only, integer paise).
 */
export async function createRazorpayOrder(params: {
  amountInPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResponse> {
  const { keyId, keySecret, isConfigured } = getRazorpayConfig();
  if (!isConfigured) {
    throw new Error(
      'Razorpay API keys are not configured. Set NEXT_PUBLIC_RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.'
    );
  }

  const amountPaise = Math.max(100, Math.round(params.amountInPaise));
  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: params.receipt,
      payment_capture: 1,
      notes: params.notes ?? {},
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Razorpay order creation failed: ${errText}`);
  }

  return (await res.json()) as RazorpayOrderResponse;
}

/**
 * Verify Razorpay Checkout payment signature using HMAC-SHA256.
 */
export function verifyRazorpaySignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  secretOverride?: string;
}): boolean {
  const secret =
    params.secretOverride ?? (process.env.RAZORPAY_KEY_SECRET?.trim() || '');
  if (!secret || !params.razorpaySignature) return false;

  const payload = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(params.razorpaySignature.trim(), 'utf8');
  if (a.length !== b.length) return false;

  return crypto.timingSafeEqual(a, b);
}

/**
 * Verify Razorpay Webhook X-Razorpay-Signature header against exact raw body.
 */
export function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  signature: string;
  secretOverride?: string;
}): boolean {
  const secret =
    params.secretOverride ?? (process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '');
  if (!secret || !params.signature) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(params.rawBody)
    .digest('hex');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(params.signature.trim(), 'utf8');
  if (a.length !== b.length) return false;

  return crypto.timingSafeEqual(a, b);
}

/**
 * Sign/verify a short order-view token so post-checkout confirmation can safely display
 * full receipt details on the buyer's browser without exposing PII to random enumeration.
 */
export function createOrderReceiptToken(orderNumber: string): string {
  const secret =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.RAZORPAY_KEY_SECRET?.trim() ||
    'chennai-gadgets-receipt-key';
  return crypto
    .createHmac('sha256', secret)
    .update(orderNumber.toUpperCase())
    .digest('hex')
    .slice(0, 24);
}

export function verifyOrderReceiptToken(
  orderNumber: string,
  token: string | undefined | null
): boolean {
  if (!token) return false;
  const expected = createOrderReceiptToken(orderNumber);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(token.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
