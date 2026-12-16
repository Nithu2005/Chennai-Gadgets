'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Heart, Loader2, LogOut, Package, User } from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { useStoreCustomer } from '@/context/StoreCustomerContext';
import { formatINR } from '@/lib/format';
import { createClient } from '@/lib/supabase/client';
import type { OrderRecord } from '@/types/store';

export default function CustomerAccountPage() {
  const { wishlistProducts } = useStoreCustomer();
  const [email, setEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    try {
      const supabase = createClient();
      supabase.auth.getUser().then(async ({ data }) => {
        if (!active) return;
        if (data.user) {
          setUserEmail(data.user.email ?? 'Signed-in Customer');
          const { data: orderRows } = await supabase
            .from('orders')
            .select('*')
            .order('created_at', { ascending: false });
          if (active && orderRows) {
            setOrders(orderRows as OrderRecord[]);
          }
        }
        setLoading(false);
      });
    } catch {
      setLoading(false);
    }
    return () => {
      active = false;
    };
  }, []);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSending(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/account`,
        },
      });
      if (error) {
        setMsg(error.message);
      } else {
        setOtpSent(true);
        setMsg('Check your email inbox for your one-tap sign-in link!');
      }
    } catch {
      setMsg('Unable to send sign-in link right now.');
    } finally {
      setSending(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setUserEmail(null);
    setOrders([]);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <StoreHeader />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <nav className="text-xs sm:text-sm text-slate-500 flex items-center gap-2">
          <Link href="/" className="font-semibold text-[#0D5BC6] hover:underline">
            Home
          </Link>
          <span>/</span>
          <span className="text-[#0A2558] font-medium">My Account</span>
        </nav>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-6 rounded-2xl border border-slate-200 bg-[#F9FBFF] p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <User className="w-5 h-5 text-[#0D5BC6]" />
              <h1 className="text-xl font-extrabold text-[#0A2558]">
                Customer Account
              </h1>
            </div>

            {loading ? (
              <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
            ) : userEmail ? (
              <div className="space-y-3">
                <p className="text-sm text-[#0A2558]">
                  Signed in as <span className="font-bold">{userEmail}</span>
                </p>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#0A2558]"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendOtp} className="space-y-3">
                <p className="text-xs text-slate-600">
                  Guest checkout is always available. Optionally sign in with an email link to view your order history and saved addresses.
                </p>
                {msg && (
                  <p className="rounded-xl bg-[#EEF4FF] text-[#0D5BC6] p-3 text-xs font-semibold">
                    {msg}
                  </p>
                )}
                {!otpSent && (
                  <>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
                    />
                    <button
                      type="submit"
                      disabled={sending}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D5BC6] text-white text-xs sm:text-sm font-bold"
                    >
                      {sending && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Send One-Tap Sign-In Link</span>
                    </button>
                  </>
                )}
              </form>
            )}
          </div>

          <div className="md:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Heart className="w-5 h-5 text-red-500" />
                <h2 className="text-lg font-extrabold text-[#0A2558]">
                  Wishlist ({wishlistProducts.length})
                </h2>
              </div>
              <Link
                href="/wishlist"
                className="text-xs font-bold text-[#0D5BC6] hover:underline"
              >
                View All →
              </Link>
            </div>
            <p className="text-xs text-slate-500">
              Your guest wishlist is saved safely on this browser so you never lose your favourite gadgets.
            </p>
            <div className="pt-2">
              <Link
                href="/track-order"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EEF4FF] text-[#0D5BC6] text-xs font-bold"
              >
                <Package className="w-4 h-4" />
                <span>Track an Order by ID &amp; Phone</span>
              </Link>
            </div>
          </div>
        </div>

        {userEmail && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-[#0A2558]">Order History</h2>
            {orders.length === 0 ? (
              <p className="text-xs text-slate-500">
                No linked orders yet. You can also track any guest order via Track Order.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {orders.map((ord) => (
                  <div key={ord.id} className="py-3 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-bold font-mono text-[#0A2558]">
                        {ord.order_number}
                      </p>
                      <p className="text-xs text-slate-500">
                        {ord.shipping_address}, {ord.city} - {ord.pincode}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-extrabold text-[#0D5BC6]">
                        {formatINR(ord.total_amount)}
                      </p>
                      <span className="text-xs font-bold text-emerald-700">
                        {ord.order_status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <TrustFooter />
    </div>
  );
}
