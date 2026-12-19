import { NextResponse } from 'next/server';
import { sendOrderConfirmationEmails } from '@/lib/email';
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
      await deductStockAtomically(service, newlyPaid.id, items);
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

    if (updatedFailed?.stock_deducted) {
      const items = Array.isArray(updatedFailed.items)
        ? (updatedFailed.items as OrderItemSnapshot[])
        : [];
      await restoreStockAtomically(service, updatedFailed.id, items);
    }
  }

  return NextResponse.json({ ok: true });
}
