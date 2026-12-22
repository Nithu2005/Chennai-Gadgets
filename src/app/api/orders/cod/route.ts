import { NextResponse } from 'next/server';
import {
  dispatchBackgroundTask,
  notifyOwnerForOrderOnce,
  recordOrderEvent,
} from '@/lib/notifications/owner';
import {
  computeAuthoritativeOrder,
  deductStockAtomically,
  enforceCodRateLimit,
  extractClientIp,
  insertNormalizedOrderItems,
  upsertCustomerFromOrder,
  validateCheckoutInput,
} from '@/lib/orders/server';
import { createOrderReceiptToken } from '@/lib/razorpay';
import { revalidateStorefrontPages } from '@/lib/revalidate-store';

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const parsed = validateCheckoutInput({
    ...(raw as Record<string, unknown>),
    paymentMethod: 'cod',
  });
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const clientIp = extractClientIp(request);
  const rateCheck = await enforceCodRateLimit({
    ip: clientIp,
    phone: parsed.data.phone,
  });
  if (!rateCheck.ok) {
    return NextResponse.json({ error: rateCheck.error }, { status: 429 });
  }

  try {
    const {
      service,
      coupon,
      couponCode,
      snapshots,
      totals,
      pincodeInfo,
      priceChanged,
    } = await computeAuthoritativeOrder(parsed.data);

    if (priceChanged) {
      return NextResponse.json(
        {
          code: 'PRICE_CHANGED',
          error:
            'Product prices were updated. Please review your Cash on Delivery total before placing the order.',
          updatedTotals: totals,
        },
        { status: 409 }
      );
    }

    const customerId = await upsertCustomerFromOrder({
      input: parsed.data,
      orderTotal: totals.total,
      incrementSpent: true,
    });

    // Omit order_number so Postgres DEFAULT ('CG-' || nextval('order_seq')) generates it atomically
    const { data: insertedOrder, error: insertErr } = await service
      .from('orders')
      .insert({
        customer_id: customerId,
        user_id: parsed.data.userId,
        customer_name: parsed.data.name,
        customer_phone: parsed.data.phone,
        customer_email: parsed.data.email,
        house_street: parsed.data.houseStreet,
        area_landmark: parsed.data.areaLandmark,
        shipping_address: parsed.data.address,
        pincode: parsed.data.pincode,
        city: parsed.data.city,
        state: parsed.data.state,
        items: snapshots,
        subtotal: totals.subtotal,
        coupon_id: coupon?.id ?? null,
        coupon_code: couponCode,
        coupon_discount: totals.couponDiscount,
        prepaid_discount: 0,
        discount_amount: totals.couponDiscount,
        shipping_charge: totals.deliveryCharge,
        delivery_charge: totals.deliveryCharge,
        total_amount: totals.total,
        total: totals.total,
        payment_method: 'cod',
        payment_status: 'cod_pending',
        order_status: 'placed',
        estimated_delivery_date: pincodeInfo.estimatedDeliveryDate,
        stock_deducted: false,
        marketing_consent: parsed.data.marketingConsent,
        consent_messages: parsed.data.consentMessages,
        consent_at: parsed.data.consentMessages ? new Date().toISOString() : null,
        created_ip: clientIp,
      })
      .select('id, order_number')
      .single();

    if (insertErr || !insertedOrder) {
      const msg = insertErr?.message || '';
      console.error('[COD order insert failed]', insertErr);
      if (msg.includes('public.orders') || insertErr?.code === 'PGRST205') {
        return NextResponse.json(
          {
            error:
              'Order tables are not created in Supabase yet. Run supabase/migration_v4.sql in your Supabase SQL Editor to enable orders.',
          },
          { status: 503 }
        );
      }
      return NextResponse.json(
        { error: msg || 'Unable to save order.' },
        { status: 500 }
      );
    }

    const orderNumber = insertedOrder.order_number;

    // Atomically mark used coupon before finalizing COD order (never allows double use)
    if (coupon) {
      const { markCouponUsedAtomically } = await import('@/lib/coupons/post-purchase');
      const usedRes = await markCouponUsedAtomically(service, coupon.id, insertedOrder.id);
      if (!usedRes.ok) {
        await service.from('orders').delete().eq('id', insertedOrder.id);
        return NextResponse.json({ error: usedRes.error }, { status: 409 });
      }
    }

    // Atomically verify & deduct stock
    const stockRes = await deductStockAtomically(
      service,
      insertedOrder.id,
      snapshots
    );
    if (!stockRes.ok) {
      if (coupon) {
        const { releaseCouponForOrder } = await import('@/lib/coupons/post-purchase');
        await releaseCouponForOrder(service, insertedOrder.id, 'Stock deduction failed');
      }
      await service.from('orders').delete().eq('id', insertedOrder.id);
      return NextResponse.json({ error: stockRes.error }, { status: 409 });
    }

    await insertNormalizedOrderItems(service, insertedOrder.id, snapshots, 'cod');
    await recordOrderEvent(
      service,
      insertedOrder.id,
      'placed',
      `Cash on Delivery order ${orderNumber} placed (${totals.total} INR)`
    );

    const { issuePostPurchaseCouponForOrder } = await import('@/lib/coupons/post-purchase');
    await issuePostPurchaseCouponForOrder(insertedOrder.id);

    revalidateStorefrontPages(snapshots.map((s) => s.product_id));

    // Notify owner immediately in background (never blocks checkout)
    dispatchBackgroundTask(
      notifyOwnerForOrderOnce(insertedOrder.id, { trigger: 'cod_order' })
    );

    const receiptToken = createOrderReceiptToken(orderNumber);
    const res = NextResponse.json(
      {
        ok: true,
        orderNumber,
        totalAmount: totals.total,
        estimatedDeliveryDate: pincodeInfo.estimatedDeliveryDate,
        receiptToken,
      },
      { status: 201 }
    );

    res.cookies.set('cg_order_receipt', `${orderNumber}:${receiptToken}`, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24,
    });

    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to save COD order.' },
      { status: 400 }
    );
  }
}
