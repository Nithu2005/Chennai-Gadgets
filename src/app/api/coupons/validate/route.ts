import { NextResponse } from 'next/server';
import { validateCouponForCheckout } from '@/lib/coupons/post-purchase';
import {
  enforceKeyedRateLimit,
  extractClientIp,
} from '@/lib/orders/server';
import { fetchStoreSettings } from '@/lib/store-data';
import { createServiceRoleClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  let body: {
    code?: unknown;
    subtotal?: unknown;
    phone?: unknown;
    isOnline?: unknown;
    requirePhoneMatch?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  const subtotal = typeof body.subtotal === 'number' ? body.subtotal : 0;
  const phone = typeof body.phone === 'string' ? body.phone.replace(/\D/g, '').slice(-10) : '';
  const isOnlinePayment = typeof body.isOnline === 'boolean' ? body.isOnline : true;
  const requirePhoneMatch = Boolean(body.requirePhoneMatch);

  if (!code) {
    return NextResponse.json({ error: 'Enter a coupon code.' }, { status: 400 });
  }

  // Rate limit coupon code attempts per IP and per phone number to prevent guessing
  const ip = extractClientIp(request);
  const rateKeys = [`coupon:ip:${ip}`];
  if (phone) rateKeys.push(`coupon:phone:${phone}`);

  const rateCheck = await enforceKeyedRateLimit({
    keys: rateKeys,
    maxAttempts: 15,
    windowMs: 15 * 60 * 1000,
    errorMessage:
      'Too many coupon attempts. Please wait 15 minutes before trying another code.',
  });
  if (!rateCheck.ok) {
    return NextResponse.json({ error: rateCheck.error }, { status: 429 });
  }

  const service = createServiceRoleClient();
  if (!service) {
    return NextResponse.json({ error: 'Coupons unavailable.' }, { status: 503 });
  }

  const settings = await fetchStoreSettings();
  const result = await validateCouponForCheckout({
    service,
    code,
    phone,
    requirePhoneMatch,
    productSubtotal: subtotal,
    isOnlinePayment,
    settings,
  });

  if (!result.ok || !result.coupon) {
    return NextResponse.json(
      { error: result.error || 'Invalid or expired coupon code.' },
      { status: 400 }
    );
  }

  // Return only safe coupon fields needed by checkout/cart UI (never expose other customers' data)
  return NextResponse.json({
    coupon: {
      id: result.coupon.id,
      code: result.coupon.code,
      discount_type: result.coupon.discount_type,
      discount_value: result.coupon.discount_value,
      min_order: result.coupon.min_order,
      max_discount: result.coupon.max_discount,
      is_active: result.coupon.is_active,
      status: result.coupon.status,
      valid_from: result.coupon.valid_from,
      expires_at: result.coupon.expires_at,
      customer_phone: result.coupon.customer_phone ? 'locked' : null,
      created_at: result.coupon.created_at,
    },
    discount: result.discount ?? 0,
    notice: result.notice,
  });
}
