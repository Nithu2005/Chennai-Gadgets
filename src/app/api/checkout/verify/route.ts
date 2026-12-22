import { NextResponse } from 'next/server';
import {
  dispatchBackgroundTask,
  notifyOwnerForOrderOnce,
  recordOrderEvent,
} from '@/lib/notifications/owner';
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

  // Atomic transition to 'paid' ONCE across concurrent verify + webhook callbacks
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

    await recordOrderEvent(
      service,
      newlyPaid.id,
      'payment_paid',
      `Verified via checkout callback (${razorpayPaymentId})`
    );

    const stockRes = await deductStockAtomically(service, newlyPaid.id, items);
    if (!stockRes.ok) {
      await recordOrderEvent(
        service,
        newlyPaid.id,
        'stock_warning',
        stockRes.error
      );
    }

    await recordCustomerOrderStats(
      service,
      newlyPaid.customer_id,
      newlyPaid.total_amount
    );

    const {
      issuePostPurchaseCouponForOrder,
      markCouponUsedAtomically,
    } = await import('@/lib/coupons/post-purchase');

    if (newlyPaid.coupon_id) {
      await markCouponUsedAtomically(service, newlyPaid.coupon_id, newlyPaid.id);
    }

    await issuePostPurchaseCouponForOrder(newlyPaid.id);

    revalidateStorefrontPages(items.map((i) => i.product_id));
  } else {
    // Ensure post-purchase coupon exists idempotently even if webhook raced ahead
    const { issuePostPurchaseCouponForOrder } = await import('@/lib/coupons/post-purchase');
    await issuePostPurchaseCouponForOrder(order.id);
  }

  // Idempotent owner notification (never blocks customer receipt & never fires twice)
  dispatchBackgroundTask(
    notifyOwnerForOrderOnce(order.id, { trigger: 'checkout_verify' })
  );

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
