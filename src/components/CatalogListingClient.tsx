'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutGrid,
  List,
  PackageOpen,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { STOREFRONT_DISPLAY_CATEGORIES } from '@/components/CategoryIcons';
import { ProductCard } from '@/components/ProductCard';
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import type { Product } from '@/types/product';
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
  isAudioCombined?: boolean;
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
  isAudioCombined = false,
  initialQuery = '',
  initialSort = 'popularity',
  initialTag = '',
  showNewBadges = false,
}: CatalogListingClientProps) {
  const pathname = usePathname() || '/shop';
  const catalogStorageKey = `cg:catalog:${pathname}`;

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

  const gridRef = useRef<HTMLDivElement>(null);
  const restoredOnceRef = useRef(false);
  const scrollSaveTimerRef = useRef<number | null>(null);
  const lastClickedIdRef = useRef<string | undefined>(undefined);

  const persistCatalogState = useCallback(
    (productId?: string) => {
      if (typeof window === 'undefined') return;
      if (productId) lastClickedIdRef.current = productId;
      try {
        window.sessionStorage.setItem(
          catalogStorageKey,
          JSON.stringify({
            searchQuery,
            selectedCategory,
            selectedBrand,
            selectedColour,
            maxPrice,
            inStockOnly,
            minDiscount,
            minRating,
            sortBy,
            mobileLayout,
            page,
            scrollY: Math.round(window.scrollY),
            lastProductId: lastClickedIdRef.current,
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    },
    [
      catalogStorageKey,
      searchQuery,
      selectedCategory,
      selectedBrand,
      selectedColour,
      maxPrice,
      inStockOnly,
      minDiscount,
      minRating,
      sortBy,
      mobileLayout,
      page,
    ]
  );

  useLayoutEffect(() => {
    if (restoredOnceRef.current || typeof window === 'undefined') return;
    restoredOnceRef.current = true;
    try {
      const raw = window.sessionStorage.getItem(catalogStorageKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<{
        searchQuery: string;
        selectedCategory: string;
        selectedBrand: string;
        selectedColour: string;
        maxPrice: number;
        inStockOnly: boolean;
        minDiscount: number;
        minRating: number;
        sortBy: SortOption;
        mobileLayout: 'grid' | 'list';
        page: number;
        scrollY: number;
        lastProductId: string;
      }>;
      if (!initialQuery && typeof saved.searchQuery === 'string') {
        setSearchQuery(saved.searchQuery);
      }
      if (!fixedCategory && !allowedCategories && typeof saved.selectedCategory === 'string') {
        setSelectedCategory(saved.selectedCategory);
      }
      if (typeof saved.selectedBrand === 'string') setSelectedBrand(saved.selectedBrand);
      if (typeof saved.selectedColour === 'string') setSelectedColour(saved.selectedColour);
      if (typeof saved.maxPrice === 'number' && saved.maxPrice > 0) {
        setMaxPrice(Math.min(saved.maxPrice, maxCatalogPrice));
      }
      if (typeof saved.inStockOnly === 'boolean') setInStockOnly(saved.inStockOnly);
      if (typeof saved.minDiscount === 'number') setMinDiscount(saved.minDiscount);
      if (typeof saved.minRating === 'number') setMinRating(saved.minRating);
      if (saved.sortBy) setSortBy(saved.sortBy);
      if (saved.mobileLayout === 'grid' || saved.mobileLayout === 'list') {
        setMobileLayout(saved.mobileLayout);
      }
      if (typeof saved.page === 'number' && saved.page >= 1) setPage(saved.page);
      if (typeof saved.lastProductId === 'string') {
        lastClickedIdRef.current = saved.lastProductId;
      }

      const restoreScroll = () => {
        if (typeof saved.scrollY === 'number' && saved.scrollY > 0) {
          window.scrollTo({ top: saved.scrollY, behavior: 'auto' });
        }
        if (saved.lastProductId && gridRef.current) {
          const escaped =
            typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
              ? CSS.escape(saved.lastProductId)
              : saved.lastProductId.replace(/"/g, '\\"');
          const el = gridRef.current.querySelector<HTMLElement>(
            `[data-product-id="${escaped}"]`
          );
          if (el) {
            const rect = el.getBoundingClientRect();
            if (rect.bottom < 0 || rect.top > window.innerHeight) {
              el.scrollIntoView({ block: 'center', inline: 'nearest' });
            }
          }
        }
      };

      window.requestAnimationFrame(restoreScroll);
      window.setTimeout(restoreScroll, 140);
    } catch {
      // Ignore malformed state
    }
  }, [catalogStorageKey, initialQuery, fixedCategory, allowedCategories, maxCatalogPrice]);

  useEffect(() => {
    persistCatalogState();
  }, [persistCatalogState]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => {
      if (scrollSaveTimerRef.current) window.clearTimeout(scrollSaveTimerRef.current);
      scrollSaveTimerRef.current = window.setTimeout(() => persistCatalogState(), 140);
    };
    const onPageHide = () => persistCatalogState();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', onPageHide);
      if (scrollSaveTimerRef.current) window.clearTimeout(scrollSaveTimerRef.current);
    };
  }, [persistCatalogState]);

  const baseScopeProducts = useMemo(() => {
    const allowedSet = allowedCategories
      ? new Set(allowedCategories.map((c) => c.toLowerCase()))
      : null;
    const seenIds = new Set<string>();
    return products.filter((p) => {
      if (seenIds.has(p.id)) return false;
      const cat = (p.category || '').trim().toLowerCase();
      const sub = (p.sub_category || '').trim().toLowerCase();
      if (fixedCategory && cat !== fixedCategory.toLowerCase()) return false;
      if (allowedSet && !allowedSet.has(cat) && !(sub && allowedSet.has(sub))) {
        return false;
      }
      if (initialTag && !p.tags.includes(initialTag)) return false;
      seenIds.add(p.id);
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
      if (!fixedCategory && selectedCategory !== 'All') {
        if (selectedCategory === 'Earbuds & Headphones') {
          if (p.category !== 'Earbuds' && p.category !== 'Headphones') return false;
        } else if (p.category !== selectedCategory) {
          return false;
        }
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
        sorted.sort((a, b) => a.price - b.price || a.id.localeCompare(b.id));
        break;
      case 'price-desc':
        sorted.sort((a, b) => b.price - a.price || a.id.localeCompare(b.id));
        break;
      case 'newest':
        sorted.sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime() ||
            a.id.localeCompare(b.id)
        );
        break;
      case 'discount':
        sorted.sort(
          (a, b) =>
            (calculateDiscountPercent(b.price, b.mrp) ?? 0) -
              (calculateDiscountPercent(a.price, a.mrp) ?? 0) ||
            a.id.localeCompare(b.id)
        );
        break;
      case 'popularity':
      default:
        sorted.sort(
          (a, b) =>
            b.popularity_score - a.popularity_score || a.id.localeCompare(b.id)
        );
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
        <h2 className="font-heading text-sm font-bold text-rg-rosewood">Filters</h2>
        <button
          type="button"
          onClick={resetFilters}
          className="text-xs font-bold text-rg-accent hover:underline"
        >
          Reset All
        </button>
      </div>

      {!fixedCategory && !allowedCategories && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-rg-rosewood">Category</p>
          <div className="space-y-1">
            {['All', ...STOREFRONT_DISPLAY_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setPage(1);
                }}
                className={`block w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                  selectedCategory === cat
                    ? 'bg-rg-tile text-rg-accent border border-rg-accent/40'
                    : 'text-rg-muted-on-white hover:bg-rg-blush'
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
        <div className="flex items-center justify-between text-xs font-bold text-rg-rosewood">
          <span>Max Price</span>
          <span className="text-rg-accent">{formatINR(maxPrice)}</span>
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
          className="w-full accent-rg-accent"
        />
      </div>

      {/* Brand */}
      {brands.length > 0 && (
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-rg-rosewood">Brand</label>
          <select
            value={selectedBrand}
            onChange={(e) => {
              setSelectedBrand(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 rounded-xl border border-rg-border bg-white text-xs text-rg-rosewood"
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
          <label className="block text-xs font-bold text-rg-rosewood">Colour</label>
          <select
            value={selectedColour}
            onChange={(e) => {
              setSelectedColour(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 rounded-xl border border-rg-border bg-white text-xs text-rg-rosewood"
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
        <label className="block text-xs font-bold text-rg-rosewood">Discount</label>
        <select
          value={minDiscount}
          onChange={(e) => {
            setMinDiscount(Number(e.target.value));
            setPage(1);
          }}
          className="w-full px-3 py-2 rounded-xl border border-rg-border bg-white text-xs text-rg-rosewood"
        >
          <option value={0}>Any Discount</option>
          <option value={10}>10% or more</option>
          <option value={25}>25% or more</option>
          <option value={50}>50% or more</option>
        </select>
      </div>

      {/* Rating */}
      <div className="space-y-1.5">
        <label className="block text-xs font-bold text-rg-rosewood">
          Customer Rating
        </label>
        <select
          value={minRating}
          onChange={(e) => {
            setMinRating(Number(e.target.value));
            setPage(1);
          }}
          className="w-full px-3 py-2 rounded-xl border border-rg-border bg-white text-xs text-rg-rosewood"
        >
          <option value={0}>All Ratings</option>
          <option value={4}>4★ &amp; above</option>
          <option value={3}>3★ &amp; above</option>
        </select>
      </div>

      {/* In Stock Only */}
      <label className="flex items-center gap-2 text-xs font-semibold text-rg-rosewood cursor-pointer">
        <input
          type="checkbox"
          checked={inStockOnly}
          onChange={(e) => {
            setInStockOnly(e.target.checked);
            setPage(1);
          }}
          className="rounded border-rg-border accent-rg-accent"
        />
        <span>In Stock Only</span>
      </label>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-rg-blush text-rg-rosewood">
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
        <nav aria-label="Breadcrumb" className="text-xs sm:text-sm text-rg-muted flex items-center gap-2">
          <Link href="/" className="font-semibold text-rg-accent hover:underline">
            Home
          </Link>
          <span>/</span>
          <span className="text-rg-rosewood font-medium">{breadcrumbLabel}</span>
        </nav>

        {/* Page Heading + Sub-category quick switch for Watches */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-rg-border pb-4">
          <div>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-rg-rosewood">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs sm:text-sm text-rg-muted mt-1">{subtitle}</p>
            )}
          </div>

          {isAllWatches ? (
            <div
              role="group"
              aria-label="Filter watch sub-categories"
              className="flex items-center gap-2 flex-wrap"
            >
              {(
                [
                  { label: 'All', value: 'All' },
                  { label: "Men's", value: "Men's Watches" },
                  { label: "Women's", value: "Women's Watches" },
                  { label: 'Smart Watches', value: 'Smart Watches' },
                ] as const
              ).map((chip) => {
                const active = selectedCategory === chip.value;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(chip.value);
                      setPage(1);
                    }}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors ${
                      active
                        ? 'bg-rg-primary text-white'
                        : 'bg-rg-tile text-rg-rosewood border border-rg-border hover:border-rg-accent'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          ) : (
            (fixedCategory === "Men's Watches" ||
              fixedCategory === "Women's Watches" ||
              fixedCategory === 'Smart Watches') && (
              <div className="flex items-center gap-2 flex-wrap">
                <Link
                  href="/watches"
                  className="px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors bg-rg-tile text-rg-rosewood border border-rg-border hover:border-rg-accent"
                >
                  All Watches
                </Link>
                <Link
                  href="/men-watches"
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    fixedCategory === "Men's Watches"
                      ? 'bg-rg-primary text-white'
                      : 'bg-rg-tile text-rg-rosewood border border-rg-border hover:border-rg-accent'
                  }`}
                >
                  Men&apos;s Watches
                </Link>
                <Link
                  href="/women-watches"
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    fixedCategory === "Women's Watches"
                      ? 'bg-rg-primary text-white'
                      : 'bg-rg-tile text-rg-rosewood border border-rg-border hover:border-rg-accent'
                  }`}
                >
                  Women&apos;s Watches
                </Link>
                <Link
                  href="/smart-watches"
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    fixedCategory === 'Smart Watches'
                      ? 'bg-rg-primary text-white'
                      : 'bg-rg-tile text-rg-rosewood border border-rg-border hover:border-rg-accent'
                  }`}
                >
                  Smart Watches
                </Link>
              </div>
            )
          )}

          {isAudioCombined && (
            <div
              role="group"
              aria-label="Filter audio products"
              className="flex items-center gap-2 flex-wrap"
            >
              {(['All', 'Earbuds', 'Headphones'] as const).map((chip) => {
                const active = selectedCategory === chip;
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(chip);
                      setPage(1);
                    }}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors ${
                      active
                        ? 'bg-rg-primary text-white'
                        : 'bg-rg-tile text-rg-rosewood border border-rg-border hover:border-rg-accent'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Main 2-column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Desktop Sidebar Filters */}
          <aside className="hidden lg:block lg:col-span-3 rounded-2xl border border-rg-border bg-white p-5 sticky top-32 shadow-xs">
            {FiltersPanel}
          </aside>

          {/* Catalog Content */}
          <div className="lg:col-span-9 space-y-4">
            {/* Toolbar: Count, Sort, Mobile Filter & Grid/List Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <p className="text-xs sm:text-sm font-semibold text-rg-muted">
                Showing <span className="text-rg-rosewood font-bold">{filteredAndSorted.length}</span> products
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFiltersOpen(true)}
                  className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rg-border bg-white text-xs font-bold text-rg-rosewood"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-rg-accent" />
                  <span>Filters</span>
                </button>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Sort products"
                  className="px-3 py-2 rounded-xl border border-rg-border bg-white text-xs font-semibold text-rg-rosewood"
                >
                  <option value="popularity">Sort: Popularity</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="newest">Sort: Newest</option>
                  <option value="discount">Sort: Discount</option>
                </select>

                <div className="sm:hidden inline-flex rounded-xl border border-rg-border overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setMobileLayout('grid')}
                    aria-label="Grid view"
                    className={`p-2 ${
                      mobileLayout === 'grid'
                        ? 'bg-rg-primary text-white'
                        : 'bg-white text-rg-rosewood'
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
                        ? 'bg-rg-primary text-white'
                        : 'bg-white text-rg-rosewood'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {paginatedProducts.length === 0 ? (
              <div className="rounded-2xl border border-rg-border bg-white p-10 text-center">
                <PackageOpen className="w-12 h-12 text-rg-accent/70 mx-auto mb-3" />
                <p className="text-base font-bold text-rg-rosewood">
                  No products match these filters
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 px-5 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div
                ref={gridRef}
                onClickCapture={(e) => {
                  const target = e.target as HTMLElement | null;
                  const card = target?.closest<HTMLElement>('[data-product-id]');
                  persistCatalogState(card?.dataset.productId);
                }}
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
                      className={`w-9 h-9 rounded-xl text-xs font-bold transition-colors ${
                        safePage === pNum
                          ? 'bg-rg-primary text-white'
                          : 'bg-white border border-rg-border text-rg-rosewood hover:bg-rg-tile'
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
            className="fixed inset-0 bg-rg-rosewood/40"
            onClick={() => setFiltersOpen(false)}
          />
          <div className="relative z-10 w-80 max-w-[85vw] bg-white h-full p-5 overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-rg-border pb-3">
              <span className="font-heading text-base font-bold text-rg-rosewood">
                Filter Products
              </span>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="p-1.5 rounded-full hover:bg-rg-tile text-rg-rosewood"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {FiltersPanel}
            <button
              type="button"
              onClick={() => setFiltersOpen(false)}
              className="w-full py-3 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-bold"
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
