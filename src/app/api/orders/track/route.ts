import { NextResponse } from 'next/server';
import { fetchOrderCouponSummary } from '@/lib/coupons/post-purchase';
import { enforceTrackRateLimit, extractClientIp } from '@/lib/orders/server';
import { createServiceRoleClient } from '@/lib/supabase/server';

const GENERIC_NOT_FOUND = 'No order found matching that Order ID and phone number.';

export async function POST(request: Request) {
  let body: { orderNumber?: unknown; phone?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const orderNumber =
    typeof body.orderNumber === 'string' ? body.orderNumber.trim().toUpperCase() : '';
  const phone =
    typeof body.phone === 'string' ? body.phone.replace(/\D/g, '').slice(-10) : '';

  if (!orderNumber || !/^[6-9][0-9]{9}$/.test(phone)) {
    return NextResponse.json(
      { error: 'Enter a valid Order ID (e.g. CG-10001) and 10-digit mobile number.' },
      { status: 400 }
    );
  }

  const rateCheck = await enforceTrackRateLimit({
    ip: extractClientIp(request),
    orderNumber,
  });
  if (!rateCheck.ok) {
    return NextResponse.json({ error: rateCheck.error }, { status: 429 });
  }

  const service = createServiceRoleClient();
  if (!service) {
    return NextResponse.json(
      { error: 'Order tracking is currently unavailable.' },
      { status: 503 }
    );
  }

  const { data, error } = await service
    .from('orders')
    .select(
      'id, order_number, customer_name, city, state, pincode, items, subtotal, coupon_code, coupon_discount, prepaid_discount, discount_amount, shipping_charge, delivery_charge, total_amount, total, payment_method, payment_status, order_status, courier_name, tracking_number, estimated_delivery_date, created_at'
    )
    .eq('order_number', orderNumber)
    .eq('customer_phone', phone)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: GENERIC_NOT_FOUND }, { status: 404 });
  }

  const { earnedCoupon } = await fetchOrderCouponSummary(service, data.id);

  return NextResponse.json({
    order: data,
    earnedCoupon: earnedCoupon && earnedCoupon.status !== 'voided' ? earnedCoupon : null,
  });
}
