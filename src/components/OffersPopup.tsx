'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { CheckCircle2, Gift, Loader2, X } from 'lucide-react';

const POPUP_DISMISSED_KEY = 'cg_offers_popup_dismissed_v1';

export function OffersPopup() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (pathname.startsWith('/admin') || pathname === '/checkout') return;
    try {
      if (window.sessionStorage.getItem(POPUP_DISMISSED_KEY)) return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => setOpen(true), 12000);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  if (!open || pathname.startsWith('/admin')) return null;

  const dismiss = () => {
    setOpen(false);
    try {
      window.sessionStorage.setItem(POPUP_DISMISSED_KEY, '1');
    } catch {
      // Ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/customers/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, consent, source: 'popup' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not subscribe.');
        return;
      }
      setDone(true);
      window.setTimeout(dismiss, 2200);
    } catch {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Special Offers Sign Up"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A2558]/45 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close offers popup"
          className="absolute top-3 right-3 p-1.5 rounded-full text-slate-400 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#EEF4FF] text-[#0D5BC6] flex items-center justify-center shrink-0">
            <Gift className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-extrabold text-[#0A2558]">
              Unlock Deal Alerts!
            </h3>
            <p className="text-xs text-slate-500">
              Get flash gadget offers & 25% prepaid sale alerts on WhatsApp.
            </p>
          </div>
        </div>

        {done ? (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 text-emerald-700 p-4 text-sm font-bold">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>Subscribed! Watch your WhatsApp for exclusive offers.</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {error && (
              <p className="rounded-xl bg-red-50 text-red-700 px-3 py-2 text-xs font-medium">
                {error}
              </p>
            )}
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your Name"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
            />
            <input
              type="tel"
              required
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="10-digit WhatsApp Number"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
            />
            <label className="flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Yes, send me offers and updates from Chennai Gadgets on WhatsApp. (Opt out anytime.)
              </span>
            </label>
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#0D5BC6] hover:bg-[#0A4AA3] text-white text-sm font-bold"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Join Offers List</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
