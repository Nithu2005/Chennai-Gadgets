'use client';

import { usePathname } from 'next/navigation';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { buildGeneralSupportWhatsAppUrl } from '@/lib/whatsapp';

/**
 * Floating WhatsApp action button shown on every public storefront page.
 * Positioned above the mobile sticky Buy/Cart bar on product detail pages.
 */
export function FloatingWhatsAppButton() {
  const pathname = usePathname();
  if (pathname.startsWith('/admin')) {
    return null;
  }

  const isProductDetail =
    pathname.startsWith('/product/') || pathname.startsWith('/products/');

  return (
    <a
      href={buildGeneralSupportWhatsAppUrl()}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp with Chennai Gadgets"
      className={`fixed right-4 sm:right-5 z-40 flex items-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white p-3.5 sm:px-4 sm:py-3 shadow-lg shadow-[#25D366]/35 transition-transform hover:scale-105 active:scale-95 ${
        isProductDetail ? 'bottom-20 md:bottom-5' : 'bottom-5'
      }`}
    >
      <WhatsAppIcon className="w-6 h-6" />
      <span className="hidden sm:inline text-sm font-bold pr-0.5">WhatsApp</span>
    </a>
  );
}
