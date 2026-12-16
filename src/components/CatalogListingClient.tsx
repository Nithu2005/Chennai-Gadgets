'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  LayoutGrid,
  List,
  PackageOpen,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { ProductCard } from '@/components/ProductCard';
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import { PRODUCT_CATEGORIES, type Product } from '@/types/product';
import type { StoreSettings } from '@/types/store';

export type SortOption =
  | 'popularity'
  | 'price-asc'
  | 'price-desc'
  | 'newest'
  | 'discount';

interface CatalogListingClientProps {
  title: string;
  subtitle?: string;
  breadcrumbLabel: string;
  products: Product[];
  settings: StoreSettings;
  fixedCategory?: string;
  allowedCategories?: string[];
  isAllWatches?: boolean;
  initialQuery?: string;
  initialSort?: SortOption;
  initialTag?: string;
  showNewBadges?: boolean;
}

const PAGE_SIZE = 12;

export function CatalogListingClient({
  title,
  subtitle,
  breadcrumbLabel,
  products,
  settings,
  fixedCategory,
  allowedCategories,
  isAllWatches = false,
  initialQuery = '',
  initialSort = 'popularity',
  initialTag = '',
  showNewBadges = false,
}: CatalogListingClientProps) {
  const maxCatalogPrice = useMemo(
    () => Math.max(5000, ...products.map((p) => p.price)),
    [products]
  );

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState<string>(
    fixedCategory || 'All'
  );
  const [selectedBrand, setSelectedBrand] = useState<string>('All');
  const [selectedColour, setSelectedColour] = useState<string>('All');
  const [maxPrice, setMaxPrice] = useState<number>(maxCatalogPrice);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [minDiscount, setMinDiscount] = useState<number>(0);
  const [minRating, setMinRating] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortOption>(initialSort);
  const [mobileLayout, setMobileLayout] = useState<'grid' | 'list'>('grid');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);

  const baseScopeProducts = useMemo(() => {
    return products.filter((p) => {
      if (fixedCategory && p.category !== fixedCategory) return false;
      if (allowedCategories && !allowedCategories.includes(p.category)) return false;
      if (initialTag && !p.tags.includes(initialTag)) return false;
      return true;
    });
  }, [products, fixedCategory, allowedCategories, initialTag]);

  const brands = useMemo(() => {
    const set = new Set<string>();
    baseScopeProducts.forEach((p) => {
      if (p.brand.trim()) set.add(p.brand.trim());
    });
    return Array.from(set).sort();
  }, [baseScopeProducts]);

  const colours = useMemo(() => {
    const set = new Set<string>();
    baseScopeProducts.forEach((p) => {
      if (p.colour.trim()) set.add(p.colour.trim());
    });
    return Array.from(set).sort();
  }, [baseScopeProducts]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = baseScopeProducts.filter((p) => {
      if (!fixedCategory && selectedCategory !== 'All' && p.category !== selectedCategory) {
        return false;
      }
      if (selectedBrand !== 'All' && p.brand.trim() !== selectedBrand) return false;
      if (selectedColour !== 'All' && p.colour.trim() !== selectedColour) return false;
      if (p.price > maxPrice) return false;
      if (inStockOnly && !p.in_stock) return false;
      const pct = calculateDiscountPercent(p.price, p.mrp) ?? 0;
      if (minDiscount > 0 && pct < minDiscount) return false;
      if (minRating > 0 && p.rating_avg < minRating) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.description.toLowerCase().includes(q) &&
        !p.brand.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const sorted = [...list];
    switch (sortBy) {
      case 'price-asc':
        sorted.sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        sorted.sort((a, b) => b.price - a.price);
        break;
      case 'newest':
        sorted.sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        break;
      case 'discount':
        sorted.sort(
          (a, b) =>
            (calculateDiscountPercent(b.price, b.mrp) ?? 0) -
            (calculateDiscountPercent(a.price, a.mrp) ?? 0)
        );
        break;
      case 'popularity':
      default:
        sorted.sort((a, b) => b.popularity_score - a.popularity_score);
        break;
    }
    return sorted;
  }, [
    baseScopeProducts,
    fixedCategory,
    selectedCategory,
    selectedBrand,
    selectedColour,
    maxPrice,
    inStockOnly,
    minDiscount,
    minRating,
    searchQuery,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedProducts = filteredAndSorted.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const resetFilters = () => {
    setSelectedCategory(fixedCategory || 'All');
    setSelectedBrand('All');
    setSelectedColour('All');
    setMaxPrice(maxCatalogPrice);
    setInStockOnly(false);
    setMinDiscount(0);
    setMinRating(0);
    setSearchQuery('');
    setPage(1);
  };

  const FiltersPanel = (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-extrabold text-[#0A2558]">Filters</h2>
        <button
          type="button"
          onClick={resetFilters}
          className="text-xs font-bold text-[#0D5BC6] hover:underline"
        >
          Reset All
        </button>
      </div>

      {!fixedCategory && !allowedCategories && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#0A2558]">Category</p>
          <div className="space-y-1">
            {['All', ...PRODUCT_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setPage(1);
                }}
                className={`block w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                  selectedCategory === cat
                    ? 'bg-[#EEF4FF] text-[#0D5BC6]'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Price Range Slider */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-bold text-[#0A2558]">
          <span>Max Price</span>
          <span className="text-[#0D5BC6]">{formatINR(maxPrice)}</span>
        </div>
        <input
          type="range"
          min={100}
          max={maxCatalogPrice}
          step={50}
          value={maxPrice}
          onChange={(e) => {
            setMaxPrice(Number(e.target.value));
            setPage(1);
          }}
          className="w-full accent-[#0D5BC6]"
        />
      </div>

      {/* Brand */}
      {brands.length > 0 && (
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#0A2558]">Brand</label>
          <select
            value={selectedBrand}
            onChange={(e) => {
              setSelectedBrand(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-[#0A2558]"
          >
            <option value="All">All Brands</option>
            {brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Colour */}
      {colours.length > 0 && (
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#0A2558]">Colour</label>
          <select
            value={selectedColour}
            onChange={(e) => {
              setSelectedColour(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-[#0A2558]"
          >
            <option value="All">All Colours</option>
            {colours.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Discount % */}
      <div className="space-y-1.5">
        <label className="block text-xs font-bold text-[#0A2558]">Discount</label>
        <select
          value={minDiscount}
          onChange={(e) => {
            setMinDiscount(Number(e.target.value));
            setPage(1);
          }}
          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-[#0A2558]"
        >
          <option value={0}>Any Discount</option>
          <option value={10}>10% or more</option>
          <option value={25}>25% or more</option>
          <option value={50}>50% or more</option>
        </select>
      </div>

      {/* Rating */}
      <div className="space-y-1.5">
        <label className="block text-xs font-bold text-[#0A2558]">
          Customer Rating
        </label>
        <select
          value={minRating}
          onChange={(e) => {
            setMinRating(Number(e.target.value));
            setPage(1);
          }}
          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-[#0A2558]"
        >
          <option value={0}>All Ratings</option>
          <option value={4}>4★ &amp; above</option>
          <option value={3}>3★ &amp; above</option>
        </select>
      </div>

      {/* In Stock Only */}
      <label className="flex items-center gap-2 text-xs font-semibold text-[#0A2558] cursor-pointer">
        <input
          type="checkbox"
          checked={inStockOnly}
          onChange={(e) => {
            setInStockOnly(e.target.checked);
            setPage(1);
          }}
          className="rounded border-slate-300"
        />
        <span>In Stock Only</span>
      </label>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <StoreHeader
        products={products}
        announcements={settings.announcements}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          setPage(1);
        }}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="text-xs sm:text-sm text-slate-500 flex items-center gap-2">
          <Link href="/" className="font-semibold text-[#0D5BC6] hover:underline">
            Home
          </Link>
          <span>/</span>
          <span className="text-[#0A2558] font-medium">{breadcrumbLabel}</span>
        </nav>

        {/* Page Heading + Sub-category quick switch for Watches */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A2558]">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs sm:text-sm text-slate-500 mt-1">{subtitle}</p>
            )}
          </div>

          {(isAllWatches ||
            fixedCategory === "Men's Watches" ||
            fixedCategory === "Women's Watches") && (
            <div className="flex items-center gap-2 flex-wrap">
              <Link
                href="/watches"
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold ${
                  isAllWatches
                    ? 'bg-[#0D5BC6] text-white'
                    : 'bg-[#EEF4FF] text-[#0A2558]'
                }`}
              >
                All Watches
              </Link>
              <Link
                href="/men-watches"
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold ${
                  fixedCategory === "Men's Watches"
                    ? 'bg-[#0D5BC6] text-white'
                    : 'bg-[#EEF4FF] text-[#0A2558]'
                }`}
              >
                Men&apos;s Watches
              </Link>
              <Link
                href="/women-watches"
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold ${
                  fixedCategory === "Women's Watches"
                    ? 'bg-[#0D5BC6] text-white'
                    : 'bg-[#EEF4FF] text-[#0A2558]'
                }`}
              >
                Women&apos;s Watches
              </Link>
            </div>
          )}
        </div>

        {/* Main 2-column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Desktop Sidebar Filters */}
          <aside className="hidden lg:block lg:col-span-3 rounded-2xl border border-slate-100 bg-[#F9FBFF] p-5 sticky top-32">
            {FiltersPanel}
          </aside>

          {/* Catalog Content */}
          <div className="lg:col-span-9 space-y-4">
            {/* Toolbar: Count, Sort, Mobile Filter & Grid/List Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <p className="text-xs sm:text-sm font-semibold text-slate-600">
                Showing <span className="text-[#0A2558] font-bold">{filteredAndSorted.length}</span> products
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFiltersOpen(true)}
                  className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-[#0A2558]"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Filters</span>
                </button>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Sort products"
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#0A2558]"
                >
                  <option value="popularity">Sort: Popularity</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="newest">Sort: Newest</option>
                  <option value="discount">Sort: Discount</option>
                </select>

                <div className="sm:hidden inline-flex rounded-xl border border-slate-200 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setMobileLayout('grid')}
                    aria-label="Grid view"
                    className={`p-2 ${
                      mobileLayout === 'grid'
                        ? 'bg-[#0D5BC6] text-white'
                        : 'bg-white text-[#0A2558]'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileLayout('list')}
                    aria-label="List view"
                    className={`p-2 ${
                      mobileLayout === 'list'
                        ? 'bg-[#0D5BC6] text-white'
                        : 'bg-white text-[#0A2558]'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {paginatedProducts.length === 0 ? (
              <div className="rounded-2xl border border-slate-100 bg-[#F7FAFF] p-10 text-center">
                <PackageOpen className="w-12 h-12 text-[#0D5BC6]/60 mx-auto mb-3" />
                <p className="text-base font-bold text-[#0A2558]">
                  No products match these filters
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 px-5 py-2 rounded-xl bg-[#0D5BC6] text-white text-xs font-bold"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div
                className={
                  mobileLayout === 'list'
                    ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
                    : 'grid grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-5'
                }
              >
                {paginatedProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    layout={mobileLayout}
                    showNewBadge={showNewBadges}
                  />
                ))}
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="pt-4 flex items-center justify-center gap-2">
                {Array.from({ length: totalPages }).map((_, idx) => {
                  const pNum = idx + 1;
                  return (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => {
                        setPage(pNum);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`w-9 h-9 rounded-xl text-xs font-bold ${
                        safePage === pNum
                          ? 'bg-[#0D5BC6] text-white'
                          : 'bg-[#EEF4FF] text-[#0A2558] hover:bg-[#DCEBFF]'
                      }`}
                    >
                      {pNum}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Mobile Filters Drawer */}
      {filtersOpen && (
        <div className="fixed inset-0 z-50 flex justify-end lg:hidden">
          <div
            className="fixed inset-0 bg-[#0A2558]/40"
            onClick={() => setFiltersOpen(false)}
          />
          <div className="relative z-10 w-80 max-w-[85vw] bg-white h-full p-5 overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="text-base font-extrabold text-[#0A2558]">
                Filter Products
              </span>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {FiltersPanel}
            <button
              type="button"
              onClick={() => setFiltersOpen(false)}
              className="w-full py-3 rounded-xl bg-[#0D5BC6] text-white text-sm font-bold"
            >
              Show {filteredAndSorted.length} Products
            </button>
          </div>
        </div>
      )}

      <TrustFooter settings={settings} />
    </div>
  );
}
