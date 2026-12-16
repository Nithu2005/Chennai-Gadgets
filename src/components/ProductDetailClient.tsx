'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  BadgePercent,
  Check,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Heart,
  Loader2,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Star,
  Tag,
  Truck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { WhatsAppFallbackNote } from '@/components/WhatsAppFallbackNote';
import { useCart } from '@/context/CartContext';
import { useStoreCustomer } from '@/context/StoreCustomerContext';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import {
  getCategoryPathFromName,
  getProductCanonicalPath,
} from '@/lib/validation/product';
import {
  buildProductShareUrl,
  buildSingleProductWhatsAppMessage,
  buildWhatsAppUrl,
} from '@/lib/whatsapp';
import type { Product } from '@/types/product';
import type { Review, StoreSettings } from '@/types/store';

interface ProductDetailClientProps {
  product: Product;
  similarProducts: Product[];
  reviews: Review[];
  settings: StoreSettings;
}

interface PincodeCheckState {
  pincode: string;
  city: string;
  state: string;
  serviceable: boolean;
  deliveryDays: number;
  codAvailable: boolean;
  estimatedDeliveryDate: string;
}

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
    if (value.trim()) rows.push({ label, value: value.trim() });
  };

  pushIfValue(
    'Category',
    product.sub_category ? `${product.category} (${product.sub_category})` : product.category
  );
  pushIfValue('Brand', product.brand || pickSpec('Brand'));
  pushIfValue('Colour', product.colour || pickSpec('Dial Colour', 'Colour', 'Color'));
  pushIfValue('Display Type', pickSpec('Display Type', 'Display'));
  pushIfValue('Strap Material', pickSpec('Strap Material', 'Strap'));
  pushIfValue('Case Material', pickSpec('Case Material', 'Case', 'Case/Bezel'));
  pushIfValue('Size', pickSpec('Size'));
  pushIfValue('Weight', pickSpec('Weight', 'Package Weight'));
  pushIfValue('Warranty', product.warranty || pickSpec('Warranty'));
  pushIfValue('Country of Origin', pickSpec('Country of Origin'));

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
  reviews,
  settings,
}: ProductDetailClientProps) {
  const { addItem } = useCart();
  const { isWishlisted, toggleWishlist, recentlyViewed, recordRecentlyViewed } =
    useStoreCustomer();

  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });

  const galleryTouchRef = useRef<{ x: number; y: number } | null>(null);
  const lightboxSwipeRef = useRef<{ x: number; y: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);
  const panStartRef = useRef<{
    x: number;
    y: number;
    origX: number;
    origY: number;
  } | null>(null);
  const lastTapRef = useRef<number>(0);

  // Pincode check state
  const [pincodeInput, setPincodeInput] = useState('');
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeError, setPincodeError] = useState<string | null>(null);
  const [pincodeInfo, setPincodeInfo] = useState<PincodeCheckState | null>(null);

  // Write a Review form state
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revFeedback, setRevFeedback] = useState<string | null>(null);

  useEffect(() => {
    recordRecentlyViewed(product);
  }, [product, recordRecentlyViewed]);

  const buildBuyMessage = useCallback(
    (origin: string) =>
      buildSingleProductWhatsAppMessage(
        product,
        quantity,
        buildProductShareUrl(product.id, origin)
      ),
    [product, quantity]
  );

  const { href: buyNowHref, webFallbackHref, isMobile } =
    useWhatsAppLink(buildBuyMessage);

  const shareHref = useMemo(() => {
    const shareMsg = `Check out ${product.name} (${formatINR(product.price)}) at Chennai Gadgets: ${buildProductShareUrl(product.id)}`;
    return buildWhatsAppUrl(shareMsg, isMobile);
  }, [product, isMobile]);

  const allImages = useMemo(() => {
    const rawList =
      product.images && product.images.length > 0
        ? product.images
        : [product.image_url, ...(product.extra_images ?? [])];
    return Array.from(new Set(rawList.filter(Boolean))).slice(0, 5);
  }, [product.images, product.image_url, product.extra_images]);

  const selectImageIndex = useCallback(
    (nextIndex: number) => {
      if (allImages.length === 0) return;
      const normalized =
        ((nextIndex % allImages.length) + allImages.length) % allImages.length;
      setActiveImageIndex(normalized);
      setZoomScale(1);
      setPanOffset({ x: 0, y: 0 });
    },
    [allImages.length]
  );

  const nextImageIndex =
    allImages.length > 1 ? (activeImageIndex + 1) % allImages.length : 0;
  const prevImageIndex =
    allImages.length > 1
      ? (activeImageIndex - 1 + allImages.length) % allImages.length
      : 0;

  const activeImage = allImages[activeImageIndex] ?? product.image_url;
  const discountPct = calculateDiscountPercent(product.price, product.mrp);
  const detailRows = useMemo(() => buildDetailRows(product), [product]);
  const wishlisted = isWishlisted(product.id);

  const prepaidPercent = settings.prepaid_discount_percent ?? 25;
  const prepaidEligible =
    prepaidPercent > 0 &&
    (settings.prepaid_eligible_categories.length === 0 ||
      settings.prepaid_eligible_categories.includes(product.category));
  const rawPrepaidSave = Math.round((product.price * prepaidPercent) / 100);
  const prepaidSave =
    settings.prepaid_max_discount && settings.prepaid_max_discount > 0
      ? Math.min(rawPrepaidSave, settings.prepaid_max_discount)
      : rawPrepaidSave;
  const prepaidPrice = Math.max(0, product.price - prepaidSave);

  const otherRecentlyViewed = useMemo(
    () => recentlyViewed.filter((p) => p.id !== product.id).slice(0, 8),
    [recentlyViewed, product.id]
  );

  const handleAddToCart = () => {
    if (!product.in_stock) return;
    addItem(product, quantity);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1500);
  };

  const handlePincodeCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pincodeInput.replace(/\D/g, '').slice(0, 6);
    if (!/^[0-9]{6}$/.test(cleaned)) {
      setPincodeError('Enter a valid 6-digit pincode.');
      setPincodeInfo(null);
      return;
    }
    setPincodeError(null);
    setPincodeLoading(true);
    try {
      const res = await fetch(`/api/pincode/${cleaned}`);
      const data = await res.json();
      if (!res.ok) {
        setPincodeError(data.error || 'Could not check pincode.');
        return;
      }
      setPincodeInfo(data as PincodeCheckState);
    } catch {
      setPincodeError('Network error checking pincode.');
    } finally {
      setPincodeLoading(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevFeedback(null);
    setRevSubmitting(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: product.id,
          customer_name: revName,
          rating: revRating,
          comment: revComment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRevFeedback(data.error || 'Could not submit review.');
        return;
      }
      setRevFeedback(data.message);
      setRevName('');
      setRevComment('');
      setRevRating(5);
    } catch {
      setRevFeedback('Network error submitting review.');
    } finally {
      setRevSubmitting(false);
    }
  };

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
        setZoomScale(1);
        setPanOffset({ x: 0, y: 0 });
      }
      if (e.key === 'ArrowRight' && allImages.length > 1) {
        selectImageIndex(activeImageIndex + 1);
      }
      if (e.key === 'ArrowLeft' && allImages.length > 1) {
        selectImageIndex(activeImageIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, allImages.length, activeImageIndex, selectImageIndex]);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    image: allImages,
    description: product.description,
    brand: product.brand ? { '@type': 'Brand', name: product.brand } : undefined,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'INR',
      price: product.price,
      availability: product.in_stock
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
    },
    ...(product.rating_count > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: product.rating_avg,
            reviewCount: product.rating_count,
          },
        }
      : {}),
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <StoreHeader announcements={settings.announcements} />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-7 pb-28 md:pb-12 space-y-10">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-xs sm:text-sm text-slate-500 overflow-x-auto whitespace-nowrap"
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
            href={getCategoryPathFromName(product.category)}
            className="hover:text-[#0A2558] shrink-0"
          >
            {product.category}
          </Link>
          <span>/</span>
          <span className="truncate text-[#0A2558] font-medium">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          {/* 1. Image Gallery */}
          <div className="lg:col-span-6 lg:sticky lg:top-28 space-y-3">
            <div
              className="relative aspect-square w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs touch-pan-y"
              onTouchStart={(e) => {
                if (e.touches.length === 1) {
                  galleryTouchRef.current = {
                    x: e.touches[0].clientX,
                    y: e.touches[0].clientY,
                  };
                }
              }}
              onTouchEnd={(e) => {
                if (!galleryTouchRef.current || allImages.length <= 1) return;
                const touch = e.changedTouches[0];
                const dx = touch.clientX - galleryTouchRef.current.x;
                const dy = touch.clientY - galleryTouchRef.current.y;
                galleryTouchRef.current = null;
                if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
                  selectImageIndex(
                    dx < 0 ? activeImageIndex + 1 : activeImageIndex - 1
                  );
                }
              }}
            >
              {/* Slide Track: preloads next/prev image for instant switching */}
              <div
                className="flex h-full w-full transition-transform duration-300 ease-out"
                style={{ transform: `translateX(-${activeImageIndex * 100}%)` }}
              >
                {allImages.map((imgUrl, idx) => {
                  const shouldPreload =
                    idx === 0 ||
                    idx === activeImageIndex ||
                    idx === nextImageIndex ||
                    idx === prevImageIndex;
                  return (
                    <button
                      key={`${imgUrl}-${idx}`}
                      type="button"
                      onClick={() => {
                        setZoomScale(1);
                        setPanOffset({ x: 0, y: 0 });
                        setLightboxOpen(true);
                      }}
                      aria-label={`Open zoom view for image ${idx + 1}`}
                      className="relative min-w-full h-full bg-white p-4 sm:p-6 cursor-zoom-in block shrink-0"
                    >
                      <Image
                        src={imgUrl}
                        alt={
                          idx === 0
                            ? product.name
                            : `${product.name} view ${idx + 1}`
                        }
                        fill
                        priority={idx === 0}
                        loading={shouldPreload ? 'eager' : 'lazy'}
                        quality={85}
                        sizes="(max-width: 1024px) 100vw, 1200px"
                        className="object-contain p-3 sm:p-5"
                      />
                    </button>
                  );
                })}
              </div>

              {/* Desktop Left/Right Arrows (hidden on mobile & when only 1 image) */}
              {allImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      selectImageIndex(activeImageIndex - 1);
                    }}
                    aria-label="Previous product image"
                    className="hidden sm:flex items-center justify-center absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 border border-slate-200 text-[#0A2558] shadow-sm hover:bg-[#EEF4FF] hover:text-[#0D5BC6] z-10"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      selectImageIndex(activeImageIndex + 1);
                    }}
                    aria-label="Next product image"
                    className="hidden sm:flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 border border-slate-200 text-[#0A2558] shadow-sm hover:bg-[#EEF4FF] hover:text-[#0D5BC6] z-10"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              {/* Tap to Zoom Pill */}
              <button
                type="button"
                onClick={() => {
                  setZoomScale(1);
                  setPanOffset({ x: 0, y: 0 });
                  setLightboxOpen(true);
                }}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0A2558] shadow-xs z-10"
              >
                <ZoomIn className="w-3.5 h-3.5 text-[#0D5BC6]" />
                <span>Tap to Zoom</span>
              </button>

              {/* Wishlist & Share Top-Right Floating Icons */}
              <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
                <button
                  type="button"
                  onClick={() => toggleWishlist(product)}
                  aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                  className="p-2.5 rounded-full bg-white/95 border border-slate-200 shadow-xs text-slate-600 hover:text-red-500"
                >
                  <Heart
                    className={`w-4 h-4 ${wishlisted ? 'fill-red-500 text-red-500' : ''}`}
                  />
                </button>
                <a
                  href={shareHref}
                  target={isMobile ? undefined : '_blank'}
                  rel={isMobile ? undefined : 'noopener noreferrer'}
                  aria-label="Share on WhatsApp"
                  className="p-2.5 rounded-full bg-white/95 border border-slate-200 shadow-xs text-slate-600 hover:text-[#0D5BC6]"
                >
                  <Share2 className="w-4 h-4" />
                </a>
              </div>
            </div>

            {/* Mobile Dots (only shown when > 1 image) */}
            {allImages.length > 1 && (
              <div
                className="flex sm:hidden items-center justify-center gap-1.5 pt-0.5"
                aria-label="Gallery slide indicators"
              >
                {allImages.map((_, idx) => (
                  <button
                    key={`dot-${idx}`}
                    type="button"
                    onClick={() => selectImageIndex(idx)}
                    aria-label={`Go to image ${idx + 1}`}
                    className={`h-2 rounded-full transition-all ${
                      idx === activeImageIndex
                        ? 'w-5 bg-[#0D5BC6]'
                        : 'w-2 bg-slate-300'
                    }`}
                  />
                ))}
              </div>
            )}

            {/* Thumbnail Strip (hidden when product has only 1 image) */}
            {allImages.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                {allImages.map((imgUrl, idx) => {
                  const selected = idx === activeImageIndex;
                  return (
                    <button
                      key={`${imgUrl}-${idx}`}
                      type="button"
                      onClick={() => selectImageIndex(idx)}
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
                        quality={85}
                        sizes="80px"
                        className="object-contain p-1"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column */}
          <div className="lg:col-span-6 space-y-5">
            {/* 2. Title & Rating */}
            <div>
              {product.brand && (
                <p className="text-xs font-bold uppercase tracking-wider text-[#0D5BC6] mb-1">
                  {product.brand}
                </p>
              )}
              <h1 className="text-xl sm:text-2xl lg:text-[28px] font-extrabold text-[#0A2558] leading-snug line-clamp-2 sm:line-clamp-none">
                {product.name}
              </h1>

              {reviews.length > 0 && (
                <div className="mt-2 inline-flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                    <span>
                      {(
                        reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
                      ).toFixed(1)}
                    </span>
                    <Star className="w-3 h-3 fill-white" />
                  </span>
                  <span className="text-xs text-slate-500 font-medium">
                    {reviews.length} verified review{reviews.length > 1 ? 's' : ''}
                  </span>
                </div>
              )}
            </div>

            {/* 3. Price, MRP, % off & Prepaid 25% Highlight */}
            <div className="space-y-2">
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

              {prepaidEligible && (
                <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs sm:text-sm font-bold text-emerald-800">
                  <BadgePercent className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Extra {prepaidPercent}% OFF on prepaid orders — Pay{' '}
                    <span className="underline">{formatINR(prepaidPrice)}</span> via UPI/Card!
                  </span>
                </div>
              )}
            </div>

            {/* 4. Stock Status */}
            <div className="flex items-center gap-3 flex-wrap">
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

              <button
                type="button"
                onClick={() => toggleWishlist(product)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A2558] hover:text-red-600"
              >
                <Heart
                  className={`w-4 h-4 ${wishlisted ? 'fill-red-500 text-red-500' : ''}`}
                />
                <span>{wishlisted ? 'Wishlisted' : 'Add to Wishlist'}</span>
              </button>
            </div>

            {/* 5. Desktop Action Buttons + 6. Quantity Selector */}
            {product.in_stock && (
              <div className="flex items-center gap-3.5">
                <span className="text-sm font-bold text-[#0A2558]">Quantity</span>
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-[#F7FAFF]">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="p-2.5 text-[#0A2558] hover:bg-slate-200/70 rounded-l-xl"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-4 text-sm font-extrabold text-[#0A2558] min-w-[2.5rem] text-center">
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

            {/* Pincode Delivery Check */}
            <div className="rounded-2xl border border-slate-200/80 bg-[#F9FBFF] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#0A2558]">
                <MapPin className="w-4 h-4 text-[#0D5BC6]" />
                <span>Check Delivery &amp; COD Availability</span>
              </div>

              <form onSubmit={handlePincodeCheck} className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pincodeInput}
                  onChange={(e) =>
                    setPincodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="Enter 6-digit pincode (e.g. 600078)"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-[#0A2558] focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
                />
                <button
                  type="submit"
                  disabled={pincodeLoading}
                  className="px-4 py-2 rounded-xl bg-[#0D5BC6] hover:bg-[#0A4AA3] text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  {pincodeLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Check</span>
                </button>
              </form>

              {pincodeError && (
                <p className="text-xs text-red-600 font-medium">{pincodeError}</p>
              )}

              {pincodeInfo && (
                <div className="text-xs space-y-1 text-[#0A2558]">
                  <p className="font-bold text-emerald-700">
                    ✓ Delivery available{pincodeInfo.city ? ` to ${pincodeInfo.city}, ${pincodeInfo.state}` : ''} by{' '}
                    <span className="underline">{pincodeInfo.estimatedDeliveryDate}</span>
                  </p>
                  <p className="text-slate-600">
                    {pincodeInfo.codAvailable
                      ? '• Cash on Delivery / WhatsApp ordering available'
                      : '• Prepaid UPI / Card only for this pincode'}
                  </p>
                </div>
              )}
            </div>

            {/* Available Offers Box */}
            <div className="rounded-2xl border border-[#DCEBFF] bg-[#EEF4FF]/60 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#0A2558]">
                <Tag className="w-4 h-4 text-[#0D5BC6]" />
                <span>Available Offers</span>
              </div>
              <ul className="space-y-1.5 text-xs text-[#0A2558]/90">
                {prepaidEligible && (
                  <li>
                    • <span className="font-bold">Prepaid Offer:</span> Get flat{' '}
                    {prepaidPercent}% OFF automatically at checkout via Razorpay UPI / Cards.
                  </li>
                )}
                <li>
                  • <span className="font-bold">Free Delivery:</span> Free shipping on orders ₹{settings.free_shipping_limit} &amp; above.
                </li>
                <li>
                  • <span className="font-bold">WhatsApp Order:</span> Tap Buy Now for instant order assistance.
                </li>
              </ul>
            </div>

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
                  <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <span className="text-[11px] sm:text-xs font-bold text-[#0A2558]">
                  7-Day Returns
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
            </div>

            {/* 8. Product Details Table */}
            {detailRows.length > 0 && (
              <section aria-label="Product Details" className="space-y-2.5">
                <h2 className="text-base sm:text-lg font-extrabold text-[#0A2558]">
                  Product Details &amp; Specifications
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

            {/* 9. Description */}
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

        {/* Ratings & Reviews + Write a Review */}
        <section
          aria-label="Customer Ratings and Reviews"
          className="rounded-2xl border border-slate-100 bg-[#F9FBFF] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0A2558]">
                Customer Reviews ({reviews.length})
              </h2>
              <p className="text-xs text-slate-500">
                Only verified &amp; owner-approved reviews are shown publicly.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReviewFormOpen((prev) => !prev)}
              className="px-4 py-2 rounded-xl bg-[#0D5BC6] hover:bg-[#0A4AA3] text-white text-xs sm:text-sm font-bold self-start sm:self-auto"
            >
              {reviewFormOpen ? 'Close Review Form' : 'Write a Review'}
            </button>
          </div>

          {reviewFormOpen && (
            <form
              onSubmit={handleReviewSubmit}
              className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
            >
              {revFeedback && (
                <p className="rounded-xl bg-[#EEF4FF] text-[#0A2558] px-3 py-2 text-xs font-semibold">
                  {revFeedback}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={revName}
                  onChange={(e) => setRevName(e.target.value)}
                  placeholder="Your Name *"
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
                <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200">
                  <span className="text-xs font-bold text-slate-500">Rating:</span>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRevRating(star)}
                      aria-label={`Rate ${star} stars`}
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= revRating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={3}
                required
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                placeholder="Share your experience with this gadget..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />

              <button
                type="submit"
                disabled={revSubmitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D5BC6] text-white text-xs sm:text-sm font-bold"
              >
                {revSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Submit Review</span>
              </button>
            </form>
          )}

          {reviews.length === 0 ? (
            <p className="text-xs sm:text-sm text-slate-500">
              No reviews yet for this product. Be the first to share your thoughts!
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-xl border border-slate-100 bg-white p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#0A2558]">
                      {rev.customer_name}
                    </span>
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star
                          key={idx}
                          className="w-3.5 h-3.5 fill-amber-400 text-amber-400"
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 10. Similar Products */}
        {similarProducts.length > 0 && (
          <section aria-label="Similar Products" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0A2558]">
                Similar Products
              </h2>
              <Link
                href={getCategoryPathFromName(product.category)}
                className="text-xs sm:text-sm font-bold text-[#0D5BC6] hover:underline"
              >
                View all {product.category}
              </Link>
            </div>

            <div className="flex gap-3.5 sm:gap-4 overflow-x-auto pb-2 snap-x snap-mandatory">
              {similarProducts.map((item) => {
                const simDiscount = calculateDiscountPercent(item.price, item.mrp);
                return (
                  <Link
                    key={item.id}
                    href={getProductCanonicalPath(item)}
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

        {/* Recently Viewed */}
        {otherRecentlyViewed.length > 0 && (
          <section aria-label="Recently Viewed" className="space-y-4">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#0A2558]">
              Recently Viewed
            </h2>
            <div className="flex gap-3.5 sm:gap-4 overflow-x-auto pb-2 snap-x snap-mandatory">
              {otherRecentlyViewed.map((item) => (
                <Link
                  key={item.id}
                  href={getProductCanonicalPath(item)}
                  className="snap-start shrink-0 w-40 sm:w-48 rounded-2xl border border-slate-100 bg-white p-3 shadow-xs hover:shadow-md flex flex-col"
                >
                  <div className="relative aspect-square w-full rounded-xl bg-white border border-slate-100 overflow-hidden mb-2 p-2">
                    <Image
                      src={item.image_url}
                      alt={item.name}
                      fill
                      loading="lazy"
                      sizes="192px"
                      className="object-contain p-1"
                    />
                  </div>
                  <p className="text-xs font-semibold text-[#0A2558] line-clamp-2">
                    {item.name}
                  </p>
                  <span className="mt-1 text-sm font-extrabold text-[#0D5BC6]">
                    {formatINR(item.price)}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Mobile Sticky Bottom Action Bar */}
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

      {/* Lightbox with Pinch-Zoom & Swipe */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product image zoom"
          onClick={() => {
            setLightboxOpen(false);
            setZoomScale(1);
            setPanOffset({ x: 0, y: 0 });
          }}
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-3 sm:p-6 select-none"
        >
          {/* Top Bar Controls */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl flex items-center justify-between text-white mb-3 z-20"
          >
            <span className="px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
              {activeImageIndex + 1} / {allImages.length}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setZoomScale((s) => {
                    const next = Math.max(1, Number((s - 0.5).toFixed(2)));
                    if (next === 1) setPanOffset({ x: 0, y: 0 });
                    return next;
                  });
                }}
                aria-label="Zoom out"
                className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoomScale(1);
                  setPanOffset({ x: 0, y: 0 });
                }}
                className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold"
              >
                {Math.round(zoomScale * 100)}%
              </button>
              <button
                type="button"
                onClick={() =>
                  setZoomScale((s) => Math.min(3.5, Number((s + 0.5).toFixed(2))))
                }
                aria-label="Zoom in"
                className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setLightboxOpen(false);
                  setZoomScale(1);
                  setPanOffset({ x: 0, y: 0 });
                }}
                aria-label="Close zoom view"
                className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white ml-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="relative w-full max-w-3xl flex items-center justify-center">
            {allImages.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  selectImageIndex(activeImageIndex - 1);
                }}
                aria-label="Previous image"
                className="hidden sm:flex items-center justify-center absolute -left-14 p-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white z-20"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            <div
              onClick={(e) => {
                e.stopPropagation();
                const now = Date.now();
                if (now - lastTapRef.current < 300) {
                  setZoomScale((s) => {
                    const next = s > 1 ? 1 : 2.2;
                    if (next === 1) setPanOffset({ x: 0, y: 0 });
                    return next;
                  });
                }
                lastTapRef.current = now;
              }}
              onTouchStart={(e) => {
                if (e.touches.length === 2) {
                  const dx = e.touches[0].clientX - e.touches[1].clientX;
                  const dy = e.touches[0].clientY - e.touches[1].clientY;
                  pinchStartRef.current = {
                    dist: Math.hypot(dx, dy),
                    scale: zoomScale,
                  };
                  lightboxSwipeRef.current = null;
                } else if (e.touches.length === 1) {
                  if (zoomScale > 1) {
                    panStartRef.current = {
                      x: e.touches[0].clientX,
                      y: e.touches[0].clientY,
                      origX: panOffset.x,
                      origY: panOffset.y,
                    };
                  } else {
                    lightboxSwipeRef.current = {
                      x: e.touches[0].clientX,
                      y: e.touches[0].clientY,
                    };
                  }
                }
              }}
              onTouchMove={(e) => {
                if (e.touches.length === 2 && pinchStartRef.current) {
                  const dx = e.touches[0].clientX - e.touches[1].clientX;
                  const dy = e.touches[0].clientY - e.touches[1].clientY;
                  const dist = Math.hypot(dx, dy);
                  const nextScale = Math.max(
                    1,
                    Math.min(3.5, (dist / pinchStartRef.current.dist) * pinchStartRef.current.scale)
                  );
                  setZoomScale(nextScale);
                  if (nextScale <= 1.05) setPanOffset({ x: 0, y: 0 });
                } else if (e.touches.length === 1 && zoomScale > 1 && panStartRef.current) {
                  const dx = e.touches[0].clientX - panStartRef.current.x;
                  const dy = e.touches[0].clientY - panStartRef.current.y;
                  setPanOffset({
                    x: Math.max(-240, Math.min(240, panStartRef.current.origX + dx)),
                    y: Math.max(-240, Math.min(240, panStartRef.current.origY + dy)),
                  });
                }
              }}
              onTouchEnd={(e) => {
                pinchStartRef.current = null;
                panStartRef.current = null;
                if (
                  zoomScale <= 1.05 &&
                  lightboxSwipeRef.current &&
                  allImages.length > 1
                ) {
                  const touch = e.changedTouches[0];
                  const dx = touch.clientX - lightboxSwipeRef.current.x;
                  const dy = touch.clientY - lightboxSwipeRef.current.y;
                  lightboxSwipeRef.current = null;
                  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
                    selectImageIndex(
                      dx < 0 ? activeImageIndex + 1 : activeImageIndex - 1
                    );
                  }
                }
              }}
              className="relative w-full aspect-square max-h-[75vh] rounded-2xl bg-white overflow-hidden touch-none"
            >
              <div
                className="relative w-full h-full transition-transform duration-100 ease-out"
                style={{
                  transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${zoomScale})`,
                }}
              >
                <Image
                  src={activeImage}
                  alt={product.name}
                  fill
                  quality={90}
                  sizes="(max-width: 1024px) 100vw, 1200px"
                  className="object-contain p-4"
                />
              </div>
            </div>

            {allImages.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  selectImageIndex(activeImageIndex + 1);
                }}
                aria-label="Next image"
                className="hidden sm:flex items-center justify-center absolute -right-14 p-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white z-20"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {allImages.length > 1 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex items-center justify-center gap-2 mt-4 overflow-x-auto max-w-full px-2"
            >
              {allImages.map((imgUrl, idx) => (
                <button
                  key={`lb-thumb-${idx}`}
                  type="button"
                  onClick={() => selectImageIndex(idx)}
                  aria-label={`Lightbox image ${idx + 1}`}
                  className={`relative w-12 h-12 rounded-lg bg-white overflow-hidden border-2 shrink-0 p-0.5 ${
                    idx === activeImageIndex
                      ? 'border-[#25D366] ring-2 ring-[#25D366]/40'
                      : 'border-white/40 opacity-75 hover:opacity-100'
                  }`}
                >
                  <Image
                    src={imgUrl}
                    alt=""
                    fill
                    sizes="48px"
                    className="object-contain"
                  />
                </button>
              ))}
            </div>
          )}

          <p className="text-[11px] text-white/70 mt-2">
            Pinch or double-tap to zoom{allImages.length > 1 ? ' • Swipe to switch photos' : ''}
          </p>
        </div>
      )}

      <TrustFooter settings={settings} />
    </div>
  );
}
