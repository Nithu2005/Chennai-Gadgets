import type { Metadata } from 'next';
import './globals.css';
import { CartProvider } from '@/context/CartContext';
import { CartDrawer } from '@/components/CartDrawer';
import { FloatingWhatsAppButton } from '@/components/FloatingWhatsAppButton';
import { STORE_NAME, STORE_TAGLINE } from '@/lib/constants';

export const metadata: Metadata = {
  title: {
    default: `${STORE_NAME} | ${STORE_TAGLINE}`,
    template: `%s | ${STORE_NAME}`,
  },
  description:
    'Shop quality watches, smart watches, wireless earbuds, headphones, accessories, and home gadgets at great prices in Chennai. Order instantly via WhatsApp.',
  keywords: [
    'Chennai Gadgets',
    'Smart Watches',
    'Watches',
    'Wireless Earbuds',
    'Headphones',
    'Gadget Store Chennai',
    'Home Gadgets',
  ],
  openGraph: {
    title: `${STORE_NAME} | ${STORE_TAGLINE}`,
    description:
      'Smart Living Starts Here. Best Gadgets. Best Prices. Order effortlessly on WhatsApp.',
    type: 'website',
    locale: 'en_IN',
    siteName: STORE_NAME,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://api.whatsapp.com" />
      </head>
      <body className="font-sans min-h-screen flex flex-col bg-white text-[#0A2558]">
        <CartProvider>
          {children}
          <CartDrawer />
          <FloatingWhatsAppButton />
        </CartProvider>
      </body>
    </html>
  );
}
