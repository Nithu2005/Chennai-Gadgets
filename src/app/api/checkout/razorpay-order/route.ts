import { NextResponse } from 'next/server';
import {
  computeAuthoritativeOrder,
  extractClientIp,
  generateOrderNumber,
  insertNormalizedOrderItems,
  upsertCustomerFromOrder,
  validateCheckoutInput,
} from '@/lib/orders/server';
import {
  createOrderReceiptToken,
  createRazorpayOrder,
  getRazorpayConfig,
} from '@/lib/razorpay';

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

  const rzpConfig = getRazorpayConfig();
  if (!rzpConfig.isConfigured) {
    return NextResponse.json(
      {
        error:
          'Online payment (Razorpay) is not configured yet. Please add NEXT_PUBLIC_RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in environment variables or choose Cash on Delivery.',
      },
      { status: 503 }
    );
  }

  try {
    const {
      service,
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

    const orderNumber = await generateOrderNumber(service);
    const customerId = await upsertCustomerFromOrder({
      input: parsed.data,
      orderTotal: totals.total,
      incrementSpent: false,
    });

    const razorpayOrder = await createRazorpayOrder({
      amountInPaise: totals.totalPaise,
      receipt: orderNumber,
      notes: {
        order_number: orderNumber,
        customer_phone: parsed.data.phone,
      },
    });

    const { data: insertedOrder, error: insertErr } = await service
      .from('orders')
      .insert({
        order_number: orderNumber,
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
        razorpay_order_id: razorpayOrder.id,
        estimated_delivery_date: pincodeInfo.estimatedDeliveryDate,
        stock_deducted: false,
        marketing_consent: parsed.data.marketingConsent,
        created_ip: extractClientIp(request),
      })
      .select('id')
      .single();

    if (insertErr || !insertedOrder) {
      throw new Error(insertErr?.message || 'Unable to create order.');
    }

    await insertNormalizedOrderItems(service, insertedOrder.id, snapshots, 'online');

    return NextResponse.json({
      orderNumber,
      razorpayOrderId: razorpayOrder.id,
      amountPaise: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      keyId: rzpConfig.keyId,
      totals,
      receiptToken: createOrderReceiptToken(orderNumber),
    });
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
