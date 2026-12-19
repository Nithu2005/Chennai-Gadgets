'use client';

import React from 'react';
import { Sparkles } from 'lucide-react';
import { AutoScrollRow } from '@/components/AutoScrollRow';
import type { Product } from '@/types/product';

export function NewArrivalsCarousel({ products }: { products: Product[] }) {
  return (
    <AutoScrollRow
      rowKey="new-arrivals"
      products={products}
      title="New Arrivals"
      subtitle="Latest watches & gadgets just landed"
      icon={
        <span className="w-8 h-8 rounded-xl bg-rg-tile text-rg-badge flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4" />
        </span>
      }
      viewAllHref="/new-arrivals"
      viewAllLabel="View All →"
      showNewBadge
      showActionButtons={false}
    />
  );
}
