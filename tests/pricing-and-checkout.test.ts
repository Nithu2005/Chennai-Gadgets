import crypto from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  escapeHtml,
  formatISTDateTime,
} from '@/lib/email';
import {
  calculateDualPricing,
  calculateOrderTotals,
  calculatePrepaidUnitPricePaise,
  DEFAULT_STORE_SETTINGS,
} from '@/lib/pricing';
import { enforceTrackRateLimit, validateCheckoutInput } from '@/lib/orders/server';
import { verifyRazorpayWebhookSignature } from '@/lib/razorpay';
import { GET as getAdminOrders, PATCH as patchAdminOrder } from '@/app/api/admin/orders/route';
import {
  GET as getAdminOrderDetail,
  PATCH as patchAdminOrderDetail,
} from '@/app/api/admin/orders/[id]/route';
import {
  GET as getPushSubs,
  POST as savePushSub,
  PUT as sendTestPush,
} from '@/app/api/admin/push-subscriptions/route';
import { POST as verifyPaymentRoute } from '@/app/api/checkout/verify/route';
import { POST as razorpayWebhookRoute } from '@/app/api/webhooks/razorpay/route';
import type { Product } from '@/types/product';

const BASE_PRODUCT: Product = {
  id: '11111111-1111-4111-8111-111111111111',
  name: "Men's Silver Digital Sports Watch",
  slug: 'mens-silver-digital-sports-watch',
  price: 160,
  mrp: 399,
  category: "Men's Watches",
  sub_category: "Men's Watches",
  watch_gender: 'Men',
  brand: 'Generic',
  colour: 'Silver',
  description: 'Digital sports watch',
  image_url: '/images/products/silver-digital-watch.jpg',
  extra_images: [],
  images: ['/images/products/silver-digital-watch.jpg'],
  specifications: {},
  warranty: '7 Days Replacement',
  tags: [],
  offer_ends_at: null,
  popularity_score: 0,
  stock_count: 10,
  is_placeholder: false,
  show_in_new_arrivals: true,
  rating_avg: 0,
  rating_count: 0,
  in_stock: true,
  created_at: '2026-12-19T00:00:00Z',
};

describe('Integer-paise dual pricing & order totals', () => {
  it('calculates exact prepaid prices rounded to nearest rupee in integer paise', () => {
    expect(calculatePrepaidUnitPricePaise(160, 25)).toMatchObject({
      codPrice: 160,
      prepaidPrice: 120,
      savings: 40,
      basePricePaise: 16000,
      prepaidPricePaise: 12000,
    });

    expect(calculatePrepaidUnitPricePaise(288, 25)).toMatchObject({
      codPrice: 288,
      prepaidPrice: 216,
      savings: 72,
      basePricePaise: 28800,
      prepaidPricePaise: 21600,
    });

    expect(calculatePrepaidUnitPricePaise(216, 25)).toMatchObject({
      codPrice: 216,
      prepaidPrice: 162,
      savings: 54,
      basePricePaise: 21600,
      prepaidPricePaise: 16200,
    });

    // ₹1,999 * 0.75 = ₹1,499.25 -> rounds to ₹1,499
    expect(calculatePrepaidUnitPricePaise(1999, 25)).toMatchObject({
      codPrice: 1999,
      prepaidPrice: 1499,
      savings: 500,
      basePricePaise: 199900,
      prepaidPricePaise: 149900,
    });
  });

  it('respects dynamic prepaid_discount_percent from admin store settings', () => {
    const customSettings = {
      ...DEFAULT_STORE_SETTINGS,
      prepaid_discount_percent: 10,
    };
    const dual = calculateDualPricing(200, customSettings, "Men's Watches");
    expect(dual.codPrice).toBe(200);
    expect(dual.prepaidPrice).toBe(180);
    expect(dual.savings).toBe(20);
    expect(dual.discountPercent).toBe(10);
  });

  it('applies prepaid discount for online payment and 0 discount for COD', () => {
    const items = [{ product: { ...BASE_PRODUCT, price: 288 }, quantity: 2 }];
    const settings = {
      ...DEFAULT_STORE_SETTINGS,
      shipping_charge: 49,
      free_shipping_limit: 499,
    };

    const online = calculateOrderTotals({
      items,
      settings,
      paymentMethod: 'online',
    });
    expect(online.subtotal).toBe(576);
    expect(online.prepaidDiscount).toBe(144);
    expect(online.deliveryCharge).toBe(49);
    expect(online.total).toBe(481);
    expect(online.totalPaise).toBe(48100);

    const cod = calculateOrderTotals({
      items,
      settings,
      paymentMethod: 'cod',
    });
    expect(cod.subtotal).toBe(576);
    expect(cod.prepaidDiscount).toBe(0);
    expect(cod.deliveryCharge).toBe(0);
    expect(cod.total).toBe(576);
  });
});

describe('Checkout validation, Razorpay webhook & Admin Orders security', () => {
  beforeEach(() => {
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret_abc';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_xyz';
    vi.restoreAllMocks();
  });

  it('validates Indian phone numbers and required shipping fields cleanly', () => {
    const bad = validateCheckoutInput({
      name: 'K',
      phone: '1234567890',
      pincode: '1234',
      houseStreet: 'No 1',
      city: '',
      state: '',
      items: [{ productId: BASE_PRODUCT.id, quantity: 1 }],
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.fieldErrors.phone).toBeDefined();
      expect(bad.fieldErrors.pincode).toBeDefined();
      expect(bad.fieldErrors.name).toBeDefined();
    }

    const good = validateCheckoutInput({
      name: 'Karthik Kumar',
      phone: '+91 98765 43210',
      pincode: '600078',
      houseStreet: 'No. 7, 1st Gandhi Street',
      areaLandmark: 'Nesapakkam',
      city: 'Chennai',
      state: 'Tamil Nadu',
      paymentMethod: 'cod',
      items: [{ productId: BASE_PRODUCT.id, quantity: 2 }],
    });
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect(good.data.phone).toBe('9876543210');
      expect(good.data.paymentMethod).toBe('cod');
      expect(good.data.address).toContain('Nesapakkam');
    }
  });

  it('verifies Razorpay webhook HMAC signatures and rejects forged webhooks with 401', async () => {
    const raw = JSON.stringify({ event: 'payment.captured', payload: {} });
    const sig = crypto
      .createHmac('sha256', 'whsec_test_xyz')
      .update(raw)
      .digest('hex');

    expect(
      verifyRazorpayWebhookSignature({
        rawBody: raw,
        signature: sig,
      })
    ).toBe(true);

    const forgedRes = await razorpayWebhookRoute(
      new Request('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': '0'.repeat(sig.length),
        },
        body: raw,
      })
    );
    expect(forgedRes.status).toBe(401);
  });

  it('rejects tampered Razorpay verify requests with 400', async () => {
    const res = await verifyPaymentRoute(
      new Request('http://localhost/api/checkout/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber: 'CG-10001',
          razorpay_order_id: 'order_123',
          razorpay_payment_id: 'pay_456',
          razorpay_signature: 'invalid_signature',
        }),
      })
    );
    expect(res.status).toBe(400);
  });

  it('blocks unauthenticated requests to /api/admin/orders (GET & PATCH)', async () => {
    const getRes = await getAdminOrders(
      new Request('http://localhost/api/admin/orders')
    );
    expect(getRes.status).toBe(401);

    const patchRes = await patchAdminOrder(
      new Request('http://localhost/api/admin/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'order-1', order_status: 'shipped' }),
      })
    );
    expect(patchRes.status).toBe(401);

    const detailGet = await getAdminOrderDetail(
      new Request('http://localhost/api/admin/orders/order-1'),
      { params: { id: 'order-1' } }
    );
    expect(detailGet.status).toBe(401);

    const detailPatch = await patchAdminOrderDetail(
      new Request('http://localhost/api/admin/orders/order-1', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_status: 'packed' }),
      }),
      { params: { id: 'order-1' } }
    );
    expect(detailPatch.status).toBe(401);

    expect((await getPushSubs()).status).toBe(401);
    expect(
      (
        await savePushSub(
          new Request('http://localhost/api/admin/push-subscriptions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: 'https://push.example/1' }),
          })
        )
      ).status
    ).toBe(401);
    expect((await sendTestPush()).status).toBe(401);
  });

  it('escapes HTML safely in email templates and formats IST timestamps', () => {
    const escaped = escapeHtml('<script>alert("xss")</script>');
    expect(escaped).not.toContain('<script>');
    expect(escaped).toContain('&lt;script&gt;');
    expect(formatISTDateTime('2026-12-20T05:00:00Z')).toContain('IST');
  });

  it('rate-limits excessive order tracking attempts safely', async () => {
    const orderNum = `CG-${Date.now()}`;
    for (let i = 0; i < 15; i += 1) {
      const okRes = await enforceTrackRateLimit({
        ip: '198.51.100.25',
        orderNumber: orderNum,
      });
      expect(okRes.ok).toBe(true);
    }
    const blocked = await enforceTrackRateLimit({
      ip: '198.51.100.25',
      orderNumber: orderNum,
    });
    expect(blocked.ok).toBe(false);
  });

  it('signs and verifies pending online checkout tokens without creating an unpaid order', async () => {
    const { signPendingOnlineCheckoutToken, verifyPendingOnlineCheckoutToken } =
      await import('@/lib/orders/online-checkout');

    const token = signPendingOnlineCheckoutToken({
      razorpayOrderId: 'order_ABC123',
      input: {
        name: 'Ravi Kumar',
        phone: '9876543210',
        email: 'ravi@example.com',
        pincode: '600078',
        houseStreet: 'No 7',
        areaLandmark: 'Nesapakkam',
        address: 'No 7, Nesapakkam',
        city: 'Chennai',
        state: 'Tamil Nadu',
        marketingConsent: false,
        consentMessages: false,
        paymentMethod: 'online',
        couponCode: '',
        expectedTotal: 216,
        userId: null,
        items: [{ productId: 'p1', quantity: 1 }],
      },
      snapshots: [],
      totals: {
        subtotal: 288,
        couponDiscount: 0,
        prepaidDiscount: 72,
        discountAmount: 72,
        deliveryCharge: 90,
        total: 306,
        totalPaise: 30600,
      },
      couponId: null,
      couponCode: '',
      estimatedDeliveryDate: 'Thu, 24 Dec',
      createdIp: '127.0.0.1',
    });

    const verified = verifyPendingOnlineCheckoutToken(token, 'order_ABC123');
    expect(verified).not.toBeNull();
    expect(verified?.totals.total).toBe(306);
    expect(verifyPendingOnlineCheckoutToken(token, 'order_WRONG')).toBeNull();
    expect(verifyPendingOnlineCheckoutToken(`${token}tamper`, 'order_ABC123')).toBeNull();
  });
});
