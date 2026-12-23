'use client';

import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Headphones,
  Lock,
  Phone,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { AutoScrollRow } from '@/components/AutoScrollRow';
import { CategoryVisual, type DisplayCategory } from '@/components/CategoryIcons';
import { HeroCarousel } from '@/components/HeroCarousel';
import { NewArrivalsCarousel } from '@/components/NewArrivalsCarousel';
import { NewsletterSignup } from '@/components/NewsletterSignup';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { calculateDiscountPercent, formatINR, formatPhonePairs } from '@/lib/format';
import { getNewArrivalsList } from '@/lib/new-arrivals';
import { calculateDualPricing } from '@/lib/pricing';
import { parseReviewPhotoUrls } from '@/lib/reviews/photos';
import { SITE_CONFIG } from '@/lib/siteConfig';
import { getProductCanonicalPath } from '@/lib/validation/product';
import { GENERAL_WHATSAPP_MESSAGE } from '@/lib/whatsapp';
import type { Product } from '@/types/product';
import type { HeroBanner, Review, StoreSettings } from '@/types/store';

interface StorefrontClientProps {
  initialProducts: Product[];
  banners: HeroBanner[];
  settings: StoreSettings;
  approvedReviews: Review[];
  initialError?: string | null;
}

const HOME_CATEGORY_TILES: Array<{
  category: DisplayCategory;
  href: string;
}> = [
  { category: "Men's Watches", href: '/men-watches' },
  { category: "Women's Watches", href: '/women-watches' },
  { category: 'Smart Watches', href: '/smart-watches' },
  { category: 'Earbuds & Headphones', href: '/earbuds-headphones' },
  { category: 'Accessories', href: '/accessories' },
  { category: 'Home Gadgets', href: '/home-gadgets' },
];

const HOME_SCROLL_Y_KEY = 'cg:page-y:/';

function CountdownTimer({ targetIso }: { targetIso: string }) {
  const [label, setLabel] = useState('');

  useEffect(() => {
    const update = () => {
      const diff = new Date(targetIso).getTime() - Date.now();
      if (diff <= 0) {
        setLabel('Ends Soon');
        return;
      }
      const h = Math.floor(diff / 3_600_000);
      const m = Math.floor((diff % 3_600_000) / 60_000);
      const s = Math.floor((diff % 60_000) / 1000);
      setLabel(`${h}h ${m}m ${s}s`);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [targetIso]);

  if (!label) return null;
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rg-tile text-rg-accent border border-rg-border text-[10px] font-bold">
      <Clock className="w-3 h-3" />
      <span>{label}</span>
    </span>
  );
}

export function StorefrontClient({
  initialProducts,
  banners,
  settings,
  approvedReviews,
  initialError,
}: StorefrontClientProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const { href: chatHref, isMobile } = useWhatsAppLink(GENERAL_WHATSAPP_MESSAGE);

  const newArrivals = useMemo(
    () => getNewArrivalsList(initialProducts, 12),
    [initialProducts]
  );

  // Deterministic ordering with id tie-breaker so lists never shift on return
  const bestSellers = useMemo(() => {
    const tagged = initialProducts.filter((p) => p.tags.includes('Best Seller'));
    const pool = tagged.length > 0 ? tagged : initialProducts;
    return [...pool]
      .sort(
        (a, b) =>
          b.popularity_score - a.popularity_score ||
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime() ||
          a.id.localeCompare(b.id)
      )
      .slice(0, 8);
  }, [initialProducts]);

  const specialOffers = useMemo(() => {
    const tagged = initialProducts.filter(
      (p) =>
        p.tags.includes('Special Offer') ||
        (p.mrp !== null && p.mrp > p.price)
    );
    const pool = tagged.length > 0 ? tagged : initialProducts;
    return [...pool]
      .sort(
        (a, b) =>
          (calculateDiscountPercent(b.price, b.mrp) ?? 0) -
            (calculateDiscountPercent(a.price, a.mrp) ?? 0) ||
          a.id.localeCompare(b.id)
      )
      .slice(0, 6);
  }, [initialProducts]);

  // Restore vertical scroll position on return
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const rawY = window.sessionStorage.getItem(HOME_SCROLL_Y_KEY);
      const savedY = rawY !== null ? Number(rawY) : NaN;
      if (Number.isFinite(savedY) && savedY > 0) {
        window.scrollTo({ top: savedY, behavior: 'auto' });
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timer: number | null = null;
    const saveY = () => {
      try {
        window.sessionStorage.setItem(HOME_SCROLL_Y_KEY, String(Math.round(window.scrollY)));
      } catch {
        // Ignore
      }
    };
    const onScroll = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(saveY, 120);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', saveY);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', saveY);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-rg-blush">
      {/* 1. Announcement Bar & Header */}
      <StoreHeader
        products={initialProducts}
        announcements={settings.announcements}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      {/* 2. Centered Single-Banner 4:5 Hero Slider */}
      <HeroCarousel banners={banners} />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-2 sm:pt-8 pb-6 space-y-10 sm:space-y-12">
        {initialError ? (
          <div className="rounded-2xl border border-rg-border bg-white p-8 text-center">
            <AlertCircle className="w-10 h-10 text-rg-badge mx-auto mb-3" />
            <p className="text-base font-bold text-rg-rosewood">{initialError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Try Again</span>
            </button>
          </div>
        ) : (
          <>
            {/* 3. NEW ARRIVALS (Auto-scrolling seamless loop directly below hero slider) */}
            <div id="new-arrivals" className="scroll-mt-24">
              <NewArrivalsCarousel products={newArrivals} />
            </div>

            {/* 4. Shop by Category (Static 3x2 grid, big 14px-radius square realistic product photos, #FBE6DD tiles, #A24F5A pressed border) */}
            <section aria-label="Shop by Category" className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-lg sm:text-2xl font-bold text-rg-rosewood">
                  Shop by Category
                </h2>
                <Link
                  href="/watches"
                  className="text-xs sm:text-sm font-bold text-rg-accent hover:underline"
                >
                  All Watches →
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:gap-4">
                {HOME_CATEGORY_TILES.map((tile) => (
                  <Link
                    key={tile.href}
                    href={tile.href}
                    className="group w-full flex flex-col items-center justify-start gap-1.5 sm:gap-2.5 rounded-2xl bg-[#FBE6DD] border border-[#F0D5CB] hover:border-[#A24F5A] active:bg-[#F3D5C8] active:border-[#A24F5A] active:ring-1 active:ring-[#A24F5A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A24F5A] text-rg-rosewood hover:text-rg-accent p-1 pb-2 sm:p-2 sm:pb-3 text-center shadow-xs transition-all"
                  >
                    <CategoryVisual
                      category={tile.category}
                      customImageUrl={settings.category_images?.[tile.category]}
                      variant="square"
                      className="w-full md:max-w-[130px] lg:max-w-[160px] mx-auto aspect-square"
                    />
                    <span className="text-[13px] font-semibold leading-tight line-clamp-2 min-h-[2.1rem] sm:min-h-[2.25rem] flex items-center justify-center px-0.5">
                      {tile.category}
                    </span>
                  </Link>
                ))}
              </div>
            </section>

            {/* Slim Free Shipping Strip directly under Shop by Category */}
            <div
              aria-label="Free shipping offer"
              className="rounded-2xl bg-rg-rosewood text-white px-4 py-3 sm:px-6 flex items-center justify-center gap-2.5 text-center shadow-xs"
            >
              <Truck className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-white" />
              <span className="text-xs sm:text-sm font-bold tracking-wide">
                Free shipping on orders ₹{settings.free_shipping_limit} and above
              </span>
            </div>

            {/* 5. Best Sellers (Shared continuous auto-scroll loop with Add/Buy Now + preserved position) */}
            {bestSellers.length > 0 && (
              <AutoScrollRow
                rowKey="best-sellers"
                products={bestSellers}
                title="Best Sellers"
                subtitle="Customer-favorite watches & everyday tech"
                viewAllHref="/shop?sort=popularity"
                viewAllLabel="View All →"
                showActionButtons
              />
            )}

            {/* 6. Special Offers */}
            {specialOffers.length > 0 && (
              <section
                aria-label="Special Offers"
                className="rounded-2xl bg-white border border-rg-border p-4 sm:p-6 space-y-4 shadow-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-rg-primary text-white flex items-center justify-center">
                      <Sparkles className="w-5 h-5" />
                    </span>
                    <div>
                      <h2 className="font-heading text-lg sm:text-2xl font-bold text-rg-rosewood">
                        Special Offers
                      </h2>
                      <p className="text-xs sm:text-sm text-rg-muted">
                        Limited-time deals + extra {settings.prepaid_discount_percent}% OFF on prepaid UPI &amp; cards
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/shop?sort=discount"
                    className="text-xs sm:text-sm font-bold text-rg-accent hover:underline"
                  >
                    See All Deals →
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {specialOffers.slice(0, 3).map((deal) => {
                    const pct = calculateDiscountPercent(deal.price, deal.mrp) ?? 25;
                    const dual = calculateDualPricing(deal.price, settings, deal.category);
                    return (
                      <Link
                        key={deal.id}
                        href={getProductCanonicalPath(deal)}
                        className="flex gap-3.5 rounded-2xl bg-rg-blush/50 border border-rg-border p-3.5 hover:border-rg-accent hover:shadow-md transition-all"
                      >
                        <div className="relative w-24 h-24 rounded-xl border border-rg-border bg-white shrink-0 p-1.5">
                          <Image
                            src={deal.image_url}
                            alt={deal.name}
                            fill
                            quality={85}
                            loading="lazy"
                            sizes="120px"
                            className="object-contain p-1"
                          />
                        </div>
                        <div className="min-w-0 flex-1 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              <span className="px-2 py-0.5 rounded-full bg-rg-badge text-white text-[10px] font-bold">
                                {pct}% OFF
                              </span>
                              {deal.offer_ends_at && (
                                <CountdownTimer targetIso={deal.offer_ends_at} />
                              )}
                            </div>
                            <p className="text-xs sm:text-sm font-bold text-rg-rosewood line-clamp-2">
                              {deal.name}
                            </p>
                          </div>
                          <div className="mt-1 space-y-0.5">
                            <div className="flex items-baseline justify-between gap-2 text-[11px] text-rg-muted-on-white">
                              <span>COD</span>
                              <span className="font-bold text-rg-rosewood">{formatINR(dual.codPrice)}</span>
                            </div>
                            {dual.isEligible && (
                              <div className="flex items-baseline justify-between gap-2 text-xs">
                                <span className="text-emerald-700 font-bold">Prepaid ({dual.discountPercent}% OFF)</span>
                                <span className="font-extrabold text-emerald-700">{formatINR(dual.prepaidPrice)}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}

        {/* General WhatsApp Enquiry Banner (directly below Special Offers) */}
        <section
          aria-label="WhatsApp Enquiry"
          className="rounded-2xl rg-hero-gradient border border-rg-border px-5 py-6 sm:px-8 sm:py-7 flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-6 shadow-xs text-center sm:text-left"
        >
          <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-4">
            <div className="hidden sm:flex w-14 h-14 rounded-full bg-rg-wa text-white items-center justify-center shrink-0 shadow-sm">
              <WhatsAppIcon className="w-8 h-8" />
            </div>
            <div className="space-y-1.5 sm:space-y-1 flex flex-col items-center sm:items-start">
              <p className="text-sm sm:text-base font-bold text-rg-rosewood leading-snug">
                Need help picking a gadget? Chat with us on WhatsApp
              </p>
              <a
                href={SITE_CONFIG.phoneTelHref}
                className="inline-flex items-center justify-center sm:justify-start gap-2 font-sans font-semibold text-[22px] sm:text-[28px] tracking-[0.5px] tabular-nums whitespace-nowrap text-rg-rosewood hover:text-rg-accent transition-colors leading-tight"
              >
                <Phone className="w-5 h-5 sm:w-6 sm:h-6 text-rg-accent shrink-0" />
                <span>
                  {formatPhonePairs(
                    settings.whatsapp_number || SITE_CONFIG.phoneDisplay
                  )}
                </span>
              </a>
            </div>
          </div>

          <a
            href={chatHref}
            target={isMobile ? undefined : '_blank'}
            rel={isMobile ? undefined : 'noopener noreferrer'}
            className="w-full max-w-[260px] sm:w-auto sm:max-w-none shrink-0 inline-flex items-center justify-center gap-2 rounded-full bg-rg-primary hover:bg-rg-primary-hover text-white text-sm sm:text-base font-semibold px-7 py-3 shadow-sm transition-colors"
          >
            <WhatsAppIcon className="w-4 h-4 shrink-0" />
            <span>Chat Now</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </a>
        </section>

        {/* 8. Why Shop With Us? */}
        <section aria-label="Why Shop With Us" className="space-y-4">
          <h2 className="font-heading text-lg sm:text-2xl font-bold text-rg-rosewood text-center">
            Why Shop With Us?
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            {[
              { icon: ShieldCheck, title: 'Trusted Store', desc: 'Quality checked gadgets' },
              { icon: Truck, title: 'Fast Delivery', desc: '2–5 days across India' },
              { icon: RotateCcw, title: 'Easy Returns', desc: '7-day replacement guarantee' },
              { icon: Headphones, title: 'Customer Support', desc: 'Direct WhatsApp assistance' },
              { icon: Lock, title: 'Secure Payment', desc: 'Razorpay UPI & cards (25% off)' },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-rg-border bg-white p-4 text-center space-y-2 shadow-2xs"
              >
                <div className="w-10 h-10 rounded-full bg-rg-tile text-rg-accent flex items-center justify-center mx-auto">
                  <item.icon className="w-5 h-5" />
                </div>
                <p className="text-xs sm:text-sm font-extrabold text-rg-rosewood">
                  {item.title}
                </p>
                <p className="text-[11px] text-rg-muted">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 9. Customer Reviews (Hidden if 0 approved) */}
        {approvedReviews.length > 0 && (
          <section aria-label="Customer Reviews" className="space-y-4">
            <div className="text-center space-y-1">
              <h2 className="font-heading text-lg sm:text-2xl font-bold text-rg-rosewood">
                Verified Customer Reviews
              </h2>
              <p className="text-xs sm:text-sm text-rg-muted-blush">
                Real feedback from Chennai Gadgets shoppers
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {approvedReviews.slice(0, 6).map((rev) => (
                <article
                  key={rev.id}
                  className="rounded-2xl border border-rg-border bg-white p-4 shadow-xs space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-rg-rosewood">
                      {rev.customer_name}
                    </p>
                    <div className="flex items-center gap-0.5 text-amber-500">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="w-4 h-4 fill-amber-500" />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-rg-muted leading-relaxed">
                    {rev.comment}
                  </p>
                  {(() => {
                    const photos = parseReviewPhotoUrls(rev.photo_url);
                    if (photos.length === 0) return null;
                    return (
                      <div className="flex flex-wrap gap-2">
                        {photos.map((photoSrc, pIdx) => (
                          <div
                            key={`${rev.id}-p-${pIdx}`}
                            className="relative w-16 h-16 rounded-xl overflow-hidden border border-rg-border bg-white"
                          >
                            <Image
                              src={photoSrc}
                              alt={`Review by ${rev.customer_name}`}
                              fill
                              sizes="64px"
                              className="object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </article>
              ))}
            </div>
          </section>
        )}

        {/* 10. Newsletter + Footer */}
        <NewsletterSignup source="newsletter" />
      </main>

      <TrustFooter settings={settings} />
    </div>
  );
}
