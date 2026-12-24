import type { Metadata, Viewport } from 'next';
import { Playfair_Display, Poppins } from 'next/font/google';
import './globals.css';
import { CartProvider } from '@/context/CartContext';
import { StoreCustomerProvider } from '@/context/StoreCustomerContext';
import { StoreSettingsProvider } from '@/context/StoreSettingsContext';
import { CartDrawer } from '@/components/CartDrawer';
import { CustomerOtpGate } from '@/components/CustomerOtpGate';
import { DeliveredOrderReviewPrompt } from '@/components/DeliveredOrderReviewPrompt';
import { FloatingCartCheckoutBar } from '@/components/FloatingCartCheckoutBar';
import { FloatingWhatsAppButton } from '@/components/FloatingWhatsAppButton';
import { OffersPopup } from '@/components/OffersPopup';
import { SITE_CONFIG } from '@/lib/siteConfig';

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-playfair',
  display: 'swap',
});

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-poppins',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#FDF3EE',
  colorScheme: 'light',
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_CONFIG.siteUrl),
  title: {
    default: `${SITE_CONFIG.name} | ${SITE_CONFIG.tagline}`,
    template: `%s | ${SITE_CONFIG.name}`,
  },
  description:
    'Shop Men & Women Watches, Smart Watches, Wireless Earbuds, Headphones, Accessories, and Home Gadgets at best prices. Extra 25% OFF on online prepaid orders or Cash on Delivery across India.',
  keywords: [
    'Chennai Gadgets',
    'Mens Watches',
    'Womens Watches',
    'Smart Watches',
    'Wireless Earbuds',
    'Headphones',
    'Accessories',
    'Home Gadgets',
  ],
  icons: {
    icon: [
      { url: SITE_CONFIG.logo.favicon, sizes: '32x32 48x48' },
      { url: SITE_CONFIG.logo.icon64, sizes: '64x64', type: 'image/png' },
      { url: SITE_CONFIG.logo.icon96, sizes: '96x96', type: 'image/png' },
      { url: SITE_CONFIG.logo.icon192, sizes: '192x192', type: 'image/png' },
    ],
    shortcut: [{ url: SITE_CONFIG.logo.favicon }],
    apple: [
      { url: SITE_CONFIG.logo.appleTouchIcon, sizes: '180x180', type: 'image/png' },
    ],
  },
  openGraph: {
    title: `${SITE_CONFIG.name} | ${SITE_CONFIG.tagline}`,
    description:
      'Smart Living Starts Here. Extra 25% OFF on online prepaid orders or Cash on Delivery across India.',
    type: 'website',
    locale: 'en_IN',
    siteName: SITE_CONFIG.name,
    url: SITE_CONFIG.siteUrl,
    images: [
      {
        url: SITE_CONFIG.logo.ogImage,
        width: 1200,
        height: 630,
        alt: `${SITE_CONFIG.name} — ${SITE_CONFIG.tagline}`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SITE_CONFIG.name} | ${SITE_CONFIG.tagline}`,
    description:
      'Shop Watches, Smart Watches, Earbuds, Headphones & Gadgets with fast online & COD checkout.',
    images: [SITE_CONFIG.logo.ogImage],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const localBusinessJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: SITE_CONFIG.name,
    description: `${SITE_CONFIG.name} — ${SITE_CONFIG.tagline}`,
    url: SITE_CONFIG.siteUrl,
    image: `${SITE_CONFIG.siteUrl}${SITE_CONFIG.logo.ogImage}`,
    logo: `${SITE_CONFIG.siteUrl}${SITE_CONFIG.logo.main}`,
    telephone: `+${SITE_CONFIG.phoneE164}`,
    email: SITE_CONFIG.email,
    founder: {
      '@type': 'Person',
      name: SITE_CONFIG.ownerName,
    },
    openingHours: SITE_CONFIG.businessHours,
    priceRange: '₹',
    address: {
      '@type': 'PostalAddress',
      ...SITE_CONFIG.structuredAddress,
    },
    sameAs: [SITE_CONFIG.instagramUrl],
  };

  return (
    <html lang="en" className={`${playfair.variable} ${poppins.variable}`}>
      <head>
        <meta name="color-scheme" content="light" />
        <meta name="theme-color" content="#FDF3EE" />
        <link rel="preconnect" href="https://api.whatsapp.com" />
      </head>
      <body className="font-sans min-h-screen flex flex-col bg-rg-blush text-rg-rosewood">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessJsonLd) }}
        />
        <StoreSettingsProvider>
          <StoreCustomerProvider>
            <CartProvider>
              {children}
              <CartDrawer />
              <FloatingCartCheckoutBar />
              <FloatingWhatsAppButton />
              <OffersPopup />
              <CustomerOtpGate />
              <DeliveredOrderReviewPrompt />
            </CartProvider>
          </StoreCustomerProvider>
        </StoreSettingsProvider>
      </body>
    </html>
  );
}
