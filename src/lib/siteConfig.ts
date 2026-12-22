/**
 * Central business & policy configuration for Chennai Gadgets.
 * Import contact details, social links, policy defaults, logo assets, and store URLs from here
 * so they remain identical across headers, footers, policy pages, emails, metadata, and JSON-LD.
 */
const RAW_ADDRESS =
  'No.7, 1st Gandhi Street, Dr Kanu Nagar, Nesapakkam, Chennai, Tamil Nadu 600078';

export const SITE_CONFIG = {
  name: 'Chennai Gadgets',
  tagline: 'Your Trusted Gadget Store',
  // EDITABLE: Confirm the legal owner / proprietor name before submitting Razorpay KYC
  ownerName: 'Nithika M',
  // EDITABLE: Confirm store support / operating hours shown on Contact & policy pages
  businessHours: 'Mon–Sat, 10:00 AM – 8:00 PM IST',
  email: 'chennaigadgets4u@gmail.com',
  emailHref: 'mailto:chennaigadgets4u@gmail.com',
  phoneDisplay: '7305142434',
  phoneE164: '917305142434',
  phoneTelHref: 'tel:+917305142434',
  instagramHandle: '@chennai___gadgets',
  instagramUrl: 'https://www.instagram.com/chennai___gadgets/',
  address: RAW_ADDRESS,
  structuredAddress: {
    streetAddress: 'No.7, 1st Gandhi Street, Dr Kanu Nagar, Nesapakkam',
    addressLocality: 'Chennai',
    addressRegion: 'Tamil Nadu',
    postalCode: '600078',
    addressCountry: 'IN',
  },
  googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(RAW_ADDRESS)}`,
  siteUrl:
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, '') ||
    'https://chennai-gadgets.vercel.app',
  logo: {
    main: '/logo.png?v=3',
    icon512: '/logo-512.png?v=3',
    icon192: '/logo-192.png?v=3',
    icon96: '/logo-96.png?v=3',
    icon64: '/logo-64.png?v=3',
    appleTouchIcon: '/apple-touch-icon.png?v=3',
    favicon: '/favicon.ico?v=3',
    ogImage: '/og-image.png?v=3',
  },
  // EDITABLE: Confirm return window, dispatch, delivery, and refund timelines for your store
  policySettings: {
    lastUpdatedDate: '22 Dec 2026',
    returnWindowDays: 7,
    dispatchDaysMin: 1,
    dispatchDaysMax: 2,
    deliveryDaysMin: 3,
    deliveryDaysMax: 7,
    refundWorkingDaysMin: 5,
    refundWorkingDaysMax: 7,
  },
  policyRoutes: {
    about: '/about',
    contact: '/contact',
    shipping: '/shipping-policy',
    returns: '/refund-and-return-policy',
    cancellation: '/cancellation-policy',
    privacy: '/privacy-policy',
    terms: '/terms-and-conditions',
    faq: '/faq',
    trackOrder: '/track-order',
  },
} as const;
