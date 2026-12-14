'use client';

import { useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { WhatsAppFallbackNote } from '@/components/WhatsAppFallbackNote';
import { useCart } from '@/context/CartContext';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { formatINR } from '@/lib/format';
import { buildCartWhatsAppMessage } from '@/lib/whatsapp';

export default function CartPage() {
  const { items, isHydrated, totalAmount, totalItems, updateQuantity, removeItem, clearCart } =
    useCart();

  const buildOrderMessage = useCallback(
    () => buildCartWhatsAppMessage(items),
    [items]
  );

  const {
    href: orderHref,
    webFallbackHref,
    isMobile,
  } = useWhatsAppLink(buildOrderMessage);

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <StoreHeader />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D5BC6] hover:underline mb-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Continue Shopping</span>
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A2558]">
              Shopping Cart ({totalItems})
            </h1>
          </div>
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="text-xs sm:text-sm font-semibold text-slate-500 hover:text-red-600"
            >
              Clear Cart
            </button>
          )}
        </div>

        {!isHydrated ? (
          <div className="space-y-4">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-28 rounded-2xl bg-slate-100 animate-pulse"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-slate-100 bg-[#F7FAFF] p-10 text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#DCEBFF] text-[#0D5BC6] flex items-center justify-center mx-auto mb-4">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-bold text-[#0A2558]">Your cart is empty</h2>
            <p className="text-sm text-slate-500 mt-1">
              Add gadgets to your cart and order directly on WhatsApp in one tap.
            </p>
            <Link
              href="/"
              className="inline-block mt-5 px-6 py-3 rounded-xl bg-[#0D5BC6] hover:bg-[#0A4AA3] text-white text-sm font-bold"
            >
              Explore Gadgets
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Cart Items List */}
            <div className="lg:col-span-7 space-y-3.5">
              {items.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="flex gap-4 p-4 rounded-2xl border border-slate-100 bg-white shadow-xs"
                >
                  <Link
                    href={`/product/${product.id}`}
                    className="relative w-24 h-24 rounded-xl overflow-hidden bg-white border border-slate-100 shrink-0 p-1"
                  >
                    <Image
                      src={product.image_url}
                      alt={product.name}
                      fill
                      sizes="96px"
                      className="object-contain p-1"
                    />
                  </Link>

                  <div className="flex-1 min-w-0">
                    <Link
                      href={`/product/${product.id}`}
                      className="text-sm sm:text-base font-bold text-[#0A2558] line-clamp-2 hover:text-[#0D5BC6]"
                    >
                      {product.name}
                    </Link>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {formatINR(product.price)} each
                    </p>

                    <div className="flex items-center justify-between mt-3">
                      <div className="inline-flex items-center rounded-xl border border-slate-200 bg-[#F7FAFF]">
                        <button
                          type="button"
                          onClick={() => updateQuantity(product.id, quantity - 1)}
                          aria-label={`Decrease quantity of ${product.name}`}
                          className="p-2 text-[#0A2558] hover:bg-slate-200/70 rounded-l-xl"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="px-3 text-sm font-bold text-[#0A2558]">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(product.id, quantity + 1)}
                          aria-label={`Increase quantity of ${product.name}`}
                          className="p-2 text-[#0A2558] hover:bg-slate-200/70 rounded-r-xl"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-base font-extrabold text-[#0D5BC6]">
                          {formatINR(product.price * quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeItem(product.id)}
                          aria-label={`Remove ${product.name}`}
                          className="p-1.5 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Order Summary Card */}
            <aside className="lg:col-span-5 rounded-2xl border border-slate-100 bg-[#F7FAFF] p-5 sm:p-6 space-y-4">
              <h2 className="text-lg font-extrabold text-[#0A2558]">Order Summary</h2>

              <div className="space-y-2 text-sm border-b border-slate-200 pb-4">
                <div className="flex justify-between text-slate-600">
                  <span>Items ({totalItems})</span>
                  <span>{formatINR(totalAmount)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Payment Method</span>
                  <span className="font-semibold text-[#0A2558]">Order via WhatsApp</span>
                </div>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-base font-bold text-[#0A2558]">Grand Total</span>
                <span className="text-2xl font-extrabold text-[#0D5BC6]">
                  {formatINR(totalAmount)}
                </span>
              </div>

              <a
                href={orderHref}
                target={isMobile ? undefined : '_blank'}
                rel={isMobile ? undefined : 'noopener noreferrer'}
                className="flex items-center justify-center gap-2 w-full py-3.5 px-5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-bold text-base shadow-sm transition-colors"
              >
                <WhatsAppIcon className="w-5 h-5" />
                <span>Order on WhatsApp</span>
              </a>

              <WhatsAppFallbackNote webFallbackHref={webFallbackHref} />

              <p className="text-xs text-slate-500 text-center">
                Clicking above opens WhatsApp with your itemized order ready to send.
              </p>
            </aside>
          </div>
        )}
      </main>

      <TrustFooter />
    </div>
  );
}
