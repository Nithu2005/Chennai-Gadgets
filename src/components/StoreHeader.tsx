'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ChevronDown,
  Heart,
  Menu,
  Search,
  ShoppingCart,
  User,
  X,
} from 'lucide-react';
import { AnnouncementBar } from '@/components/AnnouncementBar';
import { InstagramIcon, StoreLogo, WhatsAppIcon } from '@/components/StoreLogo';
import { useCart } from '@/context/CartContext';
import { useStoreCustomer } from '@/context/StoreCustomerContext';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { WHATSAPP_DISPLAY_NUMBER } from '@/lib/constants';
import { formatINR } from '@/lib/format';
import { SITE_CONFIG } from '@/lib/siteConfig';
import { getCategoryPathFromName, getProductCanonicalPath } from '@/lib/validation/product';
import { GENERAL_WHATSAPP_MESSAGE } from '@/lib/whatsapp';
import { PRODUCT_CATEGORIES, type Product } from '@/types/product';

interface StoreHeaderProps {
  products?: Product[];
  announcements?: string[];
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
}

const MEGA_MENU_ITEMS = [
  {
    label: "Men's Watches",
    href: '/men-watches',
    subLinks: [
      { label: "Men's Watches", href: '/men-watches', desc: 'Digital & Analog Men Watches' },
      { label: 'All Watches', href: '/watches', desc: "Shop Both Men's & Women's Watches" },
    ],
  },
  {
    label: "Women's Watches",
    href: '/women-watches',
    subLinks: [
      { label: "Women's Watches", href: '/women-watches', desc: 'Rose Gold & Vintage Styles' },
      { label: 'All Watches', href: '/watches', desc: "Shop Both Men's & Women's Watches" },
    ],
  },
  {
    label: 'Smart Watches',
    href: '/smart-watches',
    subLinks: [
      { label: 'AMOLED Smart Watches', href: '/smart-watches', desc: 'Fitness & Bluetooth Calling' },
    ],
  },
  {
    label: 'Earbuds',
    href: '/earbuds',
    subLinks: [
      { label: 'True Wireless Earbuds', href: '/earbuds', desc: 'ENC & Deep Bass TWS' },
    ],
  },
  {
    label: 'Headphones',
    href: '/headphones',
    subLinks: [
      { label: 'Over-Ear ANC Headphones', href: '/headphones', desc: 'Wireless Studio Sound' },
    ],
  },
  {
    label: 'Accessories',
    href: '/accessories',
    subLinks: [
      { label: 'Chargers & Cables', href: '/accessories', desc: '20W Fast Adapters & Braided Cables' },
    ],
  },
  {
    label: 'Home Gadgets',
    href: '/home-gadgets',
    subLinks: [
      { label: 'Smart Desk & Home Tech', href: '/home-gadgets', desc: 'LED Lamps & Smart Essentials' },
    ],
  },
];

export function StoreHeader({
  products = [],
  announcements,
  searchQuery,
  onSearchChange,
}: StoreHeaderProps) {
  const { totalItems, openDrawer } = useCart();
  const { wishlistIds } = useStoreCustomer();
  const { href: whatsAppHref, isMobile } = useWhatsAppLink(GENERAL_WHATSAPP_MESSAGE);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchQuery ?? '');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeMega, setActiveMega] = useState<string | null>(null);
  const pathname = usePathname();
  const router = useRouter();

  const activeQuery = onSearchChange ? (searchQuery ?? '') : localSearch;

  const handleSearchInput = (value: string) => {
    if (onSearchChange) {
      onSearchChange(value);
    } else {
      setLocalSearch(value);
    }
  };

  const suggestions = useMemo(() => {
    const q = activeQuery.trim().toLowerCase();
    if (!q) return { categories: [], products: [] };
    const matchedCategories = PRODUCT_CATEGORIES.filter((c) =>
      c.toLowerCase().includes(q)
    ).slice(0, 3);
    const matchedProducts = products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q)
      )
      .slice(0, 5);
    return { categories: matchedCategories, products: matchedProducts };
  }, [activeQuery, products]);

  if (pathname.startsWith('/admin')) {
    return null;
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchFocused(false);
    setMobileSearchOpen(false);
    const trimmed = activeQuery.trim();
    router.push(trimmed ? `/shop?q=${encodeURIComponent(trimmed)}` : '/shop');
  };

  const getCategoryPath = (cat: (typeof PRODUCT_CATEGORIES)[number]) =>
    getCategoryPathFromName(cat);

  return (
    <>
      <AnnouncementBar announcements={announcements} />

      <header className="sticky top-0 z-40 bg-white border-b border-slate-100 shadow-[0_1px_10px_rgba(10,37,88,0.04)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-[68px] sm:h-20 flex items-center justify-between gap-2 sm:gap-5">
          <StoreLogo size="header" />

          {/* Desktop Search Bar with Live Suggestions */}
          <div className="hidden md:block relative flex-1 max-w-md lg:max-w-lg">
            <form onSubmit={handleSearchSubmit} className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={activeQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => handleSearchInput(e.target.value)}
                placeholder="Search watches, earbuds, smart gadgets..."
                aria-label="Search products"
                className="w-full pl-10 pr-20 py-2.5 rounded-full border border-slate-200 bg-[#F7FAFF] text-sm text-[#0A2558] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D5BC6] focus:bg-white"
              />
              <button
                type="submit"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3.5 py-1.5 rounded-full bg-[#0D5BC6] hover:bg-[#0A4AA3] text-white text-xs font-bold"
              >
                Search
              </button>
            </form>

            {searchFocused &&
              activeQuery.trim().length > 0 &&
              (suggestions.categories.length > 0 ||
                suggestions.products.length > 0) && (
                <div className="absolute left-0 right-0 top-full mt-2 rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden z-50">
                  {suggestions.categories.length > 0 && (
                    <div className="p-2 border-b border-slate-100">
                      <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Categories
                      </p>
                      {suggestions.categories.map((cat) => (
                        <Link
                          key={cat}
                          href={getCategoryPath(cat)}
                          className="block px-3 py-2 rounded-xl text-xs font-semibold text-[#0D5BC6] hover:bg-[#EEF4FF]"
                        >
                          Search in {cat} →
                        </Link>
                      ))}
                    </div>
                  )}
                  {suggestions.products.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Products
                      </p>
                      {suggestions.products.map((prod) => (
                        <Link
                          key={prod.id}
                          href={getProductCanonicalPath(prod)}
                          className="flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-[#F7FAFF]"
                        >
                          <div className="relative w-9 h-9 rounded-lg border border-slate-100 bg-white shrink-0 overflow-hidden p-0.5">
                            <Image
                              src={prod.image_url}
                              alt={prod.name}
                              fill
                              sizes="36px"
                              className="object-contain"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[#0A2558] truncate">
                              {prod.name}
                            </p>
                            <p className="text-[11px] font-bold text-[#0D5BC6]">
                              {formatINR(prod.price)}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
          </div>

          {/* Right Icons: Mobile Search, Wishlist, Cart, Account, Menu */}
          <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSearchOpen((prev) => !prev)}
              aria-label="Toggle product search"
              className="md:hidden p-1.5 sm:p-2 rounded-full text-[#0A2558] hover:bg-[#EEF4FF] transition-colors"
            >
              <Search className="w-5 h-5 stroke-[2.1]" />
            </button>

            <Link
              href="/wishlist"
              aria-label={`Wishlist (${wishlistIds.length} items)`}
              className="relative p-1.5 sm:p-2.5 rounded-full text-[#0A2558] hover:bg-[#EEF4FF] transition-colors"
            >
              <Heart className="w-5 h-5 stroke-[2.1]" />
              {wishlistIds.length > 0 && (
                <span className="absolute top-0.5 right-0 min-w-[16px] h-[16px] px-1 rounded-full bg-[#0D5BC6] text-white text-[10px] font-bold flex items-center justify-center leading-none">
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={openDrawer}
              aria-label={`Open cart (${totalItems} items)`}
              className="relative p-1.5 sm:p-2.5 rounded-full text-[#0A2558] hover:bg-[#EEF4FF] transition-colors"
            >
              <ShoppingCart className="w-5 h-5 stroke-[2.1]" />
              <span
                data-testid="cart-badge"
                className="absolute top-0.5 right-0 min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center leading-none shadow-sm"
              >
                {totalItems}
              </span>
            </button>

            <Link
              href="/account"
              aria-label="Customer account"
              className="hidden sm:inline-flex p-2.5 rounded-full text-[#0A2558] hover:bg-[#EEF4FF] transition-colors"
            >
              <User className="w-5 h-5 stroke-[2.1]" />
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open navigation menu"
              className="p-1.5 sm:p-2.5 rounded-full text-[#0A2558] hover:bg-[#EEF4FF] transition-colors lg:hidden"
            >
              <Menu className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.1]" />
            </button>
          </div>
        </div>

        {/* Desktop Category Mega-Menu Bar */}
        <nav
          aria-label="Main categories"
          className="hidden lg:block border-t border-slate-100 bg-white"
        >
          <div className="max-w-7xl mx-auto px-6 flex items-center justify-between h-11 text-xs font-bold text-[#0A2558]">
            <div className="flex items-center gap-6">
              {MEGA_MENU_ITEMS.map((item) => (
                <div
                  key={item.label}
                  className="relative"
                  onMouseEnter={() => setActiveMega(item.label)}
                  onMouseLeave={() => setActiveMega(null)}
                >
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1 py-2.5 hover:text-[#0D5BC6] transition-colors"
                  >
                    <span>{item.label}</span>
                    {item.subLinks.length > 1 && (
                      <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                    )}
                  </Link>

                  {activeMega === item.label && (
                    <div className="absolute left-0 top-full w-64 rounded-2xl border border-slate-100 bg-white shadow-xl p-3 z-50 space-y-1">
                      {item.subLinks.map((sub) => (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          onClick={() => setActiveMega(null)}
                          className="block rounded-xl px-3 py-2 hover:bg-[#EEF4FF] transition-colors"
                        >
                          <p className="text-xs font-bold text-[#0A2558]">
                            {sub.label}
                          </p>
                          <p className="text-[11px] font-normal text-slate-500">
                            {sub.desc}
                          </p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <Link href="/new-arrivals" className="text-[#0D5BC6] hover:underline">
                New Arrivals
              </Link>
            </div>

            <div className="flex items-center gap-5 text-xs">
              <Link href="/shop" className="text-[#0D5BC6] hover:underline">
                All Products
              </Link>
              <Link href="/track-order" className="hover:text-[#0D5BC6]">
                Track Order
              </Link>
            </div>
          </div>
        </nav>

        {/* Mobile Expandable Search Bar with Suggestions */}
        {mobileSearchOpen && (
          <div className="md:hidden border-t border-slate-100 bg-[#F7FAFF] px-4 py-3 space-y-2">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={activeQuery}
                  onChange={(e) => handleSearchInput(e.target.value)}
                  placeholder="Search watches, earbuds, headphones..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-[#0A2558] focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-[#0D5BC6] text-white text-xs font-bold"
              >
                Go
              </button>
              <button
                type="button"
                onClick={() => setMobileSearchOpen(false)}
                aria-label="Close search"
                className="p-2 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </form>

            {activeQuery.trim().length > 0 && suggestions.products.length > 0 && (
              <div className="rounded-xl bg-white border border-slate-200 divide-y divide-slate-100">
                {suggestions.products.map((prod) => (
                  <Link
                    key={prod.id}
                    href={getProductCanonicalPath(prod)}
                    onClick={() => setMobileSearchOpen(false)}
                    className="flex items-center justify-between px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-[#0A2558] truncate pr-2">
                      {prod.name}
                    </span>
                    <span className="font-bold text-[#0D5BC6] shrink-0">
                      {formatINR(prod.price)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </header>

      {/* Mobile Slide-Out Navigation Drawer (Public Links Only — Zero Admin Links) */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-[#0A2558]/40 backdrop-blur-xs"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <nav
            aria-label="Store navigation"
            className="relative w-80 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col justify-between p-5 z-10 overflow-y-auto"
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <StoreLogo compact />
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 rounded-full text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-4 space-y-1">
                <Link
                  href="/"
                  onClick={() => setMenuOpen(false)}
                  className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#0A2558] hover:bg-[#EEF4FF]"
                >
                  Home
                </Link>
                <Link
                  href="/new-arrivals"
                  onClick={() => setMenuOpen(false)}
                  className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#0D5BC6] hover:bg-[#EEF4FF]"
                >
                  New Arrivals
                </Link>
                <Link
                  href="/shop"
                  onClick={() => setMenuOpen(false)}
                  className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#0A2558] hover:bg-[#EEF4FF]"
                >
                  Shop All Gadgets
                </Link>
                <Link
                  href="/wishlist"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#0A2558] hover:bg-[#EEF4FF]"
                >
                  <span>Wishlist</span>
                  <span className="px-2 py-0.5 rounded-full text-xs bg-[#EEF4FF] text-[#0D5BC6]">
                    {wishlistIds.length}
                  </span>
                </Link>
                <Link
                  href="/cart"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#0A2558] hover:bg-[#EEF4FF]"
                >
                  <span>My Cart</span>
                  <span className="px-2 py-0.5 rounded-full text-xs bg-[#0D5BC6] text-white">
                    {totalItems}
                  </span>
                </Link>
                <Link
                  href="/account"
                  onClick={() => setMenuOpen(false)}
                  className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#0A2558] hover:bg-[#EEF4FF]"
                >
                  My Account & Orders
                </Link>
                <Link
                  href="/track-order"
                  onClick={() => setMenuOpen(false)}
                  className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#0A2558] hover:bg-[#EEF4FF]"
                >
                  Track Order
                </Link>
              </div>

              <div className="mt-5">
                <p className="px-3.5 text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Shop by Category
                </p>
                <div className="space-y-1">
                  {PRODUCT_CATEGORIES.map((category) => (
                    <Link
                      key={category}
                      href={getCategoryPath(category)}
                      onClick={() => setMenuOpen(false)}
                      className="block px-3.5 py-2 rounded-xl text-sm font-medium text-[#0A2558] hover:bg-[#EEF4FF]"
                    >
                      {category}
                    </Link>
                  ))}
                  <Link
                    href="/watches"
                    onClick={() => setMenuOpen(false)}
                    className="block px-3.5 py-2 rounded-xl text-sm font-medium text-[#0A2558] hover:bg-[#EEF4FF]"
                  >
                    All Watches
                  </Link>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <a
                href={SITE_CONFIG.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Chennai Gadgets on Instagram"
                onClick={() => setMenuOpen(false)}
                className="min-h-[44px] flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-xl border border-pink-200 bg-gradient-to-r from-[#FFF0F6] to-[#FFF7ED] text-[#0A2558] hover:border-pink-300 text-sm font-bold transition-colors"
              >
                <InstagramIcon className="w-5 h-5 text-[#E1306C]" />
                <span>{SITE_CONFIG.instagramHandle}</span>
              </a>

              <a
                href={whatsAppHref}
                target={isMobile ? undefined : '_blank'}
                rel={isMobile ? undefined : 'noopener noreferrer'}
                onClick={() => setMenuOpen(false)}
                className="min-h-[44px] flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-sm font-bold shadow-sm transition-colors"
              >
                <WhatsAppIcon className="w-5 h-5" />
                <span>WhatsApp {WHATSAPP_DISPLAY_NUMBER}</span>
              </a>
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
