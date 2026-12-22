import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { signPendingOnlineCheckoutToken } from '@/lib/orders/online-checkout';
import {
  computeAuthoritativeOrder,
  extractClientIp,
  validateCheckoutInput,
} from '@/lib/orders/server';
import { createRazorpayOrder, getRazorpayConfig } from '@/lib/razorpay';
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

    const receiptRef = `cg_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

    // Create ONLY the Razorpay order right now; the database order row (`CG-XXXXX`)
    // is created ONLY AFTER Razorpay payment succeeds & is verified.
    const razorpayOrder = await createRazorpayOrder({
      amountInPaise: totals.totalPaise,
      receipt: receiptRef,
      notes: {
        receipt_ref: receiptRef,
        customer_phone: parsed.data.phone,
        customer_name: parsed.data.name.slice(0, 60),
      },
    });

    const pendingPayload = {
      razorpayOrderId: razorpayOrder.id,
      input: parsed.data,
      snapshots,
      totals: {
        subtotal: totals.subtotal,
        couponDiscount: totals.couponDiscount,
        prepaidDiscount: totals.prepaidDiscount,
        discountAmount: totals.discountAmount,
        deliveryCharge: totals.deliveryCharge,
        total: totals.total,
        totalPaise: totals.totalPaise,
      },
      couponId: coupon?.id ?? null,
      couponCode,
      estimatedDeliveryDate: pincodeInfo.estimatedDeliveryDate,
      createdIp: extractClientIp(request),
    };

    const checkoutToken = signPendingOnlineCheckoutToken(pendingPayload);

    // Best-effort backup in pending_online_checkouts so Razorpay webhook can also recover
    // paid orders even if the browser closes before /api/checkout/verify finishes.
    try {
      await service.from('pending_online_checkouts').upsert(
        {
          razorpay_order_id: razorpayOrder.id,
          payload: pendingPayload,
          created_at: new Date().toISOString(),
        },
        { onConflict: 'razorpay_order_id' }
      );
    } catch {
      // Safe fallback: signed checkoutToken carries the full verified payload
    }

    return NextResponse.json({
      razorpayOrderId: razorpayOrder.id,
      amountPaise: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      keyId: rzpConfig.keyId,
      totals,
      checkoutToken,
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
