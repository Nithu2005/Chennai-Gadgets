import { NextResponse } from 'next/server';
import {
  dispatchBackgroundTask,
  notifyOwnerForOrderOnce,
  recordOrderEvent,
} from '@/lib/notifications/owner';
import {
  finalizeVerifiedOnlineOrder,
  type PendingOnlineCheckoutPayload,
  verifyPendingOnlineCheckoutToken,
} from '@/lib/orders/online-checkout';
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
    checkoutToken?: unknown;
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
  const checkoutToken =
    typeof body.checkoutToken === 'string' ? body.checkoutToken.trim() : '';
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

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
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

  // Primary flow: materialize confirmed order ONLY NOW from signed checkoutToken or pending_online_checkouts
  let pendingPayload = checkoutToken
    ? verifyPendingOnlineCheckoutToken(checkoutToken, razorpayOrderId)
    : null;

  if (!pendingPayload) {
    try {
      const { data: pendingRow } = await service
        .from('pending_online_checkouts')
        .select('payload')
        .eq('razorpay_order_id', razorpayOrderId)
        .maybeSingle();
      if (pendingRow?.payload) {
        pendingPayload = pendingRow.payload as PendingOnlineCheckoutPayload;
      }
    } catch {
      // Optional table may not exist yet
    }
  }

  if (pendingPayload) {
    const finalized = await finalizeVerifiedOnlineOrder({
      service,
      payload: pendingPayload,
      razorpayPaymentId,
      razorpaySignature,
      trigger: 'checkout_verify',
    });

    if (!finalized.ok) {
      return NextResponse.json({ error: finalized.error }, { status: 500 });
    }

    const res = NextResponse.json({
      ok: true,
      orderNumber: finalized.orderNumber,
      totalAmount: finalized.totalAmount,
      prepaidDiscount: finalized.prepaidDiscount,
      receiptToken: finalized.receiptToken,
    });

    res.cookies.set(
      'cg_order_receipt',
      `${finalized.orderNumber}:${finalized.receiptToken}`,
      {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 24,
      }
    );
    return res;
  }

  // Legacy fallback if an order row already existed for this razorpay_order_id
  let orderQuery = service
    .from('orders')
    .select('*')
    .eq('razorpay_order_id', razorpayOrderId);
  if (orderNumber) {
    orderQuery = orderQuery.eq('order_number', orderNumber);
  }
  const { data: order, error: fetchErr } = await orderQuery.maybeSingle();

  if (fetchErr || !order) {
    return NextResponse.json(
      { error: 'Unable to verify checkout session. Contact support if payment was debited.' },
      { status: 404 }
    );
  }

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

    await deductStockAtomically(service, newlyPaid.id, items);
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
  }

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
