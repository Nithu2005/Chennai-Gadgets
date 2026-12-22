'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Send,
  UserCheck,
} from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { InstagramIcon, WhatsAppIcon } from '@/components/StoreLogo';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { formatPhonePairs } from '@/lib/format';
import { SITE_CONFIG } from '@/lib/siteConfig';
import { GENERAL_WHATSAPP_MESSAGE } from '@/lib/whatsapp';
import type { StoreSettings } from '@/types/store';

export function ContactPageClient({ settings }: { settings: StoreSettings }) {
  const { href: whatsAppHref, isMobile } = useWhatsAppLink(GENERAL_WHATSAPP_MESSAGE);
  const wa = settings.whatsapp_number || SITE_CONFIG.phoneDisplay;
  const addr = settings.shop_address || SITE_CONFIG.address;
  const email = settings.support_email || SITE_CONFIG.email;
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`;
  const mapEmbedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(addr)}&t=&z=16&ie=UTF8&iwloc=&output=embed`;

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [submitting, setSubmitting] = useState(false);
  const [formFeedback, setFormFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormFeedback(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, message, website }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFormFeedback({
          type: 'err',
          text: json.error || 'Could not send your message. Please try again.',
        });
      } else {
        setFormFeedback({
          type: 'ok',
          text: 'Thank you! Your message has been received. Our team will get back to you shortly.',
        });
        setName('');
        setPhone('');
        setMessage('');
      }
    } catch {
      setFormFeedback({
        type: 'err',
        text: 'Network error. Please message us on WhatsApp or call us directly.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-rg-blush text-rg-rosewood">
      <StoreHeader announcements={settings.announcements} />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        <nav
          aria-label="Breadcrumb"
          className="text-xs sm:text-sm text-rg-muted-on-white flex items-center gap-2"
        >
          <Link href="/" className="font-semibold text-rg-accent hover:underline">
            Home
          </Link>
          <span>/</span>
          <span className="text-rg-rosewood font-medium">Contact Us</span>
        </nav>

        <div className="space-y-2">
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-rg-rosewood">
            Contact {SITE_CONFIG.name}
          </h1>
          <p className="text-xs font-semibold text-rg-muted-on-white">
            Last updated: {SITE_CONFIG.policySettings.lastUpdatedDate}
          </p>
          <p className="text-sm sm:text-base text-rg-muted-on-white">
            Questions about an order, product specifications, shipping, or returns? Reach out to our Chennai support team anytime during business hours.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Contact Details + Quick Buttons */}
          <div className="lg:col-span-5 rounded-2xl border border-rg-border bg-white p-5 sm:p-6 space-y-5 shadow-xs">
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-rg-tile text-rg-accent flex items-center justify-center shrink-0">
                  <Phone className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-rg-muted-on-white">
                    Phone &amp; WhatsApp
                  </p>
                  <a
                    href={`tel:+91${wa.replace(/\D/g, '').slice(-10)}`}
                    className="text-base font-extrabold text-rg-rosewood hover:text-rg-accent tabular-nums whitespace-nowrap"
                  >
                    +91 {formatPhonePairs(wa)}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-rg-tile text-rg-accent flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-rg-muted-on-white">
                    Business Hours
                  </p>
                  <p className="text-sm font-bold text-rg-rosewood">
                    {SITE_CONFIG.businessHours}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-rg-tile text-rg-accent flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-rg-muted-on-white">
                    Proprietor / Store Contact
                  </p>
                  <p className="text-sm font-bold text-rg-rosewood">
                    {SITE_CONFIG.ownerName}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-rg-tile text-rg-accent flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-rg-muted-on-white">
                    Email
                  </p>
                  <a
                    href={`mailto:${email}`}
                    className="text-sm sm:text-base font-extrabold text-rg-rosewood hover:text-rg-accent break-all"
                  >
                    {email}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-pink-50 text-[#E1306C] flex items-center justify-center shrink-0">
                  <InstagramIcon className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-rg-muted-on-white">
                    Instagram
                  </p>
                  <a
                    href={SITE_CONFIG.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Chennai Gadgets on Instagram"
                    className="text-sm sm:text-base font-extrabold text-rg-rosewood hover:text-rg-accent"
                  >
                    {SITE_CONFIG.instagramHandle}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-rg-tile text-rg-accent flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-rg-muted-on-white">
                    Store Address
                  </p>
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-semibold text-rg-rosewood hover:text-rg-accent leading-relaxed"
                  >
                    {addr}
                  </a>
                </div>
              </div>
            </div>

            <div className="pt-2 space-y-2.5">
              <a
                href={whatsAppHref}
                target={isMobile ? undefined : '_blank'}
                rel={isMobile ? undefined : 'noopener noreferrer'}
                className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-rg-wa hover:bg-rg-wa-hover text-white text-sm font-bold shadow-xs transition-colors"
              >
                <WhatsAppIcon className="w-5 h-5" />
                <span>Chat on WhatsApp</span>
              </a>

              <a
                href={`mailto:${email}`}
                className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-bold shadow-xs transition-colors"
              >
                <Mail className="w-4 h-4" />
                <span>Email us</span>
              </a>

              <a
                href={SITE_CONFIG.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Chennai Gadgets on Instagram"
                className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-rg-border bg-rg-blush hover:bg-rg-tile text-rg-rosewood text-sm font-bold transition-colors"
              >
                <InstagramIcon className="w-4 h-4 text-[#E1306C]" />
                <span>Follow on Instagram ({SITE_CONFIG.instagramHandle})</span>
              </a>
            </div>
          </div>

          {/* Right: Message Form + Embedded Google Map */}
          <div className="lg:col-span-7 space-y-6">
            <section className="rounded-2xl border border-rg-border bg-white p-5 sm:p-6 shadow-xs space-y-4">
              <div>
                <h2 className="font-heading text-lg font-bold text-rg-rosewood">
                  Send Us a Message
                </h2>
                <p className="text-xs text-rg-muted-on-white mt-0.5">
                  Leave your mobile number and question — we respond during {SITE_CONFIG.businessHours}.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {/* Honeypot anti-spam field */}
                <div className="hidden" aria-hidden="true">
                  <label>
                    Website
                    <input
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="contact-name"
                      className="block text-xs font-bold text-rg-rosewood mb-1"
                    >
                      Your Name *
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood focus:outline-none focus:ring-2 focus:ring-rg-accent"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-phone"
                      className="block text-xs font-bold text-rg-rosewood mb-1"
                    >
                      10-Digit Mobile Number *
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      inputMode="numeric"
                      required
                      maxLength={10}
                      value={phone}
                      onChange={(e) =>
                        setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="e.g. 9876543210"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood focus:outline-none focus:ring-2 focus:ring-rg-accent"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="contact-message"
                    className="block text-xs font-bold text-rg-rosewood mb-1"
                  >
                    Message *
                  </label>
                  <textarea
                    id="contact-message"
                    required
                    rows={4}
                    minLength={8}
                    maxLength={1500}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Order number (if any) and how we can help..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood focus:outline-none focus:ring-2 focus:ring-rg-accent"
                  />
                </div>

                {formFeedback && (
                  <div
                    role="status"
                    className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-semibold flex items-start gap-2 ${
                      formFeedback.type === 'ok'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                  >
                    {formFeedback.type === 'ok' && (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    )}
                    <span>{formFeedback.text}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover disabled:opacity-60 text-white text-sm font-bold shadow-xs transition-colors"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>{submitting ? 'Sending...' : 'Send Message'}</span>
                </button>
              </form>
            </section>

            <div className="rounded-2xl border border-rg-border bg-white overflow-hidden shadow-xs">
              <div className="px-5 py-3.5 border-b border-rg-border flex items-center justify-between gap-3">
                <p className="font-heading text-sm font-bold text-rg-rosewood">
                  Find Us on Google Maps
                </p>
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold text-rg-accent hover:underline"
                >
                  <span>Open in Maps</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
              <div className="relative w-full h-64 sm:h-72 bg-rg-blush">
                <iframe
                  title="Chennai Gadgets Location Map"
                  src={mapEmbedUrl}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="w-full h-full border-0"
                />
              </div>
            </div>
          </div>
        </div>
      </main>

      <TrustFooter settings={settings} />
    </div>
  );
}
