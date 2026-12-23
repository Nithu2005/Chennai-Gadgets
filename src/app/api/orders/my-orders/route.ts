import { NextResponse } from 'next/server';
import { readVerifiedCustomerFromCookies } from '@/lib/auth/customer-otp';
import { getCourierTrackingUrl } from '@/lib/couriers';
import { fetchOrderCouponSummary } from '@/lib/coupons/post-purchase';
import { enforceTrackRateLimit, extractClientIp } from '@/lib/orders/server';
import {
  createOrderReceiptToken,
  verifyOrderReceiptToken,
} from '@/lib/razorpay';
import {
  createServerSupabaseClient,
  createServiceRoleClient,
} from '@/lib/supabase/server';
import type { Coupon, OrderRecord } from '@/types/store';

interface ReceiptInput {
  orderNumber: string;
  receiptToken: string;
}

const PUBLIC_ORDER_FIELDS =
  'id, order_number, customer_name, customer_phone, customer_email, shipping_address, city, state, pincode, items, subtotal, coupon_code, coupon_discount, prepaid_discount, discount_amount, shipping_charge, delivery_charge, total_amount, total, payment_method, payment_status, order_status, courier_name, tracking_number, estimated_delivery_date, created_at';

export async function POST(request: Request) {
  let body: {
    receipts?: unknown;
    lookupOrderNumber?: unknown;
    lookupPhone?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const service = createServiceRoleClient();
  if (!service) {
    return NextResponse.json(
      { error: 'Order service is temporarily unavailable.' },
      { status: 503 }
    );
  }

  // 1) Optional direct lookup by Order ID + 10-digit Phone (adds order into My Orders)
  const lookupOrderNumber =
    typeof body.lookupOrderNumber === 'string'
      ? body.lookupOrderNumber.trim().toUpperCase()
      : '';
  const lookupPhone =
    typeof body.lookupPhone === 'string'
      ? body.lookupPhone.replace(/\D/g, '').slice(-10)
      : '';

  let newlyVerifiedReceipt: {
    orderNumber: string;
    receiptToken: string;
    phone: string;
  } | null = null;
  let lookupError: string | null = null;

  if (lookupOrderNumber || lookupPhone) {
    if (!lookupOrderNumber || !/^[6-9][0-9]{9}$/.test(lookupPhone)) {
      return NextResponse.json(
        {
          error:
            'Enter a valid Order ID (e.g. CG-10001) and 10-digit mobile number.',
        },
        { status: 400 }
      );
    }

    const rateCheck = await enforceTrackRateLimit({
      ip: extractClientIp(request),
      orderNumber: lookupOrderNumber,
    });
    if (!rateCheck.ok) {
      return NextResponse.json({ error: rateCheck.error }, { status: 429 });
    }

    const { data: matchedOrder } = await service
      .from('orders')
      .select(PUBLIC_ORDER_FIELDS)
      .eq('order_number', lookupOrderNumber)
      .eq('customer_phone', lookupPhone)
      .maybeSingle();

    if (!matchedOrder) {
      lookupError = 'No order found matching that Order ID and phone number.';
    } else {
      newlyVerifiedReceipt = {
        orderNumber: matchedOrder.order_number,
        receiptToken: createOrderReceiptToken(matchedOrder.order_number),
        phone: lookupPhone,
      };
    }
  }

  // 2) Verify all device-saved receipt tokens using constant-time HMAC check
  const rawReceipts = Array.isArray(body.receipts) ? body.receipts : [];
  const verifiedOrderNumbers = new Set<string>();

  for (const r of rawReceipts.slice(0, 40)) {
    if (!r || typeof r !== 'object') continue;
    const rec = r as Partial<ReceiptInput>;
    const orderNumber =
      typeof rec.orderNumber === 'string'
        ? rec.orderNumber.trim().toUpperCase()
        : '';
    const receiptToken =
      typeof rec.receiptToken === 'string' ? rec.receiptToken.trim() : '';
    if (orderNumber && verifyOrderReceiptToken(orderNumber, receiptToken)) {
      verifiedOrderNumbers.add(orderNumber);
    }
  }

  if (newlyVerifiedReceipt) {
    verifiedOrderNumbers.add(newlyVerifiedReceipt.orderNumber);
  }

  // 3) Include orders belonging to signed-in email customer OR verified Mobile OTP session
  let signedInUserId: string | null = null;
  let signedInEmail: string | null = null;
  try {
    const supabase = createServerSupabaseClient();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        signedInUserId = data.user.id;
        signedInEmail = data.user.email?.trim() || null;
      }
    }
  } catch {
    // Guest flow continues cleanly
  }

  const verifiedOtpCustomer = readVerifiedCustomerFromCookies();
  const signedInPhone = verifiedOtpCustomer?.phone || null;

  const orderMap = new Map<string, OrderRecord>();

  if (verifiedOrderNumbers.size > 0) {
    const { data: receiptRows } = await service
      .from('orders')
      .select(PUBLIC_ORDER_FIELDS)
      .in('order_number', Array.from(verifiedOrderNumbers))
      .order('created_at', { ascending: false });

    if (Array.isArray(receiptRows)) {
      for (const row of receiptRows) {
        orderMap.set(row.id, row as OrderRecord);
      }
    }
  }

  if (signedInPhone) {
    const { data: phoneRows } = await service
      .from('orders')
      .select(PUBLIC_ORDER_FIELDS)
      .eq('customer_phone', signedInPhone)
      .order('created_at', { ascending: false })
      .limit(40);

    if (Array.isArray(phoneRows)) {
      for (const row of phoneRows) {
        orderMap.set(row.id, row as OrderRecord);
      }
    }
  }

  if (signedInUserId || signedInEmail) {
    let query = service
      .from('orders')
      .select(PUBLIC_ORDER_FIELDS)
      .order('created_at', { ascending: false })
      .limit(40);

    if (signedInUserId && signedInEmail) {
      query = query.or(
        `user_id.eq.${signedInUserId},customer_email.ilike.${signedInEmail}`
      );
    } else if (signedInUserId) {
      query = query.eq('user_id', signedInUserId);
    } else if (signedInEmail) {
      query = query.ilike('customer_email', signedInEmail);
    }

    const { data: accountRows } = await query;
    if (Array.isArray(accountRows)) {
      for (const row of accountRows) {
        orderMap.set(row.id, row as OrderRecord);
      }
    }
  }

  const orders = Array.from(orderMap.values()).sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  // Enrich with earned coupon & tracking URL without N+1 failure risk
  const enriched = await Promise.all(
    orders.map(async (ord) => {
      let earnedCoupon: Coupon | null = null;
      try {
        const couponRes = await fetchOrderCouponSummary(service, ord.id);
        if (couponRes.earnedCoupon && couponRes.earnedCoupon.status !== 'voided') {
          earnedCoupon = couponRes.earnedCoupon;
        }
      } catch {
        earnedCoupon = null;
      }

      return {
        ...ord,
        receiptToken: createOrderReceiptToken(ord.order_number),
        trackingUrl: getCourierTrackingUrl(ord.courier_name, ord.tracking_number),
        earnedCoupon,
      };
    })
  );

  return NextResponse.json({
    orders: enriched,
    signedInEmail,
    signedInPhone,
    newlyVerifiedReceipt,
    lookupError,
  });
}
