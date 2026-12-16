'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Loader2, Lock } from 'lucide-react';
import { StoreLogo } from '@/components/StoreLogo';

export function AdminLoginForm({ isConfigured }: { isConfigured: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to sign in.');
        return;
      }

      router.push('/admin');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-rg-blush text-rg-rosewood">
      <div className="w-full max-w-md rounded-2xl border border-rg-border bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col items-center text-center mb-6">
          <StoreLogo size="login" />
          <div className="mt-5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rg-tile text-rg-accent text-xs font-bold">
            <Lock className="w-3.5 h-3.5" />
            <span>Owner Login Only</span>
          </div>
          <h1 className="mt-3 font-heading text-xl font-bold text-rg-rosewood">
            Store Management Sign In
          </h1>
          <p className="mt-1 text-xs text-rg-muted-on-white">
            Authorized store owner access only. Public sign-up is disabled.
          </p>
        </div>

        {!isConfigured && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            Supabase environment variables are not configured yet. Set{' '}
            <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code>,{' '}
            <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and{' '}
            <code className="font-mono">OWNER_EMAIL</code>.
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="owner-email"
              className="block text-xs font-bold text-rg-rosewood mb-1.5"
            >
              Owner Email
            </label>
            <input
              id="owner-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="chennaigadgets4u@gmail.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border text-sm text-rg-rosewood focus:outline-none focus:ring-2 focus:ring-rg-accent"
            />
          </div>

          <div>
            <label
              htmlFor="owner-password"
              className="block text-xs font-bold text-rg-rosewood mb-1.5"
            >
              Password
            </label>
            <input
              id="owner-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border text-sm text-rg-rosewood focus:outline-none focus:ring-2 focus:ring-rg-accent"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !isConfigured}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-rg-primary hover:bg-rg-primary-hover disabled:opacity-60 text-white text-sm font-bold transition-colors"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{loading ? 'Signing in...' : 'Sign In'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
