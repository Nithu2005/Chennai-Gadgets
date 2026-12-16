import { SITE_CONFIG } from '@/lib/siteConfig';
import type { CartItem, ProductCategory } from '@/types/product';
import type { Coupon, PaymentMethod, StoreSettings } from '@/types/store';

export interface PriceBreakdown {
  subtotal: number;
  couponDiscount: number;
  prepaidDiscount: number;
  shippingCharge: number;
  total: number;
  totalSavings: number;
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  id: 1,
  announcements: [
    'Extra 25% OFF on prepaid orders',
    `Order on WhatsApp ${SITE_CONFIG.phoneDisplay}`,
    'Fast Delivery across India',
  ],
  prepaid_discount_percent: 25,
  prepaid_eligible_categories: [
    "Men's Watches",
    "Women's Watches",
    'Smart Watches',
    'Earbuds',
    'Headphones',
    'Accessories',
    'Home Gadgets',
  ],
  prepaid_max_discount: null,
  shipping_charge: 49,
  free_shipping_limit: 499,
  whatsapp_number: SITE_CONFIG.phoneDisplay,
  shop_address: SITE_CONFIG.address,
  support_email: SITE_CONFIG.email,
  category_images: {},
  policies: {},
};

/**
 * Compute coupon discount in INR for a given subtotal.
 */
export function calculateCouponDiscount(
  subtotal: number,
  coupon: Coupon | null | undefined
): number {
  if (!coupon || !coupon.is_active || subtotal <= 0) return 0;
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
    return 0;
  }
  if (subtotal < coupon.min_order) return 0;

  let discount =
    coupon.discount_type === 'percent'
      ? Math.round((subtotal * coupon.discount_value) / 100)
      : coupon.discount_value;

  if (coupon.max_discount !== null && coupon.max_discount > 0) {
    discount = Math.min(discount, coupon.max_discount);
  }

  return Math.max(0, Math.min(subtotal, discount));
}

/**
 * Compute prepaid discount (default 25% OFF) based on admin settings.
 * Applied only when paymentMethod === 'prepaid'.
 */
export function calculatePrepaidDiscount(
  items: CartItem[],
  couponDiscount: number,
  settings: StoreSettings,
  paymentMethod: PaymentMethod
): number {
  if (paymentMethod !== 'prepaid' || settings.prepaid_discount_percent <= 0) {
    return 0;
  }

  const eligibleSet = new Set<ProductCategory>(
    settings.prepaid_eligible_categories ?? []
  );
  const eligibleSubtotal = items.reduce((sum, item) => {
    if (eligibleSet.size === 0 || eligibleSet.has(item.product.category)) {
      return sum + item.product.price * item.quantity;
    }
    return sum;
  }, 0);

  if (eligibleSubtotal <= 0) return 0;

  // Apply coupon proportion against subtotal before calculating prepaid discount
  const totalSubtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const eligibleAfterCoupon =
    totalSubtotal > 0
      ? Math.max(
          0,
          eligibleSubtotal - Math.round((couponDiscount * eligibleSubtotal) / totalSubtotal)
        )
      : 0;

  let discount = Math.round(
    (eligibleAfterCoupon * settings.prepaid_discount_percent) / 100
  );

  if (
    settings.prepaid_max_discount !== null &&
    settings.prepaid_max_discount > 0
  ) {
    discount = Math.min(discount, settings.prepaid_max_discount);
  }

  return Math.max(0, Math.min(eligibleAfterCoupon, discount));
}

/**
 * Calculate complete order price breakdown shared across Cart, Checkout, and Server APIs.
 */
export function calculateOrderTotals(params: {
  items: CartItem[];
  coupon?: Coupon | null;
  settings?: StoreSettings;
  paymentMethod: PaymentMethod;
}): PriceBreakdown {
  const settings = params.settings ?? DEFAULT_STORE_SETTINGS;
  const subtotal = params.items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );

  const couponDiscount = calculateCouponDiscount(subtotal, params.coupon);
  const prepaidDiscount = calculatePrepaidDiscount(
    params.items,
    couponDiscount,
    settings,
    params.paymentMethod
  );

  const afterDiscounts = Math.max(0, subtotal - couponDiscount - prepaidDiscount);
  const shippingCharge =
    afterDiscounts === 0 || afterDiscounts >= settings.free_shipping_limit
      ? 0
      : settings.shipping_charge;

  const total = afterDiscounts + shippingCharge;
  const totalSavings = couponDiscount + prepaidDiscount;

  return {
    subtotal,
    couponDiscount,
    prepaidDiscount,
    shippingCharge,
    total,
    totalSavings,
  };
}
