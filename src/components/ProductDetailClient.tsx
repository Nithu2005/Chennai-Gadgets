'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, Check, Minus, Plus, ShieldCheck, ShoppingCart, Truck } from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { useCart } from '@/context/CartContext';
import { formatINR } from '@/lib/format';
import { buildSingleProductWhatsAppMessage, buildWhatsAppUrl } from '@/lib/whatsapp';
import type { Product } from '@/types/product';

export function ProductDetailClient({ product }: { product: Product }) {
  const { addItem, openDrawer } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  const handleAddToCart = () => {
    if (!product.in_stock) return;
    addItem(product, quantity);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1500);
  };

  const buyNowUrl = buildWhatsAppUrl(buildSingleProductWhatsAppMessage(product));

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <StoreHeader />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
        <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-2 text-xs sm:text-sm text-slate-500">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-semibold text-[#0D5BC6] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Store</span>
          </Link>
          <span>/</span>
          <Link
            href={`/?category=${encodeURIComponent(product.category)}#products`}
            className="hover:text-[#0A2558]"
          >
            {product.category}
          </Link>
        </nav>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-10 items-start">
          {/* Big Product Image */}
          <div className="md:col-span-6 rounded-2xl border border-slate-100 bg-[#F7FAFF] p-3 sm:p-4 shadow-sm">
            <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-white">
              <Image
                src={product.image_url}
                alt={product.name}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
          </div>

          {/* Product Details & Purchase Actions */}
          <div className="md:col-span-6 space-y-5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="px-3 py-1 rounded-full bg-[#EEF4FF] text-[#0D5BC6] text-xs font-bold">
                {product.category}
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  product.in_stock
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                {product.in_stock ? 'In Stock' : 'Out of Stock'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A2558] leading-tight">
              {product.name}
            </h1>

            <p className="text-3xl font-extrabold text-[#0D5BC6]">
              {formatINR(product.price)}
            </p>

            <div className="rounded-2xl bg-[#F7FAFF] border border-slate-100 p-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Product Description
              </h2>
              <p className="text-sm sm:text-base text-[#0A2558]/90 leading-relaxed whitespace-pre-line">
                {product.description || 'Quality gadget available at Chennai Gadgets.'}
              </p>
            </div>

            {/* Quantity & Action Buttons */}
            <div className="space-y-3 pt-1">
              {product.in_stock && (
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-[#0A2558]">Quantity:</span>
                  <div className="inline-flex items-center rounded-xl border border-slate-200 bg-[#F7FAFF]">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                      className="p-2.5 text-[#0A2558] hover:bg-slate-200/70 rounded-l-xl"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="px-4 text-sm font-bold text-[#0A2558]">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => q + 1)}
                      aria-label="Increase quantity"
                      className="p-2.5 text-[#0A2558] hover:bg-slate-200/70 rounded-r-xl"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={!product.in_stock}
                  onClick={handleAddToCart}
                  className={`inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl font-bold text-sm sm:text-base shadow-sm transition-colors ${
                    !product.in_stock
                      ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                      : justAdded
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#0D5BC6] hover:bg-[#0A4AA3] text-white'
                  }`}
                >
                  {justAdded ? (
                    <>
                      <Check className="w-5 h-5" />
                      <span>Added to Cart</span>
                    </>
                  ) : (
                    <>
                      <ShoppingCart className="w-5 h-5" />
                      <span>{product.in_stock ? 'Add to Cart' : 'Out of Stock'}</span>
                    </>
                  )}
                </button>

                <a
                  href={buyNowUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-bold text-sm sm:text-base shadow-sm transition-colors"
                >
                  <WhatsAppIcon className="w-5 h-5" />
                  <span>Buy on WhatsApp</span>
                </a>
              </div>

              {justAdded && (
                <button
                  type="button"
                  onClick={openDrawer}
                  className="text-sm font-semibold text-[#0D5BC6] hover:underline"
                >
                  Open cart drawer & proceed to WhatsApp checkout →
                </button>
              )}
            </div>

            {/* Store Trust Notes */}
            <div className="grid grid-cols-2 gap-3 pt-2 text-xs text-slate-600">
              <div className="flex items-center gap-2 rounded-xl border border-slate-100 p-3">
                <ShieldCheck className="w-5 h-5 text-[#0D5BC6] shrink-0" />
                <span>Quality checked before dispatch</span>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-slate-100 p-3">
                <Truck className="w-5 h-5 text-[#0D5BC6] shrink-0" />
                <span>Fast delivery & WhatsApp updates</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      <TrustFooter />
    </div>
  );
}
