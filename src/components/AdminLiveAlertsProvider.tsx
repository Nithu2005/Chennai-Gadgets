'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, ExternalLink, Volume2, VolumeX, X } from 'lucide-react';
import { formatINR } from '@/lib/format';
import { isOnlinePaymentMethod } from '@/lib/pricing';
import { createClient } from '@/lib/supabase/client';
import type { OrderRecord } from '@/types/store';

interface LiveOrderToast {
  orderId: string;
  orderNumber: string;
  totalAmount: number;
  isPaidOnline: boolean;
}

interface AdminLiveAlertsContextValue {
  liveOrders: OrderRecord[] | null;
  unseenCount: number;
  soundMuted: boolean;
  audioUnlocked: boolean;
  toggleSoundMute: () => void;
  unlockAudio: () => void;
  markOrderSeen: (orderId: string) => void;
  upsertOrderInFeed: (order: OrderRecord) => void;
  seedInitialOrders: (orders: OrderRecord[]) => void;
}

const AdminLiveAlertsContext = createContext<AdminLiveAlertsContextValue | null>(null);
const SOUND_MUTE_KEY = 'cg_admin_sound_muted';

export function isAlertableOrder(order: Pick<OrderRecord, 'payment_method' | 'payment_status'>): boolean {
  if (isOnlinePaymentMethod(order.payment_method)) {
    return order.payment_status === 'paid';
  }
  return order.payment_status !== 'failed';
}

function playSellerNotificationChime(ctxRef: React.MutableRefObject<AudioContext | null>) {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctxRef.current) {
      ctxRef.current = new AudioCtx();
    }
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const notes = [880, 1174.66]; // A5 -> D6 chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.27);
    });
  } catch {
    // Browser autoplay policy blocks until first user gesture
  }
}

export function AdminLiveAlertsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() || '';
  const isLoginRoute = pathname === '/admin/login';

  const [liveOrders, setLiveOrders] = useState<OrderRecord[] | null>(null);
  const [soundMuted, setSoundMuted] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [toast, setToast] = useState<LiveOrderToast | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const alertedIdsRef = useRef<Set<string>>(new Set());
  const soundMutedRef = useRef(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(SOUND_MUTE_KEY) === '1';
      setSoundMuted(stored);
      soundMutedRef.current = stored;
    } catch {
      // Ignore
    }
  }, []);

  const unlockAudio = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx && !audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume();
      }
      setAudioUnlocked(true);
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    if (isLoginRoute || typeof window === 'undefined') return;
    const onFirstTap = () => unlockAudio();
    window.addEventListener('pointerdown', onFirstTap, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', onFirstTap);
  }, [isLoginRoute, unlockAudio]);

  const toggleSoundMute = useCallback(() => {
    unlockAudio();
    setSoundMuted((prev) => {
      const next = !prev;
      soundMutedRef.current = next;
      try {
        window.localStorage.setItem(SOUND_MUTE_KEY, next ? '1' : '0');
      } catch {
        // Ignore
      }
      return next;
    });
  }, [unlockAudio]);

  const seedInitialOrders = useCallback((orders: OrderRecord[]) => {
    setLiveOrders(orders);
    for (const o of orders) {
      if (isAlertableOrder(o)) {
        alertedIdsRef.current.add(o.id);
      }
    }
  }, []);

  const upsertOrderInFeed = useCallback((order: OrderRecord) => {
    setLiveOrders((prev) => {
      if (!prev) return [order];
      const idx = prev.findIndex((o) => o.id === order.id);
      if (idx === -1) return [order, ...prev];
      const cur = prev[idx];
      if (
        cur === order ||
        (cur.order_status === order.order_status &&
          cur.payment_status === order.payment_status &&
          cur.seen_at === order.seen_at &&
          cur.tracking_number === order.tracking_number &&
          cur.courier_name === order.courier_name &&
          cur.owner_notes === order.owner_notes)
      ) {
        return prev;
      }
      const copy = [...prev];
      copy[idx] = order;
      return copy;
    });
  }, []);

  const markOrderSeen = useCallback((orderId: string) => {
    setLiveOrders((prev) => {
      if (!prev) return prev;
      const target = prev.find((o) => o.id === orderId);
      if (!target || target.seen_at) return prev;
      const nowIso = new Date().toISOString();
      return prev.map((o) =>
        o.id === orderId && !o.seen_at ? { ...o, seen_at: nowIso } : o
      );
    });
  }, []);

  // Load orders if provider mounted directly on /admin/orders/[id]
  useEffect(() => {
    if (isLoginRoute) return;
    let active = true;
    fetch('/api/admin/orders', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.orders)) {
          seedInitialOrders(data.orders as OrderRecord[]);
        }
      })
      .catch(() => {
        // Ignore network error
      });
    return () => {
      active = false;
    };
  }, [isLoginRoute, seedInitialOrders]);

  // Subscribe to Supabase Realtime INSERT & UPDATE on orders
  useEffect(() => {
    if (isLoginRoute) return;
    let active = true;
    let channel: ReturnType<ReturnType<typeof createClient>['channel']> | null = null;

    try {
      const supabase = createClient();
      channel = supabase
        .channel('admin-orders-realtime')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'orders' },
          (payload) => {
            if (!active) return;
            const rec = (payload.new || null) as OrderRecord | null;
            if (!rec?.id) return;

            upsertOrderInFeed(rec);

            if (isAlertableOrder(rec) && !alertedIdsRef.current.has(rec.id)) {
              alertedIdsRef.current.add(rec.id);
              const isPaidOnline = isOnlinePaymentMethod(rec.payment_method);
              setToast({
                orderId: rec.id,
                orderNumber: rec.order_number,
                totalAmount: rec.total_amount,
                isPaidOnline,
              });
              if (!soundMutedRef.current) {
                playSellerNotificationChime(audioCtxRef);
              }
            }
          }
        )
        .subscribe();

      return () => {
        active = false;
        if (channel) void supabase.removeChannel(channel);
      };
    } catch {
      return;
    }
  }, [isLoginRoute, upsertOrderInFeed]);

  const unseenCount = useMemo(() => {
    if (!liveOrders) return 0;
    return liveOrders.filter((o) => !o.seen_at && isAlertableOrder(o)).length;
  }, [liveOrders]);

  // Update browser tab title cleanly with unseen order badge
  useEffect(() => {
    if (isLoginRoute || typeof document === 'undefined') return;
    document.title =
      unseenCount > 0
        ? `(${unseenCount}) Orders | Chennai Gadgets Admin`
        : 'Chennai Gadgets Admin';
  }, [unseenCount, isLoginRoute]);

  const value = useMemo(
    () => ({
      liveOrders,
      unseenCount,
      soundMuted,
      audioUnlocked,
      toggleSoundMute,
      unlockAudio,
      markOrderSeen,
      upsertOrderInFeed,
      seedInitialOrders,
    }),
    [
      liveOrders,
      unseenCount,
      soundMuted,
      audioUnlocked,
      toggleSoundMute,
      unlockAudio,
      markOrderSeen,
      upsertOrderInFeed,
      seedInitialOrders,
    ]
  );

  return (
    <AdminLiveAlertsContext.Provider value={value}>
      {children}

      {toast && !isLoginRoute && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-96 z-50 rounded-2xl bg-rg-primary text-white p-4 shadow-2xl border border-white/20 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </span>
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                  New Order Received
                </p>
                <p className="text-sm font-bold">
                  New order {toast.orderNumber} - {formatINR(toast.totalAmount)} (
                  {toast.isPaidOnline ? 'Paid' : 'COD'})
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss new order alert"
              className="p-1 text-white/75 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <Link
              href={`/admin/orders/${encodeURIComponent(toast.orderId)}`}
              onClick={() => {
                markOrderSeen(toast.orderId);
                setToast(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-rg-primary font-bold text-xs shadow-xs"
            >
              <span>Open Order</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>

            <button
              type="button"
              onClick={toggleSoundMute}
              className="inline-flex items-center gap-1 text-[11px] text-white/85 hover:text-white"
            >
              {soundMuted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span>{soundMuted ? 'Unmute' : 'Mute sound'}</span>
            </button>
          </div>
        </div>
      )}
    </AdminLiveAlertsContext.Provider>
  );
}

export function useAdminLiveAlerts() {
  return useContext(AdminLiveAlertsContext);
}
