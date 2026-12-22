import { NextResponse } from 'next/server';
import {
  dispatchBackgroundTask,
  notifyOwnerForOrderOnce,
  recordOrderEvent,
} from '@/lib/notifications/owner';
import {
  deductStockAtomically,
  recordCustomerOrderStats,
  restoreStockAtomically,
} from '@/lib/orders/server';
import { verifyRazorpayWebhookSignature } from '@/lib/razorpay';
import { revalidateStorefrontPages } from '@/lib/revalidate-store';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OrderItemSnapshot } from '@/types/store';

export async function POST(request: Request) {
  const signature = request.headers.get('x-razorpay-signature')?.trim() || '';
  const rawBody = await request.text();

  if (!signature || !rawBody) {
    return NextResponse.json(
      { error: 'Missing webhook signature or payload.' },
      { status: 400 }
    );
  }

  const isValid = verifyRazorpayWebhookSignature({
    rawBody,
    signature,
  });

  if (!isValid) {
    return NextResponse.json(
      { error: 'Invalid webhook signature.' },
      { status: 401 }
    );
  }

  let event: {
    event?: string;
    payload?: {
      payment?: { entity?: { id?: string; order_id?: string; status?: string } };
      order?: { entity?: { id?: string; receipt?: string } };
    };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid webhook JSON.' }, { status: 400 });
  }

  const service = createServiceRoleClient();
  if (!service) {
    return NextResponse.json(
      { error: 'Database service unavailable.' },
      { status: 503 }
    );
  }

  const eventName = event.event || '';
  const paymentEntity = event.payload?.payment?.entity;
  const orderEntity = event.payload?.order?.entity;
  const razorpayOrderId = paymentEntity?.order_id || orderEntity?.id || '';
  const razorpayPaymentId = paymentEntity?.id || '';

  if (!razorpayOrderId) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const { data: order } = await service
    .from('orders')
    .select('*')
    .eq('razorpay_order_id', razorpayOrderId)
    .maybeSingle();

  if (!order) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  if (eventName === 'payment.captured' || eventName === 'order.paid') {
    const { data: newlyPaid } = await service
      .from('orders')
      .update({
        payment_status: 'paid',
        order_status: 'confirmed',
        razorpay_payment_id: razorpayPaymentId || order.razorpay_payment_id,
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
        `Verified via Razorpay webhook ${eventName} (${razorpayPaymentId || 'n/a'})`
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
    } else {
      const { issuePostPurchaseCouponForOrder } = await import('@/lib/coupons/post-purchase');
      await issuePostPurchaseCouponForOrder(order.id);
    }

    // Atomic notified_at lock guarantees retried webhooks never double-notify
    dispatchBackgroundTask(
      notifyOwnerForOrderOnce(order.id, { trigger: `webhook:${eventName}` })
    );
  } else if (eventName === 'payment.failed') {
    const { data: updatedFailed } = await service
      .from('orders')
      .update({
        payment_status: 'failed',
        razorpay_payment_id: razorpayPaymentId || order.razorpay_payment_id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', order.id)
      .neq('payment_status', 'paid')
      .select('*')
      .maybeSingle();

    if (updatedFailed) {
      await recordOrderEvent(
        service,
        updatedFailed.id,
        'payment_failed',
        `Razorpay webhook reported payment.failed (${razorpayPaymentId || 'n/a'})`
      );
    }

    if (updatedFailed?.stock_deducted) {
      const items = Array.isArray(updatedFailed.items)
        ? (updatedFailed.items as OrderItemSnapshot[])
        : [];
      await restoreStockAtomically(service, updatedFailed.id, items);
    }

    const {
      releaseCouponForOrder,
      voidEarnedCouponForOrder,
    } = await import('@/lib/coupons/post-purchase');
    await releaseCouponForOrder(service, order.id, 'Razorpay webhook payment.failed');
    await voidEarnedCouponForOrder(service, order.id, 'Payment failed');
  }

  return NextResponse.json({ ok: true });
}
