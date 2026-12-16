'use client';

import React, { useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Star,
  Tag,
  Truck,
} from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { HeroCarousel } from '@/components/HeroCarousel';
import { NewArrivalsCarousel } from '@/components/NewArrivalsCarousel';
import { CategoryVisual } from '@/components/CategoryIcons';
import { ProductCard } from '@/components/ProductCard';
import { CountdownTimer } from '@/components/CountdownTimer';
import { NewsletterSignup } from '@/components/NewsletterSignup';
import { TrustFooter } from '@/components/TrustFooter';
import { WhatsAppIcon } from '@/components/StoreLogo';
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
  initialError: string | null;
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

export function StorefrontClient({
  initialProducts,
  banners,
  settings,
  approvedReviews,
  initialError,
}: StorefrontClientProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGridCategory, setActiveGridCategory] = useState<string>('All');
  const bestSellerRef = useRef<HTMLDivElement>(null);
  const { href: chatHref, isMobile } = useWhatsAppLink(GENERAL_WHATSAPP_MESSAGE);

  const newArrivals = useMemo(
    () => getNewArrivalsList(initialProducts, 12),
    [initialProducts]
  );

  const bestSellers = useMemo(() => {
    const tagged = initialProducts.filter((p) => p.tags.includes('Best Seller'));
    return (tagged.length > 0 ? tagged : initialProducts).slice(0, 8);
  }, [initialProducts]);

  const specialOffers = useMemo(() => {
    const tagged = initialProducts.filter(
      (p) =>
        p.tags.includes('Special Offer') ||
        (p.mrp !== null && p.mrp > p.price)
    );
    return (tagged.length > 0 ? tagged : initialProducts.slice(0, 4)).slice(0, 6);
  }, [initialProducts]);

  const allProductsGrid = useMemo(() => {
    if (activeGridCategory === 'All') return initialProducts;
    return initialProducts.filter((p) => p.category === activeGridCategory);
  }, [initialProducts, activeGridCategory]);

  const scrollBestSellers = (dir: 'left' | 'right') => {
    if (!bestSellerRef.current) return;
    bestSellerRef.current.scrollBy({
      left: dir === 'left' ? -300 : 300,
      behavior: 'smooth',
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      {/* 1. Announcement Bar & Header */}
      <StoreHeader
        products={initialProducts}
        announcements={settings.announcements}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-10 sm:space-y-12">
        {/* 2. Hero Banner */}
        <HeroCarousel banners={banners} />

        {initialError ? (
          <div className="rounded-2xl border border-red-100 bg-red-50/70 p-8 text-center">
            <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
            <p className="text-base font-bold text-[#0A2558]">{initialError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0D5BC6] text-white text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Try Again</span>
            </button>
          </div>
        ) : (
          <>
            {/* 3. NEW ARRIVALS (Directly above Shop by Category) */}
            <NewArrivalsCarousel products={newArrivals} />

            {/* 4. Shop by Category (Visual tiles, 72px+ tap targets, horizontal snap on mobile) */}
            <section aria-label="Shop by Category" className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg sm:text-2xl font-extrabold text-[#0A2558]">
                  Shop by Category
                </h2>
                <Link
                  href="/watches"
                  className="text-xs sm:text-sm font-bold text-[#0D5BC6] hover:underline"
                >
                  All Watches →
                </Link>
              </div>

              <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 lg:grid lg:grid-cols-7 lg:gap-3.5 lg:overflow-visible">
                {HOME_CATEGORY_TILES.map((tile) => (
                  <Link
                    key={tile.href}
                    href={tile.href}
                    className="group snap-start shrink-0 min-w-[106px] min-h-[118px] lg:min-w-0 flex flex-col items-center justify-center gap-2 rounded-2xl bg-[#EEF4FF] hover:bg-[#DCEBFF] active:scale-95 text-[#0A2558] hover:text-[#0D5BC6] px-2.5 py-3 text-center transition-all border border-transparent hover:border-[#0D5BC6]/30"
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

            {/* 5. Best Sellers */}
            {bestSellers.length > 0 && (
              <section aria-label="Best Sellers" className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg sm:text-2xl font-extrabold text-[#0A2558]">
                      Best Sellers
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500">
                      Customer-favorite watches &amp; everyday tech
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => scrollBestSellers('left')}
                      aria-label="Scroll best sellers left"
                      className="hidden sm:flex w-9 h-9 rounded-full border border-slate-200 items-center justify-center hover:bg-[#EEF4FF]"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollBestSellers('right')}
                      aria-label="Scroll best sellers right"
                      className="hidden sm:flex w-9 h-9 rounded-full border border-slate-200 items-center justify-center hover:bg-[#EEF4FF]"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <Link
                      href="/shop?sort=popularity"
                      className="text-xs sm:text-sm font-bold text-[#0D5BC6] hover:underline ml-1"
                    >
                      View All
                    </Link>
                  </div>
                </div>

                <div
                  ref={bestSellerRef}
                  className="flex gap-3.5 sm:gap-5 overflow-x-auto pb-2 snap-x snap-mandatory"
                >
                  {bestSellers.map((product) => (
                    <div
                      key={product.id}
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
                className="rounded-2xl bg-[#F7FAFF] border border-[#DCEBFF] p-4 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-[#0D5BC6] text-white flex items-center justify-center">
                      <Tag className="w-5 h-5" />
                    </span>
                    <div>
                      <h2 className="text-lg sm:text-2xl font-extrabold text-[#0A2558]">
                        Special Offers
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-500">
                        Extra {settings.prepaid_discount_percent}% OFF on prepaid UPI &amp; card orders
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/shop?sort=discount"
                    className="text-xs sm:text-sm font-bold text-[#0D5BC6] hover:underline"
                  >
                    See All Deals →
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {specialOffers.map((deal) => {
                    const pct =
                      calculateDiscountPercent(deal.price, deal.mrp) ??
                      settings.prepaid_discount_percent;
                    return (
                      <Link
                        key={deal.id}
                        href={getProductCanonicalPath(deal)}
                        className="flex gap-3.5 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-xs hover:shadow-md transition-all"
                      >
                        <div className="relative w-24 h-24 rounded-xl border border-slate-100 bg-white shrink-0 p-1.5">
                          <Image
                            src={deal.image_url}
                            alt={deal.name}
                            fill
                            quality={85}
                            loading="lazy"
                            sizes="96px"
                            className="object-contain p-1"
                          />
                        </div>
                        <div className="min-w-0 flex-1 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                                {pct}% OFF
                              </span>
                              {deal.offer_ends_at && (
                                <CountdownTimer targetIso={deal.offer_ends_at} />
                              )}
                            </div>
                            <p className="text-xs sm:text-sm font-bold text-[#0A2558] line-clamp-2">
                              {deal.name}
                            </p>
                          </div>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-base font-extrabold text-[#0D5BC6]">
                              {formatINR(deal.price)}
                            </span>
                            {deal.mrp && deal.mrp > deal.price && (
                              <span className="text-xs text-slate-400 line-through">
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
                  <h2 className="text-lg sm:text-2xl font-extrabold text-[#0A2558]">
                    Our Products
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Browse all categories or tap a filter pill
                  </p>
                </div>
                <Link
                  href="/shop"
                  className="text-xs sm:text-sm font-bold text-[#0D5BC6] hover:underline"
                >
                  Open Full Catalog &amp; Filters →
                </Link>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {['All', ...PRODUCT_CATEGORIES].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveGridCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                      activeGridCategory === cat
                        ? 'bg-[#0D5BC6] text-white'
                        : 'bg-[#EEF4FF] text-[#0A2558] hover:bg-[#DCEBFF]'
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
          className="rounded-2xl bg-gradient-to-r from-[#DCEBFF] via-[#EAF3FF] to-[#DCEBFF] px-4 py-5 sm:px-8 sm:py-6 flex flex-col sm:flex-row items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#25D366] text-white flex items-center justify-center shrink-0 shadow-sm">
              <WhatsAppIcon className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
            <div>
              <p className="text-sm sm:text-base font-bold text-[#0A2558]">
                Need Help? Order Directly on WhatsApp
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A2558] leading-none mt-0.5">
                {settings.whatsapp_number}
              </p>
            </div>
          </div>

          <a
            href={chatHref}
            target={isMobile ? undefined : '_blank'}
            rel={isMobile ? undefined : 'noopener noreferrer'}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#0D3878] hover:bg-[#0A2558] text-white text-sm sm:text-base font-semibold px-6 py-3 shadow-sm transition-colors"
          >
            <span>Chat Now</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        </section>

        {/* 8. Why Shop With Us? */}
        <section aria-label="Why Shop With Us" className="space-y-4">
          <h2 className="text-lg sm:text-2xl font-extrabold text-[#0A2558] text-center">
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
                className="rounded-2xl border border-slate-100 bg-[#F9FBFF] p-4 text-center space-y-2"
              >
                <div className="w-10 h-10 rounded-full bg-[#DCEBFF] text-[#0D5BC6] flex items-center justify-center mx-auto">
                  <item.icon className="w-5 h-5" />
                </div>
                <p className="text-xs sm:text-sm font-extrabold text-[#0A2558]">
                  {item.title}
                </p>
                <p className="text-[11px] text-slate-500">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 9. Customer Reviews (Hidden if 0 approved) */}
        {approvedReviews.length > 0 && (
          <section aria-label="Customer Reviews" className="space-y-4">
            <div className="text-center space-y-1">
              <h2 className="text-lg sm:text-2xl font-extrabold text-[#0A2558]">
                Verified Customer Reviews
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Real feedback from Chennai Gadgets shoppers
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {approvedReviews.slice(0, 6).map((rev) => (
                <article
                  key={rev.id}
                  className="rounded-2xl border border-slate-100 bg-white p-4 shadow-xs space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-[#0A2558]">
                      {rev.customer_name}
                    </p>
                    <div className="flex items-center gap-0.5 text-amber-400">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="w-4 h-4 fill-amber-400" />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {rev.comment}
                  </p>
                  {rev.photo_url && (
                    <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-100">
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
