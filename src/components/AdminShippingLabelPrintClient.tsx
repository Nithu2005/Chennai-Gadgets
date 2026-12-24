'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Copy, Printer } from 'lucide-react';
import { formatINR } from '@/lib/format';
import {
  cleanIndianMobile10,
  formatSellerShippingLabelText,
} from '@/lib/orders/invoice-and-label';
import { isOnlinePaymentMethod } from '@/lib/pricing';
import { SITE_CONFIG } from '@/lib/siteConfig';
import type { OrderRecord } from '@/types/store';

function formatISTDateOnly(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AdminShippingLabelPrintClient({
  order,
}: {
  order: OrderRecord;
}) {
  const [copied, setCopied] = useState(false);
  const cleanPhone = cleanIndianMobile10(order.customer_phone);
  const isOnline = isOnlinePaymentMethod(order.payment_method);
  const formattedLabelText = formatSellerShippingLabelText(order);
  const items = Array.isArray(order.items) ? order.items : [];
  const totalUnits = items.reduce((s, i) => s + (i.quantity || 1), 0);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedLabelText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen bg-rg-blush text-black p-4 sm:p-8 print:bg-white print:p-0">
      {/* Toolbar (hidden when printing) */}
      <div className="max-w-lg mx-auto mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href={`/admin/orders/${encodeURIComponent(order.id)}`}
          className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-rg-border text-xs font-bold text-rg-rosewood hover:bg-rg-tile"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Order</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-rg-border text-xs font-bold text-rg-rosewood hover:bg-rg-tile"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-700" />
                <span>Label Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy Address Label</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
          >
            <Printer className="w-4 h-4" />
            <span>Print Label</span>
          </button>
        </div>
      </div>

      {/* Courier-Ready Black & White Thermal / A4 Shipping Label */}
      <div className="max-w-lg mx-auto bg-white border-[3px] border-black p-5 sm:p-6 space-y-4 shadow-lg print:shadow-none print:max-w-none print:w-full">
        {/* Top Store + Payment Mode Banner */}
        <div className="flex items-start justify-between gap-3 border-b-2 border-black pb-3">
          <div>
            <p className="text-base font-black uppercase tracking-wider">
              {SITE_CONFIG.name}
            </p>
            <p className="text-[11px] font-semibold">
              Order: <span className="font-mono text-sm">{order.order_number}</span> ·{' '}
              {formatISTDateOnly(order.created_at)}
            </p>
          </div>
          <div className="border-2 border-black px-2.5 py-1 text-right">
            <p className="text-xs font-black uppercase">
              {isOnline ? 'PREPAID' : 'CASH ON DELIVERY'}
            </p>
            <p className="text-[11px] font-bold">
              {isOnline
                ? 'DO NOT COLLECT CASH'
                : `COLLECT ${formatINR(order.total_amount)}`}
            </p>
          </div>
        </div>

        {/* SHIP TO Block */}
        <div className="space-y-1.5 border-b-2 border-black pb-4">
          <p className="text-[11px] font-black uppercase tracking-widest">
            SHIP TO (DELIVERY ADDRESS):
          </p>
          <p className="text-lg font-black uppercase leading-tight">
            {order.customer_name}
          </p>
          <p className="text-sm font-medium leading-snug">
            {order.shipping_address}
          </p>
          <p className="text-sm font-bold">
            {order.city}, {order.state}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5">
            <span className="inline-block border-2 border-black px-3 py-1 font-mono text-base font-black tracking-wider">
              PIN: {order.pincode}
            </span>
            <span className="text-sm font-black font-mono">
              MOB: +91 {cleanPhone}
            </span>
          </div>
        </div>

        {/* Package Contents & Courier Info */}
        <div className="space-y-1.5 border-b-2 border-black pb-3 text-xs">
          <p className="font-black uppercase">
            PACKAGE CONTENTS ({totalUnits} {totalUnits === 1 ? 'ITEM' : 'ITEMS'}):
          </p>
          <ul className="space-y-0.5 font-semibold">
            {items.map((item, idx) => (
              <li key={`${item.product_id}-${idx}`}>
                • {item.name} — Qty: {item.quantity}
              </li>
            ))}
          </ul>
          {(order.courier_name || order.tracking_number) && (
            <p className="pt-1 font-mono font-bold">
              Courier: {order.courier_name || 'Standard'}
              {order.tracking_number ? ` | AWB: ${order.tracking_number}` : ''}
            </p>
          )}
        </div>

        {/* Return Address */}
        <div className="text-[11px] leading-snug">
          <p className="font-black uppercase">IF UNDELIVERED, RETURN TO (FROM):</p>
          <p className="font-bold">
            {SITE_CONFIG.name}, {SITE_CONFIG.address}
          </p>
          <p className="font-bold">Customer Support / Ph: {SITE_CONFIG.phoneDisplay}</p>
        </div>
      </div>
    </div>
  );
}
