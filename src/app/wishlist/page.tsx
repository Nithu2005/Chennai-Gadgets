'use client';

import Link from 'next/link';
import { Heart } from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { ProductCard } from '@/components/ProductCard';
import { useStoreCustomer } from '@/context/StoreCustomerContext';

export default function WishlistPage() {
  const { wishlistProducts } = useStoreCustomer();

  return (
    <div className="min-h-screen flex flex-col bg-rg-blush text-rg-rosewood">
      <StoreHeader />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        <nav className="text-xs sm:text-sm text-rg-muted flex items-center gap-2">
          <Link href="/" className="font-semibold text-rg-accent hover:underline">
            Home
          </Link>
          <span>/</span>
          <span className="text-rg-rosewood font-medium">Wishlist</span>
        </nav>

        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-rg-rosewood">
          My Wishlist ({wishlistProducts.length})
        </h1>

        {wishlistProducts.length === 0 ? (
          <div className="rounded-2xl border border-rg-border bg-white p-10 text-center space-y-3">
            <Heart className="w-12 h-12 text-rg-accent/60 mx-auto" />
            <p className="text-base font-bold text-rg-rosewood">Your wishlist is empty</p>
            <p className="text-xs sm:text-sm text-rg-muted-on-white">
              Tap the heart icon on any gadget to save it here.
            </p>
            <Link
              href="/shop"
              className="inline-block px-6 py-2.5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-bold"
            >
              Browse Gadgets
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {wishlistProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </main>

      <TrustFooter />
    </div>
  );
}
