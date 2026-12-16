'use client';

import React, { useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { WhatsAppIcon } from '@/components/StoreLogo';

export function NewsletterSignup({ source = 'newsletter' }: { source?: string }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      const res = await fetch('/api/customers/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, consent, source }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not subscribe.');
        return;
      }
      setSuccess(data.message);
      setName('');
      setPhone('');
      setConsent(false);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-label="Offers and Updates Sign-up"
      className="rounded-2xl bg-rg-primary text-white p-6 sm:p-8 shadow-sm"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-5 space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
            <WhatsAppIcon className="w-4 h-4 text-rg-footer-link" />
            <span>VIP Gadget Drops &amp; Coupons</span>
          </div>
          <h2 className="font-heading text-xl sm:text-2xl font-bold">
            Get Exclusive Offers on WhatsApp
          </h2>
          <p className="text-xs sm:text-sm text-rg-footer-link">
            Be the first to know about flash gadget deals, new arrivals, and special coupon codes. Opt out anytime.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-3">
          {error && (
            <p className="rounded-xl bg-rg-badge/25 border border-white/40 px-3 py-2 text-xs text-white">
              {error}
            </p>
          )}
          {success && (
            <p className="flex items-center gap-2 rounded-xl bg-rg-wa/30 border border-white/40 px-3 py-2 text-xs font-semibold text-white">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your Name"
              className="px-3.5 py-2.5 rounded-xl bg-white text-sm text-rg-rosewood placeholder:text-rg-muted focus:outline-none"
            />
            <input
              type="tel"
              required
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="10-digit WhatsApp No."
              className="px-3.5 py-2.5 rounded-xl bg-white text-sm text-rg-rosewood placeholder:text-rg-muted focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rg-wa hover:bg-rg-wa-hover text-white text-sm font-bold transition-colors disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Get Offers</span>
            </button>
          </div>

          <label className="flex items-start gap-2 text-[11px] text-rg-footer-link cursor-pointer">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 rounded border-white/40"
            />
            <span>
              Yes, send me exclusive deals and new gadget updates on WhatsApp (DPDP compliant — opt out anytime).
            </span>
          </label>
        </form>
      </div>
    </section>
  );
}
