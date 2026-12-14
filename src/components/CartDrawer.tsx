'use client';

import { useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { formatINR } from '@/lib/format';
import { buildCartWhatsAppMessage } from '@/lib/whatsapp';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { WhatsAppFallbackNote } from '@/components/WhatsAppFallbackNote';

/**
 * Slide-over cart drawer accessible from any public page via the header cart badge.
 */
export function CartDrawer() {
  const pathname = usePathname();
  const {
    items,
    isDrawerOpen,
    totalAmount,
    totalItems,
    closeDrawer,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();

  const buildOrderMessage = useCallback(
    () => buildCartWhatsAppMessage(items),
    [items]
  );

  const {
    href: orderHref,
    webFallbackHref,
    isMobile,
  } = useWhatsAppLink(buildOrderMessage);

  if (pathname.startsWith('/admin') || !isDrawerOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping Cart">
      <div
        className="fixed inset-0 bg-[#0A2558]/40 backdrop-blur-xs"
        onClick={closeDrawer}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#0D5BC6]" />
            <h2 className="text-lg font-bold text-[#0A2558]">
              Your Cart ({totalItems})
            </h2>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close cart"
            className="p-2 rounded-full text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-16 h-16 rounded-2xl bg-[#EEF4FF] text-[#0D5BC6] flex items-center justify-center mb-4">
                <ShoppingBag className="w-8 h-8" />
              </div>
              <p className="text-base font-bold text-[#0A2558]">Your cart is empty</p>
              <p className="text-sm text-slate-500 mt-1 max-w-xs">
                Browse watches, earbuds, headphones and gadgets to add them to your cart.
              </p>
              <button
                type="button"
                onClick={closeDrawer}
                className="mt-5 px-5 py-2.5 rounded-xl bg-[#0D5BC6] text-white text-sm font-semibold hover:bg-[#0A4AA3]"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="flex gap-3.5 p-3 rounded-2xl border border-slate-100 bg-white shadow-xs"
                >
                  <Link
                    href={`/product/${product.id}`}
                    onClick={closeDrawer}
                    className="relative w-20 h-20 rounded-xl overflow-hidden bg-white border border-slate-100 shrink-0 p-1"
                  >
                    <Image
                      src={product.image_url}
                      alt={product.name}
                      fill
                      sizes="80px"
                      className="object-contain p-1"
                    />
                  </Link>

                  <div className="flex-1 min-w-0">
                    <Link
                      href={`/product/${product.id}`}
                      onClick={closeDrawer}
                      className="text-sm font-semibold text-[#0A2558] line-clamp-2 hover:text-[#0D5BC6]"
                    >
                      {product.name}
                    </Link>
                    <p className="text-sm font-bold text-[#0D5BC6] mt-1">
                      {formatINR(product.price)}
                    </p>

                    <div className="flex items-center justify-between mt-2.5">
                      <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50">
                        <button
                          type="button"
                          onClick={() => updateQuantity(product.id, quantity - 1)}
                          aria-label={`Decrease quantity of ${product.name}`}
                          className="p-1.5 text-[#0A2558] hover:bg-slate-200/70 rounded-l-lg"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-bold text-[#0A2558]">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(product.id, quantity + 1)}
                          aria-label={`Increase quantity of ${product.name}`}
                          className="p-1.5 text-[#0A2558] hover:bg-slate-200/70 rounded-r-lg"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(product.id)}
                        aria-label={`Remove ${product.name}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        {items.length > 0 && (
          <div className="border-t border-slate-100 p-5 bg-[#F9FBFF] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600">Grand Total</span>
              <span className="text-xl font-extrabold text-[#0A2558]">
                {formatINR(totalAmount)}
              </span>
            </div>

            <a
              href={orderHref}
              target={isMobile ? undefined : '_blank'}
              rel={isMobile ? undefined : 'noopener noreferrer'}
              className="flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-bold text-sm shadow-sm transition-colors"
            >
              <WhatsAppIcon className="w-5 h-5" />
              <span>Order on WhatsApp</span>
            </a>

            <WhatsAppFallbackNote webFallbackHref={webFallbackHref} compact />

            <div className="flex items-center justify-between gap-2 pt-1">
              <Link
                href="/cart"
                onClick={closeDrawer}
                className="text-xs font-semibold text-[#0D5BC6] hover:underline"
              >
                View full cart page
              </Link>
              <button
                type="button"
                onClick={clearCart}
                className="text-xs font-medium text-slate-500 hover:text-red-600"
              >
                Clear cart
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
