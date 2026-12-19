import { NextResponse } from 'next/server';
import { sendOrderConfirmationEmails } from '@/lib/email';
import {
  deductStockAtomically,
  recordCustomerOrderStats,
} from '@/lib/orders/server';
import {
  createOrderReceiptToken,
  verifyRazorpaySignature,
} from '@/lib/razorpay';
import { revalidateStorefrontPages } from '@/lib/revalidate-store';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OrderItemSnapshot } from '@/types/store';

export async function POST(request: Request) {
  let body: {
    orderNumber?: unknown;
    razorpay_order_id?: unknown;
    razorpay_payment_id?: unknown;
    razorpay_signature?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const orderNumber =
    typeof body.orderNumber === 'string' ? body.orderNumber.trim().toUpperCase() : '';
  const razorpayOrderId =
    typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
  const razorpayPaymentId =
    typeof body.razorpay_payment_id === 'string'
      ? body.razorpay_payment_id.trim()
      : '';
  const razorpaySignature =
    typeof body.razorpay_signature === 'string'
      ? body.razorpay_signature.trim()
      : '';

  if (
    !orderNumber ||
    !razorpayOrderId ||
    !razorpayPaymentId ||
    !razorpaySignature
  ) {
    return NextResponse.json(
      { error: 'Missing payment verification details.' },
      { status: 400 }
    );
  }

  const isValid = verifyRazorpaySignature({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  });

  if (!isValid) {
    return NextResponse.json(
      { error: 'Payment signature verification failed.' },
      { status: 400 }
    );
  }

  const service = createServiceRoleClient();
  if (!service) {
    return NextResponse.json(
      { error: 'Order database service unavailable.' },
      { status: 503 }
    );
  }

  const { data: order, error: fetchErr } = await service
    .from('orders')
    .select('*')
    .eq('order_number', orderNumber)
    .eq('razorpay_order_id', razorpayOrderId)
    .maybeSingle();

  if (fetchErr || !order) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  }

  // Atomic claim: only transition to 'paid' once even if verify + webhook race
  const { data: newlyPaid } = await service
    .from('orders')
    .update({
      payment_status: 'paid',
      order_status: 'confirmed',
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
      updated_at: new Date().toISOString(),
    })
    .eq('id', order.id)
    .neq('payment_status', 'paid')
    .select('*')
    .maybeSingle();

  if (newlyPaid) {
    const items = Array.isArray(newlyPaid.items)
      ? (newlyPaid.items as OrderItemSnapshot[])
      : [];

    const stockRes = await deductStockAtomically(service, newlyPaid.id, items);
    if (!stockRes.ok) {
      // Payment succeeded but stock exhausted at commit time -> alert owner immediately
      console.error('[Stock warning after paid order]', newlyPaid.order_number, stockRes.error);
    }

    await recordCustomerOrderStats(
      service,
      newlyPaid.customer_id,
      newlyPaid.total_amount
    );

    await sendOrderConfirmationEmails({
      orderNumber: newlyPaid.order_number,
      customerName: newlyPaid.customer_name,
      customerPhone: newlyPaid.customer_phone,
      customerEmail: newlyPaid.customer_email,
      shippingAddress: newlyPaid.shipping_address,
      city: newlyPaid.city,
      state: newlyPaid.state,
      pincode: newlyPaid.pincode,
      items,
      subtotal: newlyPaid.subtotal,
      discountAmount:
        newlyPaid.discount_amount || newlyPaid.prepaid_discount || 0,
      deliveryCharge:
        newlyPaid.delivery_charge ?? newlyPaid.shipping_charge ?? 0,
      totalAmount: newlyPaid.total_amount,
      paymentMethod: 'online',
      paymentStatus: 'paid',
      estimatedDeliveryDate: newlyPaid.estimated_delivery_date,
    });

    revalidateStorefrontPages(items.map((i) => i.product_id));
  }

  const receiptToken = createOrderReceiptToken(order.order_number);
  const res = NextResponse.json({
    ok: true,
    orderNumber: order.order_number,
    totalAmount: order.total_amount,
    prepaidDiscount: order.prepaid_discount,
    receiptToken,
  });

  res.cookies.set('cg_order_receipt', `${order.order_number}:${receiptToken}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24,
  });

  return res;
}
