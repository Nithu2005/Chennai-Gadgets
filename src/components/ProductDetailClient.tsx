'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  BadgePercent,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Heart,
  Loader2,
  MapPin,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Star,
  Tag,
  Truck,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  getVideoThumbnailPoster,
  ProductGalleryVideo,
} from '@/components/ProductGalleryVideo';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { useCart } from '@/context/CartContext';
import { useStoreCustomer } from '@/context/StoreCustomerContext';
import { useInfiniteSlider } from '@/hooks/useInfiniteSlider';
import { usePreservedRowScroll } from '@/hooks/usePreservedRowScroll';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { MAX_TOTAL_VIDEOS } from '@/lib/constants';
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import { calculateDualPricing } from '@/lib/pricing';
import {
  MAX_REVIEW_PHOTOS,
  parseReviewPhotoUrls,
} from '@/lib/reviews/photos';
import { formatVideoDuration } from '@/lib/video/client';
import {
  getCategoryPathFromName,
  getProductCanonicalPath,
} from '@/lib/validation/product';
import {
  buildProductEnquiryWhatsAppMessage,
  buildProductShareUrl,
  buildWhatsAppUrl,
} from '@/lib/whatsapp';
import type { Product, ProductVideo } from '@/types/product';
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
  pushIfValue('Warranty', product.warranty?.trim() || pickSpec('Warranty') || 'No warranty');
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

  // Write a Review form state (supports star rating + Meesho-style product photos)
  const [reviewsList, setReviewsList] = useState<Review[]>(reviews);
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revPhotos, setRevPhotos] = useState<string[]>([]);
  const [revUploadingPhoto, setRevUploadingPhoto] = useState(false);
  const [revZoomPhoto, setRevZoomPhoto] = useState<string | null>(null);
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revFeedback, setRevFeedback] = useState<string | null>(null);

  useEffect(() => {
    setReviewsList(reviews);
  }, [reviews]);

  useEffect(() => {
    recordRecentlyViewed(product);
  }, [product, recordRecentlyViewed]);

  const buildEnquiryMessage = useCallback(
    (origin: string) =>
      buildProductEnquiryWhatsAppMessage(
        product,
        buildProductShareUrl(product.id, origin)
      ),
    [product]
  );

  const { href: enquiryHref, isMobile } =
    useWhatsAppLink(buildEnquiryMessage);

  const shareHref = useMemo(() => {
    const shareMsg = `Check out ${product.name} (${formatINR(product.price)}) at Chennai Gadgets: ${buildProductShareUrl(product.id)}`;
    return buildWhatsAppUrl(shareMsg, isMobile);
  }, [product, isMobile]);

type GalleryMediaItem =
  | { type: 'image'; key: string; url: string }
  | { type: 'video'; key: string; video: ProductVideo };

  const allImages = useMemo(() => {
    const rawList =
      product.images && product.images.length > 0
        ? product.images
        : [product.image_url, ...(product.extra_images ?? [])];
    return Array.from(new Set(rawList.filter(Boolean))).slice(0, 5);
  }, [product.images, product.image_url, product.extra_images]);

  const productVideos = useMemo(
    () => (product.videos ?? []).slice(0, MAX_TOTAL_VIDEOS),
    [product.videos]
  );

  // Unified gallery order: Main photo -> extra photos -> product videos
  const mediaItems: GalleryMediaItem[] = useMemo(
    () => [
      ...allImages.map((url, idx) => ({
        type: 'image' as const,
        key: `img-${idx}-${url}`,
        url,
      })),
      ...productVideos.map((video, idx) => ({
        type: 'video' as const,
        key: `vid-${idx}-${video.id || video.storage_path || video.external_id || idx}`,
        video,
      })),
    ],
    [allImages, productVideos]
  );

  const galleryContainerRef = useRef<HTMLDivElement | null>(null);
  const videoElementRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const [unplayableVideoKeys, setUnplayableVideoKeys] = useState<
    Record<string, boolean>
  >({});
  const [activeEmbedKeys, setActiveEmbedKeys] = useState<
    Record<string, boolean>
  >({});

  const pauseAllVideos = useCallback(() => {
    Object.values(videoElementRefs.current).forEach((el) => {
      if (el && !el.paused) {
        try {
          el.pause();
        } catch {
          // Ignore
        }
      }
    });
    setActiveEmbedKeys({});
  }, []);

  // Infinite bidirectional cloned-slide controllers (main gallery + lightbox)
  const mainSlider = useInfiniteSlider(mediaItems, 300);
  const lightboxSlider = useInfiniteSlider(mediaItems, 300);

  const activeImageIndex = mainSlider.activeIndex;
  const lightboxActiveIndex = lightboxSlider.activeIndex;
  const activeMedia = mediaItems[activeImageIndex];
  const activeLightboxMedia = mediaItems[lightboxActiveIndex];

  useEffect(() => {
    pauseAllVideos();
  }, [activeImageIndex, lightboxOpen, pauseAllVideos]);

  // Pause video automatically when customer scrolls away from gallery
  useEffect(() => {
    const el = galleryContainerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            pauseAllVideos();
          }
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [pauseAllVideos]);

  const resetZoom = useCallback(() => {
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
  }, []);

  const openLightboxAt = useCallback(
    (idx: number) => {
      pauseAllVideos();
      lightboxSlider.goTo(idx);
      resetZoom();
      setLightboxOpen(true);
    },
    [lightboxSlider, resetZoom, pauseAllVideos]
  );

  const selectImageIndex = useCallback(
    (nextIndex: number) => {
      pauseAllVideos();
      mainSlider.goTo(nextIndex);
      resetZoom();
    },
    [mainSlider, resetZoom, pauseAllVideos]
  );

  const nextImageIndex =
    mediaItems.length > 1 ? (activeImageIndex + 1) % mediaItems.length : 0;
  const prevImageIndex =
    mediaItems.length > 1
      ? (activeImageIndex - 1 + mediaItems.length) % mediaItems.length
      : 0;

  const activeImage = allImages[activeImageIndex] ?? product.image_url;
  const discountPct = calculateDiscountPercent(product.price, product.mrp);
  const detailRows = useMemo(() => buildDetailRows(product), [product]);
  const wishlisted = isWishlisted(product.id);

  const dual = calculateDualPricing(product.price, settings, product.category);
  const prepaidPercent = dual.discountPercent;
  const prepaidEligible = dual.isEligible;
  const prepaidSave = dual.savings;
  const prepaidPrice = dual.prepaidPrice;
  const maxStockQty =
    typeof product.stock_count === 'number' && product.stock_count > 0
      ? Math.min(20, product.stock_count)
      : 20;
  const directCheckoutHref = `/checkout?mode=buynow&product=${encodeURIComponent(
    product.id
  )}&qty=${quantity}`;

  const otherRecentlyViewed = useMemo(
    () => recentlyViewed.filter((p) => p.id !== product.id).slice(0, 8),
    [recentlyViewed, product.id]
  );

  const similarScroll = usePreservedRowScroll(`similar-${product.id}`, {
    itemCount: similarProducts.length,
    disabled: similarProducts.length === 0,
  });

  const recentScroll = usePreservedRowScroll('recently-viewed', {
    itemCount: otherRecentlyViewed.length,
    disabled: otherRecentlyViewed.length === 0,
  });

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

  const handleReviewPhotoSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = MAX_REVIEW_PHOTOS - revPhotos.length;
    if (remaining <= 0) {
      setRevFeedback(`Maximum ${MAX_REVIEW_PHOTOS} photos per review.`);
      return;
    }

    const picked = Array.from(files).slice(0, remaining);
    setRevUploadingPhoto(true);
    setRevFeedback(null);
    const uploadedUrls: string[] = [];

    try {
      for (const file of picked) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/reviews/upload', {
          method: 'POST',
          body: fd,
        });
        const data = await res.json();
        if (!res.ok || !data.url) {
          setRevFeedback(data.error || 'Could not upload one of the photos.');
        } else {
          uploadedUrls.push(String(data.url));
        }
      }
      if (uploadedUrls.length > 0) {
        setRevPhotos((prev) => [...prev, ...uploadedUrls].slice(0, MAX_REVIEW_PHOTOS));
      }
    } catch {
      setRevFeedback('Network error uploading review photo.');
    } finally {
      setRevUploadingPhoto(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (revUploadingPhoto) return;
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
          photo_urls: revPhotos,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRevFeedback(data.error || 'Could not submit review.');
        return;
      }
      if (data.review) {
        setReviewsList((prev) => [data.review as Review, ...prev]);
      }
      setRevFeedback(data.message);
      setRevName('');
      setRevComment('');
      setRevRating(5);
      setRevPhotos([]);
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
        resetZoom();
      }
      if (e.key === 'ArrowRight' && mediaItems.length > 1) {
        lightboxSlider.stepNext();
        mainSlider.stepNext();
        resetZoom();
      }
      if (e.key === 'ArrowLeft' && mediaItems.length > 1) {
        lightboxSlider.stepPrev();
        mainSlider.stepPrev();
        resetZoom();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, mediaItems.length, lightboxSlider, mainSlider, resetZoom]);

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
    <div className="min-h-screen flex flex-col bg-rg-blush text-rg-rosewood">
      <StoreHeader announcements={settings.announcements} />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-7 pb-28 md:pb-12 space-y-10">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-xs sm:text-sm text-rg-muted overflow-x-auto whitespace-nowrap"
        >
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-semibold text-rg-accent hover:underline shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Home</span>
          </Link>
          <span>/</span>
          <Link
            href={getCategoryPathFromName(product.category)}
            className="hover:text-rg-rosewood shrink-0"
          >
            {product.category}
          </Link>
          <span>/</span>
          <span className="truncate text-rg-rosewood font-medium">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          {/* 1. Unified Media Gallery (Photos + Videos) */}
          <div ref={galleryContainerRef} className="lg:col-span-6 lg:sticky lg:top-28 space-y-3">
            <div
              className="relative aspect-square w-full overflow-hidden rounded-2xl border border-rg-border bg-white shadow-xs touch-pan-y"
              onTouchStart={(e) => {
                if (e.touches.length === 1) {
                  galleryTouchRef.current = {
                    x: e.touches[0].clientX,
                    y: e.touches[0].clientY,
                  };
                }
              }}
              onTouchEnd={(e) => {
                if (!galleryTouchRef.current || mediaItems.length <= 1) return;
                const touch = e.changedTouches[0];
                const dx = touch.clientX - galleryTouchRef.current.x;
                const dy = touch.clientY - galleryTouchRef.current.y;
                galleryTouchRef.current = null;
                if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
                  pauseAllVideos();
                  if (dx < 0) {
                    mainSlider.stepNext();
                  } else {
                    mainSlider.stepPrev();
                  }
                  resetZoom();
                }
              }}
            >
              {/* Bidirectionally cloned Slide Track: zero rewind glitch */}
              <div
                onTransitionEnd={mainSlider.handleTransitionEnd}
                className={`flex h-full w-full ${
                  mainSlider.transitionEnabled
                    ? 'transition-transform duration-300 ease-out'
                    : ''
                }`}
                style={{ transform: `translateX(-${mainSlider.trackIndex * 100}%)` }}
              >
                {mainSlider.trackItems.map((media, idx) => {
                  const realIdx = mainSlider.isLooping
                    ? (idx - 1 + mediaItems.length) % mediaItems.length
                    : idx;
                  const shouldPreload =
                    realIdx === 0 ||
                    realIdx === activeImageIndex ||
                    realIdx === nextImageIndex ||
                    realIdx === prevImageIndex;

                  if (media.type === 'video') {
                    const vidKey = `main-${idx}-${media.key}`;
                    return (
                      <div
                        key={vidKey}
                        className="relative min-w-full h-full bg-black flex items-center justify-center shrink-0"
                      >
                        <ProductGalleryVideo
                          video={media.video}
                          productName={product.name}
                          fallbackPosterUrl={product.image_url}
                          slideKey={vidKey}
                          isActiveEmbed={Boolean(activeEmbedKeys[vidKey])}
                          onActivateEmbed={(k) =>
                            setActiveEmbedKeys((prev) => ({ ...prev, [k]: true }))
                          }
                          videoRefCallback={(el) => {
                            videoElementRefs.current[vidKey] = el;
                          }}
                          isUnplayable={Boolean(unplayableVideoKeys[media.key])}
                          onVideoError={() =>
                            setUnplayableVideoKeys((prev) => ({
                              ...prev,
                              [media.key]: true,
                            }))
                          }
                        />
                      </div>
                    );
                  }

                  return (
                    <button
                      key={`main-slide-${idx}-${media.key}`}
                      type="button"
                      onClick={() => openLightboxAt(activeImageIndex)}
                      aria-label={`Open zoom view for image ${realIdx + 1}`}
                      className="relative min-w-full h-full bg-white p-4 sm:p-6 cursor-zoom-in block shrink-0"
                    >
                      <Image
                        src={media.url}
                        alt={
                          realIdx === 0
                            ? product.name
                            : `${product.name} view ${realIdx + 1}`
                        }
                        fill
                        priority={idx === 0 || (mainSlider.isLooping && idx === 1)}
                        loading={shouldPreload ? 'eager' : 'lazy'}
                        quality={85}
                        sizes="(max-width: 1024px) 100vw, 1200px"
                        className="object-contain p-3 sm:p-5"
                      />
                    </button>
                  );
                })}
              </div>

              {/* Desktop Left/Right Arrows (hidden on mobile & when only 1 media item) */}
              {mediaItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      pauseAllVideos();
                      mainSlider.stepPrev();
                      resetZoom();
                    }}
                    aria-label="Previous product media"
                    className="hidden sm:flex items-center justify-center absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 border border-rg-border text-rg-rosewood shadow-sm hover:bg-rg-tile hover:text-rg-accent z-10"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      pauseAllVideos();
                      mainSlider.stepNext();
                      resetZoom();
                    }}
                    aria-label="Next product media"
                    className="hidden sm:flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 border border-rg-border text-rg-rosewood shadow-sm hover:bg-rg-tile hover:text-rg-accent z-10"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              {/* Tap to Zoom Pill (only on photos so it never overlaps video controls) */}
              {activeMedia?.type !== 'video' && (
                <button
                  type="button"
                  onClick={() => openLightboxAt(activeImageIndex)}
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 border border-rg-border px-3 py-1.5 text-xs font-semibold text-rg-rosewood shadow-xs z-10"
                >
                  <ZoomIn className="w-3.5 h-3.5 text-rg-accent" />
                  <span>Tap to Zoom</span>
                </button>
              )}

              {/* Wishlist & Share Top-Right Floating Icons (only on photos so they never overlap video controls) */}
              {activeMedia?.type !== 'video' && (
                <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
                  <button
                    type="button"
                    onClick={() => toggleWishlist(product)}
                    aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                    className="p-2.5 rounded-full bg-white/95 border border-rg-border shadow-xs text-rg-muted-on-white hover:text-rg-badge"
                  >
                    <Heart
                      className={`w-4 h-4 ${wishlisted ? 'fill-rg-badge text-rg-badge' : ''}`}
                    />
                  </button>
                  <a
                    href={shareHref}
                    target={isMobile ? undefined : '_blank'}
                    rel={isMobile ? undefined : 'noopener noreferrer'}
                    aria-label="Share on WhatsApp"
                    className="p-2.5 rounded-full bg-white/95 border border-rg-border shadow-xs text-rg-muted-on-white hover:text-rg-accent"
                  >
                    <Share2 className="w-4 h-4" />
                  </a>
                </div>
              )}
            </div>

            {/* Mobile Dots (only shown when > 1 media item) */}
            {mediaItems.length > 1 && (
              <div
                className="flex sm:hidden items-center justify-center gap-1.5 pt-0.5"
                aria-label="Gallery slide indicators"
              >
                {mediaItems.map((media, idx) => (
                  <button
                    key={`dot-${media.key}`}
                    type="button"
                    onClick={() => selectImageIndex(idx)}
                    aria-label={
                      media.type === 'video'
                        ? `Go to product video ${idx + 1}`
                        : `Go to image ${idx + 1}`
                    }
                    className={`h-2 rounded-full transition-all ${
                      idx === activeImageIndex
                        ? 'w-5 bg-rg-accent'
                        : 'w-2 bg-rg-border'
                    }`}
                  />
                ))}
              </div>
            )}

            {/* Thumbnail Strip (photos first, then video thumbnails with Play overlay + duration) */}
            {mediaItems.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                {mediaItems.map((media, idx) => {
                  const selected = idx === activeImageIndex;
                  if (media.type === 'video') {
                    const poster = getVideoThumbnailPoster(
                      media.video,
                      product.image_url
                    );
                    const provider = media.video.provider || 'upload';
                    const badgeText =
                      provider === 'youtube'
                        ? 'YouTube'
                        : provider === 'vimeo'
                          ? 'Vimeo'
                          : provider === 'file'
                            ? 'Video'
                            : formatVideoDuration(media.video.duration_seconds);
                    return (
                      <button
                        key={`thumb-${media.key}`}
                        type="button"
                        onClick={() => selectImageIndex(idx)}
                        aria-label={`Play product video (${badgeText})`}
                        className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-slate-900 border-2 shrink-0 transition-all ${
                          selected
                            ? 'border-rg-accent ring-2 ring-rg-accent/20'
                            : 'border-rg-border hover:border-rg-accent/60'
                        }`}
                      >
                        {poster && (
                          <Image
                            src={poster}
                            alt={`${product.name} video thumbnail`}
                            fill
                            quality={80}
                            sizes="80px"
                            className="object-cover opacity-80"
                          />
                        )}
                        <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                          <span className="w-7 h-7 rounded-full bg-white/95 text-rg-primary flex items-center justify-center shadow">
                            <Play className="w-3.5 h-3.5 fill-rg-primary ml-0.5" />
                          </span>
                        </span>
                        <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/80 text-white text-[9px] font-bold leading-none">
                          {badgeText}
                        </span>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={`thumb-${media.key}`}
                      type="button"
                      onClick={() => selectImageIndex(idx)}
                      aria-label={`View image ${idx + 1}`}
                      className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-white border-2 shrink-0 p-1 transition-all ${
                        selected
                          ? 'border-rg-accent ring-2 ring-rg-accent/20'
                          : 'border-rg-border hover:border-rg-accent/60'
                      }`}
                    >
                      <Image
                        src={media.url}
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
            <div className="rounded-2xl border border-rg-border bg-white p-5 sm:p-6 space-y-5 shadow-xs">
            <div>
              {product.brand && (
                <p className="text-xs font-bold uppercase tracking-wider text-rg-accent mb-1">
                  {product.brand}
                </p>
              )}
              <h1 className="font-heading text-xl sm:text-2xl lg:text-[28px] font-bold text-rg-rosewood leading-snug line-clamp-2 sm:line-clamp-none">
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
                  <span className="text-xs text-rg-muted-on-white font-medium">
                    {reviews.length} verified review{reviews.length > 1 ? 's' : ''}
                  </span>
                </div>
              )}
            </div>

            {/* 3. Dual Pricing: COD + Prepaid Discount + MRP */}
            <div className="rounded-2xl border border-rg-border bg-white p-4 space-y-2 shadow-xs">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-xs sm:text-sm font-semibold text-rg-muted-on-white">
                  {settings.online_payment_enabled ? 'Cash on Delivery:' : 'Price (INR):'}
                </span>
                <div className="flex items-baseline gap-2 flex-wrap justify-end">
                  <span className="text-xl sm:text-2xl font-extrabold text-rg-rosewood">
                    {formatINR(dual.codPrice)}
                  </span>
                  {discountPct && product.mrp && (
                    <>
                      <span className="text-sm text-rg-muted-on-white line-through font-medium">
                        MRP {formatINR(product.mrp)}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-rg-badge text-white text-[11px] font-extrabold">
                        {discountPct}% off
                      </span>
                    </>
                  )}
                </div>
              </div>

              {settings.online_payment_enabled && prepaidEligible && (
                <div className="pt-2 border-t border-rg-border/60 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-bold text-emerald-700">
                      <BadgePercent className="w-4 h-4 shrink-0" />
                      <span>Prepaid:</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-extrabold">
                        {prepaidPercent}% OFF
                      </span>
                    </span>
                    <span className="text-2xl sm:text-3xl font-extrabold text-emerald-700">
                      {formatINR(prepaidPrice)}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-emerald-700">
                    Pay online (UPI / Card / Netbanking) and save {formatINR(prepaidSave)}!
                  </p>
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
                className="inline-flex items-center gap-1.5 text-xs font-bold text-rg-rosewood hover:text-rg-badge"
              >
                <Heart
                  className={`w-4 h-4 ${wishlisted ? 'fill-rg-badge text-rg-badge' : ''}`}
                />
                <span>{wishlisted ? 'Wishlisted' : 'Add to Wishlist'}</span>
              </button>
            </div>

            {/* 5. Desktop Action Buttons + 6. Quantity Selector */}
            {product.in_stock && (
              <div className="flex items-center gap-3.5">
                <span className="text-sm font-bold text-rg-rosewood">Quantity</span>
                <div className="inline-flex items-center rounded-xl border border-rg-border bg-rg-blush">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="p-2.5 text-rg-rosewood hover:bg-rg-tile rounded-l-xl"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-4 text-sm font-extrabold text-rg-rosewood min-w-[2.5rem] text-center">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(maxStockQty, q + 1))}
                    aria-label="Increase quantity"
                    className="p-2.5 text-rg-rosewood hover:bg-rg-tile rounded-r-xl"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="hidden md:block pt-1">
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  disabled={!product.in_stock}
                  onClick={handleAddToCart}
                  className={`h-12 w-full inline-flex items-center justify-center gap-2 px-4 rounded-xl font-bold text-sm shadow-sm transition-colors ${
                    !product.in_stock
                      ? 'bg-rg-tile text-rg-muted cursor-not-allowed'
                      : justAdded
                        ? 'bg-emerald-600 text-white'
                        : 'bg-rg-primary hover:bg-rg-primary-hover text-white'
                  }`}
                >
                  {justAdded ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Added to Cart</span>
                    </>
                  ) : (
                    <>
                      <ShoppingCart className="w-4 h-4 shrink-0" />
                      <span>{product.in_stock ? 'Add to Cart' : 'Out of Stock'}</span>
                    </>
                  )}
                </button>

                {product.in_stock ? (
                  <Link
                    href={directCheckoutHref}
                    className="h-12 w-full inline-flex items-center justify-center gap-2 px-4 rounded-xl font-bold text-sm shadow-sm bg-rg-accent hover:bg-rg-primary-hover text-white transition-colors"
                  >
                    <Zap className="w-4 h-4 shrink-0" />
                    <span>Buy Now</span>
                  </Link>
                ) : (
                  <span className="h-12 w-full inline-flex items-center justify-center gap-2 px-4 rounded-xl font-bold text-sm bg-rg-blush text-rg-muted cursor-not-allowed">
                    <Zap className="w-4 h-4 shrink-0" />
                    <span>Buy Now</span>
                  </span>
                )}

                <a
                  href={enquiryHref}
                  target={isMobile ? undefined : '_blank'}
                  rel={isMobile ? undefined : 'noopener noreferrer'}
                  className="h-12 w-full inline-flex items-center justify-center gap-2 px-4 rounded-xl font-bold text-sm shadow-sm bg-rg-wa hover:bg-rg-wa-hover text-white transition-colors"
                >
                  <WhatsAppIcon className="w-4 h-4 shrink-0" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
            </div>

            {/* Pincode Delivery Check */}
            <div className="rounded-2xl border border-rg-border bg-white p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-rg-rosewood">
                  <MapPin className="w-4 h-4 text-rg-accent" />
                  <span>Check Delivery &amp; COD Availability</span>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
                  <Truck className="w-3 h-3 shrink-0" />
                  <span>
                    Delivery ₹{settings.shipping_charge}. FREE on orders ₹{settings.free_shipping_limit} and above
                  </span>
                </span>
                {prepaidPrice >= settings.free_shipping_limit && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold">
                    Free shipping
                  </span>
                )}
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
                  className="flex-1 px-3 py-2 rounded-xl border border-rg-border bg-rg-blush/50 text-xs sm:text-sm text-rg-rosewood focus:outline-none focus:ring-2 focus:ring-rg-accent"
                />
                <button
                  type="submit"
                  disabled={pincodeLoading}
                  className="px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  {pincodeLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Check</span>
                </button>
              </form>

              {pincodeError && (
                <p className="text-xs text-red-600 font-medium">{pincodeError}</p>
              )}

              {pincodeInfo && (
                <div className="text-xs space-y-1 text-rg-rosewood">
                  <p className="font-bold text-emerald-700">
                    ✓ Delivery available{pincodeInfo.city ? ` to ${pincodeInfo.city}, ${pincodeInfo.state}` : ''} by{' '}
                    <span className="underline">{pincodeInfo.estimatedDeliveryDate}</span>
                  </p>
                  <p className="text-rg-muted-on-white">
                    {pincodeInfo.codAvailable
                      ? '• Cash on Delivery / WhatsApp ordering available'
                      : '• Prepaid UPI / Card only for this pincode'}
                  </p>
                </div>
              )}
            </div>

            {/* Available Offers Box */}
            <div className="rounded-2xl border border-rg-border bg-rg-tile p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-rg-rosewood">
                <Tag className="w-4 h-4 text-rg-accent" />
                <span>Available Offers</span>
              </div>
              <ul className="space-y-1.5 text-xs text-rg-rosewood/90">
                {settings.online_payment_enabled && prepaidEligible && (
                  <li>
                    • <span className="font-bold">Prepaid Offer:</span> Get flat{' '}
                    {prepaidPercent}% OFF automatically at checkout via Razorpay UPI / Cards.
                  </li>
                )}
                <li>
                  • <span className="font-bold">Shipping:</span>{' '}
                  <Link href="/shipping-policy" className="underline hover:text-rg-accent">
                    Delivery ₹{settings.shipping_charge} (FREE on orders ₹{settings.free_shipping_limit} and above)
                  </Link>
                </li>
                <li>
                  • <span className="font-bold">Returns:</span>{' '}
                  <Link href="/refund-and-return-policy" className="underline hover:text-rg-accent">
                    7-day Return &amp; Refund Policy
                  </Link>{' '}
                  for damaged, defective, or wrong items.
                </li>
              </ul>
            </div>

            {/* 7. Delivery & Trust Row */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3 rounded-2xl border border-rg-border bg-white p-3 sm:p-4">
              <div className="flex flex-col items-center text-center gap-1.5">
                <div className="w-9 h-9 rounded-full bg-rg-tile text-rg-accent flex items-center justify-center">
                  <Truck className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <span className="text-[11px] sm:text-xs font-bold text-rg-rosewood">
                  Fast Delivery
                </span>
              </div>
              <div className="flex flex-col items-center text-center gap-1.5">
                <div className="w-9 h-9 rounded-full bg-rg-tile text-rg-accent flex items-center justify-center">
                  <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <span className="text-[11px] sm:text-xs font-bold text-rg-rosewood">
                  7-Day Returns
                </span>
              </div>
              <div className="flex flex-col items-center text-center gap-1.5">
                <div className="w-9 h-9 rounded-full bg-rg-tile text-rg-accent flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <span className="text-[11px] sm:text-xs font-bold text-rg-rosewood">
                  Trusted Store
                </span>
              </div>
            </div>

            {/* 8. Product Details Table */}
            {detailRows.length > 0 && (
              <section aria-label="Product Details" className="space-y-2.5">
                <h2 className="font-heading text-base sm:text-lg font-bold text-rg-rosewood">
                  Product Details &amp; Specifications
                </h2>
                <div className="rounded-2xl border border-rg-border bg-white overflow-hidden divide-y divide-rg-border/70">
                  {detailRows.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-start justify-between gap-4 px-4 py-3 text-xs sm:text-sm"
                    >
                      <span className="text-rg-muted-on-white font-medium shrink-0">
                        {row.label}
                      </span>
                      <span className="text-rg-rosewood font-semibold text-right">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 9. Description */}
            <section aria-label="Description" className="space-y-2.5">
              <h2 className="font-heading text-base sm:text-lg font-bold text-rg-rosewood">
                Description
              </h2>
              <div className="rounded-2xl border border-rg-border bg-white p-4 sm:p-5">
                <p className="text-sm sm:text-[15px] text-rg-rosewood/90 leading-relaxed whitespace-pre-line">
                  {product.description || 'Quality gadget available at Chennai Gadgets.'}
                </p>
              </div>
            </section>
          </div>
        </div>

        {/* Ratings & Reviews + Write a Review (with Star Rating + Product Photos) */}
        <section
          aria-label="Customer Ratings and Reviews"
          className="rounded-2xl border border-rg-border bg-white p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-lg sm:text-xl font-bold text-rg-rosewood">
                Customer Reviews ({reviewsList.length})
              </h2>
              <p className="text-xs text-rg-muted-on-white">
                Share your star rating and real product photos from delivery.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReviewFormOpen((prev) => !prev)}
              className="px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs sm:text-sm font-bold self-start sm:self-auto"
            >
              {reviewFormOpen ? 'Close Review Form' : 'Write a Review'}
            </button>
          </div>

          {reviewFormOpen && (
            <form
              onSubmit={handleReviewSubmit}
              className="rounded-2xl border border-rg-border bg-rg-blush/50 p-4 space-y-3"
            >
              {revFeedback && (
                <p className="rounded-xl bg-rg-tile text-rg-rosewood px-3 py-2 text-xs font-semibold">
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
                  className="px-3.5 py-2.5 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood"
                />
                <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border border-rg-border bg-white">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-rg-muted-on-white">Rating:</span>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRevRating(star)}
                        aria-label={`Rate ${star} stars`}
                        className="p-0.5 transition-transform hover:scale-110"
                      >
                        <Star
                          className={`w-6 h-6 ${
                            star <= revRating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-rg-border'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] font-bold text-amber-700 shrink-0">
                    {revRating === 5
                      ? 'Excellent'
                      : revRating === 4
                        ? 'Very Good'
                        : revRating === 3
                          ? 'Good'
                          : revRating === 2
                            ? 'Fair'
                            : 'Poor'}
                  </span>
                </div>
              </div>

              <textarea
                rows={3}
                required
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                placeholder="Share your experience with this gadget..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood"
              />

              {/* Meesho-style Real Product Photo Uploader */}
              <div className="rounded-xl border border-dashed border-rg-border bg-white/80 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-rg-rosewood inline-flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-rg-accent" />
                      <span>Add Product Photos (Optional · {revPhotos.length}/{MAX_REVIEW_PHOTOS})</span>
                    </p>
                    <p className="text-[11px] text-rg-muted-on-white">
                      Upload real photos of the product you received.
                    </p>
                  </div>

                  {revPhotos.length < MAX_REVIEW_PHOTOS && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rg-border bg-rg-tile hover:bg-rg-border text-xs font-bold text-rg-rosewood cursor-pointer">
                      {revUploadingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      <span>{revUploadingPhoto ? 'Uploading...' : 'Add Photos'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={revUploadingPhoto}
                        onChange={(e) => {
                          void handleReviewPhotoSelect(e.target.files);
                          e.currentTarget.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>

                {revPhotos.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {revPhotos.map((src, idx) => (
                      <div
                        key={`${src}-${idx}`}
                        className="relative w-16 h-16 rounded-xl overflow-hidden border border-rg-border bg-white"
                      >
                        <Image
                          src={src}
                          alt={`Uploaded review photo ${idx + 1}`}
                          fill
                          sizes="64px"
                          className="object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRevPhotos((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove review photo"
                          className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-red-600"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={revSubmitting || revUploadingPhoto}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs sm:text-sm font-bold disabled:opacity-60"
              >
                {(revSubmitting || revUploadingPhoto) && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                <span>Submit Review</span>
              </button>
            </form>
          )}

          {reviewsList.length === 0 ? (
            <p className="text-xs sm:text-sm text-rg-muted-on-white">
              No reviews yet for this product. Be the first to share your thoughts!
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {reviewsList.map((rev) => {
                const photos = parseReviewPhotoUrls(rev.photo_url);
                return (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-rg-border bg-rg-blush/40 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-bold text-rg-rosewood block">
                          {rev.customer_name}
                        </span>
                        {rev.created_at && (
                          <span className="text-[10px] text-rg-muted-on-white">
                            {new Date(rev.created_at).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                              timeZone: 'Asia/Kolkata',
                            })}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white border border-rg-border">
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star
                            key={idx}
                            className={`w-3.5 h-3.5 ${
                              idx < rev.rating
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-rg-border'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm text-rg-muted-on-white leading-relaxed">
                      {rev.comment}
                    </p>
                    {photos.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {photos.map((photoSrc, pIdx) => (
                          <button
                            key={`${rev.id}-img-${pIdx}`}
                            type="button"
                            onClick={() => setRevZoomPhoto(photoSrc)}
                            className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-rg-border bg-white hover:ring-2 hover:ring-rg-accent transition-all"
                            aria-label={`View photo ${pIdx + 1} from ${rev.customer_name}`}
                          >
                            <Image
                              src={photoSrc}
                              alt={`Customer photo ${pIdx + 1} by ${rev.customer_name}`}
                              fill
                              sizes="80px"
                              className="object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {revZoomPhoto && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Customer review photo preview"
              onClick={() => setRevZoomPhoto(null)}
              className="fixed inset-0 z-[75] bg-black/80 flex items-center justify-center p-4"
            >
              <button
                type="button"
                onClick={() => setRevZoomPhoto(null)}
                aria-label="Close photo preview"
                className="absolute top-4 right-4 p-2.5 rounded-full bg-white text-rg-rosewood shadow-lg"
              >
                <X className="w-5 h-5" />
              </button>
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-lg aspect-square rounded-2xl overflow-hidden bg-white shadow-2xl"
              >
                <Image
                  src={revZoomPhoto}
                  alt="Customer review photo full view"
                  fill
                  sizes="(max-width: 640px) 100vw, 512px"
                  className="object-contain"
                />
              </div>
            </div>
          )}
        </section>

        {/* 10. Similar Products */}
        {similarProducts.length > 0 && (
          <section aria-label="Similar Products" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg sm:text-xl font-bold text-rg-rosewood">
                Similar Products
              </h2>
              <Link
                href={getCategoryPathFromName(product.category)}
                className="text-xs sm:text-sm font-bold text-rg-accent hover:underline"
              >
                View all {product.category}
              </Link>
            </div>

            <div
              ref={similarScroll.rowRef}
              onClickCapture={similarScroll.handleRowClickCapture}
              onLoadCapture={similarScroll.handleRowImageLoadCapture}
              className="flex gap-3.5 sm:gap-4 overflow-x-auto pb-2 snap-x snap-mandatory"
            >
              {similarProducts.map((item) => {
                const simDual = calculateDualPricing(item.price, settings, item.category);
                return (
                  <Link
                    key={item.id}
                    data-product-id={item.id}
                    href={getProductCanonicalPath(item)}
                    className="snap-start shrink-0 w-44 sm:w-52 rounded-2xl border border-rg-border bg-white p-3 shadow-xs hover:shadow-md transition-shadow flex flex-col"
                  >
                    <div className="relative aspect-square w-full rounded-xl bg-white border border-rg-border/60 overflow-hidden mb-2.5 p-2">
                      <Image
                        src={item.image_url}
                        alt={item.name}
                        fill
                        loading="lazy"
                        sizes="208px"
                        className="object-contain p-1"
                      />
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-rg-rosewood line-clamp-2 min-h-[2.25rem]">
                      {item.name}
                    </p>
                    <div className="mt-1.5 space-y-0.5 text-[11px]">
                      <div className="flex justify-between text-rg-muted-on-white">
                        <span>COD</span>
                        <span className="font-bold text-rg-rosewood">{formatINR(simDual.codPrice)}</span>
                      </div>
                      {simDual.isEligible && (
                        <div className="flex justify-between text-emerald-700 font-extrabold">
                          <span>Prepaid ({simDual.discountPercent}% OFF)</span>
                          <span>{formatINR(simDual.prepaidPrice)}</span>
                        </div>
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
            <h2 className="font-heading text-lg sm:text-xl font-bold text-rg-rosewood">
              Recently Viewed
            </h2>
            <div
              ref={recentScroll.rowRef}
              onClickCapture={recentScroll.handleRowClickCapture}
              onLoadCapture={recentScroll.handleRowImageLoadCapture}
              className="flex gap-3.5 sm:gap-4 overflow-x-auto pb-2 snap-x snap-mandatory"
            >
              {otherRecentlyViewed.map((item) => (
                <Link
                  key={item.id}
                  data-product-id={item.id}
                  href={getProductCanonicalPath(item)}
                  className="snap-start shrink-0 w-40 sm:w-48 rounded-2xl border border-rg-border bg-white p-3 shadow-xs hover:shadow-md flex flex-col"
                >
                  <div className="relative aspect-square w-full rounded-xl bg-white border border-rg-border/60 overflow-hidden mb-2 p-2">
                    <Image
                      src={item.image_url}
                      alt={item.name}
                      fill
                      loading="lazy"
                      sizes="192px"
                      className="object-contain p-1"
                    />
                  </div>
                  <p className="text-xs font-semibold text-rg-rosewood line-clamp-2">
                    {item.name}
                  </p>
                  <span className="mt-1 text-sm font-extrabold text-rg-accent">
                    {formatINR(item.price)}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-rg-border px-3 py-2.5 shadow-[0_-4px_20px_rgba(74,42,42,0.08)]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!product.in_stock}
            onClick={handleAddToCart}
            className={`h-11 flex-1 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl font-bold text-sm transition-colors ${
              !product.in_stock
                ? 'bg-rg-tile text-rg-muted cursor-not-allowed'
                : justAdded
                  ? 'bg-emerald-600 text-white'
                  : 'bg-rg-primary active:bg-rg-primary-hover text-white'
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
            <Link
              href={directCheckoutHref}
              className="h-11 flex-1 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl font-bold text-sm bg-rg-accent active:bg-rg-primary-hover text-white transition-colors"
            >
              <Zap className="w-4 h-4 shrink-0" />
              <span>Buy Now</span>
            </Link>
          ) : (
            <span className="h-11 flex-1 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl font-bold text-sm bg-rg-blush text-rg-muted cursor-not-allowed">
              <Zap className="w-4 h-4 shrink-0" />
              <span>Buy Now</span>
            </span>
          )}

          <a
            href={enquiryHref}
            target={isMobile ? undefined : '_blank'}
            rel={isMobile ? undefined : 'noopener noreferrer'}
            aria-label="WhatsApp Enquiry"
            className="h-11 w-11 min-w-[44px] min-h-[44px] shrink-0 inline-flex items-center justify-center rounded-xl bg-rg-wa active:bg-rg-wa-hover text-white transition-colors"
          >
            <WhatsAppIcon className="w-5 h-5" />
          </a>
        </div>
      </div>

      {/* Lightbox with Pinch-Zoom & Cloned Bidirectional Swipe */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product image zoom"
          onClick={() => {
            setLightboxOpen(false);
            resetZoom();
          }}
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-3 sm:p-6 select-none"
        >
          {/* Top Bar Controls */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl flex items-center justify-between text-white mb-3 z-20"
          >
            <span className="px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
              {lightboxActiveIndex + 1} / {mediaItems.length}
            </span>

            <div className="flex items-center gap-2">
              {activeLightboxMedia?.type !== 'video' && (
                <>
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
                    onClick={resetZoom}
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
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  pauseAllVideos();
                  setLightboxOpen(false);
                  resetZoom();
                }}
                aria-label="Close zoom view"
                className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white ml-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="relative w-full max-w-3xl flex items-center justify-center">
            {mediaItems.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  pauseAllVideos();
                  lightboxSlider.stepPrev();
                  mainSlider.stepPrev();
                  resetZoom();
                }}
                aria-label="Previous media"
                className="hidden sm:flex items-center justify-center absolute -left-14 p-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white z-20"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            <div
              onClick={(e) => {
                e.stopPropagation();
                if (activeLightboxMedia?.type === 'video') return;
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
                if (e.touches.length === 2 && activeLightboxMedia?.type !== 'video') {
                  const dx = e.touches[0].clientX - e.touches[1].clientX;
                  const dy = e.touches[0].clientY - e.touches[1].clientY;
                  pinchStartRef.current = {
                    dist: Math.hypot(dx, dy),
                    scale: zoomScale,
                  };
                  lightboxSwipeRef.current = null;
                } else if (e.touches.length === 1) {
                  if (zoomScale > 1 && activeLightboxMedia?.type !== 'video') {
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
                  mediaItems.length > 1
                ) {
                  const touch = e.changedTouches[0];
                  const dx = touch.clientX - lightboxSwipeRef.current.x;
                  const dy = touch.clientY - lightboxSwipeRef.current.y;
                  lightboxSwipeRef.current = null;
                  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
                    pauseAllVideos();
                    if (dx < 0) {
                      lightboxSlider.stepNext();
                      mainSlider.stepNext();
                    } else {
                      lightboxSlider.stepPrev();
                      mainSlider.stepPrev();
                    }
                    resetZoom();
                  }
                }
              }}
              className="relative w-full aspect-square max-h-[75vh] rounded-2xl bg-white overflow-hidden touch-none"
            >
              <div
                onTransitionEnd={lightboxSlider.handleTransitionEnd}
                className={`flex h-full w-full ${
                  lightboxSlider.transitionEnabled && zoomScale <= 1.05
                    ? 'transition-transform duration-300 ease-out'
                    : ''
                }`}
                style={{
                  transform: `translateX(-${lightboxSlider.trackIndex * 100}%)`,
                }}
              >
                {lightboxSlider.trackItems.map((media, idx) => {
                  if (media.type === 'video') {
                    const lbVidKey = `lb-${idx}-${media.key}`;
                    return (
                      <div
                        key={lbVidKey}
                        className="relative min-w-full h-full shrink-0 overflow-hidden bg-black flex items-center justify-center"
                      >
                        <ProductGalleryVideo
                          video={media.video}
                          productName={product.name}
                          fallbackPosterUrl={product.image_url}
                          slideKey={lbVidKey}
                          isActiveEmbed={Boolean(activeEmbedKeys[lbVidKey])}
                          onActivateEmbed={(k) =>
                            setActiveEmbedKeys((prev) => ({ ...prev, [k]: true }))
                          }
                          videoRefCallback={(el) => {
                            videoElementRefs.current[lbVidKey] = el;
                          }}
                          isUnplayable={Boolean(unplayableVideoKeys[media.key])}
                          onVideoError={() =>
                            setUnplayableVideoKeys((prev) => ({
                              ...prev,
                              [media.key]: true,
                            }))
                          }
                        />
                      </div>
                    );
                  }
                  return (
                    <div
                      key={`lb-slide-${idx}-${media.key}`}
                      className="relative min-w-full h-full shrink-0 overflow-hidden bg-white"
                    >
                      <div
                        className="relative w-full h-full transition-transform duration-100 ease-out"
                        style={{
                          transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${zoomScale})`,
                        }}
                      >
                        <Image
                          src={media.url}
                          alt={product.name}
                          fill
                          quality={90}
                          sizes="(max-width: 1024px) 100vw, 1200px"
                          className="object-contain p-4"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {mediaItems.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  pauseAllVideos();
                  lightboxSlider.stepNext();
                  mainSlider.stepNext();
                  resetZoom();
                }}
                aria-label="Next media"
                className="hidden sm:flex items-center justify-center absolute -right-14 p-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white z-20"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {mediaItems.length > 1 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex items-center justify-center gap-2 mt-4 overflow-x-auto max-w-full px-2"
            >
              {mediaItems.map((media, idx) => (
                <button
                  key={`lb-thumb-${media.key}`}
                  type="button"
                  onClick={() => {
                    pauseAllVideos();
                    lightboxSlider.goTo(idx);
                    mainSlider.goTo(idx);
                    resetZoom();
                  }}
                  aria-label={
                    media.type === 'video'
                      ? `Lightbox video ${idx + 1}`
                      : `Lightbox image ${idx + 1}`
                  }
                  className={`relative w-12 h-12 rounded-lg bg-white overflow-hidden border-2 shrink-0 p-0.5 ${
                    idx === lightboxActiveIndex
                      ? 'border-rg-accent ring-2 ring-rg-accent/40'
                      : 'border-white/40 opacity-75 hover:opacity-100'
                  }`}
                >
                  {media.type === 'video' ? (
                    <>
                      <Image
                        src={getVideoThumbnailPoster(media.video, product.image_url)}
                        alt=""
                        fill
                        sizes="48px"
                        className="object-cover opacity-80"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                        <Play className="w-3.5 h-3.5 text-white fill-white" />
                      </span>
                    </>
                  ) : (
                    <Image
                      src={media.url}
                      alt=""
                      fill
                      sizes="48px"
                      className="object-contain"
                    />
                  )}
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
