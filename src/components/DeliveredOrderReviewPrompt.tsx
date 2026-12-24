'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { CheckCircle2, PackageCheck, X } from 'lucide-react';
import { ProductReviewFormBox } from '@/components/ProductReviewFormBox';
import { loadMyOrderReceipts } from '@/lib/orders/my-orders-storage';
import type { OrderItemSnapshot } from '@/types/store';

interface PendingDeliveredPrompt {
  orderNumber: string;
  customerName: string;
  item: OrderItemSnapshot;
}

const DISMISSED_KEY = 'cg_delivered_prompt_dismissed_v1';
const REVIEWED_KEY = 'cg_reviewed_products_v1';

/**
 * Shown on storefront entry when a customer has a delivered ("Order Received") item
 * that hasn't been rated yet, letting them give a star rating + upload product photos.
 */
export function DeliveredOrderReviewPrompt() {
  const pathname = usePathname();
  const [prompt, setPrompt] = useState<PendingDeliveredPrompt | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (pathname !== '/') return;
    let cancelled = false;

    const timer = window.setTimeout(async () => {
      try {
        // Wait until first-time welcome modal isn't active
        const loginDone = window.localStorage.getItem('cg_customer_login_done_v1');
        if (!loginDone) return;

        const receipts = loadMyOrderReceipts();
        const res = await fetch('/api/orders/my-orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receipts }),
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;

        const data = await res.json();
        const orders = Array.isArray(data.orders) ? data.orders : [];
        const dismissed = JSON.parse(
          window.sessionStorage.getItem(DISMISSED_KEY) || '[]'
        ) as string[];
        const reviewed = JSON.parse(
          window.localStorage.getItem(REVIEWED_KEY) || '[]'
        ) as string[];

        for (const ord of orders) {
          if (ord.order_status !== 'delivered') continue;
          const items = Array.isArray(ord.items)
            ? (ord.items as OrderItemSnapshot[])
            : [];
          const nextItem = items.find(
            (i) =>
              i.product_id &&
              !reviewed.includes(i.product_id) &&
              !dismissed.includes(`${ord.order_number}:${i.product_id}`)
          );
          if (nextItem) {
            if (!cancelled) {
              setPrompt({
                orderNumber: ord.order_number,
                customerName: ord.customer_name || '',
                item: nextItem,
              });
            }
            break;
          }
        }
      } catch {
        // Non-fatal
      }
    }, 1800);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pathname]);

  if (!prompt || pathname !== '/') return null;

  const dismiss = () => {
    try {
      const prev = JSON.parse(
        window.sessionStorage.getItem(DISMISSED_KEY) || '[]'
      ) as string[];
      const key = `${prompt.orderNumber}:${prompt.item.product_id}`;
      if (!prev.includes(key)) {
        window.sessionStorage.setItem(DISMISSED_KEY, JSON.stringify([...prev, key]));
      }
    } catch {
      // Ignore
    }
    setPrompt(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rate your delivered order"
      className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-rg-rosewood/55 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-md rounded-3xl border border-rg-border bg-rg-blush p-5 shadow-2xl space-y-3.5 max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close rating prompt"
          className="absolute top-3.5 right-3.5 p-2 rounded-full bg-white text-rg-muted-on-white hover:bg-rg-tile"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 pr-8">
          <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <PackageCheck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
              Order Received · {prompt.orderNumber}
            </p>
            <h2 className="font-heading text-lg font-bold text-rg-rosewood leading-tight">
              How was your gadget?
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl bg-white border border-rg-border p-2.5">
          {prompt.item.image_url && (
            <div className="relative w-12 h-12 rounded-lg border border-rg-border/60 bg-white shrink-0 overflow-hidden p-1">
              <Image
                src={prompt.item.image_url}
                alt={prompt.item.name}
                fill
                sizes="48px"
                className="object-contain"
              />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-bold text-rg-rosewood line-clamp-2">
              {prompt.item.name}
            </p>
            <p className="text-[11px] text-rg-muted-on-white">
              Tap stars below &amp; add real product photos!
            </p>
          </div>
        </div>

        {done ? (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-center space-y-1.5">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="text-sm font-extrabold text-emerald-800">
              Thank you for your review!
            </p>
          </div>
        ) : (
          <ProductReviewFormBox
            productId={prompt.item.product_id}
            productName={prompt.item.name}
            defaultCustomerName={prompt.customerName}
            onSubmitted={() => {
              setDone(true);
              window.setTimeout(() => setPrompt(null), 1200);
            }}
            onCancel={dismiss}
          />
        )}
      </div>
    </div>
  );
}
