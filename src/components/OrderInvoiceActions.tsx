'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, Package, PackageCheck, Printer, Search, Star } from 'lucide-react';
import { WhatsAppIcon } from '@/components/StoreLogo';
import {
  buildCustomerWhatsAppInvoiceHref,
  buildStandaloneInvoiceHtml,
  type OrderInvoiceInput,
} from '@/lib/orders/invoice-and-label';

interface OrderInvoiceActionsProps {
  orderNumber: string;
  order: OrderInvoiceInput | null;
}

export function OrderInvoiceActions({
  orderNumber,
  order,
}: OrderInvoiceActionsProps) {
  const [isMobile, setIsMobile] = useState(false);
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
      setIsMobile(/Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent));
    }
  }, []);

  const waHref = order
    ? buildCustomerWhatsAppInvoiceHref(order, {
        isMobile,
        siteUrl: origin || undefined,
      })
    : '';

  const handleDownloadInvoice = () => {
    if (!order) return;
    const html = buildStandaloneInvoiceHtml(order);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Chennai-Gadgets-Invoice-${order.order_number}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-2.5 pt-2 print:hidden">
      {order && (
        <button
          type="button"
          onClick={handleDownloadInvoice}
          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rg-rosewood hover:bg-rg-primary-hover text-white text-sm font-bold shadow-xs"
        >
          <Download className="w-4 h-4" />
          <span>Download Invoice Bill</span>
        </button>
      )}
      {order && (
        <button
          type="button"
          onClick={() => window.print()}
          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rg-border bg-white hover:bg-rg-tile text-rg-rosewood text-sm font-bold"
        >
          <Printer className="w-4 h-4" />
          <span>Print / PDF</span>
        </button>
      )}
      {order && (
        <a
          href={waHref}
          target={isMobile ? undefined : '_blank'}
          rel={isMobile ? undefined : 'noopener noreferrer'}
          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rg-wa hover:bg-rg-wa-hover text-white text-sm font-bold"
        >
          <WhatsAppIcon className="w-4 h-4" />
          <span>Invoice on WhatsApp</span>
        </a>
      )}
      <Link
        href="/my-orders"
        className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-bold"
      >
        <Package className="w-4 h-4" />
        <span>My Orders &amp; Reviews</span>
      </Link>
      <Link
        href={`/track-order?order=${encodeURIComponent(orderNumber)}`}
        className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rg-border bg-rg-tile hover:bg-rg-border text-rg-rosewood text-sm font-bold"
      >
        <Search className="w-4 h-4" />
        <span>Track Order</span>
      </Link>
      <Link
        href="/shop"
        className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rg-border bg-white hover:bg-rg-tile text-rg-rosewood text-sm font-bold"
      >
        <PackageCheck className="w-4 h-4" />
        <span>Continue Shopping</span>
      </Link>
      {order?.order_status === 'delivered' && (
        <Link
          href="/my-orders"
          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 text-sm font-bold"
        >
          <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
          <span>Rate Ordered Products</span>
        </Link>
      )}
    </div>
  );
}
