'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { Home, RotateCcw } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Storefront route error:', error);
  }, [error]);

  return (
    <div className="min-h-screen bg-rg-blush flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-3xl border border-rg-border bg-white p-6 sm:p-8 text-center shadow-sm space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-rg-tile text-rg-accent mx-auto flex items-center justify-center">
          <RotateCcw className="w-6 h-6" />
        </div>
        <h1 className="font-heading text-xl font-bold text-rg-rosewood">
          Something went wrong
        </h1>
        <p className="text-sm text-rg-muted-on-white">
          We couldn&apos;t load this page cleanly right now. Please try again or return to the Chennai Gadgets home page.
        </p>
        <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-bold transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Try Again</span>
          </button>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-rg-border bg-rg-tile hover:bg-rg-blush text-rg-rosewood text-sm font-bold transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>Back to Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
