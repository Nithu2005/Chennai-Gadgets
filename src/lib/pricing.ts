import { SITE_CONFIG } from '@/lib/siteConfig';
import type { CartItem, ProductCategory } from '@/types/product';
import type { Coupon, OrderStatus, PaymentMethod, StoreSettings } from '@/types/store';

export interface DualUnitPricing {
  codPrice: number;
  prepaidPrice: number;
  savings: number;
  discountPercent: number;
  isEligible: boolean;
  basePricePaise: number;
  prepaidPricePaise: number;
  savingsPaise: number;
}

export interface PriceBreakdown {
  subtotal: number;
  couponDiscount: number;
  prepaidDiscount: number;
  discountAmount: number;
  productSubtotalAfterDiscounts: number;
  shippingCharge: number;
  deliveryCharge: number;
  freeShippingLimit: number;
  amountForFreeShipping: number;
  total: number;
  totalPaise: number;
  totalSavings: number;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  placed: 'Placed',
  confirmed: 'Confirmed',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export function normalizeOrderStatus(raw: unknown): OrderStatus {
  const s = String(raw ?? '').trim().toLowerCase();
  if (
    s === 'placed' ||
    s === 'confirmed' ||
    s === 'packed' ||
    s === 'shipped' ||
    s === 'delivered' ||
    s === 'cancelled'
  ) {
    return s;
  }
  return 'placed';
}

export function isOnlinePaymentMethod(
  method: PaymentMethod | 'prepaid' | 'whatsapp_cod' | string | null | undefined
): boolean {
  return method === 'online' || method === 'prepaid';
}

export function normalizePaymentMethod(raw: unknown): PaymentMethod {
  return isOnlinePaymentMethod(String(raw ?? '')) ? 'online' : 'cod';
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  id: 1,
  announcements: [
    'FREE shipping on orders ₹599 and above',
    'Extra 25% OFF on Online Prepaid Orders (UPI, Cards, Netbanking)',
    `Need help? WhatsApp Enquiry ${SITE_CONFIG.phoneDisplay}`,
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
  shipping_charge: 90,
  free_shipping_limit: 599,
  online_payment_enabled: false,
  cod_enabled: true,
  cod_max_order_value: 5000,
  whatsapp_number: SITE_CONFIG.phoneDisplay,
  shop_address: SITE_CONFIG.address,
  support_email: SITE_CONFIG.email,
  category_images: {},
  policies: {},
  notification_settings: {
    email_enabled: true,
    owner_emails: [SITE_CONFIG.email],
    live_alerts_enabled: true,
    push_enabled: true,
    telegram_enabled: true,
  },
  post_purchase_coupon_settings: {
    enabled: true,
    threshold: 500,
    discount_type: 'flat',
    discount_value: 50,
    max_discount: 150,
    min_order: 500,
    validity_days: 30,
    activation_timing: 'immediately',
    combine_with_prepaid: true,
    whatsapp_enabled: true,
    sms_enabled: true,
    message_template:
      'Thank you for your order {{2}} at Chennai Gadgets! Use code {{3}} for ₹{{4}} off your next order (min ₹{{5}}, valid till {{6}}). Shop: {{7}}',
  },
};

export function clampDiscountPercent(pct: unknown): number {
  const n = Number(pct);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(90, Math.round(n)));
}

/**
 * Check if a product category qualifies for the online prepaid discount.
 */
export function isCategoryPrepaidEligible(
  category: ProductCategory | string | undefined,
  settings: Pick<StoreSettings, 'prepaid_discount_percent' | 'prepaid_eligible_categories'>
): boolean {
  const pct = clampDiscountPercent(settings.prepaid_discount_percent);
  if (pct <= 0) return false;
  const eligible = settings.prepaid_eligible_categories ?? [];
  if (eligible.length === 0 || !category) return true;
  return eligible.includes(category as ProductCategory);
}

/**
 * Calculate prepaid price in integer paise and round to nearest whole rupee:
 * prepaid_price_paise = base_price_paise - Math.round((base_price_paise * pct) / 100)
 * Rounded to nearest rupee for display & Razorpay consistency:
 * - ₹160 @ 25% -> 16000 - 4000 = 12000 paise -> ₹120
 * - ₹288 @ 25% -> 28800 - 7200 = 21600 paise -> ₹216
 * - ₹216 @ 25% -> 21600 - 5400 = 16200 paise -> ₹162
 * - ₹1,999 @ 25% -> 199900 - 49975 = 149925 paise -> rounds to ₹1,499
 */
export function calculatePrepaidUnitPricePaise(
  basePriceInINR: number,
  discountPercent: number,
  maxDiscountINR: number | null = null
): {
  basePricePaise: number;
  prepaidPricePaise: number;
  savingsPaise: number;
  codPrice: number;
  prepaidPrice: number;
  savings: number;
} {
  const codPrice = Math.max(0, Math.round(Number(basePriceInINR) || 0));
  const basePricePaise = codPrice * 100;
  const pct = clampDiscountPercent(discountPercent);

  if (basePricePaise === 0 || pct <= 0) {
    return {
      basePricePaise,
      prepaidPricePaise: basePricePaise,
      savingsPaise: 0,
      codPrice,
      prepaidPrice: codPrice,
      savings: 0,
    };
  }

  let rawDiscountPaise = Math.round((basePricePaise * pct) / 100);
  if (maxDiscountINR !== null && maxDiscountINR > 0) {
    rawDiscountPaise = Math.min(rawDiscountPaise, Math.round(maxDiscountINR) * 100);
  }

  const exactPrepaidPaise = Math.max(0, basePricePaise - rawDiscountPaise);
  const prepaidPrice = Math.round(exactPrepaidPaise / 100);
  const prepaidPricePaise = prepaidPrice * 100;
  const savings = Math.max(0, codPrice - prepaidPrice);
  const savingsPaise = savings * 100;

  return {
    basePricePaise,
    prepaidPricePaise,
    savingsPaise,
    codPrice,
    prepaidPrice,
    savings,
  };
}

/**
 * Unified dual-price helper used by product cards, product detail pages,
 * cart, checkout, order creation, and admin.
 */
export function calculateDualPricing(
  basePriceInINR: number,
  settings: StoreSettings = DEFAULT_STORE_SETTINGS,
  category?: ProductCategory | string
): DualUnitPricing {
  const isEligible = isCategoryPrepaidEligible(category, settings);
  const discountPercent = isEligible
    ? clampDiscountPercent(settings.prepaid_discount_percent)
    : 0;

  const calc = calculatePrepaidUnitPricePaise(
    basePriceInINR,
    discountPercent,
    settings.prepaid_max_discount
  );

  return {
    codPrice: calc.codPrice,
    prepaidPrice: calc.prepaidPrice,
    savings: calc.savings,
    discountPercent,
    isEligible: isEligible && calc.savings > 0,
    basePricePaise: calc.basePricePaise,
    prepaidPricePaise: calc.prepaidPricePaise,
    savingsPaise: calc.savingsPaise,
  };
}

/**
 * Compute coupon discount from live coupon rules in whole INR against product subtotal
 * (never applied to shipping, respects max_discount cap on both percent and flat types).
 */
export function calculateCouponDiscount(
  productSubtotal: number,
  coupon?: Coupon | null
): number {
  if (!coupon || !coupon.is_active) return 0;
  if (
    coupon.status &&
    coupon.status !== 'active' &&
    coupon.status !== 'reserved'
  ) {
    return 0;
  }
  const now = Date.now();
  if (coupon.valid_from && new Date(coupon.valid_from).getTime() > now) {
    return 0;
  }
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < now) {
    return 0;
  }
  if (productSubtotal < (coupon.min_order ?? 0)) return 0;

  const subtotalPaise = Math.max(0, Math.round(productSubtotal) * 100);
  let discountPaise = 0;

  if (coupon.discount_type === 'flat') {
    discountPaise = Math.round(Number(coupon.discount_value || 0) * 100);
  } else {
    discountPaise = Math.round(
      (subtotalPaise * Number(coupon.discount_value || 0)) / 100
    );
  }

  if (coupon.max_discount !== null && coupon.max_discount > 0) {
    discountPaise = Math.min(discountPaise, Math.round(coupon.max_discount * 100));
  }

  return Math.min(
    Math.round(productSubtotal),
    Math.max(0, Math.round(discountPaise / 100))
  );
}

/**
 * Compute prepaid discount based on admin settings using integer paise math.
 * Applied ONLY when paymentMethod is 'online' (never on 'cod').
 */
export function calculatePrepaidDiscount(
  items: CartItem[],
  couponDiscount: number,
  settings: StoreSettings,
  paymentMethod: PaymentMethod | 'prepaid' | 'whatsapp_cod'
): number {
  if (!isOnlinePaymentMethod(paymentMethod)) {
    return 0;
  }

  const pct = clampDiscountPercent(settings.prepaid_discount_percent);
  if (pct <= 0) return 0;

  const subtotal = items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.product.price)) * item.quantity,
    0
  );
  if (subtotal <= 0) return 0;

  // Fast exact unit consistency when no coupon is applied and no global max cap overrides sum:
  if (couponDiscount <= 0) {
    let totalSavings = 0;
    for (const item of items) {
      if (!isCategoryPrepaidEligible(item.product.category, settings)) continue;
      const unitCalc = calculatePrepaidUnitPricePaise(item.product.price, pct, null);
      totalSavings += unitCalc.savings * Math.max(1, Math.floor(item.quantity));
    }
    if (
      settings.prepaid_max_discount !== null &&
      settings.prepaid_max_discount > 0
    ) {
      totalSavings = Math.min(totalSavings, Math.round(settings.prepaid_max_discount));
    }
    return Math.min(subtotal, Math.max(0, totalSavings));
  }

  // With coupon: distribute coupon proportionally across eligible items in integer paise
  const eligibleSubtotalPaise = items.reduce((sum, item) => {
    if (!isCategoryPrepaidEligible(item.product.category, settings)) return sum;
    return sum + Math.max(0, Math.round(item.product.price)) * 100 * item.quantity;
  }, 0);

  if (eligibleSubtotalPaise <= 0) return 0;

  const subtotalPaise = subtotal * 100;
  const couponPaise = Math.min(subtotalPaise, Math.round(couponDiscount * 100));
  const couponSharePaise = Math.round(
    (couponPaise * eligibleSubtotalPaise) / subtotalPaise
  );
  const eligibleAfterCouponPaise = Math.max(0, eligibleSubtotalPaise - couponSharePaise);

  let discountPaise = Math.round((eligibleAfterCouponPaise * pct) / 100);
  if (
    settings.prepaid_max_discount !== null &&
    settings.prepaid_max_discount > 0
  ) {
    discountPaise = Math.min(
      discountPaise,
      Math.round(settings.prepaid_max_discount) * 100
    );
  }

  const discount = Math.round(discountPaise / 100);
  return Math.min(Math.max(0, subtotal - couponDiscount), Math.max(0, discount));
}

/**
 * Shared cart/checkout/server totals calculator.
 * All totals are computed in integer rupees/paise identically on client and server.
 * Flow: base subtotal -> prepaid discount (when online) -> coupon discount -> shipping check against threshold (default ₹599).
 */
export function calculateOrderTotals(params: {
  items: CartItem[];
  coupon?: Coupon | null;
  settings?: StoreSettings;
  paymentMethod: PaymentMethod | 'prepaid' | 'whatsapp_cod';
}): PriceBreakdown {
  const settings = params.settings ?? DEFAULT_STORE_SETTINGS;
  const subtotal = params.items.reduce(
    (sum, item) =>
      sum + Math.max(0, Math.round(item.product.price)) * Math.max(1, Math.floor(item.quantity)),
    0
  );

  const isOnline = isOnlinePaymentMethod(params.paymentMethod);
  const prepaidDiscount = calculatePrepaidDiscount(
    params.items,
    0,
    settings,
    params.paymentMethod
  );

  const subtotalAfterPrepaid = Math.max(0, subtotal - prepaidDiscount);
  const canCombineWithPrepaid =
    settings.post_purchase_coupon_settings?.combine_with_prepaid !== false;

  const couponDiscount =
    isOnline && !canCombineWithPrepaid && prepaidDiscount > 0
      ? 0
      : calculateCouponDiscount(subtotalAfterPrepaid, params.coupon);

  const discountAmount = prepaidDiscount + couponDiscount;
  const afterDiscounts = Math.max(0, subtotal - discountAmount);
  const freeShippingLimit = Math.max(
    0,
    Math.round(settings.free_shipping_limit ?? DEFAULT_STORE_SETTINGS.free_shipping_limit)
  );
  const configuredShipping = Math.max(
    0,
    Math.round(settings.shipping_charge ?? DEFAULT_STORE_SETTINGS.shipping_charge)
  );
  const deliveryCharge =
    afterDiscounts === 0 || afterDiscounts >= freeShippingLimit
      ? 0
      : configuredShipping;

  const total = afterDiscounts + deliveryCharge;
  const totalPaise = total * 100;
  const amountForFreeShipping =
    afterDiscounts === 0
      ? freeShippingLimit
      : Math.max(0, freeShippingLimit - afterDiscounts);

  return {
    subtotal,
    couponDiscount,
    prepaidDiscount,
    discountAmount,
    productSubtotalAfterDiscounts: afterDiscounts,
    shippingCharge: deliveryCharge,
    deliveryCharge,
    freeShippingLimit,
    amountForFreeShipping,
    total,
    totalPaise,
    totalSavings: discountAmount,
  };
}
