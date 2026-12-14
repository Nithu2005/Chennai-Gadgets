import { describe, expect, it } from 'vitest';
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import {
  buildCartWhatsAppMessage,
  buildSingleProductWhatsAppMessage,
  buildWhatsAppUrl,
} from '@/lib/whatsapp';
import {
  normalizeSpecifications,
  validateProductPayload,
} from '@/lib/validation/product';
import type { Product } from '@/types/product';

const SAMPLE_WATCH: Product = {
  id: '11111111-1111-4111-8111-111111111111',
  name: "Men's Silver Digital Sports Watch with Stainless Steel Strap",
  price: 160,
  mrp: 399,
  category: 'Watches',
  brand: 'Generic',
  description: 'Retro-style digital watch with stainless steel strap. Free size.',
  image_url: '/images/products/silver-digital-watch.jpg',
  extra_images: [],
  specifications: {
    'Display Type': 'Digital (alarm, chrono, light, 12/24h)',
    'Strap Material': 'Stainless Steel',
  },
  in_stock: true,
  created_at: '2026-12-13T00:00:00Z',
};

const SAMPLE_ANALOG: Product = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Men Luxury Silver Stainless Steel Analog Watch with Black Dial',
  price: 288,
  mrp: null,
  category: 'Watches',
  brand: '',
  description: 'Chronograph-style dial with date display.',
  image_url: '/images/products/luxury-analog-watch.jpg',
  extra_images: [],
  specifications: {},
  in_stock: true,
  created_at: '2026-12-13T00:00:00Z',
};

describe('Indian currency formatting and discounts', () => {
  it('formats prices using Indian numbering system', () => {
    expect(formatINR(160)).toBe('₹160');
    expect(formatINR(1999)).toBe('₹1,999');
    expect(formatINR(100000)).toBe('₹1,00,000');
  });

  it('computes discount percentage when MRP > price', () => {
    expect(calculateDiscountPercent(160, 399)).toBe(60);
    expect(calculateDiscountPercent(288, null)).toBeNull();
    expect(calculateDiscountPercent(500, 400)).toBeNull();
  });
});

describe('WhatsApp checkout link generation', () => {
  it('formats Buy Now message with name, price, quantity, product link, and address prompt', () => {
    const msg = buildSingleProductWhatsAppMessage(
      SAMPLE_WATCH,
      2,
      'https://chennai-gadgets.vercel.app/product/11111111-1111-4111-8111-111111111111'
    );
    expect(msg).toContain(SAMPLE_WATCH.name);
    expect(msg).toContain('₹160');
    expect(msg).toContain('Quantity: 2');
    expect(msg).toContain('Total: ₹320');
    expect(msg).toContain('https://chennai-gadgets.vercel.app/product/');
    expect(msg.trimEnd().endsWith('Name & delivery address:')).toBe(true);

    const url = buildWhatsAppUrl(msg);
    expect(url.startsWith('https://wa.me/917305142434?text=')).toBe(true);
  });

  it('formats cart order message with items, quantities, prices, grand total and address prompt', () => {
    const msg = buildCartWhatsAppMessage([
      { product: SAMPLE_WATCH, quantity: 2 },
      { product: SAMPLE_ANALOG, quantity: 1 },
    ]);

    expect(msg).toContain(SAMPLE_WATCH.name);
    expect(msg).toContain('x 2');
    expect(msg).toContain('₹320');
    expect(msg).toContain(SAMPLE_ANALOG.name);
    expect(msg).toContain('₹288');
    expect(msg).toContain('Grand Total: ₹608');
    expect(msg.trimEnd().endsWith('Name & delivery address:')).toBe(true);
  });
});

describe('Server-side product validation and specifications', () => {
  it('accepts a valid product payload with mrp, brand, extra_images, and specifications', () => {
    const result = validateProductPayload({
      name: 'Wireless Earbuds Pro',
      price: 1499,
      mrp: 2499,
      category: 'Earbuds',
      brand: 'Chennai Audio',
      description: 'Active noise cancellation',
      image_url: 'https://example.supabase.co/storage/v1/object/public/product-images/a.jpg',
      extra_images: [
        'https://example.supabase.co/storage/v1/object/public/product-images/b.jpg',
      ],
      specifications: {
        Battery: '36 Hours',
        Bluetooth: '5.3',
      },
      in_stock: true,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.mrp).toBe(2499);
      expect(result.data.brand).toBe('Chennai Audio');
      expect(result.data.extra_images).toHaveLength(1);
      expect(result.data.specifications.Battery).toBe('36 Hours');
    }
  });

  it('normalizes array and object specifications and drops blank entries', () => {
    expect(
      normalizeSpecifications([
        { key: ' Size ', value: ' Free Size ' },
        { key: '', value: 'ignored' },
      ])
    ).toEqual({ Size: 'Free Size' });
  });

  it('rejects negative prices and unknown categories', () => {
    expect(
      validateProductPayload({
        name: 'Bad Product',
        price: -50,
        category: 'Watches',
        image_url: '/images/products/silver-digital-watch.jpg',
      }).ok
    ).toBe(false);

    expect(
      validateProductPayload({
        name: 'Bad Category',
        price: 500,
        category: 'NotACategory',
        image_url: '/images/products/silver-digital-watch.jpg',
      }).ok
    ).toBe(false);
  });
});
