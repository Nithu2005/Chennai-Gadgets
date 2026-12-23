'use client';

import { usePathname } from 'next/navigation';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { useCart } from '@/context/CartContext';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { GENERAL_WHATSAPP_MESSAGE } from '@/lib/whatsapp';

/**
 * Floating WhatsApp action button shown on every public storefront page.
 * Keeps WhatsApp green (#1FAA59) for instant recognition.
 */
export function FloatingWhatsAppButton() {
  const pathname = usePathname();
  const { totalItems, isHydrated } = useCart();
  const { href, isMobile } = useWhatsAppLink(GENERAL_WHATSAPP_MESSAGE);

  if (pathname.startsWith('/admin')) {
    return null;
  }

  const isProductDetail =
    pathname.startsWith('/product/') ||
    pathname.startsWith('/products/') ||
    /^\/(men-watches|women-watches|smart-watches|earbuds|headphones|accessories|home-gadgets)\/.+/.test(
      pathname
    );
  const liftForBar = isProductDetail || (isHydrated && totalItems > 0);

  return (
    <a
      href={href}
      target={isMobile ? undefined : '_blank'}
      rel={isMobile ? undefined : 'noopener noreferrer'}
      aria-label="Chat on WhatsApp with Chennai Gadgets"
      className={`fixed right-4 sm:right-5 z-40 flex items-center gap-2 rounded-full bg-rg-wa hover:bg-rg-wa-hover text-white p-3.5 sm:px-4 sm:py-3 shadow-lg transition-transform hover:scale-105 active:scale-95 ${
        liftForBar ? 'bottom-20 md:bottom-20' : 'bottom-5'
      }`}
    >
      <WhatsAppIcon className="w-6 h-6" />
      <span className="hidden sm:inline text-sm font-bold pr-0.5">Chat on WhatsApp</span>
    </a>
  );
}
