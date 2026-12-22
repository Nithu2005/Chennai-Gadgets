'use client';

import React, { useState } from 'react';
import { Check, Copy, Gift } from 'lucide-react';
import { formatINR } from '@/lib/format';
import type { Coupon } from '@/types/store';

function formatShortDate(iso?: string | null): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function EarnedCouponCard({
  coupon,
}: {
  coupon: Pick<
    Coupon,
    'code' | 'discount_type' | 'discount_value' | 'min_order' | 'max_discount' | 'expires_at' | 'status'
  >;
}) {
  const [copied, setCopied] = useState(false);

  if (coupon.status === 'voided') return null;

  const valueLabel =
    coupon.discount_type === 'percent'
      ? `${coupon.discount_value}% OFF${coupon.max_discount ? ` (up to ${formatINR(coupon.max_discount)})` : ''}`
      : `${formatINR(coupon.discount_value)} OFF`;
  const validTill = formatShortDate(coupon.expires_at);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(coupon.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="rounded-2xl border-2 border-dashed border-emerald-500 bg-emerald-50/80 p-4 sm:p-5 space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-emerald-900">
          <span className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Gift className="w-4 h-4" />
          </span>
          <div>
            <p className="text-xs sm:text-sm font-extrabold">
              You earned a coupon for your next order
            </p>
            <p className="text-[11px] text-emerald-800">
              {coupon.status === 'scheduled'
                ? `Activates automatically after delivery · ${valueLabel}`
                : `${valueLabel} on min order ${formatINR(coupon.min_order || 0)}${
                    validTill ? ` · Valid till ${validTill}` : ''
                  }`}
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl bg-white border border-emerald-300 px-3.5 py-2.5">
        <span className="font-mono text-base sm:text-lg font-extrabold text-emerald-800 tracking-wider">
          {coupon.code}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Copied!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
