'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Check, Heart, Minus, Plus, Star, Zap } from 'lucide-react';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { useCart } from '@/context/CartContext';
import { useStoreCustomer } from '@/context/StoreCustomerContext';
import { useStoreSettings } from '@/context/StoreSettingsContext';
import { useInfiniteSlider } from '@/hooks/useInfiniteSlider';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import { calculateDualPricing } from '@/lib/pricing';
import { SITE_CONFIG } from '@/lib/siteConfig';
import { getProductCanonicalPath } from '@/lib/validation/product';
import {
  buildProductEnquiryWhatsAppMessage,
  buildProductShareUrl,
} from '@/lib/whatsapp';
import type { Product } from '@/types/product';

interface ProductCardMediaProps {
  images: string[];
  alt: string;
  href: string;
  sizes: string;
  priority?: boolean;
  linkTabIndex?: number;
  onCardLinkClick?: () => void;
  badges?: React.ReactNode;
  topRight?: React.ReactNode;
  className?: string;
  paddingClass?: string;
}

/**
 * Shared square white-background product image stage:
 * - Desktop hover: fades immediately to 2nd image and cycles other images every 0.8s; cursor off returns immediately to 1st image.
 * - Extra images only preload after the 1st image finishes loading.
 * - Mobile: touch swipe left/right uses a cloned infinite loop `[last, ...images, first]` with zero rewind + dots below image; swiping never triggers link navigation.
 */
export function ProductCardMedia({
  images,
  alt,
  href,
  sizes,
  priority = false,
  linkTabIndex,
  onCardLinkClick,
  badges,
  topRight,
  className = '',
  paddingClass = 'p-1.5',
}: ProductCardMediaProps) {
  const safeImages = images.length > 0 ? images : [SITE_CONFIG.logo.main];
  const [hovered, setHovered] = useState(false);
  const [hoverIdx, setHoverIdx] = useState(0);
  const [primaryLoaded, setPrimaryLoaded] = useState(false);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);

  const count = safeImages.length;
  const {
    trackItems,
    trackIndex,
    activeIndex: sliderActiveIdx,
    transitionEnabled,
    isLooping,
    stepNext,
    stepPrev,
    goTo,
    handleTransitionEnd,
  } = useInfiniteSlider(safeImages, 280);

  // Desktop hover cycling (every 0.8s starting at 2nd image)
  useEffect(() => {
    if (!hovered || count <= 1) return;
    const timer = window.setInterval(() => {
      setHoverIdx((prev) => {
        if (count === 2) return 1;
        return prev + 1 >= count ? 1 : prev + 1;
      });
    }, 800);
    return () => window.clearInterval(timer);
  }, [hovered, count]);

  const handleMouseEnter = () => {
    if (count <= 1) return;
    setHovered(true);
    setHoverIdx(1);
  };

  const handleMouseLeave = () => {
    setHovered(false);
    setHoverIdx(0);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    didSwipeRef.current = false;
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || !isLooping) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 22 && Math.abs(dx) > Math.abs(dy)) {
      didSwipeRef.current = true;
      setHovered(false);
      if (dx < 0) stepNext();
      else stepPrev();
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

  const safeHoverIdx = hoverIdx < count ? hoverIdx : 0;

  return (
    <div className={className}>
      <div
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative aspect-square w-full overflow-hidden rounded-xl bg-white border border-rg-border/80 p-1.5"
      >
        <Link
          href={href}
          tabIndex={linkTabIndex}
          onClick={handleLinkClick}
          className="block w-full h-full relative"
        >
          {/* Mobile / Cloned Infinite Slide Track */}
          <div className="md:hidden w-full h-full overflow-hidden">
            <div
              onTransitionEnd={handleTransitionEnd}
              className={`flex w-full h-full ${
                transitionEnabled ? 'transition-transform duration-300 ease-out' : ''
              }`}
              style={{ transform: `translateX(-${trackIndex * 100}%)` }}
            >
              {trackItems.map((imgUrl, idx) => {
                const isDefaultRealSlide = isLooping ? idx === 1 : idx === 0;
                if (!isDefaultRealSlide && !primaryLoaded) {
                  return <div key={`ph-${idx}`} className="min-w-full h-full shrink-0" />;
                }
                return (
                  <div
                    key={`m-${imgUrl}-${idx}`}
                    className="relative min-w-full h-full shrink-0"
                  >
                    <Image
                      src={imgUrl}
                      alt={idx === 1 || !isLooping ? alt : `${alt} view`}
                      fill
                      priority={priority && isDefaultRealSlide}
                      loading={priority && isDefaultRealSlide ? undefined : 'eager'}
                      quality={85}
                      sizes={sizes}
                      onLoad={
                        isDefaultRealSlide ? () => setPrimaryLoaded(true) : undefined
                      }
                      className={`object-contain ${paddingClass}`}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Desktop Stage: 0.8s cross-fade cycling on hover, immediate return to 1st on leave */}
          <div className="hidden md:block w-full h-full relative">
            <Image
              src={safeImages[0]}
              alt={alt}
              fill
              priority={priority}
              loading={priority ? undefined : 'lazy'}
              quality={85}
              sizes={sizes}
              onLoad={() => setPrimaryLoaded(true)}
              className={`object-contain ${paddingClass} transition-opacity duration-300 ${
                !hovered || safeHoverIdx === 0 ? 'opacity-100' : 'opacity-0'
              }`}
            />
            {primaryLoaded &&
              safeImages.slice(1).map((imgUrl, idx) => {
                const realIdx = idx + 1;
                return (
                  <Image
                    key={`d-${imgUrl}-${realIdx}`}
                    src={imgUrl}
                    alt={`${alt} view ${realIdx + 1}`}
                    fill
                    loading="eager"
                    quality={85}
                    sizes={sizes}
                    className={`object-contain ${paddingClass} transition-opacity duration-300 ${
                      hovered && safeHoverIdx === realIdx ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                );
              })}
          </div>
        </Link>

        {badges}
        {topRight}
      </div>

        {/* Dots under image (mobile only, when product has > 1 image) */}
      {isLooping && (
        <div
          className="flex md:hidden items-center justify-center gap-1 pt-1.5"
          aria-label="Product card image switcher"
        >
          {safeImages.map((_, idx) => (
            <button
              key={`card-dot-${idx}`}
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                goTo(idx);
              }}
              aria-label={`View image ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                idx === sliderActiveIdx
                  ? 'w-3.5 bg-rg-accent'
                  : 'w-1.5 bg-rg-border'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Rose Gold Brand Product Card:
 * - Square white image area with object-fit: contain (0.8s desktop hover cycle + mobile cloned swipe loop)
 * - Red NEW and discount badges
 * - Playfair/Poppins typography, #8C4650 Add to Cart, WhatsApp #1FAA59 Buy Now
 * - Zero admin/management controls on public storefront
 */
export function ProductCard({
  product,
  layout = 'grid',
  showNewBadge = false,
  showActionButtons = true,
  isClone = false,
  priority = false,
  compactActions = false,
  className = '',
}: {
  product: Product;
  layout?: 'grid' | 'list';
  showNewBadge?: boolean;
  showActionButtons?: boolean;
  isClone?: boolean;
  priority?: boolean;
  compactActions?: boolean;
  className?: string;
}) {
  const { items, addItem, updateQuantity } = useCart();
  const { isWishlisted, toggleWishlist } = useStoreCustomer();
  const settings = useStoreSettings();
  const [justAdded, setJustAdded] = useState(false);

  const cartQty = items.find((i) => i.product.id === product.id)?.quantity ?? 0;
  const maxStockQty =
    typeof product.stock_count === 'number' && product.stock_count > 0
      ? Math.min(20, product.stock_count)
      : 20;

  const buildEnquiryMessage = useCallback(
    (origin: string) =>
      buildProductEnquiryWhatsAppMessage(
        product,
        buildProductShareUrl(product.id, origin)
      ),
    [product]
  );

  const { href: enquiryHref, isMobile } = useWhatsAppLink(buildEnquiryMessage);

  const discountPct = calculateDiscountPercent(product.price, product.mrp);
  const dual = calculateDualPricing(product.price, settings, product.category);
  const productHref = getProductCanonicalPath(product);
  const buyNowCheckoutHref = `/checkout?mode=buynow&product=${encodeURIComponent(product.id)}&qty=1`;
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
      <article
        data-product-id={product.id}
        className="group flex gap-3.5 rounded-2xl border border-rg-border bg-white p-3 shadow-sm hover:shadow-md transition-all"
      >
        <ProductCardMedia
          images={cardImages}
          alt={product.name}
          href={productHref}
          sizes="140px"
          className="w-28 shrink-0"
          paddingClass="p-1"
          topRight={
            <button
              type="button"
              onClick={() => toggleWishlist(product)}
              aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
              className="absolute top-1.5 right-1.5 p-1 rounded-full bg-white/95 border border-rg-border/60 shadow-xs text-rg-muted hover:text-rg-badge z-10"
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  wishlisted ? 'fill-rg-badge text-rg-badge' : ''
                }`}
              />
            </button>
          }
        />

        <div className="flex-1 min-w-0 flex flex-col">
          <Link
            href={productHref}
            className="text-sm font-bold text-rg-rosewood line-clamp-2 hover:text-rg-accent"
          >
            {product.name}
          </Link>
          <div className="mt-1.5 space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="text-rg-muted-on-white">
                {settings.online_payment_enabled ? 'Cash on Delivery:' : 'Price:'}
              </span>
              <span className="flex items-baseline gap-1.5 font-bold text-rg-rosewood">
                <span>{formatINR(dual.codPrice)}</span>
                {discountPct && product.mrp && (
                  <span className="text-[11px] text-rg-muted line-through font-normal">
                    {formatINR(product.mrp)}
                  </span>
                )}
              </span>
            </div>
            {settings.online_payment_enabled && dual.isEligible && (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                    <span>Prepaid:</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-extrabold">
                      {dual.discountPercent}% OFF
                    </span>
                  </span>
                  <span className="text-base font-extrabold text-emerald-700">
                    {formatINR(dual.prepaidPrice)}
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-emerald-700">
                  Pay online and save {formatINR(dual.savings)}
                </p>
              </>
            )}
            {(settings.online_payment_enabled && dual.isEligible
              ? dual.prepaidPrice
              : dual.codPrice) >= settings.free_shipping_limit && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold">
                Free shipping
              </span>
            )}
          </div>
          <div className="mt-auto pt-2.5 grid grid-cols-3 gap-1.5">
            {cartQty > 0 && product.in_stock ? (
              <div className="min-h-[44px] flex items-center justify-between rounded-xl border border-rg-primary bg-rg-tile px-1">
                <button
                  type="button"
                  onClick={() => updateQuantity(product.id, cartQty - 1)}
                  aria-label={`Decrease quantity for ${product.name}`}
                  className="p-1.5 text-rg-rosewood hover:text-rg-accent font-bold"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-extrabold text-rg-rosewood tabular-nums">
                  {cartQty}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateQuantity(product.id, Math.min(maxStockQty, cartQty + 1))
                  }
                  aria-label={`Add one more ${product.name}`}
                  className="p-1.5 text-rg-rosewood hover:text-rg-accent font-bold"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!product.in_stock}
                onClick={handleAddToCart}
                className={`min-h-[44px] px-2 rounded-xl text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                  !product.in_stock
                    ? 'bg-rg-tile text-rg-muted cursor-not-allowed'
                    : justAdded
                      ? 'bg-emerald-600 text-white'
                      : 'bg-rg-primary hover:bg-rg-primary-hover text-white'
                }`}
              >
                {justAdded ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{justAdded ? 'Added' : 'Add'}</span>
              </button>
            )}
            {product.in_stock ? (
              <Link
                href={buyNowCheckoutHref}
                className="min-h-[44px] px-2 rounded-xl bg-rg-accent hover:bg-rg-primary-hover text-white text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors"
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>Buy Now</span>
              </Link>
            ) : (
              <span className="min-h-[44px] px-2 rounded-xl bg-rg-tile text-rg-muted text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 cursor-not-allowed">
                <span>Out of Stock</span>
              </span>
            )}
            <a
              href={enquiryHref}
              target={isMobile ? undefined : '_blank'}
              rel={isMobile ? undefined : 'noopener noreferrer'}
              aria-label={`WhatsApp enquiry for ${product.name}`}
              className="min-h-[44px] px-2 rounded-xl bg-rg-wa hover:bg-rg-wa-hover text-white text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors"
            >
              <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      </article>
    );
  }

  const btnTabIndex = isClone ? -1 : undefined;

  return (
    <article
      data-product-id={product.id}
      aria-hidden={isClone || undefined}
      className={`group flex flex-col rounded-2xl border border-rg-border bg-white shadow-sm hover:shadow-md transition-all duration-200 ${
        compactActions ? 'p-2.5 sm:p-3' : 'p-3 sm:p-4'
      } ${className}`}
    >
      <ProductCardMedia
        images={cardImages}
        alt={product.name}
        href={productHref}
        priority={priority}
        linkTabIndex={btnTabIndex}
        sizes={compactActions ? '(max-width: 640px) 200px, 440px' : '(max-width: 640px) 250px, 500px'}
        className={compactActions ? 'mb-2' : 'mb-3'}
        paddingClass={compactActions ? 'p-1' : 'p-1.5'}
        badges={
          <div className="absolute top-2 left-2 flex flex-col gap-1 items-start z-10 pointer-events-none">
            {showNewBadge && (
              <span className="px-2 py-0.5 rounded-full bg-rg-badge text-white text-[10px] font-extrabold tracking-wide shadow-xs">
                NEW
              </span>
            )}
            {!product.in_stock ? (
              <span className="px-2 py-0.5 rounded-full bg-rg-badge text-white text-[10px] font-bold">
                Out of Stock
              </span>
            ) : discountPct ? (
              <span className="px-2 py-0.5 rounded-full bg-rg-badge text-white text-[10px] font-bold">
                {discountPct}% OFF
              </span>
            ) : product.is_placeholder ? (
              <span className="px-2 py-0.5 rounded-full bg-rg-tile text-rg-rosewood text-[10px] font-bold">
                Sample Item
              </span>
            ) : null}
          </div>
        }
        topRight={
          <button
            type="button"
            tabIndex={btnTabIndex}
            onClick={() => toggleWishlist(product)}
            aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            className="absolute top-2 right-2 p-1.5 rounded-full bg-white/95 border border-rg-border shadow-xs text-rg-muted hover:text-rg-badge transition-colors z-10"
          >
            <Heart
              className={`w-4 h-4 ${wishlisted ? 'fill-rg-badge text-rg-badge' : ''}`}
            />
          </button>
        }
      />

      <div className="flex-1 flex flex-col">
        <Link
          href={productHref}
          tabIndex={btnTabIndex}
          className={`font-semibold text-rg-rosewood line-clamp-2 leading-snug hover:text-rg-accent transition-colors ${
            compactActions
              ? 'text-xs sm:text-sm min-h-[2rem] sm:min-h-[2.5rem]'
              : 'text-xs sm:text-[15px] min-h-[2.25rem] sm:min-h-[2.6rem]'
          }`}
        >
          {product.name}
        </Link>

        {product.rating_count > 0 && (
          <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-amber-700">
            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
            <span>{product.rating_avg.toFixed(1)}</span>
            <span className="text-rg-muted font-normal">
              ({product.rating_count})
            </span>
          </div>
        )}

        {/* Dual COD / Prepaid Pricing */}
        <div className="mt-1.5 space-y-0.5 rounded-xl bg-rg-blush/60 border border-rg-border/70 px-2 py-1.5">
          <div className="flex items-baseline justify-between gap-1 text-[11px] leading-tight">
            <span className="text-rg-muted-on-white truncate">
              {settings.online_payment_enabled ? 'COD:' : 'Price:'}
            </span>
            <span className="flex items-baseline gap-1 font-bold text-rg-rosewood tabular-nums shrink-0">
              <span>{formatINR(dual.codPrice)}</span>
              {discountPct && product.mrp && (
                <span className="text-[10px] text-rg-muted line-through font-normal">
                  {formatINR(product.mrp)}
                </span>
              )}
            </span>
          </div>

          {settings.online_payment_enabled && dual.isEligible ? (
            <>
              <div className="flex items-center justify-between gap-1 leading-tight">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 min-w-0">
                  <span>Prepaid:</span>
                  <span className="px-1 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-extrabold leading-none shrink-0">
                    {dual.discountPercent}% OFF
                  </span>
                </span>
                <span className="text-sm sm:text-base font-extrabold text-emerald-700 tabular-nums shrink-0">
                  {formatINR(dual.prepaidPrice)}
                </span>
              </div>
              <p className="text-[10px] font-semibold text-emerald-700 leading-tight truncate">
                Pay online and save {formatINR(dual.savings)}
              </p>
            </>
          ) : null}

          {(settings.online_payment_enabled && dual.isEligible
            ? dual.prepaidPrice
            : dual.codPrice) >= settings.free_shipping_limit && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-extrabold">
              Free shipping
            </span>
          )}
        </div>

        {showActionButtons && (
          <div className="mt-auto pt-2.5 space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              {cartQty > 0 && product.in_stock ? (
                <div className="min-h-[44px] w-full flex items-center justify-between rounded-xl border-2 border-rg-primary bg-rg-tile px-1">
                  <button
                    type="button"
                    tabIndex={btnTabIndex}
                    onClick={() => updateQuantity(product.id, cartQty - 1)}
                    aria-label={`Decrease quantity for ${product.name}`}
                    className="min-w-[30px] min-h-[36px] inline-flex items-center justify-center text-rg-rosewood hover:text-rg-accent rounded-lg"
                  >
                    <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
                  </button>
                  <span className="text-xs sm:text-sm font-extrabold text-rg-rosewood tabular-nums">
                    {cartQty}
                  </span>
                  <button
                    type="button"
                    tabIndex={btnTabIndex}
                    onClick={() =>
                      updateQuantity(product.id, Math.min(maxStockQty, cartQty + 1))
                    }
                    aria-label={`Add one more ${product.name}`}
                    className="min-w-[30px] min-h-[36px] inline-flex items-center justify-center text-rg-rosewood hover:text-rg-accent rounded-lg"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  tabIndex={btnTabIndex}
                  disabled={!product.in_stock}
                  onClick={handleAddToCart}
                  className={`min-h-[44px] w-full inline-flex items-center justify-center gap-1 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap px-1.5 text-[11px] sm:text-xs ${
                    !product.in_stock
                      ? 'bg-rg-tile text-rg-muted cursor-not-allowed'
                      : justAdded
                        ? 'bg-emerald-600 text-white'
                        : 'bg-rg-primary hover:bg-rg-primary-hover text-white'
                  }`}
                >
                  {justAdded ? (
                    <>
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Added</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
                      {compactActions ? (
                        <>
                          <span className="sm:hidden">Add</span>
                          <span className="hidden sm:inline">Add to Cart</span>
                        </>
                      ) : (
                        <span>{product.in_stock ? 'Add' : 'Out'}</span>
                      )}
                    </>
                  )}
                </button>
              )}

              {product.in_stock ? (
                <Link
                  href={buyNowCheckoutHref}
                  tabIndex={btnTabIndex}
                  className="min-h-[44px] w-full inline-flex items-center justify-center gap-1 rounded-xl font-bold bg-rg-accent hover:bg-rg-primary-hover text-white transition-colors whitespace-nowrap px-1.5 text-[11px] sm:text-xs"
                >
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                  <span>Buy Now</span>
                </Link>
              ) : (
                <span className="min-h-[44px] w-full inline-flex items-center justify-center gap-1 rounded-xl font-bold bg-rg-tile text-rg-muted cursor-not-allowed whitespace-nowrap px-1.5 text-[11px] sm:text-xs">
                  <span>Out of Stock</span>
                </span>
              )}
            </div>

            <a
              href={enquiryHref}
              tabIndex={btnTabIndex}
              target={isMobile ? undefined : '_blank'}
              rel={isMobile ? undefined : 'noopener noreferrer'}
              aria-label={`Enquire about ${product.name} on WhatsApp`}
              className="min-h-[44px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl font-bold bg-rg-wa hover:bg-rg-wa-hover text-white transition-colors whitespace-nowrap px-2 text-[11px] sm:text-xs"
            >
              <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
              <span>WhatsApp Enquiry</span>
            </a>
          </div>
        )}
      </div>
    </article>
  );
}
