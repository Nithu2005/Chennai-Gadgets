'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Truck,
  X,
  ZoomIn,
} from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { WhatsAppFallbackNote } from '@/components/WhatsAppFallbackNote';
import { useCart } from '@/context/CartContext';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import {
  buildProductShareUrl,
  buildSingleProductWhatsAppMessage,
} from '@/lib/whatsapp';
import type { Product } from '@/types/product';

interface ProductDetailClientProps {
  product: Product;
  similarProducts: Product[];
}

/**
 * Build ordered "Product Details" table rows, omitting empty values.
 */
function buildDetailRows(product: Product): Array<{ label: string; value: string }> {
  const specs = product.specifications ?? {};
  const consumedKeys = new Set<string>();

  const pickSpec = (...aliases: string[]): string => {
    for (const alias of aliases) {
      const matchKey = Object.keys(specs).find(
        (k) => k.toLowerCase() === alias.toLowerCase()
      );
      if (matchKey && specs[matchKey]?.trim()) {
        consumedKeys.add(matchKey);
        return specs[matchKey].trim();
      }
    }
    return '';
  };

  const rows: Array<{ label: string; value: string }> = [];

  const pushIfValue = (label: string, value: string) => {
    if (value.trim()) {
      rows.push({ label, value: value.trim() });
    }
  };

  pushIfValue('Category', product.category);
  pushIfValue('Brand', product.brand || pickSpec('Brand'));
  pushIfValue('Display Type', pickSpec('Display Type', 'Display'));
  pushIfValue('Strap Material', pickSpec('Strap Material', 'Strap'));
  pushIfValue('Case Material', pickSpec('Case Material', 'Case', 'Case/Bezel'));
  pushIfValue('Dial Colour', pickSpec('Dial Colour', 'Colour', 'Color', 'Dial Color'));
  pushIfValue('Size', pickSpec('Size'));
  pushIfValue('Weight', pickSpec('Weight', 'Package Weight'));
  pushIfValue('Warranty', pickSpec('Warranty'));
  pushIfValue('Country of Origin', pickSpec('Country of Origin'));

  // Append any remaining owner-added specification rows
  for (const [key, val] of Object.entries(specs)) {
    if (!consumedKeys.has(key) && val?.trim()) {
      rows.push({ label: key, value: val.trim() });
    }
  }

  return rows;
}

export function ProductDetailClient({
  product,
  similarProducts,
}: ProductDetailClientProps) {
  const { addItem } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const buildMessage = useCallback(
    (origin: string) =>
      buildSingleProductWhatsAppMessage(
        product,
        quantity,
        buildProductShareUrl(product.id, origin)
      ),
    [product, quantity]
  );

  const {
    href: buyNowHref,
    webFallbackHref,
    isMobile,
  } = useWhatsAppLink(buildMessage);

  const allImages = useMemo(() => {
    const list = [product.image_url, ...(product.extra_images ?? [])].filter(Boolean);
    return Array.from(new Set(list));
  }, [product.image_url, product.extra_images]);

  const activeImage = allImages[activeImageIndex] ?? product.image_url;
  const discountPct = calculateDiscountPercent(product.price, product.mrp);
  const detailRows = useMemo(() => buildDetailRows(product), [product]);

  const handleAddToCart = () => {
    if (!product.in_stock) return;
    addItem(product, quantity);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1500);
  };

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight' && allImages.length > 1) {
        setActiveImageIndex((idx) => (idx + 1) % allImages.length);
      }
      if (e.key === 'ArrowLeft' && allImages.length > 1) {
        setActiveImageIndex((idx) => (idx - 1 + allImages.length) % allImages.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, allImages.length]);

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <StoreHeader />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-7 pb-24 md:pb-12">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-4 sm:mb-6 flex items-center gap-2 text-xs sm:text-sm text-slate-500 overflow-x-auto whitespace-nowrap"
        >
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-semibold text-[#0D5BC6] hover:underline shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Home</span>
          </Link>
          <span>/</span>
          <Link
            href={`/?category=${encodeURIComponent(product.category)}#products`}
            className="hover:text-[#0A2558] shrink-0"
          >
            {product.category}
          </Link>
          <span>/</span>
          <span className="truncate text-[#0A2558] font-medium">{product.name}</span>
        </nav>

        {/* Desktop: 2-column (Gallery left, Info right) | Mobile: Single stacked column */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          {/* 1. Image Gallery */}
          <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-3">
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Tap to zoom product image"
              className="group relative aspect-square w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-6 shadow-xs cursor-zoom-in block"
            >
              <Image
                src={activeImage}
                alt={product.name}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-contain p-3 sm:p-5 transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0A2558] shadow-xs">
                <ZoomIn className="w-3.5 h-3.5 text-[#0D5BC6]" />
                <span>Zoom</span>
              </span>
            </button>

            {allImages.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                {allImages.map((imgUrl, idx) => {
                  const selected = idx === activeImageIndex;
                  return (
                    <button
                      key={`${imgUrl}-${idx}`}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      aria-label={`View image ${idx + 1}`}
                      className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-white border-2 shrink-0 p-1 transition-all ${
                        selected
                          ? 'border-[#0D5BC6] ring-2 ring-[#0D5BC6]/20'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <Image
                        src={imgUrl}
                        alt={`${product.name} thumbnail ${idx + 1}`}
                        fill
                        sizes="80px"
                        className="object-contain p-1"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Product Info (Sections 2 to 9 in exact order) */}
          <div className="lg:col-span-6 space-y-5">
            {/* 2. Product Title */}
            <div>
              {product.brand && (
                <p className="text-xs font-bold uppercase tracking-wider text-[#0D5BC6] mb-1">
                  {product.brand}
                </p>
              )}
              <h1 className="text-xl sm:text-2xl lg:text-[28px] font-extrabold text-[#0A2558] leading-snug line-clamp-2 sm:line-clamp-none">
                {product.name}
              </h1>
            </div>

            {/* 3. Price + Optional MRP + % Off */}
            <div className="flex items-baseline gap-3 flex-wrap">
              <span className="text-3xl sm:text-4xl font-extrabold text-[#0A2558]">
                {formatINR(product.price)}
              </span>
              {discountPct && product.mrp && (
                <>
                  <span className="text-base sm:text-lg text-slate-400 line-through font-medium">
                    MRP {formatINR(product.mrp)}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs sm:text-sm font-extrabold">
                    {discountPct}% off
                  </span>
                </>
              )}
            </div>

            {/* 4. Stock Status */}
            <div>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs sm:text-sm font-bold ${
                  product.in_stock
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    product.in_stock ? 'bg-emerald-500' : 'bg-red-500'
                  }`}
                />
                {product.in_stock ? 'In Stock' : 'Out of Stock'}
              </span>
            </div>

            {/* 5. Desktop Action Buttons (Side by side; sticky bar on mobile below) */}
            <div className="hidden md:block space-y-2 pt-1">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={!product.in_stock}
                  onClick={handleAddToCart}
                  className={`h-12 w-full inline-flex items-center justify-center gap-2 px-5 rounded-xl font-bold text-sm sm:text-base shadow-sm transition-colors ${
                    !product.in_stock
                      ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                      : justAdded
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#0D5BC6] hover:bg-[#0A4AA3] text-white'
                  }`}
                >
                  {justAdded ? (
                    <>
                      <Check className="w-5 h-5 shrink-0" />
                      <span>Added to Cart</span>
                    </>
                  ) : (
                    <>
                      <ShoppingCart className="w-5 h-5 shrink-0" />
                      <span>{product.in_stock ? 'Add to Cart' : 'Out of Stock'}</span>
                    </>
                  )}
                </button>

                {product.in_stock ? (
                  <a
                    href={buyNowHref}
                    target={isMobile ? undefined : '_blank'}
                    rel={isMobile ? undefined : 'noopener noreferrer'}
                    className="h-12 w-full inline-flex items-center justify-center gap-2 px-5 rounded-xl font-bold text-sm sm:text-base shadow-sm bg-[#25D366] hover:bg-[#1EBE5D] text-white transition-colors"
                  >
                    <WhatsAppIcon className="w-5 h-5 shrink-0" />
                    <span>Buy Now</span>
                  </a>
                ) : (
                  <span className="h-12 w-full inline-flex items-center justify-center gap-2 px-5 rounded-xl font-bold text-sm sm:text-base bg-slate-100 text-slate-400 cursor-not-allowed">
                    <WhatsAppIcon className="w-5 h-5 shrink-0" />
                    <span>Buy Now</span>
                  </span>
                )}
              </div>

              {product.in_stock && (
                <WhatsAppFallbackNote webFallbackHref={webFallbackHref} />
              )}
            </div>

            {/* 6. Quantity Selector */}
            {product.in_stock && (
              <div className="flex items-center gap-3.5">
                <span className="text-sm font-bold text-[#0A2558]">Quantity</span>
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-[#F7FAFF]">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="p-2.5 text-[#0A2558] hover:bg-slate-200/70 rounded-l-xl transition-colors"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span
                    data-testid="product-quantity"
                    className="px-4 text-sm font-extrabold text-[#0A2558] min-w-[2.5rem] text-center"
                  >
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => q + 1)}
                    aria-label="Increase quantity"
                    className="p-2.5 text-[#0A2558] hover:bg-slate-200/70 rounded-r-xl transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* 7. Delivery & Trust Row */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3 rounded-2xl border border-slate-100 bg-[#F7FAFF] p-3 sm:p-4">
              <div className="flex flex-col items-center text-center gap-1.5">
                <div className="w-9 h-9 rounded-full bg-[#DCEBFF] text-[#0D5BC6] flex items-center justify-center">
                  <Truck className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <span className="text-[11px] sm:text-xs font-bold text-[#0A2558]">
                  Fast Delivery
                </span>
              </div>

              <div className="flex flex-col items-center text-center gap-1.5">
                <div className="w-9 h-9 rounded-full bg-[#DCEBFF] text-[#0D5BC6] flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <span className="text-[11px] sm:text-xs font-bold text-[#0A2558]">
                  Trusted Store
                </span>
              </div>

              <div className="flex flex-col items-center text-center gap-1.5">
                <div className="w-9 h-9 rounded-full bg-[#DCEBFF] text-[#0D5BC6] flex items-center justify-center">
                  <Headphones className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <span className="text-[11px] sm:text-xs font-bold text-[#0A2558]">
                  Customer Support
                </span>
              </div>
            </div>

            {/* 8. Product Details Table */}
            {detailRows.length > 0 && (
              <section aria-label="Product Details" className="space-y-2.5">
                <h2 className="text-base sm:text-lg font-extrabold text-[#0A2558]">
                  Product Details
                </h2>
                <div className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden divide-y divide-slate-100">
                  {detailRows.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-start justify-between gap-4 px-4 py-3 text-xs sm:text-sm"
                    >
                      <span className="text-slate-500 font-medium shrink-0">
                        {row.label}
                      </span>
                      <span className="text-[#0A2558] font-semibold text-right">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 9. Description Section */}
            <section aria-label="Description" className="space-y-2.5">
              <h2 className="text-base sm:text-lg font-extrabold text-[#0A2558]">
                Description
              </h2>
              <div className="rounded-2xl border border-slate-100 bg-[#F9FBFF] p-4 sm:p-5">
                <p className="text-sm sm:text-[15px] text-[#0A2558]/90 leading-relaxed whitespace-pre-line">
                  {product.description || 'Quality gadget available at Chennai Gadgets.'}
                </p>
              </div>
            </section>
          </div>
        </div>

        {/* 10. Similar Products Horizontal Scroll Row */}
        {similarProducts.length > 0 && (
          <section aria-label="Similar Products" className="mt-10 sm:mt-14 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0A2558]">
                Similar Products
              </h2>
              <Link
                href={`/?category=${encodeURIComponent(product.category)}#products`}
                className="text-xs sm:text-sm font-bold text-[#0D5BC6] hover:underline"
              >
                View all {product.category}
              </Link>
            </div>

            <div className="flex gap-3.5 sm:gap-4 overflow-x-auto pb-3 snap-x snap-mandatory">
              {similarProducts.map((item) => {
                const simDiscount = calculateDiscountPercent(item.price, item.mrp);
                return (
                  <Link
                    key={item.id}
                    href={`/product/${item.id}`}
                    className="snap-start shrink-0 w-44 sm:w-52 rounded-2xl border border-slate-100 bg-white p-3 shadow-xs hover:shadow-md transition-shadow flex flex-col"
                  >
                    <div className="relative aspect-square w-full rounded-xl bg-white border border-slate-100 overflow-hidden mb-2.5 p-2">
                      <Image
                        src={item.image_url}
                        alt={item.name}
                        fill
                        loading="lazy"
                        sizes="208px"
                        className="object-contain p-1"
                      />
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-[#0A2558] line-clamp-2 min-h-[2.25rem]">
                      {item.name}
                    </p>
                    <div className="mt-1.5 flex items-baseline gap-1.5 flex-wrap">
                      <span className="text-sm sm:text-base font-extrabold text-[#0D5BC6]">
                        {formatINR(item.price)}
                      </span>
                      {simDiscount && item.mrp && (
                        <span className="text-[11px] text-slate-400 line-through">
                          {formatINR(item.mrp)}
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* 5 (Mobile). Fixed Sticky Bottom Action Bar */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 px-3.5 pt-2.5 pb-2 space-y-1.5 shadow-[0_-4px_20px_rgba(10,37,88,0.08)]">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!product.in_stock}
            onClick={handleAddToCart}
            className={`h-11 w-full inline-flex items-center justify-center gap-1.5 px-3 rounded-xl font-bold text-sm transition-colors ${
              !product.in_stock
                ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                : justAdded
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#0D5BC6] active:bg-[#0A4AA3] text-white'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-4 h-4 shrink-0" />
                <span>Added</span>
              </>
            ) : (
              <>
                <ShoppingCart className="w-4 h-4 shrink-0" />
                <span>{product.in_stock ? 'Add to Cart' : 'Out of Stock'}</span>
              </>
            )}
          </button>

          {product.in_stock ? (
            <a
              href={buyNowHref}
              className="h-11 w-full inline-flex items-center justify-center gap-1.5 px-3 rounded-xl font-bold text-sm bg-[#25D366] active:bg-[#1EBE5D] text-white transition-colors"
            >
              <WhatsAppIcon className="w-4 h-4 shrink-0" />
              <span>Buy Now</span>
            </a>
          ) : (
            <span className="h-11 w-full inline-flex items-center justify-center gap-1.5 px-3 rounded-xl font-bold text-sm bg-slate-100 text-slate-400 cursor-not-allowed">
              <WhatsAppIcon className="w-4 h-4 shrink-0" />
              <span>Buy Now</span>
            </span>
          )}
        </div>

        {product.in_stock && (
          <WhatsAppFallbackNote webFallbackHref={webFallbackHref} compact />
        )}
      </div>

      {/* Tap-to-Zoom Lightbox Modal */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product image zoom"
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close zoom view"
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white"
          >
            <X className="w-6 h-6" />
          </button>

          {allImages.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveImageIndex(
                  (idx) => (idx - 1 + allImages.length) % allImages.length
                );
              }}
              aria-label="Previous image"
              className="absolute left-3 sm:left-6 p-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white z-10"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
          )}

          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl aspect-square rounded-2xl bg-white overflow-hidden p-4"
          >
            <Image
              src={activeImage}
              alt={product.name}
              fill
              sizes="100vw"
              className="object-contain p-4"
            />
          </div>

          {allImages.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveImageIndex((idx) => (idx + 1) % allImages.length);
              }}
              aria-label="Next image"
              className="absolute right-3 sm:right-6 p-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white z-10"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          )}
        </div>
      )}

      <TrustFooter />
    </div>
  );
}
