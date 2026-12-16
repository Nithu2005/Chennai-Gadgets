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

  return {
    keyId,
    keySecret,
    isConfigured:
      Boolean(keyId) &&
      Boolean(keySecret) &&
      !keyId.includes('your_key_id') &&
      !keySecret.includes('your_razorpay_key_secret'),
  };
}

/**
 * Create a Razorpay order via the official REST API (server-side only).
 */
export async function createRazorpayOrder(params: {
  amountInINR: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResponse> {
  const { keyId, keySecret, isConfigured } = getRazorpayConfig();
  if (!isConfigured) {
    throw new Error(
      'Razorpay test/live API keys are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.'
    );
  }

  const amountPaise = Math.max(100, Math.round(params.amountInINR * 100));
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
  if (!secret) return false;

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
