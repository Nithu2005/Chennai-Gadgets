import { NextResponse } from 'next/server';
import { verifyRazorpaySignature } from '@/lib/razorpay';
import { createServiceRoleClient } from '@/lib/supabase/server';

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
    typeof body.orderNumber === 'string' ? body.orderNumber.trim() : '';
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

  if (order.payment_status !== 'paid') {
    const { error: updateErr } = await service
      .from('orders')
      .update({
        payment_status: 'paid',
        razorpay_payment_id: razorpayPaymentId,
      })
      .eq('id', order.id);

    if (updateErr) {
      return NextResponse.json(
        { error: 'Unable to confirm order payment.' },
        { status: 500 }
      );
    }

    // Update customer lifetime order stats
    if (order.customer_id) {
      const { data: cust } = await service
        .from('customers')
        .select('total_orders, total_spent')
        .eq('id', order.customer_id)
        .maybeSingle();

      if (cust) {
        await service
          .from('customers')
          .update({
            total_orders: (cust.total_orders ?? 0) + 1,
            total_spent: (cust.total_spent ?? 0) + (order.total_amount ?? 0),
            last_order_at: new Date().toISOString(),
          })
          .eq('id', order.customer_id);
      }
    }

    // Increment product popularity scores
    const items = Array.isArray(order.items) ? order.items : [];
    for (const item of items) {
      if (item?.product_id) {
        const { data: pRow } = await service
          .from('products')
          .select('popularity_score')
          .eq('id', item.product_id)
          .maybeSingle();
        if (pRow) {
          await service
            .from('products')
            .update({
              popularity_score:
                (pRow.popularity_score ?? 0) + (Number(item.quantity) || 1),
            })
            .eq('id', item.product_id);
        }
      }
    }
  }

  return NextResponse.json({
    ok: true,
    orderNumber: order.order_number,
    totalAmount: order.total_amount,
    prepaidDiscount: order.prepaid_discount,
  });
}
