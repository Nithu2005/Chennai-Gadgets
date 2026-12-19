'use client';

import Link from 'next/link';
import { ExternalLink, Mail, MapPin, Phone } from 'lucide-react';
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

  return (
    <div className="min-h-screen flex flex-col bg-rg-blush text-rg-rosewood">
      <StoreHeader announcements={settings.announcements} />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        <nav className="text-xs sm:text-sm text-rg-muted flex items-center gap-2">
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
          <p className="text-sm sm:text-base text-rg-muted">
            Have a question about our watches or gadgets, or want to place an order directly? Reach out anytime.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Contact Card */}
          <div className="lg:col-span-5 rounded-2xl border border-rg-border bg-white p-5 sm:p-6 space-y-5 shadow-xs">
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-rg-tile text-rg-accent flex items-center justify-center shrink-0">
                  <Phone className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-rg-muted-on-white">
                    WhatsApp &amp; Phone
                  </p>
                  <a
                    href={`tel:+91${wa.replace(/\D/g, '').slice(-10)}`}
                    className="text-base font-extrabold text-rg-rosewood hover:text-rg-accent tabular-nums whitespace-nowrap"
                  >
                    +91 {formatPhonePairs(wa)}
                  </a>
                  <p className="text-xs text-rg-muted-on-white">Mon–Sat, 10 AM – 8 PM</p>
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

            {/* Action Buttons (44px+ touch targets) */}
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

          {/* Embedded Google Map */}
          <div className="lg:col-span-7 rounded-2xl border border-rg-border bg-white overflow-hidden shadow-xs">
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
            <div className="relative w-full h-72 sm:h-96 bg-rg-blush">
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
      </main>

      <TrustFooter settings={settings} />
    </div>
  );
}
