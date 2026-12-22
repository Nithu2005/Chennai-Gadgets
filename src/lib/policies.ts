import { SITE_CONFIG } from '@/lib/siteConfig';
import type { StoreSettings } from '@/types/store';

export type PolicySlug =
  | 'about'
  | 'contact'
  | 'shipping'
  | 'returns'
  | 'cancellation'
  | 'privacy'
  | 'terms'
  | 'faq';

export interface PolicyMeta {
  slug: PolicySlug;
  route: string;
  title: string;
  description: string;
}

export const POLICY_PAGES: PolicyMeta[] = [
  {
    slug: 'about',
    route: SITE_CONFIG.policyRoutes.about,
    title: 'About Us',
    description: `Learn about ${SITE_CONFIG.name} — ${SITE_CONFIG.tagline}, based in Chennai, Tamil Nadu.`,
  },
  {
    slug: 'contact',
    route: SITE_CONFIG.policyRoutes.contact,
    title: 'Contact Us',
    description: `Reach ${SITE_CONFIG.name} by WhatsApp, phone, email, or visit our Chennai address.`,
  },
  {
    slug: 'shipping',
    route: SITE_CONFIG.policyRoutes.shipping,
    title: 'Shipping Policy',
    description:
      'Delivery across India, dynamic shipping charges, dispatch and delivery timelines, tracking, and Cash on Delivery.',
  },
  {
    slug: 'returns',
    route: SITE_CONFIG.policyRoutes.returns,
    title: 'Refund & Return Policy',
    description:
      '7-day return & replacement rules for damaged, defective, or wrong items, unboxing video verification, and refund timelines.',
  },
  {
    slug: 'cancellation',
    route: SITE_CONFIG.policyRoutes.cancellation,
    title: 'Cancellation Policy',
    description:
      'How to cancel prepaid and Cash on Delivery orders before dispatch and applicable refund timelines.',
  },
  {
    slug: 'privacy',
    route: SITE_CONFIG.policyRoutes.privacy,
    title: 'Privacy Policy',
    description: `How ${SITE_CONFIG.name} collects, protects, and uses customer data in line with India DPDP principles.`,
  },
  {
    slug: 'terms',
    route: SITE_CONFIG.policyRoutes.terms,
    title: 'Terms & Conditions',
    description: `Terms governing orders, pricing, payments, offers, and disputes on ${SITE_CONFIG.name}.`,
  },
  {
    slug: 'faq',
    route: SITE_CONFIG.policyRoutes.faq,
    title: 'Frequently Asked Questions',
    description: `Answers on ordering, payment methods, prepaid discounts, shipping charges, returns, and tracking on ${SITE_CONFIG.name}.`,
  },
];

export function getDefaultPolicyContent(
  slug: PolicySlug,
  settings: StoreSettings
): string {
  const wa = settings.whatsapp_number || SITE_CONFIG.phoneDisplay;
  const addr = settings.shop_address || SITE_CONFIG.address;
  const email = settings.support_email || SITE_CONFIG.email;
  const p = SITE_CONFIG.policySettings;
  const shippingFee = settings.shipping_charge;
  const freeThreshold = settings.free_shipping_limit;
  const prepaidPct = settings.prepaid_discount_percent;

  switch (slug) {
    case 'about':
      return [
        `Who We Are`,
        `${SITE_CONFIG.name} ("${SITE_CONFIG.tagline}") is an online retail store operated by ${SITE_CONFIG.ownerName} in Chennai, Tamil Nadu.`,
        ``,
        `What We Sell`,
        `We offer curated watches (analog and digital), smart watches, wireless earbuds, over-ear headphones, fast chargers, cables, mobile accessories, and everyday home gadgets at transparent INR prices.`,
        ``,
        `Where We Are Based & How We Work`,
        `Our business operates from ${addr}. Every product is physically checked and securely packed before dispatch via trusted domestic courier partners across India. Support queries are handled directly by our team during ${SITE_CONFIG.businessHours}.`,
        ``,
        `How to Reach Us`,
        `• Phone & WhatsApp: +91 ${wa}`,
        `• Email: ${email}`,
        `• Instagram: ${SITE_CONFIG.instagramHandle} (${SITE_CONFIG.instagramUrl})`,
      ].join('\n');

    case 'contact':
      return [
        `Customer Support Details`,
        `• Business Name: ${SITE_CONFIG.name}`,
        `• Proprietor / Owner: ${SITE_CONFIG.ownerName}`,
        `• Address: ${addr}`,
        `• Phone & WhatsApp: +91 ${wa}`,
        `• Email: ${email}`,
        `• Instagram: ${SITE_CONFIG.instagramHandle}`,
        `• Business Hours: ${SITE_CONFIG.businessHours}`,
      ].join('\n');

    case 'shipping':
      return [
        `Delivery Coverage Across India`,
        `We deliver across India to serviceable pincodes. Customers can verify delivery availability and Cash on Delivery (COD) eligibility directly on product pages and at checkout by entering their 6-digit pincode.`,
        ``,
        `Shipping Charges`,
        `• Orders with product subtotal (after prepaid discount and coupons) of ₹${freeThreshold} and above qualify for FREE shipping.`,
        `• Orders below ₹${freeThreshold} carry a flat shipping charge of ₹${shippingFee} for both online payment and Cash on Delivery orders.`,
        ``,
        `Dispatch & Delivery Timelines`,
        `• Dispatch Time: In-stock orders are packed and dispatched within ${p.dispatchDaysMin} to ${p.dispatchDaysMax} working days (excluding Sundays and public holidays).`,
        `• Estimated Delivery Time: Delivery typically takes ${p.deliveryDaysMin} to ${p.deliveryDaysMax} working days across India depending on your city/pincode and courier route.`,
        ``,
        `Courier Partners & Order Tracking`,
        `We ship through reliable domestic couriers including DTDC, Delhivery, India Post, Professional Courier, and Shiprocket partners. Once your order is placed, track live updates anytime at ${SITE_CONFIG.policyRoutes.trackOrder} using your Order Number (for example CG-10001) and mobile number. When dispatched, the AWB / courier tracking number appears on your tracking page.`,
        ``,
        `Cash on Delivery Availability`,
        `Cash on Delivery is available on serviceable pincodes${settings.cod_max_order_value ? ` for orders up to ₹${settings.cod_max_order_value}` : ''}. Please ensure someone is available at the delivery address with the payable amount in cash.`,
        ``,
        `Delayed or Damaged Parcels`,
        `If your parcel is delayed beyond the estimated window or arrives visibly tampered with or damaged, contact us immediately on WhatsApp (+91 ${wa}) or email ${email} with your Order Number and an unboxing video/photos before opening or during opening.`,
      ].join('\n');

    case 'returns':
      return [
        `Return & Replacement Window (${p.returnWindowDays} Days)`,
        `You may request a replacement or refund within ${p.returnWindowDays} days of delivery only if you received a damaged, defective, or wrong item.`,
        ``,
        `Mandatory Conditions`,
        `• A continuous, unedited 360-degree unboxing video showing the sealed shipping label clearly before opening, OR clear high-resolution photos along with your Order Number, is required for verification.`,
        `• Returned items must be unused, unwashed, undamaged by the customer, and include all original boxes, tags, manuals, and accessories.`,
        ``,
        `How to Raise a Request & Inspection`,
        `• Contact us within ${p.returnWindowDays} days of delivery via WhatsApp at +91 ${wa} or email ${email} with your Order Number and unboxing video/photos.`,
        `• Our team reviews your claim within 1–2 working days and coordinates reverse pickup or return shipping.`,
        ``,
        `Refund Method & Timelines`,
        `• Online / Prepaid Orders (UPI, Card, Netbanking, Wallets): Approved refunds are credited back to your original payment method via Razorpay within ${p.refundWorkingDaysMin} to ${p.refundWorkingDaysMax} working days after inspection.`,
        `• Cash on Delivery Orders: Approved refunds are transferred via bank transfer (IMPS/NEFT) or UPI to the customer's verified bank/UPI details within ${p.refundWorkingDaysMin} to ${p.refundWorkingDaysMax} working days after inspection.`,
        `• Shipping Charges: Original shipping fees (if paid) are non-refundable unless the return is due to our error (wrong, defective, or transit-damaged product).`,
        ``,
        `Items Not Eligible for Return`,
        `• Products damaged due to customer misuse, water immersion outside rated limits, physical impact, or unauthorized repair.`,
        `• Items returned without original packaging or missing accessories, or requests raised after ${p.returnWindowDays} days from delivery.`,
        ``,
        `Worked Refund Example`,
        `• Example 1 (Online Order Error): If you paid ₹600 online and received a wrong or defective item, after verification ₹600 is refunded in full to your original UPI/card within ${p.refundWorkingDaysMin}–${p.refundWorkingDaysMax} working days.`,
        `• Example 2 (Customer Change of Mind): Shipping charges (₹${shippingFee} if applicable) are non-refundable on non-defective returns unless the mistake was ours.`,
        ``,
        `Cancellation Policy (Summary)`,
        `Orders can be cancelled before dispatch on WhatsApp (+91 ${wa}) or email ${email}. Shipped orders cannot be cancelled once handed to the courier, though they may be handled per our Return Policy or refused at delivery. See ${SITE_CONFIG.policyRoutes.cancellation} for full details.`,
      ].join('\n');

    case 'cancellation':
      return [
        `Cancelling Before Shipment`,
        `Orders can be cancelled free of charge at any time BEFORE they are packed and handed over to the courier (usually within ${p.dispatchDaysMin}–${p.dispatchDaysMax} working days of order placement).`,
        ``,
        `How to Request a Cancellation`,
        `Message us immediately on WhatsApp at +91 ${wa} or email ${email} with your Order Number (e.g. CG-10001) and registered mobile number requesting cancellation.`,
        ``,
        `Prepaid vs. Cash on Delivery Orders`,
        `• Prepaid / Online Orders: If cancelled before dispatch, 100% of the paid amount is refunded back to your original payment method (UPI, card, netbanking, or wallet) within ${p.refundWorkingDaysMin} to ${p.refundWorkingDaysMax} working days.`,
        `• Cash on Delivery Orders: Cancelled immediately with zero charges.`,
        ``,
        `Orders Already Shipped`,
        `Once an order has been shipped and an AWB tracking number is generated, it cannot be cancelled online. You may politely refuse delivery when the courier attempts delivery, or request a replacement/refund under our ${SITE_CONFIG.policyRoutes.returns} rules if an eligible issue occurs.`,
      ].join('\n');

    case 'privacy':
      return [
        `Overview & Plain-Language Commitment`,
        `${SITE_CONFIG.name} collects and processes personal data strictly to fulfill your orders, prevent fraud, and support customer care in line with the principles of India's Digital Personal Data Protection (DPDP) Act.`,
        ``,
        `What Information We Collect`,
        `• Contact & Delivery Info: Full name, 10-digit mobile number, optional email address, delivery address, landmark, city, state, and pincode.`,
        `• Order & Payment Metadata: Ordered products, quantities, prices, coupon usage, order number, and Razorpay payment status/reference IDs.`,
        ``,
        `No Storage of Card or UPI Credentials`,
        `We NEVER collect, view, or store your debit/credit card numbers, CVV, UPI PIN, or netbanking passwords. All online payments are processed directly over encrypted channels by Razorpay.`,
        ``,
        `Who We Share Data With`,
        `We share only the minimum information required with:`,
        `• Payment gateway partner (Razorpay) to authorize online transactions and refunds.`,
        `• Logistics and courier partners to deliver your package.`,
        `• Transactional email and WhatsApp/SMS messaging providers when delivering order confirmations or consented reward coupons.`,
        ``,
        `Cookies & Browser Local Storage`,
        `We use essential browser storage (localStorage and session cookies) solely to preserve your shopping cart, wishlist, recently entered delivery details for faster checkout, and authenticated store admin sessions.`,
        ``,
        `Data Retention & Your DPDP Rights`,
        `We retain order records as required for delivery, customer support, warranty verification, and statutory tax accounting. You have the right to request access, correction, or deletion of your personal data held by us.`,
        ``,
        `Opting Out of WhatsApp / SMS Updates`,
        `Reward coupons and promotional messages are sent only when you tick the optional consent box. You may opt out at any time by replying "STOP" or emailing/WhatsApping us.`,
        ``,
        `Privacy Contact`,
        `To exercise your data rights or raise any privacy request, write to ${email} or WhatsApp +91 ${wa}.`,
      ].join('\n');

    case 'terms':
      return [
        `1. Eligibility & General`,
        `By accessing ${SITE_CONFIG.siteUrl} or placing an order with ${SITE_CONFIG.name}, you confirm that you are at least 18 years old (or using the site under parental supervision) and are legally capable of entering into a binding contract under Indian law.`,
        ``,
        `2. Product Information & Colour Variations`,
        `We strive to display accurate specifications, measurements, and unedited photographs for all gadgets and watches. Slight variations in colour or finish may occur due to screen calibration or natural studio lighting.`,
        ``,
        `3. Pricing in INR & Changes`,
        `All prices are listed in Indian Rupees (INR). While we take care to keep prices accurate, we reserve the right to update prices, shipping thresholds, or stock availability prior to order confirmation.`,
        ``,
        `4. Order Acceptance & Cancellation Rights`,
        `Receipt of an order number does not guarantee stock if an unforeseen inventory discrepancy or fraud flag arises. In such rare cases, ${SITE_CONFIG.name} reserves the right to cancel the order and refund any prepaid amount in full within ${p.refundWorkingDaysMin}–${p.refundWorkingDaysMax} working days.`,
        ``,
        `5. Payment Methods`,
        `Accepted payment methods (subject to availability at checkout) include UPI, Visa/Mastercard/RuPay cards, Netbanking, Wallets processed through Razorpay, and Cash on Delivery (COD).`,
        ``,
        `6. Prepaid Discounts & Coupons`,
        `Where enabled, the ${prepaidPct}% prepaid discount applies automatically to online payments on eligible categories before shipping. Post-purchase reward coupons (CG-XXXXXX) are non-transferable, tied to the qualifying customer mobile number, subject to minimum subtotal and expiry dates, and automatically voided if the qualifying order is cancelled, failed, or refunded.`,
        ``,
        `7. Limitation of Liability & Intellectual Property`,
        `To the maximum extent permitted by applicable law, ${SITE_CONFIG.name}'s total liability for any claim relating to an order shall not exceed the purchase price paid for that product. All site branding, custom photography, and store layouts belong to ${SITE_CONFIG.name}.`,
        ``,
        `8. Governing Law & Jurisdiction`,
        `These Terms & Conditions are governed by the laws of India. Any disputes arising shall be subject to the exclusive jurisdiction of the competent courts in Chennai, Tamil Nadu.`,
        ``,
        `9. Contact Us`,
        `For legal or order queries, write to ${email} or call/WhatsApp +91 ${wa}.`,
      ].join('\n');

    case 'faq':
      return [
        `Q: How do I place an order?`,
        `A: Open any product, tap "Buy Now" for direct single-product checkout or "Add to Cart" to buy multiple items together, enter your pincode and delivery address, and confirm your order.`,
        ``,
        `Q: What payment methods do you support?`,
        `A: ${settings.online_payment_enabled ? `You can pay online via UPI, Visa/Mastercard/RuPay Cards, Netbanking, and Wallets (powered by Razorpay with ${prepaidPct}% instant prepaid savings on eligible items), or choose Cash on Delivery.` : 'Cash on Delivery (COD) is available at checkout across serviceable pincodes. Online payment options (UPI, Cards, Netbanking, Wallets via Razorpay) become available once enabled by the store.'}`,
        ``,
        `Q: What are the shipping charges?`,
        `A: Orders with a product subtotal of ₹${freeThreshold} and above get FREE shipping. Orders below ₹${freeThreshold} have a flat shipping fee of ₹${shippingFee}.`,
        ``,
        `Q: How long does delivery take?`,
        `A: Orders dispatch within ${p.dispatchDaysMin}–${p.dispatchDaysMax} working days and typically arrive in ${p.deliveryDaysMin}–${p.deliveryDaysMax} working days across India.`,
        ``,
        `Q: How can I track my order?`,
        `A: Visit ${SITE_CONFIG.policyRoutes.trackOrder} anytime and enter your Order Number (e.g. CG-10001) along with your 10-digit mobile number.`,
        ``,
        `Q: What is your return and refund policy?`,
        `A: We offer a ${p.returnWindowDays}-day return/replacement window for damaged, defective, or wrong items verified with an unboxing video or clear photos. Online refunds return to the original source within ${p.refundWorkingDaysMin}–${p.refundWorkingDaysMax} working days; COD refunds are sent via UPI or bank transfer.`,
      ].join('\n');
  }
}
