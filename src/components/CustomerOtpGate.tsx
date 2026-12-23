'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  CheckCircle2,
  Loader2,
  Phone,
  ShieldCheck,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import { StoreLogo } from '@/components/StoreLogo';

const LOGIN_DONE_KEY = 'cg_customer_login_done_v1';
const CHECKOUT_PROFILE_KEY = 'cg_checkout_profile_v1';

const EXCLUDED_PATH_PREFIXES = [
  '/admin',
  '/checkout',
  '/order/',
  '/order-confirmation/',
  '/about',
  '/contact',
  '/privacy-policy',
  '/terms-and-conditions',
  '/refund-and-return-policy',
  '/refund-policy',
  '/return-policy',
  '/shipping-policy',
  '/cancellation-policy',
  '/faq',
  '/policies/',
];

export function openCustomerOtpLoginModal() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cg-open-otp-login'));
  }
}

export function CustomerOtpGate() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'phone' | 'otp' | 'done'>('phone');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [smsSent, setSmsSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);

  const isExcluded = EXCLUDED_PATH_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );

  useEffect(() => {
    const onOpenManual = () => {
      setStep('phone');
      setError(null);
      setOtp('');
      setOpen(true);
    };
    window.addEventListener('cg-open-otp-login', onOpenManual);
    return () => window.removeEventListener('cg-open-otp-login', onOpenManual);
  }, []);

  useEffect(() => {
    if (isExcluded) return;
    let cancelled = false;

    try {
      const doneState = window.localStorage.getItem(LOGIN_DONE_KEY);
      if (doneState) return;
    } catch {
      return;
    }

    // Check server cookie first in case user already signed in
    fetch('/api/auth/mobile-otp/session', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.customer?.phone) {
          try {
            window.localStorage.setItem(LOGIN_DONE_KEY, 'verified');
          } catch {
            // Ignore
          }
          return;
        }
        setOpen(true);
      })
      .catch(() => {
        if (!cancelled) setOpen(true);
      });

    return () => {
      cancelled = true;
    };
  }, [isExcluded]);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const id = window.setTimeout(() => setResendSeconds((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [resendSeconds]);

  if (!open || isExcluded) return null;

  const cleanPhone = phone.replace(/\D/g, '').slice(-10);

  const persistProfileLocally = (verifiedPhone: string, verifiedName: string) => {
    try {
      window.localStorage.setItem(LOGIN_DONE_KEY, 'verified');
      const existingRaw = window.localStorage.getItem(CHECKOUT_PROFILE_KEY);
      const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, string>) : {};
      window.localStorage.setItem(
        CHECKOUT_PROFILE_KEY,
        JSON.stringify({
          ...existing,
          phone: verifiedPhone,
          name: existing.name || verifiedName || '',
        })
      );
      window.dispatchEvent(new CustomEvent('cg-customer-logged-in'));
    } catch {
      // Ignore storage failures
    }
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    if (!/^[6-9][0-9]{9}$/.test(cleanPhone)) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/mobile-otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone, name: name.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not send OTP.');
        return;
      }
      setSmsSent(Boolean(data.smsSent));
      setPreviewOtp(typeof data.previewOtp === 'string' ? data.previewOtp : null);
      setStep('otp');
      setResendSeconds(30);
    } catch {
      setError('Network error sending OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanOtp = otp.replace(/\D/g, '').slice(0, 6);
    if (cleanOtp.length !== 6) {
      setError('Enter the 6-digit OTP.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/mobile-otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          otp: cleanOtp,
          name: name.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid OTP. Please try again.');
        return;
      }
      persistProfileLocally(cleanPhone, data.customer?.name || name.trim());
      setStep('done');
      window.setTimeout(() => {
        setOpen(false);
      }, 950);
    } catch {
      setError('Network error verifying OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleSkipGuest = () => {
    try {
      window.localStorage.setItem(LOGIN_DONE_KEY, 'skipped');
    } catch {
      // Ignore
    }
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Customer Mobile OTP Sign In"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-rg-rosewood/55 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-sm rounded-3xl border border-rg-border bg-white p-6 shadow-2xl space-y-4 text-rg-rosewood">
        <button
          type="button"
          onClick={handleSkipGuest}
          aria-label="Close login modal"
          className="absolute top-3.5 right-3.5 p-2 rounded-full text-rg-muted-on-white hover:bg-rg-tile transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex flex-col items-center text-center space-y-2 pt-1">
          <div className="rounded-2xl bg-rg-blush border border-rg-border p-2 shadow-xs">
            <StoreLogo size="footer" priority={false} />
          </div>
          <h2 className="font-heading text-xl font-bold text-rg-rosewood">
            Welcome to Chennai Gadgets
          </h2>
          <p className="text-xs text-rg-muted-on-white leading-relaxed">
            {step === 'phone'
              ? 'Sign in with your mobile number & OTP to view your orders and get faster checkout.'
              : step === 'otp'
                ? `Enter the 6-digit OTP sent to +91 ${cleanPhone}`
                : 'Signed in! Entering store...'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
          >
            {error}
          </div>
        )}

        {step === 'done' ? (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <p className="text-sm font-extrabold text-emerald-800">
              Mobile Verified (+91 {cleanPhone})
            </p>
            <p className="text-xs text-emerald-700">
              Enjoy shopping with 25% OFF on Online Prepaid orders!
            </p>
          </div>
        ) : step === 'phone' ? (
          <form onSubmit={handleSendOtp} className="space-y-3">
            <div>
              <label
                htmlFor="cg-otp-name"
                className="block text-[11px] font-bold text-rg-rosewood mb-1"
              >
                Your Name (optional)
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-rg-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="cg-otp-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full min-h-[44px] pl-9 pr-3.5 py-2.5 rounded-xl border border-rg-border bg-rg-blush/40 text-sm text-rg-rosewood focus:outline-none focus:ring-2 focus:ring-rg-accent"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="cg-otp-phone"
                className="block text-[11px] font-bold text-rg-rosewood mb-1"
              >
                Mobile Number *
              </label>
              <div className="flex items-center rounded-xl border border-rg-border bg-rg-blush/40 overflow-hidden focus-within:ring-2 focus-within:ring-rg-accent">
                <span className="px-3 py-2.5 text-sm font-bold text-rg-rosewood bg-rg-tile border-r border-rg-border inline-flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-rg-accent" />
                  <span>+91</span>
                </span>
                <input
                  id="cg-otp-phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={10}
                  value={phone}
                  onChange={(e) =>
                    setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                  }
                  placeholder="10-digit mobile number"
                  className="flex-1 min-h-[44px] px-3 py-2.5 bg-transparent text-sm text-rg-rosewood focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white font-bold text-sm shadow-sm disabled:opacity-60 transition-colors"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Smartphone className="w-4 h-4" />
              )}
              <span>Get OTP</span>
            </button>

            <button
              type="button"
              onClick={handleSkipGuest}
              className="w-full text-center text-xs font-semibold text-rg-muted-on-white hover:text-rg-accent py-1"
            >
              Continue as Guest →
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-3">
            {previewOtp && !smsSent && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-center">
                <p className="text-[11px] font-bold text-emerald-800">
                  Instant Verification OTP
                </p>
                <p className="font-mono text-xl font-extrabold tracking-widest text-emerald-700 mt-0.5">
                  {previewOtp}
                </p>
              </div>
            )}

            <div>
              <label
                htmlFor="cg-otp-code"
                className="block text-[11px] font-bold text-rg-rosewood mb-1"
              >
                Enter 6-digit OTP *
              </label>
              <input
                id="cg-otp-code"
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                autoFocus
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="6-digit OTP"
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-rg-border bg-rg-blush/40 text-center font-mono text-lg font-extrabold tracking-[0.3em] text-rg-rosewood focus:outline-none focus:ring-2 focus:ring-rg-accent"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white font-bold text-sm shadow-sm disabled:opacity-60 transition-colors"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>Verify &amp; Enter Store</span>
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => {
                  setStep('phone');
                  setOtp('');
                  setError(null);
                }}
                className="font-semibold text-rg-muted-on-white hover:text-rg-accent"
              >
                ← Change Number
              </button>

              {resendSeconds > 0 ? (
                <span className="text-rg-muted-on-white font-medium">
                  Resend in {resendSeconds}s
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSendOtp()}
                  disabled={loading}
                  className="font-bold text-rg-accent hover:underline"
                >
                  Resend OTP
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
