import type { DisplayCategory } from '@/components/CategoryIcons';
import type { ProductCategory } from '@/types/product';

export interface HeroBanner {
  id: string;
  title: string;
  subtitle: string;
  cta_text: string;
  cta_href: string;
  image_url: string;
  image_mobile_square?: string;
  image_desktop?: string;
  desktop_auto_generated?: boolean;
  object_position?: string;
  bg_gradient: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface Review {
  id: string;
  product_id: string;
  product_name?: string;
  customer_name: string;
  rating: number;
  comment: string;
  photo_url: string;
  is_approved: boolean;
  created_at: string;
}

export type CouponStatus =
  | 'active'
  | 'reserved'
  | 'used'
  | 'expired'
  | 'voided'
  | 'scheduled';

export interface Coupon {
  id: string;
  code: string;
  source_order_id?: string | null;
  customer_phone?: string | null;
  customer_name?: string | null;
  discount_type: 'percent' | 'flat';
  discount_value: number;
  min_order: number;
  max_discount: number | null;
  status?: CouponStatus;
  is_active: boolean;
  valid_from?: string | null;
  expires_at: string | null;
  used_order_id?: string | null;
  used_at?: string | null;
  reserved_order_id?: string | null;
  reserved_at?: string | null;
  usage_limit?: number | null;
  used_count?: number;
  created_by?: 'auto' | 'owner';
  created_at: string;
}

export interface MessageLogRecord {
  id: string;
  order_id: string | null;
  coupon_id: string | null;
  channel: 'whatsapp' | 'sms';
  to_phone: string;
  template: string;
  status: 'queued' | 'sent' | 'delivered' | 'failed' | 'skipped';
  provider_message_id: string;
  error: string;
  attempts: number;
  next_retry_at?: string | null;
  created_at: string;
}

export interface ServiceablePincode {
  pincode: string;
  city: string;
  state: string;
  delivery_days: number;
  cod_available: boolean;
  is_active: boolean;
}

export interface StorePolicies {
  about?: string;
  contact?: string;
  shipping?: string;
  returns?: string;
  cancellation?: string;
  privacy?: string;
  terms?: string;
  faq?: string;
}

export interface NotificationSettings {
  email_enabled: boolean;
  owner_emails: string[];
  live_alerts_enabled: boolean;
  push_enabled: boolean;
  telegram_enabled: boolean;
}

export type PostPurchaseActivationTiming = 'immediately' | 'after_delivery';

export interface PostPurchaseCouponSettings {
  enabled: boolean;
  threshold: number;
  discount_type: 'flat' | 'percent';
  discount_value: number;
  max_discount: number | null;
  min_order: number;
  validity_days: number;
  activation_timing: PostPurchaseActivationTiming;
  combine_with_prepaid: boolean;
  whatsapp_enabled: boolean;
  sms_enabled: boolean;
  message_template: string;
}

export interface StoreSettings {
  id: number;
  announcements: string[];
  prepaid_discount_percent: number;
  prepaid_eligible_categories: ProductCategory[];
  prepaid_max_discount: number | null;
  shipping_charge: number;
  free_shipping_limit: number;
  online_payment_enabled: boolean;
  cod_enabled: boolean;
  cod_max_order_value: number | null;
  whatsapp_number: string;
  shop_address: string;
  support_email: string;
  category_images: Partial<Record<DisplayCategory, string>>;
  policies: StorePolicies;
  notification_settings?: NotificationSettings;
  post_purchase_coupon_settings?: PostPurchaseCouponSettings;
}

export interface CustomerRecord {
  id: string;
  user_id: string | null;
  name: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  address: string;
  pincode: string;
  marketing_consent: boolean;
  consent_timestamp: string | null;
  opted_out?: boolean;
  source: string;
  total_orders: number;
  total_spent: number;
  last_order_at: string | null;
  created_at: string;
}

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type PaymentMethod = 'online' | 'cod';

export type PaymentStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'refunded'
  | 'cod_pending'
  | 'cod_collected';

export interface OrderItemSnapshot {
  product_id: string;
  name: string;
  price: number;
  prepaid_price?: number;
  quantity: number;
  image_url: string;
  category: string;
}

export interface OrderEventRecord {
  id: string;
  order_id: string;
  event: string;
  detail: string;
  created_at: string;
}

export interface OrderRecord {
  id: string;
  order_number: string;
  customer_id: string | null;
  user_id: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  shipping_address: string;
  house_street?: string;
  area_landmark?: string;
  pincode: string;
  city: string;
  state: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  coupon_id?: string | null;
  coupon_code: string;
  coupon_discount: number;
  prepaid_discount: number;
  discount_amount: number;
  shipping_charge: number;
  delivery_charge: number;
  total_amount: number;
  total: number;
  payment_method: PaymentMethod | 'prepaid' | 'whatsapp_cod';
  payment_status: PaymentStatus | 'cod';
  order_status: OrderStatus | 'Placed' | 'Packed' | 'Shipped' | 'Delivered' | 'Cancelled';
  razorpay_order_id: string;
  razorpay_payment_id: string;
  courier_name?: string | null;
  tracking_number?: string | null;
  owner_notes?: string;
  notified_at?: string | null;
  seen_at?: string | null;
  estimated_delivery_date?: string | null;
  stock_deducted?: boolean;
  marketing_consent: boolean;
  consent_messages?: boolean;
  consent_at?: string | null;
  created_at: string;
}
