import { NextResponse } from 'next/server';
import { recordOrderEvent } from '@/lib/notifications/owner';
import { restoreStockAtomically } from '@/lib/orders/server';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OrderItemSnapshot } from '@/types/store';

/**
 * Mark an unpaid online order attempt as failed and restore any reserved stock.
 * Never overwrites an already-paid order and NEVER sends a new-order alert.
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

  if (!orderNumber || !razorpayOrderId) {
    return NextResponse.json({ error: 'Missing order identifiers.' }, { status: 400 });
  }

  const service = createServiceRoleClient();
  if (!service) {
    return NextResponse.json({ ok: true });
  }

  const { data: order } = await service
    .from('orders')
    .select('*')
    .eq('order_number', orderNumber)
    .eq('razorpay_order_id', razorpayOrderId)
    .maybeSingle();

  if (!order || order.payment_status === 'paid') {
    return NextResponse.json({ ok: true });
  }

  const { data: failedRow } = await service
    .from('orders')
    .update({
      payment_status: 'failed',
      updated_at: new Date().toISOString(),
    })
    .eq('id', order.id)
    .neq('payment_status', 'paid')
    .select('id')
    .maybeSingle();

  if (failedRow) {
    await recordOrderEvent(service, order.id, 'payment_failed', reason);
  }

  if (order.stock_deducted) {
    const items = Array.isArray(order.items) ? (order.items as OrderItemSnapshot[]) : [];
    await restoreStockAtomically(service, order.id, items);
  }

  const {
    releaseCouponForOrder,
    voidEarnedCouponForOrder,
  } = await import('@/lib/coupons/post-purchase');
  await releaseCouponForOrder(service, order.id, reason);
  await voidEarnedCouponForOrder(service, order.id, reason);

  return NextResponse.json({ ok: true, orderNumber: order.order_number });
}
