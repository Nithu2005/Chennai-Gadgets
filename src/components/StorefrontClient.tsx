'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import { AlertCircle, ArrowRight, PackageOpen, RefreshCw, Search, X } from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { CategoryIcon } from '@/components/CategoryIcons';
import { ProductCard } from '@/components/ProductCard';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { WHATSAPP_DISPLAY_NUMBER } from '@/lib/constants';
import { GENERAL_WHATSAPP_MESSAGE } from '@/lib/whatsapp';
import { PRODUCT_CATEGORIES, type Product } from '@/types/product';

interface StorefrontClientProps {
  initialProducts: Product[];
  initialError: string | null;
  initialCategory?: string;
  initialQuery?: string;
}

export function StorefrontClient({
  initialProducts,
  initialError,
  initialCategory = 'All',
  initialQuery = '',
}: StorefrontClientProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [searchQuery, setSearchQuery] = useState<string>(initialQuery);
  const { href: chatHref, isMobile } = useWhatsAppLink(GENERAL_WHATSAPP_MESSAGE);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return initialProducts.filter((product) => {
      const matchesCategory =
        selectedCategory === 'All' || product.category === selectedCategory;
      const matchesQuery =
        !normalizedQuery ||
        product.name.toLowerCase().includes(normalizedQuery) ||
        product.description.toLowerCase().includes(normalizedQuery) ||
        product.category.toLowerCase().includes(normalizedQuery);
      return matchesCategory && matchesQuery;
    });
  }, [initialProducts, selectedCategory, searchQuery]);

  const handleCategoryClick = (category: string) => {
    setSelectedCategory((prev) => (prev === category ? 'All' : category));
  };

  const resetFilters = () => {
    setSelectedCategory('All');
    setSearchQuery('');
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <StoreHeader
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onCategorySelect={(cat) => setSelectedCategory(cat)}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-6 sm:space-y-8">
        {/* Hero Banner */}
        <section
          aria-label="Featured Gadget Collection"
          className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#EAF3FF] via-[#DCEBFF] to-[#C8DFFF] p-5 sm:p-8 lg:p-10 shadow-xs"
        >
          {/* Decorative background soft arc */}
          <div
            className="pointer-events-none absolute -right-16 -top-16 w-72 h-72 rounded-full bg-white/35 blur-2xl"
            aria-hidden="true"
          />

          <div className="relative grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-6 space-y-3 sm:space-y-4 z-10">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#0A2558] tracking-tight leading-[1.08]">
                Smart Living
                <br />
                <span className="text-[#0D5BC6]">Starts Here</span>
              </h1>
              <p className="text-sm sm:text-base font-semibold text-[#0A2558]/85">
                Best Gadgets. Best Prices.
              </p>
              <div className="pt-1">
                <a
                  href="#products"
                  className="inline-flex items-center gap-2 rounded-full bg-[#0D3878] hover:bg-[#0A2558] text-white text-sm sm:text-base font-semibold px-6 py-2.5 sm:py-3 shadow-sm transition-colors"
                >
                  <span>Shop Now</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>

            <div className="md:col-span-6 relative">
              {/* 3 Blue Accent Rays matching template */}
              <svg
                viewBox="0 0 40 40"
                className="hidden sm:block w-8 h-8 text-[#0D5BC6] absolute -top-2 right-1 z-10"
                fill="none"
                aria-hidden="true"
              >
                <path d="M8 14L20 6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                <path d="M12 22L28 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                <path d="M10 30L24 32" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              </svg>

              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-[#DCEBFF]">
                <Image
                  src="/images/hero-gadgets.jpg"
                  alt="Smart Watch, Wireless Earbuds, and Bluetooth Headphones"
                  fill
                  priority
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Category Tiles Row */}
        <section aria-label="Browse by Category">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 sm:gap-3.5">
            {PRODUCT_CATEGORIES.map((category) => {
              const isActive = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => handleCategoryClick(category)}
                  aria-pressed={isActive}
                  className={`flex flex-col items-center justify-center gap-2 rounded-2xl px-2 py-3.5 sm:py-4 text-center transition-all ${
                    isActive
                      ? 'bg-[#DCEBFF] ring-2 ring-[#0D5BC6] text-[#0D5BC6] shadow-xs'
                      : 'bg-[#EEF4FF] hover:bg-[#E1ECFF] text-[#0A2558]'
                  }`}
                >
                  <CategoryIcon category={category} className="w-8 h-8 sm:w-9 sm:h-9" />
                  <span className="text-xs sm:text-[13px] font-bold leading-tight">
                    {category}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Our Products Section */}
        <section id="products" aria-label="Our Products" className="scroll-mt-24 space-y-5">
          {/* Section Title with Side Dividers */}
          <div className="flex items-center gap-4">
            <div className="h-px flex-1 bg-slate-200" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0A2558] tracking-tight">
              Our Products
            </h2>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          {/* Search and Active Filter Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products by name..."
                aria-label="Search products by name"
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-[#F9FBFF] text-sm text-[#0A2558] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setSelectedCategory('All')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  selectedCategory === 'All'
                    ? 'bg-[#0A2558] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All ({initialProducts.length})
              </button>
              {selectedCategory !== 'All' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#DCEBFF] text-[#0D5BC6]">
                  {selectedCategory}
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('All')}
                    aria-label="Clear category filter"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              )}
            </div>
          </div>

          {/* Error State */}
          {initialError ? (
            <div className="rounded-2xl border border-red-100 bg-red-50/70 p-8 text-center">
              <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
              <p className="text-base font-bold text-[#0A2558]">{initialError}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0D5BC6] text-white text-sm font-semibold hover:bg-[#0A4AA3]"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Try Again</span>
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            /* Empty State */
            <div className="rounded-2xl border border-slate-100 bg-[#F7FAFF] p-10 text-center">
              <PackageOpen className="w-12 h-12 text-[#0D5BC6]/60 mx-auto mb-3" />
              <p className="text-base font-bold text-[#0A2558]">
                {initialProducts.length === 0
                  ? 'No products available yet'
                  : 'No matching gadgets found'}
              </p>
              <p className="text-sm text-slate-500 mt-1">
                {initialProducts.length === 0
                  ? 'New gadgets are being stocked. Please check back shortly or message us on WhatsApp.'
                  : 'Try another search term or browse all categories.'}
              </p>
              {(selectedCategory !== 'All' || searchQuery) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 px-5 py-2 rounded-xl bg-[#0D5BC6] text-white text-sm font-semibold hover:bg-[#0A4AA3]"
                >
                  Show All Products
                </button>
              )}
            </div>
          ) : (
            /* Product Grid */
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>

        {/* Order on WhatsApp Banner */}
        <section
          aria-label="Order on WhatsApp"
          className="rounded-2xl bg-gradient-to-r from-[#DCEBFF] via-[#EAF3FF] to-[#DCEBFF] px-4 py-5 sm:px-8 sm:py-6 flex flex-col sm:flex-row items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3 sm:gap-4">
            {/* 3 Blue Accent Rays matching template */}
            <svg
              viewBox="0 0 28 36"
              className="hidden sm:block w-6 h-8 text-[#0D5BC6] shrink-0"
              fill="none"
              aria-hidden="true"
            >
              <path d="M6 10L18 14" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M4 18L18 18" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M6 26L18 22" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
            </svg>

            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#25D366] text-white flex items-center justify-center shrink-0 shadow-sm">
              <WhatsAppIcon className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>

            <div>
              <p className="text-sm sm:text-base font-bold text-[#0A2558]">
                Order on WhatsApp
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A2558] leading-none mt-0.5">
                {WHATSAPP_DISPLAY_NUMBER}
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
      </main>

      <TrustFooter />
    </div>
  );
}
