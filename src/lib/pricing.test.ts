import { describe, expect, it } from 'vitest';
import {
  calculateOrderTotals,
  DEFAULT_STORE_SETTINGS,
} from '@/lib/pricing';
import type { CartItem, Product } from '@/types/product';
import type { Coupon } from '@/types/store';

function makeProduct(price: number, id = 'prod-1'): Product {
  return {
    id,
    name: `Product ${id}`,
    slug: `product-${id}`,
    price,
    mrp: price,
    category: "Men's Watches",
    sub_category: '',
    watch_gender: 'Men',
    brand: 'Chennai Gadgets',
    colour: 'Silver',
    description: 'Test product',
    image_url: '/placeholder.png',
    extra_images: [],
    images: ['/placeholder.png'],
    specifications: {},
    warranty: '1 Year',
    tags: [],
    offer_ends_at: null,
    popularity_score: 0,
    stock_count: 10,
    is_placeholder: false,
    rating_avg: 4.5,
    rating_count: 1,
    show_in_new_arrivals: false,
    in_stock: true,
    created_at: new Date().toISOString(),
  };
}

function makeItem(price: number, quantity = 1, id = 'prod-1'): CartItem {
  return {
    product: makeProduct(price, id),
    quantity,
  };
}

describe('Shipping charge ₹90 and free shipping at ₹599+', () => {
  it('uses default ₹90 shipping and ₹599 free threshold', () => {
    expect(DEFAULT_STORE_SETTINGS.shipping_charge).toBe(90);
    expect(DEFAULT_STORE_SETTINGS.free_shipping_limit).toBe(599);
  });

  it('charges ₹90 when product subtotal is ₹598 (COD)', () => {
    const totals = calculateOrderTotals({
      items: [makeItem(598)],
      paymentMethod: 'cod',
    });
    expect(totals.productSubtotalAfterDiscounts).toBe(598);
    expect(totals.shippingCharge).toBe(90);
    expect(totals.deliveryCharge).toBe(90);
    expect(totals.amountForFreeShipping).toBe(1);
    expect(totals.total).toBe(688);
    expect(totals.totalPaise).toBe(68800);
  });

  it('gives FREE shipping when product subtotal is ₹599 (COD)', () => {
    const totals = calculateOrderTotals({
      items: [makeItem(599)],
      paymentMethod: 'cod',
    });
    expect(totals.productSubtotalAfterDiscounts).toBe(599);
    expect(totals.shippingCharge).toBe(0);
    expect(totals.deliveryCharge).toBe(0);
    expect(totals.amountForFreeShipping).toBe(0);
    expect(totals.total).toBe(599);
  });

  it('gives FREE shipping when product subtotal is ₹600 (COD)', () => {
    const totals = calculateOrderTotals({
      items: [makeItem(600)],
      paymentMethod: 'cod',
    });
    expect(totals.productSubtotalAfterDiscounts).toBe(600);
    expect(totals.shippingCharge).toBe(0);
    expect(totals.total).toBe(600);
  });

  it('calculates ₹288 product COD -> ₹378 and Prepaid (₹216) -> ₹306', () => {
    const cod = calculateOrderTotals({
      items: [makeItem(288)],
      paymentMethod: 'cod',
    });
    expect(cod.subtotal).toBe(288);
    expect(cod.prepaidDiscount).toBe(0);
    expect(cod.shippingCharge).toBe(90);
    expect(cod.total).toBe(378);

    const online = calculateOrderTotals({
      items: [makeItem(288)],
      paymentMethod: 'online',
    });
    expect(online.subtotal).toBe(288);
    expect(online.prepaidDiscount).toBe(72); // 25% of 288
    expect(online.productSubtotalAfterDiscounts).toBe(216);
    expect(online.shippingCharge).toBe(90);
    expect(online.total).toBe(306);
  });

  it('calculates ₹800 prepaid (₹600 after 25%) -> FREE shipping, total ₹600', () => {
    const online = calculateOrderTotals({
      items: [makeItem(800)],
      paymentMethod: 'online',
    });
    expect(online.prepaidDiscount).toBe(200);
    expect(online.productSubtotalAfterDiscounts).toBe(600);
    expect(online.shippingCharge).toBe(0);
    expect(online.total).toBe(600);
  });

  it('applies ₹90 shipping when a coupon drops subtotal below ₹599 (COD and Prepaid)', () => {
    const flat50: Coupon = {
      id: 'c-50',
      code: 'CG-TEST50',
      discount_type: 'flat',
      discount_value: 50,
      min_order: 500,
      max_discount: null,
      is_active: true,
      expires_at: null,
      used_count: 0,
      usage_limit: 1,
      status: 'active',
      created_at: new Date().toISOString(),
    };

    const cod = calculateOrderTotals({
      items: [makeItem(600)],
      coupon: flat50,
      paymentMethod: 'cod',
    });
    expect(cod.couponDiscount).toBe(50);
    expect(cod.productSubtotalAfterDiscounts).toBe(550);
    expect(cod.shippingCharge).toBe(90);
    expect(cod.total).toBe(640);

    const online = calculateOrderTotals({
      items: [makeItem(800)],
      coupon: flat50,
      paymentMethod: 'online',
    });
    expect(online.prepaidDiscount).toBe(200);
    expect(online.couponDiscount).toBe(50);
    expect(online.productSubtotalAfterDiscounts).toBe(550);
    expect(online.shippingCharge).toBe(90);
    expect(online.total).toBe(640);
  });
});
