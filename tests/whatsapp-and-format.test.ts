import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import {
  calculateOrderTotals,
  DEFAULT_STORE_SETTINGS,
} from '@/lib/pricing';
import { verifyRazorpaySignature } from '@/lib/razorpay';
import {
  buildCartWhatsAppMessage,
  buildSingleProductWhatsAppMessage,
  buildWhatsAppUrl,
  buildWhatsAppWebUrl,
  isMobileUserAgent,
} from '@/lib/whatsapp';
import { getNewArrivalsList } from '@/lib/new-arrivals';
import {
  getProductCanonicalPath,
  normalizeSpecifications,
  resolveCategory,
  validateProductPayload,
} from '@/lib/validation/product';
import type { Product } from '@/types/product';

const SAMPLE_WATCH: Product = {
  id: '11111111-1111-4111-8111-111111111111',
  name: "Men's Silver Digital Sports Watch with Stainless Steel Strap",
  slug: 'mens-silver-digital-sports-watch',
  price: 160,
  mrp: 399,
  category: "Men's Watches",
  sub_category: "Men's Watches",
  watch_gender: 'Men',
  brand: 'Generic',
  colour: 'Silver',
  description: 'Retro-style digital watch with stainless steel strap. Free size.',
  image_url: '/images/products/silver-digital-watch.jpg',
  extra_images: [],
  images: ['/images/products/silver-digital-watch.jpg'],
  specifications: {
    'Display Type': 'Digital (alarm, chrono, light, 12/24h)',
    'Strap Material': 'Stainless Steel',
  },
  warranty: '7 Days Replacement',
  tags: ['Best Seller'],
  offer_ends_at: null,
  popularity_score: 90,
  stock_count: 25,
  is_placeholder: false,
  show_in_new_arrivals: true,
  rating_avg: 0,
  rating_count: 0,
  in_stock: true,
  created_at: '2026-12-13T00:00:00Z',
};

const SAMPLE_ANALOG: Product = {
  ...SAMPLE_WATCH,
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Men Luxury Silver Stainless Steel Analog Watch with Black Dial',
  slug: 'men-luxury-silver-stainless-steel-analog-watch',
  price: 288,
  mrp: null,
};

describe('Indian currency formatting, canonical URLs, and discounts', () => {
  it('formats prices using Indian numbering system', () => {
    expect(formatINR(160)).toBe('₹160');
    expect(formatINR(1999)).toBe('₹1,999');
    expect(formatINR(100000)).toBe('₹1,00,000');
  });

  it('computes discount percentage and canonical clean URLs', () => {
    expect(calculateDiscountPercent(160, 399)).toBe(60);
    expect(calculateDiscountPercent(288, null)).toBeNull();
    expect(getProductCanonicalPath(SAMPLE_WATCH)).toBe(
      '/men-watches/mens-silver-digital-sports-watch'
    );
  });
});

describe('25% Prepaid Discount & Razorpay Signature Verification', () => {
  it('applies 25% prepaid discount on prepaid orders and 0 on WhatsApp/COD', () => {
    const items = [{ product: { ...SAMPLE_WATCH, price: 1000 }, quantity: 1 }];
    const prepaid = calculateOrderTotals({
      items,
      settings: DEFAULT_STORE_SETTINGS,
      paymentMethod: 'prepaid',
    });
    expect(prepaid.subtotal).toBe(1000);
    expect(prepaid.prepaidDiscount).toBe(250);
    expect(prepaid.shippingCharge).toBe(0); // 750 >= 499 free shipping
    expect(prepaid.total).toBe(750);

    const cod = calculateOrderTotals({
      items,
      settings: DEFAULT_STORE_SETTINGS,
      paymentMethod: 'whatsapp_cod',
    });
    expect(cod.prepaidDiscount).toBe(0);
    expect(cod.total).toBe(1000);
  });

  it('verifies valid Razorpay HMAC-SHA256 signature and rejects tampered ones', () => {
    const secret = 'rzp_test_secret_123';
    const orderId = 'order_Test123';
    const paymentId = 'pay_Test456';
    const sig = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    expect(
      verifyRazorpaySignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: sig,
        secretOverride: secret,
      })
    ).toBe(true);

    expect(
      verifyRazorpaySignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: '0'.repeat(sig.length),
        secretOverride: secret,
      })
    ).toBe(false);
  });
});

describe('WhatsApp URL builder and short plain messages', () => {
  it('detects Android/iOS as mobile and builds whatsapp://send vs api.whatsapp.com', () => {
    expect(isMobileUserAgent('Mozilla/5.0 (Linux; Android 14)')).toBe(true);
    expect(isMobileUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5)')).toBe(true);
    expect(isMobileUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe(false);

    const msg = buildSingleProductWhatsAppMessage(
      SAMPLE_WATCH,
      2,
      'https://chennai-gadgets.vercel.app/product/11111111-1111-4111-8111-111111111111'
    );
    expect(buildWhatsAppUrl(msg, true).startsWith('whatsapp://send?phone=917305142434&text=')).toBe(true);
    expect(buildWhatsAppUrl(msg, false).startsWith('https://api.whatsapp.com/send?phone=917305142434&text=')).toBe(true);
    expect(buildWhatsAppWebUrl(msg)).not.toContain('wa.me');
  });

  it('formats short cart order message with one line per item plus total', () => {
    const msg = buildCartWhatsAppMessage([
      { product: SAMPLE_WATCH, quantity: 2 },
      { product: SAMPLE_ANALOG, quantity: 1 },
    ]);
    expect(msg).toContain('Total: ₹608');
    expect(msg.trimEnd().endsWith('Name & address:')).toBe(true);
  });
});

describe('Server-side product validation', () => {
  it('validates product payloads and normalizes specs', () => {
    const result = validateProductPayload({
      name: 'Wireless Earbuds Pro',
      price: 1499,
      mrp: 2499,
      category: 'Earbuds',
      brand: 'Chennai Audio',
      colour: 'White',
      image_url: 'https://example.supabase.co/storage/v1/object/public/product-images/a.jpg',
      specifications: { Battery: '36 Hours' },
      tags: ['Best Seller'],
      in_stock: true,
    });
    expect(result.ok).toBe(true);
    expect(normalizeSpecifications([{ key: ' Size ', value: ' Free Size ' }])).toEqual({
      Size: 'Free Size',
    });
  });

  it("maps legacy 'Watches' rows to Men's Watches or Women's Watches", () => {
    expect(resolveCategory('Watches', 'Women', 'Rose Gold Watch')).toBe("Women's Watches");
    expect(resolveCategory('Watches', 'Men', 'Silver Watch')).toBe("Men's Watches");
    expect(resolveCategory("Women's Watches")).toBe("Women's Watches");
  });

  it('populates New Arrivals automatically newest-first while respecting toggle and 12-item cap', () => {
    const products: Product[] = Array.from({ length: 15 }, (_, idx) => ({
      ...SAMPLE_WATCH,
      id: `00000000-0000-4000-8000-${String(idx).padStart(12, '0')}`,
      name: `Product ${idx}`,
      show_in_new_arrivals: idx !== 14,
      created_at: new Date(Date.now() - (20 - idx) * 86_400_000 * 4).toISOString(),
    }));
    const list = getNewArrivalsList(products, 12);
    expect(list.some((p) => p.name === 'Product 14')).toBe(false);
    expect(list[0].name).toBe('Product 13');
    expect(list.length).toBe(12);
  });

  it('allows up to 5 images per product and rejects a 6th image', () => {
    const fiveUrls = [
      'https://example.supabase.co/storage/v1/object/public/product-images/1.jpg',
      'https://example.supabase.co/storage/v1/object/public/product-images/2.jpg',
      'https://example.supabase.co/storage/v1/object/public/product-images/3.jpg',
      'https://example.supabase.co/storage/v1/object/public/product-images/4.jpg',
      'https://example.supabase.co/storage/v1/object/public/product-images/5.jpg',
    ];
    const ok5 = validateProductPayload({
      name: 'Multi Photo Watch',
      price: 299,
      category: "Women's Watches",
      images: fiveUrls,
      in_stock: true,
    });
    expect(ok5.ok).toBe(true);
    if (ok5.ok) {
      expect(ok5.data.images).toEqual(fiveUrls);
      expect(ok5.data.image_url).toBe(fiveUrls[0]);
      expect(ok5.data.extra_images).toEqual(fiveUrls.slice(1));
    }

    const reject6 = validateProductPayload({
      name: 'Too Many Photos Watch',
      price: 299,
      category: "Women's Watches",
      images: [
        ...fiveUrls,
        'https://example.supabase.co/storage/v1/object/public/product-images/6.jpg',
      ],
      in_stock: true,
    });
    expect(reject6.ok).toBe(false);
    if (!reject6.ok) {
      expect(reject6.error).toContain('Maximum 5 photos');
    }
  });
});
