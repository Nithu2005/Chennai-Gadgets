/**
 * Central business configuration for Chennai Gadgets.
 * Import contact details, social links, logo assets, and store URLs from here
 * so they remain consistent across headers, footers, metadata, policies, and JSON-LD.
 */
const RAW_ADDRESS =
  'No.7, 1st Gandhi Street, Dr Kanu Nagar, Nesapakkam, Chennai 600078';

export const SITE_CONFIG = {
  name: 'Chennai Gadgets',
  tagline: 'Your Trusted Gadget Store',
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
    main: '/logo.png',
    icon192: '/logo-192.png',
    icon64: '/logo-64.png',
    appleTouchIcon: '/apple-touch-icon.png',
    favicon: '/favicon.ico',
  },
} as const;
