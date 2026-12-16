'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Check, Heart, ShoppingCart, Star } from 'lucide-react';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { useCart } from '@/context/CartContext';
import { useStoreCustomer } from '@/context/StoreCustomerContext';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import { getProductCanonicalPath } from '@/lib/validation/product';
import {
  buildProductShareUrl,
  buildSingleProductWhatsAppMessage,
} from '@/lib/whatsapp';
import type { Product } from '@/types/product';

interface ProductCardMediaProps {
  images: string[];
  alt: string;
  href: string;
  sizes: string;
  priority?: boolean;
  onCardLinkClick?: () => void;
  badges?: React.ReactNode;
  topRight?: React.ReactNode;
  className?: string;
  paddingClass?: string;
}

/**
 * Shared square white-background product image stage with:
 * - Desktop hover: starts immediately on image 2 and cycles extra images every 0.8s; returns to image 1 on mouse leave
 * - Extra images only preload after the 1st image finishes loading
 * - Mobile: touch swipe left/right + dot indicators (swiping never triggers card link navigation)
 */
export function ProductCardMedia({
  images,
  alt,
  href,
  sizes,
  priority = false,
  onCardLinkClick,
  badges,
  topRight,
  className = '',
  paddingClass = 'p-1.5',
}: ProductCardMediaProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [primaryLoaded, setPrimaryLoaded] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);

  const count = images.length;

  useEffect(() => {
    if (!hovered || count <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => {
        if (count === 2) return 1;
        return prev + 1 >= count ? 1 : prev + 1;
      });
    }, 800);
    return () => window.clearInterval(timer);
  }, [hovered, count]);

  const handleMouseEnter = () => {
    if (count <= 1) return;
    setHovered(true);
    setActiveIdx(1);
  };

  const handleMouseLeave = () => {
    setHovered(false);
    setActiveIdx(0);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    didSwipeRef.current = false;
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || count <= 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 22 && Math.abs(dx) > Math.abs(dy)) {
      didSwipeRef.current = true;
      setHovered(false);
      setActiveIdx((prev) =>
        dx < 0 ? (prev + 1) % count : (prev - 1 + count) % count
      );
    }
  };

  const handleLinkClick = (e: React.MouseEvent) => {
    if (didSwipeRef.current) {
      e.preventDefault();
      didSwipeRef.current = false;
      return;
    }
    onCardLinkClick?.();
  };

  const safeActiveIdx = activeIdx < count ? activeIdx : 0;

  return (
    <div className={className}>
      <div
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative aspect-square w-full overflow-hidden rounded-xl bg-white border border-slate-100/80 p-1.5"
      >
        <Link
          href={href}
          onClick={handleLinkClick}
          className="block w-full h-full relative"
        >
          {/* Always render first (main) image */}
          <Image
            src={images[0]}
            alt={alt}
            fill
            priority={priority}
            loading={priority ? undefined : 'lazy'}
            quality={85}
            sizes={sizes}
            onLoad={() => setPrimaryLoaded(true)}
            className={`object-contain ${paddingClass} transition-opacity duration-300 ${
              safeActiveIdx === 0 ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Preload & render extra images only after primary image has loaded */}
          {primaryLoaded &&
            images.slice(1).map((imgUrl, idx) => {
              const targetIdx = idx + 1;
              return (
                <Image
                  key={`${imgUrl}-${targetIdx}`}
                  src={imgUrl}
                  alt={`${alt} view ${targetIdx + 1}`}
                  fill
                  loading="eager"
                  quality={85}
                  sizes={sizes}
                  className={`object-contain ${paddingClass} transition-opacity duration-300 ${
                    safeActiveIdx === targetIdx ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              );
            })}
        </Link>

        {badges}
        {topRight}
      </div>

      {/* Mobile Dots (only when product has > 1 image) */}
      {count > 1 && (
        <div
          className="flex md:hidden items-center justify-center gap-1 pt-1.5"
          aria-label="Product card image switcher"
        >
          {images.map((_, idx) => (
            <button
              key={`card-dot-${idx}`}
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setHovered(false);
                setActiveIdx(idx);
              }}
              aria-label={`View image ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                idx === safeActiveIdx
                  ? 'w-3.5 bg-[#0D5BC6]'
                  : 'w-1.5 bg-slate-300'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Brand-store product card:
 * - Square white background image (object-contain) with 0.8s desktop hover cycling & mobile swipe/dots
 * - Discount badge, optional star rating, wishlist heart
 * - Price + strikethrough MRP
 * - Equal-size "Add to Cart" and plain `<a href>` "Buy Now" buttons
 * - Zero admin/management controls on public storefront
 */
export function ProductCard({
  product,
  layout = 'grid',
  showNewBadge = false,
}: {
  product: Product;
  layout?: 'grid' | 'list';
  showNewBadge?: boolean;
}) {
  const { addItem } = useCart();
  const { isWishlisted, toggleWishlist } = useStoreCustomer();
  const [justAdded, setJustAdded] = useState(false);

  const buildMessage = useCallback(
    (origin: string) =>
      buildSingleProductWhatsAppMessage(
        product,
        1,
        buildProductShareUrl(product.id, origin)
      ),
    [product]
  );

  const { href: buyNowHref, isMobile } = useWhatsAppLink(buildMessage);

  const discountPct = calculateDiscountPercent(product.price, product.mrp);
  const productHref = getProductCanonicalPath(product);
  const wishlisted = isWishlisted(product.id);

  const cardImages = Array.from(
    new Set(
      (product.images && product.images.length > 0
        ? product.images
        : [product.image_url, ...(product.extra_images ?? [])]
      ).filter(Boolean)
    )
  ).slice(0, 5);

  const handleAddToCart = () => {
    if (!product.in_stock) return;
    addItem(product, 1);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1400);
  };

  if (layout === 'list') {
    return (
      <article className="group flex gap-3.5 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm hover:shadow-md transition-all">
        <ProductCardMedia
          images={cardImages}
          alt={product.name}
          href={productHref}
          sizes="120px"
          className="w-28 shrink-0"
          paddingClass="p-1"
          topRight={
            <button
              type="button"
              onClick={() => toggleWishlist(product)}
              aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
              className="absolute top-1.5 right-1.5 p-1 rounded-full bg-white/90 shadow-xs text-slate-500 hover:text-red-500 z-10"
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  wishlisted ? 'fill-red-500 text-red-500' : ''
                }`}
              />
            </button>
          }
        />

        <div className="flex-1 min-w-0 flex flex-col">
          <Link
            href={productHref}
            className="text-sm font-bold text-[#0A2558] line-clamp-2 hover:text-[#0D5BC6]"
          >
            {product.name}
          </Link>
          <div className="mt-1 flex items-baseline gap-2 flex-wrap">
            <span className="text-base font-extrabold text-[#0D5BC6]">
              {formatINR(product.price)}
            </span>
            {discountPct && product.mrp && (
              <>
                <span className="text-xs text-slate-400 line-through">
                  {formatINR(product.mrp)}
                </span>
                <span className="text-[11px] font-bold text-emerald-600">
                  {discountPct}% off
                </span>
              </>
            )}
          </div>
          <div className="mt-auto pt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!product.in_stock}
              onClick={handleAddToCart}
              className={`h-9 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 ${
                !product.in_stock
                  ? 'bg-slate-200 text-slate-500'
                  : justAdded
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#0D5BC6] text-white'
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>{justAdded ? 'Added' : 'Add to Cart'}</span>
            </button>
            <a
              href={buyNowHref}
              target={isMobile ? undefined : '_blank'}
              rel={isMobile ? undefined : 'noopener noreferrer'}
              className="h-9 rounded-lg bg-[#25D366] text-white text-xs font-bold inline-flex items-center justify-center gap-1"
            >
              <WhatsAppIcon className="w-3.5 h-3.5" />
              <span>Buy Now</span>
            </a>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col rounded-2xl border border-slate-100 bg-white p-3 sm:p-4 shadow-sm hover:shadow-md transition-all duration-200">
      <ProductCardMedia
        images={cardImages}
        alt={product.name}
        href={productHref}
        sizes="(max-width: 640px) 200px, 400px"
        className="mb-3"
        paddingClass="p-1.5"
        badges={
          <div className="absolute top-2 left-2 flex flex-col gap-1 items-start z-10 pointer-events-none">
            {showNewBadge && (
              <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold tracking-wide shadow-xs">
                NEW
              </span>
            )}
            {!product.in_stock ? (
              <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold">
                Out of Stock
              </span>
            ) : discountPct ? (
              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                {discountPct}% OFF
              </span>
            ) : product.is_placeholder ? (
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                Sample Item
              </span>
            ) : null}
          </div>
        }
        topRight={
          <button
            type="button"
            onClick={() => toggleWishlist(product)}
            aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            className="absolute top-2 right-2 p-1.5 rounded-full bg-white/95 border border-slate-100 shadow-xs text-slate-500 hover:text-red-500 transition-colors z-10"
          >
            <Heart
              className={`w-4 h-4 ${wishlisted ? 'fill-red-500 text-red-500' : ''}`}
            />
          </button>
        }
      />

      <div className="flex-1 flex flex-col">
        <Link
          href={productHref}
          className="text-xs sm:text-[15px] font-semibold text-[#0A2558] line-clamp-2 min-h-[2.25rem] sm:min-h-[2.6rem] leading-snug hover:text-[#0D5BC6] transition-colors"
        >
          {product.name}
        </Link>

        {product.rating_count > 0 && (
          <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-amber-600">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            <span>{product.rating_avg.toFixed(1)}</span>
            <span className="text-slate-400 font-normal">
              ({product.rating_count})
            </span>
          </div>
        )}

        <div className="mt-1.5 flex items-baseline gap-1.5 flex-wrap">
          <span className="text-base sm:text-lg font-extrabold text-[#0D5BC6]">
            {formatINR(product.price)}
          </span>
          {discountPct && product.mrp && (
            <span className="text-[11px] sm:text-xs text-slate-400 line-through">
              {formatINR(product.mrp)}
            </span>
          )}
        </div>

        <div className="mt-auto pt-3 grid grid-cols-2 gap-1.5 sm:gap-2">
          <button
            type="button"
            disabled={!product.in_stock}
            onClick={handleAddToCart}
            className={`h-9 sm:h-10 w-full inline-flex items-center justify-center gap-1 px-1.5 sm:px-2.5 rounded-lg sm:rounded-xl font-bold text-[11px] sm:text-xs transition-all cursor-pointer whitespace-nowrap ${
              !product.in_stock
                ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                : justAdded
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#0D5BC6] hover:bg-[#0A4AA3] text-white'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>Added</span>
              </>
            ) : (
              <>
                <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                <span>Add to Cart</span>
              </>
            )}
          </button>

          {product.in_stock ? (
            <a
              href={buyNowHref}
              target={isMobile ? undefined : '_blank'}
              rel={isMobile ? undefined : 'noopener noreferrer'}
              className="h-9 sm:h-10 w-full inline-flex items-center justify-center gap-1 px-1.5 sm:px-2.5 rounded-lg sm:rounded-xl font-bold text-[11px] sm:text-xs bg-[#25D366] hover:bg-[#1EBE5D] text-white transition-colors whitespace-nowrap"
            >
              <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Buy Now</span>
            </a>
          ) : (
            <span className="h-9 sm:h-10 w-full inline-flex items-center justify-center gap-1 px-1.5 sm:px-2.5 rounded-lg sm:rounded-xl font-bold text-[11px] sm:text-xs bg-slate-100 text-slate-400 cursor-not-allowed whitespace-nowrap">
              <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Buy Now</span>
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
