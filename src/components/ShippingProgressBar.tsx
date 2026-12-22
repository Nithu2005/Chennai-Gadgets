'use client';

import React from 'react';
import { CheckCircle2, Truck } from 'lucide-react';
import { formatINR } from '@/lib/format';

interface ShippingProgressBarProps {
  productSubtotalAfterDiscounts: number;
  freeShippingLimit: number;
  shippingCharge: number;
  amountForFreeShipping: number;
}

export function ShippingProgressBar({
  productSubtotalAfterDiscounts,
  freeShippingLimit,
  shippingCharge,
  amountForFreeShipping,
}: ShippingProgressBarProps) {
  if (productSubtotalAfterDiscounts <= 0 || freeShippingLimit <= 0) {
    return null;
  }

  const reached = shippingCharge === 0 || amountForFreeShipping === 0;
  const pct = Math.min(
    100,
    Math.max(4, Math.round((productSubtotalAfterDiscounts / freeShippingLimit) * 100))
  );

  return (
    <div
      className={`rounded-xl border p-3 space-y-2 text-xs ${
        reached
          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
          : 'border-rg-border bg-rg-blush/70 text-rg-rosewood'
      }`}
    >
      <div className="flex items-center gap-2 font-bold">
        {reached ? (
          <>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>You got FREE shipping</span>
          </>
        ) : (
          <>
            <Truck className="w-4 h-4 text-rg-accent shrink-0" />
            <span>
              Add {formatINR(amountForFreeShipping)} more for FREE shipping
            </span>
          </>
        )}
      </div>

      <div className="h-1.5 w-full rounded-full bg-white/90 border border-rg-border/40 overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${
            reached ? 'bg-emerald-600' : 'bg-rg-primary'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function ShippingCostDisplay({
  configuredShippingCharge,
  appliedShippingCharge,
}: {
  configuredShippingCharge: number;
  appliedShippingCharge: number;
}) {
  if (appliedShippingCharge === 0) {
    return (
      <span className="inline-flex items-center gap-1.5">
        {configuredShippingCharge > 0 && (
          <span className="line-through text-rg-muted font-normal">
            {formatINR(configuredShippingCharge)}
          </span>
        )}
        <span className="text-emerald-700 font-extrabold">FREE</span>
      </span>
    );
  }
  return <span className="font-semibold">{formatINR(appliedShippingCharge)}</span>;
}
