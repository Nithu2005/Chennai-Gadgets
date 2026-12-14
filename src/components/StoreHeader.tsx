'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, Search, ShoppingCart, X } from 'lucide-react';
import { StoreLogo, WhatsAppIcon } from '@/components/StoreLogo';
import { useCart } from '@/context/CartContext';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { PRODUCT_CATEGORIES } from '@/types/product';
import { WHATSAPP_DISPLAY_NUMBER } from '@/lib/constants';
import { GENERAL_WHATSAPP_MESSAGE } from '@/lib/whatsapp';

interface StoreHeaderProps {
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  onCategorySelect?: (category: string) => void;
}

export function StoreHeader({
  searchQuery,
  onSearchChange,
  onCategorySelect,
}: StoreHeaderProps) {
  const { totalItems, openDrawer } = useCart();
  const { href: whatsAppHref, isMobile } = useWhatsAppLink(GENERAL_WHATSAPP_MESSAGE);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchQuery ?? '');
  const pathname = usePathname();
  const router = useRouter();

  // Hide storefront header on hidden admin routes
  if (pathname.startsWith('/admin')) {
    return null;
  }

  const activeQuery = onSearchChange ? (searchQuery ?? '') : localSearch;

  const handleSearchInput = (value: string) => {
    if (onSearchChange) {
      onSearchChange(value);
    } else {
      setLocalSearch(value);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSearchChange) {
      const trimmed = localSearch.trim();
      router.push(trimmed ? `/?q=${encodeURIComponent(trimmed)}#products` : '/#products');
      setSearchOpen(false);
    } else {
      const el = document.getElementById('products');
      el?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleNavCategory = (category: string) => {
    setMenuOpen(false);
    if (onCategorySelect) {
      onCategorySelect(category);
      const el = document.getElementById('products');
      el?.scrollIntoView({ behavior: 'smooth' });
    } else {
      router.push(`/?category=${encodeURIComponent(category)}#products`);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-3">
          <StoreLogo />

          {/* Header Actions: Search, Cart with Badge, Hamburger Menu */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-label="Toggle product search"
              className="p-2.5 rounded-full text-[#0A2558] hover:bg-[#EEF4FF] transition-colors"
            >
              <Search className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.1]" />
            </button>

            <button
              type="button"
              onClick={openDrawer}
              aria-label={`Open cart (${totalItems} items)`}
              className="relative p-2.5 rounded-full text-[#0A2558] hover:bg-[#EEF4FF] transition-colors"
            >
              <ShoppingCart className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.1]" />
              <span
                data-testid="cart-badge"
                className="absolute top-1 right-0.5 min-w-[19px] h-[19px] px-1 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center leading-none shadow-sm"
              >
                {totalItems}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open navigation menu"
              className="p-2.5 rounded-full text-[#0A2558] hover:bg-[#EEF4FF] transition-colors"
            >
              <Menu className="w-6 h-6 stroke-[2.1]" />
            </button>
          </div>
        </div>

        {/* Expandable Search Bar */}
        {searchOpen && (
          <div className="border-t border-slate-100 bg-[#F7FAFF] px-4 py-3">
            <form
              onSubmit={handleSearchSubmit}
              className="max-w-2xl mx-auto flex items-center gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={activeQuery}
                  onChange={(e) => handleSearchInput(e.target.value)}
                  placeholder="Search watches, earbuds, headphones..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-[#0A2558] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-[#0D5BC6] hover:bg-[#0A4AA3] text-white text-sm font-semibold transition-colors"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSearchInput('');
                  setSearchOpen(false);
                }}
                aria-label="Close search"
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-200/60"
              >
                <X className="w-5 h-5" />
              </button>
            </form>
          </div>
        )}
      </header>

      {/* Slide-out Store Menu Drawer (Public Links Only — Zero Admin Links) */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-[#0A2558]/40 backdrop-blur-xs"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <nav
            aria-label="Store navigation"
            className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col justify-between p-5 z-10 overflow-y-auto"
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

              <div className="mt-5 space-y-1">
                <Link
                  href="/"
                  onClick={() => setMenuOpen(false)}
                  className="block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#0A2558] hover:bg-[#EEF4FF]"
                >
                  Home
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
              </div>

              <div className="mt-6">
                <p className="px-3.5 text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Categories
                </p>
                <div className="space-y-1">
                  {PRODUCT_CATEGORIES.map((category) => (
                    <button
                      key={category}
                      type="button"
                      onClick={() => handleNavCategory(category)}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#0A2558] hover:bg-[#EEF4FF] hover:text-[#0D5BC6] transition-colors"
                    >
                      {category}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <a
                href={whatsAppHref}
                target={isMobile ? undefined : '_blank'}
                rel={isMobile ? undefined : 'noopener noreferrer'}
                onClick={() => setMenuOpen(false)}
                className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-sm font-bold shadow-sm transition-colors"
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
