import { SITE_CONFIG } from '@/lib/siteConfig';
import type { StorePolicies, StoreSettings } from '@/types/store';

export type PolicySlug = keyof StorePolicies;

export interface PolicyPageMeta {
  slug: PolicySlug;
  route: string;
  title: string;
  description: string;
}

export const POLICY_PAGES: PolicyPageMeta[] = [
  {
    slug: 'about',
    route: '/about',
    title: 'About Chennai Gadgets',
    description: 'Learn about Chennai Gadgets — Your Trusted Gadget Store.',
  },
  {
    slug: 'contact',
    route: '/contact',
    title: 'Contact Us',
    description: 'Reach Chennai Gadgets on WhatsApp, phone, or email.',
  },
  {
    slug: 'shipping',
    route: '/policies/shipping',
    title: 'Shipping Policy',
    description: 'Dispatch timelines, shipping charges, and delivery estimates.',
  },
  {
    slug: 'returns',
    route: '/policies/returns',
    title: 'Return & Refund Policy',
    description: '7-day easy replacement and refund policy for damaged or defective gadgets.',
  },
  {
    slug: 'cancellation',
    route: '/policies/cancellation',
    title: 'Cancellation Policy',
    description: 'How to cancel an order before dispatch.',
  },
  {
    slug: 'privacy',
    route: '/policies/privacy',
    title: 'Privacy Policy (DPDP Compliance)',
    description: 'How Chennai Gadgets collects, uses, and protects your personal data.',
  },
  {
    slug: 'terms',
    route: '/policies/terms',
    title: 'Terms & Conditions',
    description: 'Terms of using Chennai Gadgets store and placing orders.',
  },
  {
    slug: 'faq',
    route: '/faq',
    title: 'Frequently Asked Questions',
    description: 'Answers about prepaid 25% discount, online payment, COD, and delivery.',
  },
];

export function getDefaultPolicyContent(
  slug: PolicySlug,
  settings: StoreSettings
): string {
  const wa = settings.whatsapp_number || SITE_CONFIG.phoneDisplay;
  const addr = settings.shop_address || SITE_CONFIG.address;
  const email = settings.support_email || SITE_CONFIG.email;

  switch (slug) {
    case 'about':
      return `${SITE_CONFIG.name} ("${SITE_CONFIG.tagline}") brings hand-picked watches, smart watches, wireless earbuds, headphones, mobile accessories, and smart home gadgets at honest prices across India.\n\nEvery product is quality-checked before dispatch from our Chennai store (${addr}). Order online on our website with instant ${settings.prepaid_discount_percent}% prepaid savings via UPI/cards/netbanking or choose Cash on Delivery.\n\nFor product questions, message us on WhatsApp (${wa}), follow us on Instagram (${SITE_CONFIG.instagramHandle}), or write to ${email}.`;
    case 'contact':
      return `We are always happy to help you pick the right gadget or check on an existing order.\n\n• WhatsApp & Phone: +91 ${wa} (Mon–Sat, 10 AM – 8 PM)\n• Email: ${email}\n• Instagram: ${SITE_CONFIG.instagramHandle} (${SITE_CONFIG.instagramUrl})\n• Store Address: ${addr}`;
    case 'shipping':
      return `• Dispatch Time: Orders placed before 3 PM are dispatched within 24–48 business hours.\n• Delivery Time: 2–3 business days within Chennai & Tamil Nadu, and 3–6 business days across the rest of India.\n• Shipping Fee: Free shipping on orders above ₹${settings.free_shipping_limit}; flat ₹${settings.shipping_charge} shipping below ₹${settings.free_shipping_limit}.\n• Order Tracking: Track your live shipment status anytime on our Track Order page using your Order ID and phone number.`;
    case 'returns':
      return `• 7-Day Replacement / Refund: If you receive a damaged, defective, or wrong item, contact us on WhatsApp (${wa}) or ${email} within 7 days of delivery with an unboxing video or clear photos.\n• Pickup & Inspection: Once verified, we arrange reverse pickup or instant replacement.\n• Prepaid Refunds: Refunds for prepaid Razorpay orders are processed back to your original payment method within 5–7 business days.`;
    case 'cancellation':
      return `• You can cancel any order before it is packed or dispatched by contacting us on WhatsApp (${wa}) or ${email} with your Order ID.\n• For prepaid orders cancelled before dispatch, a 100% refund is initiated immediately to your original payment source.\n• Once an order is shipped, cancellation is not available, though you can request a return under our Return Policy after delivery.`;
    case 'privacy':
      return `Chennai Gadgets respects your privacy in line with India's Digital Personal Data Protection (DPDP) Act.\n\nWhat Data We Collect:\n• Order details: Name, phone number, email (optional), delivery address, city, state, pincode, and order history solely to fulfill and deliver your order.\n• Marketing consent: Promotional WhatsApp offers are sent ONLY if you explicitly tick the consent box ("Send me offers and updates on WhatsApp") during checkout or sign up via our offers form. Your consent timestamp is recorded.\n• Payment security: Online payments are processed securely by Razorpay; Chennai Gadgets never stores your card, UPI PIN, or banking credentials.\n\nHow to Opt Out or Request Deletion:\n• Message "STOP" on WhatsApp (${wa}) or email ${email} anytime to withdraw marketing consent or request deletion of your customer record.`;
    case 'terms':
      return `• All prices are listed in Indian Rupees (INR) inclusive of applicable taxes.\n• Product availability and promotional discounts (including the ${settings.prepaid_discount_percent}% online prepaid discount) are subject to store terms and stock availability.\n• By placing an order via Online Payment (Razorpay) or Cash on Delivery, you confirm that your delivery address and contact phone number are accurate.`;
    case 'faq':
      return `Q: How do I get the extra ${settings.prepaid_discount_percent}% OFF?\nA: Choose "Pay Online (UPI / Cards / Netbanking)" at checkout — the ${settings.prepaid_discount_percent}% prepaid discount is applied automatically before you pay.\n\nQ: Can I order with Cash on Delivery?\nA: Yes! Select Cash on Delivery at checkout (available on serviceable pincodes; normal COD price applies).\n\nQ: How do I track my order?\nA: Visit the Track Order page and enter your Order ID (e.g. CG-10001) and mobile number.\n\nQ: Are products covered by warranty?\nA: Warranty details are listed inside each product's Product Details table.`;
  }
}
