import Link from 'next/link';
import {
  Headphones,
  Lock,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { InstagramIcon, StoreLogo, WhatsAppIcon } from '@/components/StoreLogo';
import { formatPhonePairs } from '@/lib/format';
import { SITE_CONFIG } from '@/lib/siteConfig';
import type { StoreSettings } from '@/types/store';

interface TrustFooterProps {
  settings?: StoreSettings;
}

export function TrustFooter({ settings }: TrustFooterProps) {
  const wa = settings?.whatsapp_number || SITE_CONFIG.phoneDisplay;
  const addr = settings?.shop_address || SITE_CONFIG.address;
  const email = settings?.support_email || SITE_CONFIG.email;
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`;

  return (
    <footer className="bg-rg-primary text-white mt-auto">
      {/* Why Shop With Us / Trust Strip */}
      <div className="border-b border-rg-footer-link/25 bg-rg-primary">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-5">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 sm:gap-4 text-center">
            <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2">
              <ShieldCheck className="w-5 h-5 text-rg-footer-link shrink-0" />
              <span className="text-xs font-semibold">Trusted Store</span>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2">
              <Truck className="w-5 h-5 text-rg-footer-link shrink-0" />
              <span className="text-xs font-semibold">Fast Delivery</span>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2">
              <RotateCcw className="w-5 h-5 text-rg-footer-link shrink-0" />
              <span className="text-xs font-semibold">Easy Returns</span>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2">
              <Headphones className="w-5 h-5 text-rg-footer-link shrink-0" />
              <span className="text-xs font-semibold">Customer Support</span>
            </div>
            <div className="col-span-2 sm:col-span-1 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2">
              <Lock className="w-5 h-5 text-rg-footer-link shrink-0" />
              <span className="text-xs font-semibold">Secure Payment</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Columns */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs sm:text-sm">
        <div className="space-y-3.5">
          <div className="inline-block rounded-2xl bg-white px-3.5 py-2.5 shadow-sm border border-rg-border">
            <StoreLogo size="footer" priority={false} />
          </div>
          <p className="text-xs text-white/90 leading-relaxed">
            Quality watches, smart watches, audio gear, mobile accessories, and smart home gadgets across India.
          </p>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-white">
              Contact Us
            </p>
            <div className="flex items-start gap-2 text-xs text-rg-footer-link">
              <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-rg-footer-link" />
              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-rg-footer-link hover:text-white underline-offset-2 hover:underline leading-relaxed"
              >
                {addr}
              </a>
            </div>
            <div className="flex items-center gap-2 text-xs text-rg-footer-link">
              <Phone className="w-4 h-4 shrink-0 text-rg-footer-link" />
              <a
                href={`tel:+91${wa.replace(/\D/g, '').slice(-10)}`}
                className="text-rg-footer-link hover:text-white underline-offset-2 hover:underline font-semibold tabular-nums whitespace-nowrap"
              >
                {formatPhonePairs(wa)}
              </a>
            </div>
            <div className="flex items-center gap-2 text-xs text-rg-footer-link">
              <Mail className="w-4 h-4 shrink-0 text-rg-footer-link" />
              <a
                href={`mailto:${email}`}
                className="text-rg-footer-link hover:text-white underline-offset-2 hover:underline break-all"
              >
                {email}
              </a>
            </div>
            <p className="flex items-center gap-2 text-xs text-white/95 font-semibold pt-0.5">
              <Truck className="w-4 h-4 shrink-0 text-rg-footer-link" />
              <span>
                Free shipping on orders ₹{settings?.free_shipping_limit ?? 599} and above
              </span>
            </p>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-white mb-3">
            Shop Categories
          </h3>
          <ul className="space-y-2 text-xs text-rg-footer-link">
            <li><Link href="/men-watches" className="hover:text-white">Men&apos;s Watches</Link></li>
            <li><Link href="/women-watches" className="hover:text-white">Women&apos;s Watches</Link></li>
            <li><Link href="/watches" className="hover:text-white">All Watches</Link></li>
            <li><Link href="/smart-watches" className="hover:text-white">Smart Watches</Link></li>
            <li><Link href="/earbuds-headphones" className="hover:text-white">Earbuds &amp; Headphones</Link></li>
            <li><Link href="/accessories" className="hover:text-white">Accessories</Link></li>
            <li><Link href="/home-gadgets" className="hover:text-white">Home Gadgets</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-white mb-3">
            Company and Policies
          </h3>
          <ul className="space-y-2 text-xs text-rg-footer-link">
            <li><Link href="/about" className="hover:text-white">About Us</Link></li>
            <li><Link href="/contact" className="hover:text-white">Contact Us</Link></li>
            <li><Link href="/my-orders" className="hover:text-white">My Orders</Link></li>
            <li><Link href="/track-order" className="hover:text-white">Track Order</Link></li>
            <li><Link href="/shipping-policy" className="hover:text-white">Shipping Policy</Link></li>
            <li><Link href="/refund-and-return-policy" className="hover:text-white">Refund &amp; Return Policy</Link></li>
            <li><Link href="/cancellation-policy" className="hover:text-white">Cancellation Policy</Link></li>
            <li><Link href="/privacy-policy" className="hover:text-white">Privacy Policy</Link></li>
            <li><Link href="/terms-and-conditions" className="hover:text-white">Terms &amp; Conditions</Link></li>
            <li><Link href="/faq" className="hover:text-white">FAQ</Link></li>
          </ul>
        </div>

        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-white mb-3">
              Connect With Us
            </h3>
            <div className="flex flex-wrap gap-2.5 text-xs font-bold">
              <a
                href={SITE_CONFIG.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Chennai Gadgets on Instagram"
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors"
              >
                <InstagramIcon className="w-4 h-4 text-rg-footer-link shrink-0" />
                <span>{SITE_CONFIG.instagramHandle}</span>
              </a>
              <a
                href={`https://api.whatsapp.com/send?phone=${SITE_CONFIG.phoneE164}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Chat with Chennai Gadgets on WhatsApp"
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rg-wa hover:bg-rg-wa-hover text-white transition-colors"
              >
                <WhatsAppIcon className="w-4 h-4 text-white shrink-0" />
                <span className="tabular-nums whitespace-nowrap">WhatsApp {formatPhonePairs(wa)}</span>
              </a>
            </div>
          </div>

          <div>
            <p className="text-xs font-bold text-white mb-1.5">Accepted Payments</p>
            <p className="text-xs text-rg-footer-link leading-relaxed">
              We accept UPI, Visa, Mastercard, RuPay, Netbanking, Wallets and Cash on Delivery.
            </p>
            <p className="text-[11px] font-semibold text-white/90 mt-1.5">
              Secure payments powered by Razorpay
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-rg-footer-link/25 py-3.5 px-4 text-center text-[11px] text-rg-footer-link">
        © {new Date().getFullYear()} {SITE_CONFIG.name}. All rights reserved.
      </div>
    </footer>
  );
}
