import React from 'react';
import Link from 'next/link';
import { Home, ShoppingBag } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-rg-blush flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-3xl border border-rg-border bg-white p-6 sm:p-8 text-center shadow-sm space-y-4">
        <span className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-rg-tile text-rg-accent text-xs font-extrabold uppercase tracking-wider">
          Page Not Found
        </span>
        <h1 className="font-heading text-2xl font-bold text-rg-rosewood">
          We couldn&apos;t find that item
        </h1>
        <p className="text-sm text-rg-muted-on-white">
          The product or page you requested may have moved or is no longer available.
        </p>
        <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-bold transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>Back to Home</span>
          </Link>
          <Link
            href="/shop"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-rg-border bg-rg-tile hover:bg-rg-blush text-rg-rosewood text-sm font-bold transition-colors"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Browse Gadgets</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
