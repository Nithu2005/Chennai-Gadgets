import { NextResponse } from 'next/server';
import { restoreStockAtomically } from '@/lib/orders/server';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OrderItemSnapshot } from '@/types/store';

/**
 * Clean up abandoned / cancelled online checkout attempts.
 * Never saves a failed/cancelled Razorpay attempt as a placed order.
 */
export async function POST(request: Request) {
  let body: { orderNumber?: unknown; razorpayOrderId?: unknown; reason?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const orderNumber =
    typeof body.orderNumber === 'string' ? body.orderNumber.trim().toUpperCase() : '';
  const razorpayOrderId =
    typeof body.razorpayOrderId === 'string' ? body.razorpayOrderId.trim() : '';
  const reason =
    typeof body.reason === 'string' && body.reason.trim()
      ? body.reason.trim()
      : 'Payment cancelled or failed by customer';

  if (!razorpayOrderId && !orderNumber) {
    return NextResponse.json({ error: 'Missing order identifiers.' }, { status: 400 });
  }

  const service = createServiceRoleClient();
  if (!service) {
    return NextResponse.json({ ok: true });
  }

  if (razorpayOrderId) {
    try {
      await service
        .from('pending_online_checkouts')
        .delete()
        .eq('razorpay_order_id', razorpayOrderId);
    } catch {
      // Optional table
    }
  }

  // Clean up any legacy pre-created unpaid order row so cancelled payments never show as placed orders
  if (razorpayOrderId) {
    const { data: unpaidOrder } = await service
      .from('orders')
      .select('*')
      .eq('razorpay_order_id', razorpayOrderId)
      .neq('payment_status', 'paid')
      .maybeSingle();

    if (unpaidOrder) {
      if (unpaidOrder.stock_deducted) {
        const items = Array.isArray(unpaidOrder.items)
          ? (unpaidOrder.items as OrderItemSnapshot[])
          : [];
        await restoreStockAtomically(service, unpaidOrder.id, items);
      }

      const {
        releaseCouponForOrder,
        voidEarnedCouponForOrder,
      } = await import('@/lib/coupons/post-purchase');
      await releaseCouponForOrder(service, unpaidOrder.id, reason);
      await voidEarnedCouponForOrder(service, unpaidOrder.id, reason);

      await service
        .from('orders')
        .delete()
        .eq('id', unpaidOrder.id)
        .neq('payment_status', 'paid');
    }
  }

  return NextResponse.json({ ok: true });
}
