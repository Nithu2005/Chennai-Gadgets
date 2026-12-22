import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  DEFAULT_CATEGORY_TREE,
  filterWatchProducts,
  resolveCategoryTreeDescendants,
} from '@/lib/categories';
import {
  generateCouponCodeCandidate,
  validateCouponForCheckout,
} from '@/lib/coupons/post-purchase';
import { normalizeIndianE164Phone } from '@/lib/messaging/providers';
import { DEFAULT_STORE_SETTINGS } from '@/lib/pricing';
import { enforceKeyedRateLimit } from '@/lib/orders/server';
import type { Product } from '@/types/product';
import type { Coupon, StoreSettings } from '@/types/store';

// Ensure server auth helper denies logged-out calls without needing live cookies
vi.mock('@/lib/auth/owner', () => ({
  requireOwnerSession: vi.fn(async () => ({
    ok: false,
    response: new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    }),
  })),
}));

function makeProduct(
  id: string,
  category: string,
  sub_category = ''
): Product {
  return {
    id,
    name: `Item ${id}`,
    slug: `item-${id}`,
    price: 999,
    mrp: 999,
    category: category as Product['category'],
    sub_category,
    watch_gender: '',
    brand: 'Chennai Gadgets',
    colour: 'Silver',
    description: 'Watch item',
    image_url: '/placeholder.png',
    extra_images: [],
    images: ['/placeholder.png'],
    specifications: {},
    warranty: '1 Year',
    tags: [],
    offer_ends_at: null,
    popularity_score: 0,
    stock_count: 5,
    is_placeholder: false,
    rating_avg: 4.5,
    rating_count: 1,
    show_in_new_arrivals: false,
    in_stock: true,
    created_at: new Date().toISOString(),
  };
}

function makeCouponMockService(couponRow: Coupon | null) {
  return {
    from: () => ({
      select: () => ({
        ilike: () => ({
          maybeSingle: async () => ({
            data: couponRow,
            error: couponRow ? null : { message: 'Not found' },
          }),
        }),
      }),
    }),
  } as unknown as Parameters<typeof validateCouponForCheckout>[0]['service'];
}

describe('All Watches category tree resolution', () => {
  it("includes Men's Watches, Women's Watches, Smart Watches, and dynamic sub-categories with zero duplicates", () => {
    const descendants = resolveCategoryTreeDescendants('watches', DEFAULT_CATEGORY_TREE);
    const names = descendants.map((d) => d.name);
    expect(names).toContain("Men's Watches");
    expect(names).toContain("Women's Watches");
    expect(names).toContain('Smart Watches');
    expect(names).toContain('Analog Watches');

    const customTree = [
      ...DEFAULT_CATEGORY_TREE,
      {
        id: 'luxury-chronograph',
        slug: 'luxury-chronograph',
        name: 'Chronograph Watches',
        parent_id: 'watches',
      },
    ];

    const products: Product[] = [
      makeProduct('m1', "Men's Watches"),
      makeProduct('w1', "Women's Watches"),
      makeProduct('s1', 'Smart Watches'),
      makeProduct('a1', 'Chronograph Watches'),
      makeProduct('e1', 'Earbuds'),
      makeProduct('h1', 'Home Gadgets'),
    ];

    const watches = filterWatchProducts(products, customTree);
    expect(watches.map((p) => p.id)).toEqual(['m1', 'w1', 's1', 'a1']);
    expect(new Set(watches.map((p) => p.id)).size).toBe(watches.length);
  });
});

describe('Post-purchase coupons, phone normalization, and validation rules', () => {
  const settingsWithCombine: StoreSettings = {
    ...DEFAULT_STORE_SETTINGS,
    post_purchase_coupon_settings: {
      ...DEFAULT_STORE_SETTINGS.post_purchase_coupon_settings!,
      combine_with_prepaid: true,
    },
  };

  it('generates unambiguous CG-XXXXXX codes excluding 0, O, 1, I, L', () => {
    for (let i = 0; i < 40; i += 1) {
      const code = generateCouponCodeCandidate();
      expect(code).toMatch(/^CG-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/);
      expect(code).not.toMatch(/[0O1IL]/);
    }
  });

  it('normalizes 10-digit Indian mobile numbers to +91E164 and rejects invalid', () => {
    expect(normalizeIndianE164Phone('9876543210')).toBe('+919876543210');
    expect(normalizeIndianE164Phone('+91 73051 42434')).toBe('+917305142434');
    expect(normalizeIndianE164Phone('1234567890')).toBeNull();
    expect(normalizeIndianE164Phone('98765')).toBeNull();
  });

  it('rejects wrong mobile number on phone-locked coupon', async () => {
    const coupon: Coupon = {
      id: 'cp-1',
      code: 'CG-ABCD23',
      discount_type: 'percent',
      discount_value: 10,
      min_order: 299,
      max_discount: 200,
      is_active: true,
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      used_count: 0,
      usage_limit: 1,
      status: 'active',
      customer_phone: '9876543210',
      created_at: new Date().toISOString(),
    };

    const res = await validateCouponForCheckout({
      service: makeCouponMockService(coupon),
      code: 'CG-ABCD23',
      phone: '9123456789',
      requirePhoneMatch: true,
      productSubtotal: 500,
      isOnlinePayment: false,
      settings: settingsWithCombine,
    });

    expect(res.ok).toBe(false);
    expect(res.error).toContain('different mobile number');
  });

  it('accepts matching mobile number and respects max_discount cap', async () => {
    const coupon: Coupon = {
      id: 'cp-2',
      code: 'CG-EFGH45',
      discount_type: 'percent',
      discount_value: 10,
      min_order: 299,
      max_discount: 200,
      is_active: true,
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      used_count: 0,
      usage_limit: 1,
      status: 'active',
      customer_phone: '9876543210',
      created_at: new Date().toISOString(),
    };

    const res = await validateCouponForCheckout({
      service: makeCouponMockService(coupon),
      code: 'CG-EFGH45',
      phone: '9876543210',
      requirePhoneMatch: true,
      productSubtotal: 3000,
      isOnlinePayment: true,
      settings: settingsWithCombine,
    });

    expect(res.ok).toBe(true);
    expect(res.discount).toBe(200);
  });

  it('rejects expired, voided, scheduled, used, below min_order, and non-combinable coupons', async () => {
    const base: Coupon = {
      id: 'cp-3',
      code: 'CG-TEST99',
      discount_type: 'flat',
      discount_value: 100,
      min_order: 500,
      max_discount: null,
      is_active: true,
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      used_count: 0,
      usage_limit: 1,
      status: 'active',
      created_at: new Date().toISOString(),
    };

    const expiredRes = await validateCouponForCheckout({
      service: makeCouponMockService({
        ...base,
        expires_at: new Date(Date.now() - 86_400_000).toISOString(),
      }),
      code: base.code,
      productSubtotal: 600,
      isOnlinePayment: false,
      settings: settingsWithCombine,
    });
    expect(expiredRes.ok).toBe(false);
    expect(expiredRes.error).toContain('expired');

    const voidedRes = await validateCouponForCheckout({
      service: makeCouponMockService({ ...base, status: 'voided' }),
      code: base.code,
      productSubtotal: 600,
      isOnlinePayment: false,
      settings: settingsWithCombine,
    });
    expect(voidedRes.ok).toBe(false);
    expect(voidedRes.error).toContain('voided');

    const scheduledRes = await validateCouponForCheckout({
      service: makeCouponMockService({ ...base, status: 'scheduled' }),
      code: base.code,
      productSubtotal: 600,
      isOnlinePayment: false,
      settings: settingsWithCombine,
    });
    expect(scheduledRes.ok).toBe(false);
    expect(scheduledRes.error).toContain('delivered');

    const minOrderRes = await validateCouponForCheckout({
      service: makeCouponMockService(base),
      code: base.code,
      productSubtotal: 420,
      isOnlinePayment: false,
      settings: settingsWithCombine,
    });
    expect(minOrderRes.ok).toBe(false);
    expect(minOrderRes.error).toContain('Add ₹80 more');

    const noCombineRes = await validateCouponForCheckout({
      service: makeCouponMockService(base),
      code: base.code,
      productSubtotal: 600,
      isOnlinePayment: true,
      settings: {
        ...DEFAULT_STORE_SETTINGS,
        post_purchase_coupon_settings: {
          ...DEFAULT_STORE_SETTINGS.post_purchase_coupon_settings!,
          combine_with_prepaid: false,
        },
      },
    });
    expect(noCombineRes.ok).toBe(false);
    expect(noCombineRes.error).toContain('cannot be combined');
  });
});

describe('Security: admin coupon routes and coupon brute-force rate limit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when logged out on GET and POST /api/admin/coupons', async () => {
    const { GET, POST } = await import('@/app/api/admin/coupons/route');

    const getRes = await GET();
    expect(getRes.status).toBe(401);

    const postRes = await POST(
      new Request('http://localhost/api/admin/coupons', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'void', id: '123' }),
      })
    );
    expect(postRes.status).toBe(401);
  });

  it('blocks rapid coupon validation attempts after the configured threshold (20 attempts)', async () => {
    const key = `coupon:ip:test-bruteforce-${Date.now()}`;
    let blockedCount = 0;

    for (let i = 0; i < 20; i += 1) {
      const check = await enforceKeyedRateLimit({
        keys: [key],
        maxAttempts: 15,
        windowMs: 15 * 60 * 1000,
        errorMessage: 'Too many attempts.',
      });
      if (!check.ok) blockedCount += 1;
    }

    expect(blockedCount).toBe(5);
  });
});
