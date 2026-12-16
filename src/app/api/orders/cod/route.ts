import { NextResponse } from 'next/server';
import {
  computeAuthoritativeOrder,
  generateOrderNumber,
  upsertCustomerFromOrder,
  validateCheckoutInput,
} from '@/lib/orders/server';

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const parsed = validateCheckoutInput({
    ...(raw as Record<string, unknown>),
    paymentMethod: 'whatsapp_cod',
  });
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const { service, couponCode, snapshots, totals } =
      await computeAuthoritativeOrder(parsed.data);

    const orderNumber = generateOrderNumber();
    const customerId = await upsertCustomerFromOrder({
      input: parsed.data,
      orderTotal: totals.total,
      incrementSpent: true,
    });

    const { error: insertErr } = await service.from('orders').insert({
      order_number: orderNumber,
      customer_id: customerId,
      user_id: parsed.data.userId,
      customer_name: parsed.data.name,
      customer_phone: parsed.data.phone,
      customer_email: parsed.data.email,
      shipping_address: parsed.data.address,
      pincode: parsed.data.pincode,
      city: parsed.data.city,
      state: parsed.data.state,
      items: snapshots,
      subtotal: totals.subtotal,
      coupon_code: couponCode,
      coupon_discount: totals.couponDiscount,
      prepaid_discount: 0,
      shipping_charge: totals.shippingCharge,
      total_amount: totals.total,
      payment_method: 'whatsapp_cod',
      payment_status: 'cod',
      order_status: 'Placed',
      marketing_consent: parsed.data.marketingConsent,
    });

    if (insertErr) {
      return NextResponse.json(
        { error: 'Unable to save order.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, orderNumber }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to save COD order.' },
      { status: 400 }
    );
  }
}
