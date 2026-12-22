import { NextResponse } from 'next/server';
import { recordOrderEvent } from '@/lib/notifications/owner';
import {
  computeAuthoritativeOrder,
  extractClientIp,
  insertNormalizedOrderItems,
  upsertCustomerFromOrder,
  validateCheckoutInput,
} from '@/lib/orders/server';
import {
  createOrderReceiptToken,
  createRazorpayOrder,
  getRazorpayConfig,
} from '@/lib/razorpay';
import { fetchStoreSettings } from '@/lib/store-data';

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const parsed = validateCheckoutInput({
    ...(raw as Record<string, unknown>),
    paymentMethod: 'online',
  });
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const storeSettings = await fetchStoreSettings();
  if (!storeSettings.online_payment_enabled) {
    return NextResponse.json(
      {
        error:
          'Online payment is currently unavailable. Please choose Cash on Delivery.',
      },
      { status: 400 }
    );
  }

  const rzpConfig = getRazorpayConfig();
  if (!rzpConfig.isConfigured) {
    return NextResponse.json(
      {
        error:
          'Online payment is temporarily unavailable. Please choose Cash on Delivery.',
      },
      { status: 503 }
    );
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
            'Product prices or offers were just updated. Please review your updated total before paying.',
          updatedTotals: totals,
        },
        { status: 409 }
      );
    }

    const customerId = await upsertCustomerFromOrder({
      input: parsed.data,
      orderTotal: totals.total,
      incrementSpent: false,
    });

    // Omit order_number so Postgres DEFAULT ('CG-' || nextval('order_seq')) assigns it atomically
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
        prepaid_discount: totals.prepaidDiscount,
        discount_amount: totals.discountAmount,
        shipping_charge: totals.deliveryCharge,
        delivery_charge: totals.deliveryCharge,
        total_amount: totals.total,
        total: totals.total,
        payment_method: 'online',
        payment_status: 'pending',
        order_status: 'placed',
        razorpay_order_id: '',
        estimated_delivery_date: pincodeInfo.estimatedDeliveryDate,
        stock_deducted: false,
        marketing_consent: parsed.data.marketingConsent,
        consent_messages: parsed.data.consentMessages,
        consent_at: parsed.data.consentMessages ? new Date().toISOString() : null,
        created_ip: extractClientIp(request),
      })
      .select('id, order_number')
      .single();

    if (insertErr || !insertedOrder) {
      const msg = insertErr?.message || '';
      if (msg.includes('public.orders') || insertErr?.code === 'PGRST205') {
        return NextResponse.json(
          {
            error:
              'Order tables are not created in Supabase yet. Run supabase/migration_v4.sql in your Supabase SQL Editor.',
          },
          { status: 503 }
        );
      }
      throw new Error(msg || 'Unable to create order.');
    }

    const orderNumber = insertedOrder.order_number;

    // Atomically reserve single-use coupon before Razorpay payment popup opens
    if (coupon) {
      const { reserveCouponAtomically } = await import('@/lib/coupons/post-purchase');
      const resv = await reserveCouponAtomically(service, coupon, insertedOrder.id);
      if (!resv.ok) {
        await service.from('orders').delete().eq('id', insertedOrder.id);
        return NextResponse.json({ error: resv.error }, { status: 409 });
      }
    }

    try {
      const razorpayOrder = await createRazorpayOrder({
        amountInPaise: totals.totalPaise,
        receipt: orderNumber,
        notes: {
          order_number: orderNumber,
          customer_phone: parsed.data.phone,
        },
      });

      await service
        .from('orders')
        .update({ razorpay_order_id: razorpayOrder.id })
        .eq('id', insertedOrder.id);

      await insertNormalizedOrderItems(service, insertedOrder.id, snapshots, 'online');
      await recordOrderEvent(
        service,
        insertedOrder.id,
        'placed',
        `Online order ${orderNumber} initialized (Razorpay ${razorpayOrder.id})`
      );

      return NextResponse.json({
        orderNumber,
        razorpayOrderId: razorpayOrder.id,
        amountPaise: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        keyId: rzpConfig.keyId,
        totals,
        receiptToken: createOrderReceiptToken(orderNumber),
      });
    } catch (rzpErr) {
      await service
        .from('orders')
        .update({ payment_status: 'failed' })
        .eq('id', insertedOrder.id);
      if (coupon) {
        const { releaseCouponForOrder } = await import('@/lib/coupons/post-purchase');
        await releaseCouponForOrder(service, insertedOrder.id, 'Razorpay order initialization failed');
      }
      await recordOrderEvent(
        service,
        insertedOrder.id,
        'payment_failed',
        `Razorpay order creation failed: ${rzpErr instanceof Error ? rzpErr.message : 'unknown'}`
      );
      throw rzpErr;
    }
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to initialize online checkout.',
      },
      { status: 400 }
    );
  }
}
