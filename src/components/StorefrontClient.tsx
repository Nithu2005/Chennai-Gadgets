'use client';

import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Headphones,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { CategoryVisual } from '@/components/CategoryIcons';
import { HeroCarousel } from '@/components/HeroCarousel';
import { NewArrivalsCarousel } from '@/components/NewArrivalsCarousel';
import { NewsletterSignup } from '@/components/NewsletterSignup';
import { ProductCard } from '@/components/ProductCard';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { usePreservedRowScroll } from '@/hooks/usePreservedRowScroll';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import { getNewArrivalsList } from '@/lib/new-arrivals';
import { getProductCanonicalPath } from '@/lib/validation/product';
import { GENERAL_WHATSAPP_MESSAGE } from '@/lib/whatsapp';
import { PRODUCT_CATEGORIES, type Product, type ProductCategory } from '@/types/product';
import type { HeroBanner, Review, StoreSettings } from '@/types/store';

interface StorefrontClientProps {
  initialProducts: Product[];
  banners: HeroBanner[];
  settings: StoreSettings;
  approvedReviews: Review[];
  initialError?: string | null;
}

const HOME_CATEGORY_TILES: Array<{
  category: ProductCategory;
  href: string;
}> = [
  { category: "Men's Watches", href: '/men-watches' },
  { category: "Women's Watches", href: '/women-watches' },
  { category: 'Smart Watches', href: '/smart-watches' },
  { category: 'Earbuds', href: '/earbuds' },
  { category: 'Headphones', href: '/headphones' },
  { category: 'Accessories', href: '/accessories' },
  { category: 'Home Gadgets', href: '/home-gadgets' },
];

const HOME_SCROLL_Y_KEY = 'cg:page-y:/';
const HOME_CATEGORY_KEY = 'cg:home:category';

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
  const [activeGridCategory, setActiveGridCategory] = useState<string>('All');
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

  const {
    rowRef: bestSellerRef,
    handleRowClickCapture: handleBestSellersClick,
    handleRowImageLoadCapture: handleBestSellersLoad,
  } = usePreservedRowScroll('best-sellers', { itemCount: bestSellers.length });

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

  const allProductsGrid = useMemo(() => {
    const filtered =
      activeGridCategory === 'All'
        ? initialProducts
        : initialProducts.filter((p) => p.category === activeGridCategory);
    return [...filtered].sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime() ||
        a.id.localeCompare(b.id)
    );
  }, [initialProducts, activeGridCategory]);

  // Restore saved category pill & vertical scroll position on return
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedCat = window.sessionStorage.getItem(HOME_CATEGORY_KEY);
      if (savedCat) setActiveGridCategory(savedCat);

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

  const handleCategoryChange = (cat: string) => {
    setActiveGridCategory(cat);
    try {
      window.sessionStorage.setItem(HOME_CATEGORY_KEY, cat);
    } catch {
      // Ignore
    }
  };

  const scrollBestSellers = (dir: 'left' | 'right') => {
    if (!bestSellerRef.current) return;
    bestSellerRef.current.scrollBy({
      left: dir === 'left' ? -300 : 300,
      behavior: 'smooth',
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-rg-blush">
      {/* 1. Announcement Bar & Header */}
      <StoreHeader
        products={initialProducts}
        announcements={settings.announcements}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      {/* 2. Full-width 2:1 Hero Slider (12px mobile side padding, max 1280px desktop) */}
      <div className="w-full max-w-[1280px] mx-auto px-3 md:px-6 lg:px-0 pt-3 sm:pt-5">
        <HeroCarousel banners={banners} />
      </div>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 sm:pt-8 pb-6 space-y-10 sm:space-y-12">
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

            {/* 4. Shop by Category (Real category photos, #FBE6DD tiles, #A24F5A hover/active border) */}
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

              <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 lg:grid lg:grid-cols-7 lg:gap-3.5 lg:overflow-visible">
                {HOME_CATEGORY_TILES.map((tile) => (
                  <Link
                    key={tile.href}
                    href={tile.href}
                    className="group snap-start shrink-0 min-w-[106px] min-h-[118px] lg:min-w-0 flex flex-col items-center justify-center gap-2 rounded-2xl bg-rg-tile active:scale-95 text-rg-rosewood hover:text-rg-accent px-2.5 py-3 text-center transition-all border border-rg-border hover:border-rg-accent focus-visible:border-rg-accent shadow-2xs"
                  >
                    <CategoryVisual
                      category={tile.category}
                      customImageUrl={settings.category_images?.[tile.category]}
                      className="w-16 h-16 sm:w-[72px] sm:h-[72px]"
                    />
                    <span className="text-xs font-bold leading-tight">
                      {tile.category}
                    </span>
                  </Link>
                ))}
              </div>
            </section>

            {/* 5. Best Sellers (Preserves scroll & active product on return) */}
            {bestSellers.length > 0 && (
              <section aria-label="Best Sellers" className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-heading text-lg sm:text-2xl font-bold text-rg-rosewood">
                      Best Sellers
                    </h2>
                    <p className="text-xs sm:text-sm text-rg-muted-blush">
                      Customer-favorite watches &amp; everyday tech
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => scrollBestSellers('left')}
                      aria-label="Scroll best sellers left"
                      className="hidden sm:flex w-9 h-9 rounded-full border border-rg-border bg-white items-center justify-center hover:bg-rg-tile text-rg-rosewood"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollBestSellers('right')}
                      aria-label="Scroll best sellers right"
                      className="hidden sm:flex w-9 h-9 rounded-full border border-rg-border bg-white items-center justify-center hover:bg-rg-tile text-rg-rosewood"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <Link
                      href="/shop?sort=popularity"
                      className="text-xs sm:text-sm font-bold text-rg-accent hover:underline ml-1"
                    >
                      View All
                    </Link>
                  </div>
                </div>

                <div
                  ref={bestSellerRef}
                  onClickCapture={handleBestSellersClick}
                  onLoadCapture={handleBestSellersLoad}
                  className="flex gap-3.5 sm:gap-5 overflow-x-auto pb-2 snap-x snap-mandatory"
                >
                  {bestSellers.map((product) => (
                    <div
                      key={product.id}
                      data-product-id={product.id}
                      className="snap-start shrink-0 w-[62vw] sm:w-60 lg:w-64"
                    >
                      <ProductCard product={product} />
                    </div>
                  ))}
                </div>
              </section>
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
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-base font-extrabold text-rg-accent">
                              {formatINR(deal.price)}
                            </span>
                            {deal.mrp && deal.mrp > deal.price && (
                              <span className="text-xs text-rg-muted line-through">
                                {formatINR(deal.mrp)}
                              </span>
                            )}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 7. All Products Grid */}
            <section id="products" aria-label="All Products" className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-heading text-lg sm:text-2xl font-bold text-rg-rosewood">
                    Our Products
                  </h2>
                  <p className="text-xs sm:text-sm text-rg-muted-blush">
                    Browse all categories or tap a filter pill
                  </p>
                </div>
                <Link
                  href="/shop"
                  className="text-xs sm:text-sm font-bold text-rg-accent hover:underline"
                >
                  Open Full Catalog &amp; Filters →
                </Link>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {['All', ...PRODUCT_CATEGORIES].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategoryChange(cat)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors border ${
                      activeGridCategory === cat
                        ? 'bg-rg-primary text-white border-rg-primary'
                        : 'bg-rg-tile text-rg-rosewood border-rg-border hover:border-rg-accent'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
                {allProductsGrid.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>
          </>
        )}

        {/* Order on WhatsApp Banner */}
        <section
          aria-label="Order on WhatsApp"
          className="rounded-2xl rg-hero-gradient border border-rg-border px-4 py-5 sm:px-8 sm:py-6 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xs"
        >
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-rg-wa text-white flex items-center justify-center shrink-0 shadow-sm">
              <WhatsAppIcon className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
            <div>
              <p className="text-sm sm:text-base font-bold text-rg-rosewood">
                Need Help? Order Directly on WhatsApp
              </p>
              <p className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-rg-rosewood leading-none mt-0.5">
                {settings.whatsapp_number}
              </p>
            </div>
          </div>

          <a
            href={chatHref}
            target={isMobile ? undefined : '_blank'}
            rel={isMobile ? undefined : 'noopener noreferrer'}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-rg-primary hover:bg-rg-primary-hover text-white text-sm sm:text-base font-semibold px-6 py-3 shadow-sm transition-colors"
          >
            <span>Chat Now</span>
            <ArrowRight className="w-4 h-4" />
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
                  {rev.photo_url && (
                    <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-rg-border">
                      <Image
                        src={rev.photo_url}
                        alt={`Review by ${rev.customer_name}`}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    </div>
                  )}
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
