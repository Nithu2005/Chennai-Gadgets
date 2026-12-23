import { describe, expect, it } from 'vitest';
import {
  STANDARD_DELIVERY_DAYS,
  formatEstimatedDeliveryDate,
} from '@/lib/pincodes';
import {
  DEFAULT_STORE_SETTINGS,
  calculateOrderTotals,
} from '@/lib/pricing';
import { validateCheckoutInput } from '@/lib/orders/server';
import type { Product } from '@/types/product';

const SAMPLE_WATCH: Product = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Luxury Rose Gold Watch',
  slug: 'luxury-rose-gold-watch',
  category: "Women's Watches",
  sub_category: "Women's Watches",
  watch_gender: 'Women',
  brand: 'Generic',
  colour: 'Rose Gold',
  price: 800,
  mrp: 1499,
  description: 'Stylish watch',
  image_url: '/categories/women-watches.webp',
  extra_images: [],
  images: ['/categories/women-watches.webp'],
  specifications: {},
  warranty: '7 Days Replacement',
  tags: [],
  offer_ends_at: null,
  in_stock: true,
  stock_count: 10,
  is_placeholder: false,
  show_in_new_arrivals: false,
  rating_avg: 0,
  rating_count: 0,
  popularity_score: 90,
  created_at: '2026-01-01T00:00:00.000Z',
};

const SAMPLE_EARBUDS: Product = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'TWS Pro Earbuds',
  slug: 'tws-pro-earbuds',
  category: 'Earbuds',
  sub_category: 'Earbuds',
  watch_gender: '',
  brand: 'Generic',
  colour: 'Black',
  price: 400,
  mrp: 999,
  description: 'Wireless earbuds',
  image_url: '/categories/earbuds-headphones.webp',
  extra_images: [],
  images: ['/categories/earbuds-headphones.webp'],
  specifications: {},
  warranty: '7 Days Replacement',
  tags: [],
  offer_ends_at: null,
  in_stock: true,
  stock_count: 12,
  is_placeholder: false,
  show_in_new_arrivals: true,
  rating_avg: 0,
  rating_count: 0,
  popularity_score: 80,
  created_at: '2026-01-01T00:00:00.000Z',
};

describe('Standard Order + 3 to 4 Days Delivery Window (IST)', () => {
  it('uses 3 standard minimum delivery days', () => {
    expect(STANDARD_DELIVERY_DAYS).toBe(3);
  });

  it('adds 3 - 4 days in IST when ordered on 23 Dec 2026', () => {
    // 23 Dec 2026, 18:16 IST -> 26 Dec or 27 Dec (3 - 4 days)
    const dec23IstEvening = new Date('2026-12-23T12:46:39Z');
    const formatted = formatEstimatedDeliveryDate(STANDARD_DELIVERY_DAYS, dec23IstEvening);
    expect(formatted).toContain('26 Dec');
    expect(formatted).toContain('27 Dec');
    expect(formatted).toContain('3 - 4 days');
  });

  it('shows 27 Dec or 28 Dec (3 - 4 days) when ordered on 24 Dec 2026 IST', () => {
    const dec24Ist = new Date('2026-12-24T10:00:00+05:30');
    const formatted = formatEstimatedDeliveryDate(3, dec24Ist);
    expect(formatted).toContain('27 Dec');
    expect(formatted).toContain('28 Dec');
    expect(formatted).toContain('3 - 4 days');
  });

  it('keeps IST calendar day 23 Dec late at night (23:55 IST) -> 26 or 27 Dec without UTC shift', () => {
    // 23:55 IST is 18:25 UTC on Dec 23
    const dec23LateIst = new Date('2026-12-23T18:25:00Z');
    const formatted = formatEstimatedDeliveryDate(3, dec23LateIst);
    expect(formatted).toContain('26 Dec');
    expect(formatted).toContain('27 Dec');
    expect(formatted).toContain('3 - 4 days');
  });

  it('rolls over cleanly to 27 or 28 Dec once midnight passes in IST (00:05 IST on 24 Dec)', () => {
    // 24 Dec 00:05 IST is 23 Dec 18:35 UTC!
    const dec24EarlyIst = new Date('2026-12-23T18:35:00Z');
    const formatted = formatEstimatedDeliveryDate(3, dec24EarlyIst);
    expect(formatted).toContain('27 Dec');
    expect(formatted).toContain('28 Dec');
  });

  it('rolls cleanly across month/year boundaries (30 Dec -> 2 Jan or 3 Jan)', () => {
    const dec30Ist = new Date('2026-12-30T10:00:00+05:30');
    const formatted = formatEstimatedDeliveryDate(3, dec30Ist);
    expect(formatted).toContain('2 Jan');
    expect(formatted).toContain('3 Jan');
  });
});

describe('Multi-product cart totals & server validation', () => {
  it('combines multiple distinct products cleanly in COD and Prepaid totals', () => {
    const items = [
      { product: SAMPLE_WATCH, quantity: 1 },
      { product: SAMPLE_EARBUDS, quantity: 2 },
    ];

    const cod = calculateOrderTotals({
      items,
      settings: DEFAULT_STORE_SETTINGS,
      paymentMethod: 'cod',
    });
    expect(cod.subtotal).toBe(1600);
    expect(cod.prepaidDiscount).toBe(0);
    expect(cod.shippingCharge).toBe(0);
    expect(cod.total).toBe(1600);

    const online = calculateOrderTotals({
      items,
      settings: DEFAULT_STORE_SETTINGS,
      paymentMethod: 'online',
    });
    expect(online.subtotal).toBe(1600);
    expect(online.prepaidDiscount).toBe(400);
    expect(online.productSubtotalAfterDiscounts).toBe(1200);
    expect(online.shippingCharge).toBe(0);
    expect(online.total).toBe(1200);
  });

  it('accepts multiple distinct products in validateCheckoutInput', () => {
    const res = validateCheckoutInput({
      name: 'Kavibharathi',
      phone: '9876543210',
      email: 'test@example.com',
      houseStreet: 'No 7, 1st Gandhi St',
      areaLandmark: 'Nesapakkam',
      pincode: '600078',
      city: 'Chennai',
      state: 'Tamil Nadu',
      paymentMethod: 'online',
      items: [
        { productId: SAMPLE_WATCH.id, quantity: 1 },
        { productId: SAMPLE_EARBUDS.id, quantity: 2 },
      ],
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.items).toHaveLength(2);
    }
  });
});
