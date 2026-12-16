import { NextResponse } from 'next/server';
import {
  computeAuthoritativeOrder,
  generateOrderNumber,
  upsertCustomerFromOrder,
  validateCheckoutInput,
} from '@/lib/orders/server';
import { createRazorpayOrder, getRazorpayConfig } from '@/lib/razorpay';

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const parsed = validateCheckoutInput({
    ...(raw as Record<string, unknown>),
    paymentMethod: 'prepaid',
  });
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const rzpConfig = getRazorpayConfig();
  if (!rzpConfig.isConfigured) {
    return NextResponse.json(
      {
        error:
          'Razorpay test keys are not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in your environment variables, or choose WhatsApp / COD checkout.',
      },
      { status: 503 }
    );
  }

  try {
    const { service, couponCode, snapshots, totals } =
      await computeAuthoritativeOrder(parsed.data);

    const orderNumber = generateOrderNumber();
    const customerId = await upsertCustomerFromOrder({
      input: parsed.data,
      orderTotal: totals.total,
      incrementSpent: false,
    });

    const razorpayOrder = await createRazorpayOrder({
      amountInINR: totals.total,
      receipt: orderNumber,
      notes: {
        order_number: orderNumber,
        customer_phone: parsed.data.phone,
      },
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
      prepaid_discount: totals.prepaidDiscount,
      shipping_charge: totals.shippingCharge,
      total_amount: totals.total,
      payment_method: 'prepaid',
      payment_status: 'pending',
      order_status: 'Placed',
      razorpay_order_id: razorpayOrder.id,
      marketing_consent: parsed.data.marketingConsent,
    });

    if (insertErr) {
      throw new Error(insertErr.message);
    }

    return NextResponse.json({
      orderNumber,
      razorpayOrderId: razorpayOrder.id,
      amountPaise: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      keyId: rzpConfig.keyId,
      totals,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to initialize Razorpay checkout.',
      },
      { status: 400 }
    );
  }
}
