'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Ban,
  CalendarPlus,
  Download,
  Edit3,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { formatINR } from '@/lib/format';
import type { Coupon, MessageLogRecord } from '@/types/store';

function formatShortIST(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AdminCouponsManager({
  initialCoupons,
  onBanner,
}: {
  initialCoupons: Coupon[];
  onBanner: (msg: { type: 'ok' | 'err'; text: string }) => void;
}) {
  const [coupons, setCoupons] = useState<Coupon[]>(initialCoupons);
  const [messageLogs, setMessageLogs] = useState<MessageLogRecord[]>([]);
  const [orderNumberMap, setOrderNumberMap] = useState<Record<string, string>>({});
  const [loadingList, setLoadingList] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Create / Edit manual coupon form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [cpCode, setCpCode] = useState('');
  const [cpType, setCpType] = useState<'flat' | 'percent'>('flat');
  const [cpVal, setCpVal] = useState('50');
  const [cpCap, setCpCap] = useState('150');
  const [cpMin, setCpMin] = useState('500');
  const [cpExpiryDate, setCpExpiryDate] = useState('');
  const [cpPhone, setCpPhone] = useState('');
  const [cpUsageLimit, setCpUsageLimit] = useState('1');
  const [savingForm, setSavingForm] = useState(false);

  const fetchAllCouponsData = async () => {
    setLoadingList(true);
    try {
      const res = await fetch('/api/admin/coupons', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) {
        setCoupons(data.coupons ?? []);
        setMessageLogs(data.messageLogs ?? []);
        setOrderNumberMap(data.orderNumberMap ?? {});
      }
    } catch {
      // Ignore transient network error
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    void fetchAllCouponsData();
  }, []);

  const logsByCouponId = useMemo(() => {
    const map = new Map<
      string,
      { whatsapp?: MessageLogRecord; sms?: MessageLogRecord }
    >();
    for (const log of messageLogs) {
      if (!log.coupon_id) continue;
      const cur = map.get(log.coupon_id) ?? {};
      if (log.channel === 'whatsapp' && !cur.whatsapp) cur.whatsapp = log;
      if (log.channel === 'sms' && !cur.sms) cur.sms = log;
      map.set(log.coupon_id, cur);
    }
    return map;
  }, [messageLogs]);

  const computeEffectiveStatus = (c: Coupon): string => {
    if (c.status === 'voided' || !c.is_active) {
      return c.status === 'scheduled' ? 'scheduled' : c.status === 'used' ? 'used' : 'voided';
    }
    if (c.status === 'used') return 'used';
    if (c.status === 'reserved') return 'reserved';
    if (c.status === 'scheduled') return 'scheduled';
    if (c.expires_at && new Date(c.expires_at).getTime() < Date.now()) {
      return 'expired';
    }
    return 'active';
  };

  const filteredCoupons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return coupons.filter((c) => {
      const st = computeEffectiveStatus(c);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (q) {
        const hit =
          c.code.toLowerCase().includes(q) ||
          (c.customer_phone || '').includes(q) ||
          (c.customer_name || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [coupons, search, statusFilter]);

  const resetForm = () => {
    setEditingId(null);
    setCpCode('');
    setCpType('flat');
    setCpVal('50');
    setCpCap('150');
    setCpMin('500');
    setCpExpiryDate('');
    setCpPhone('');
    setCpUsageLimit('1');
  };

  const handleSaveManualCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingForm(true);
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save',
          id: editingId,
          code: cpCode,
          discount_type: cpType,
          discount_value: Number(cpVal),
          max_discount: cpCap ? Number(cpCap) : null,
          min_order: Number(cpMin || 0),
          expires_at: cpExpiryDate ? `${cpExpiryDate}T23:59:59+05:30` : null,
          customer_phone: cpPhone || null,
          usage_limit: cpUsageLimit ? Number(cpUsageLimit) : null,
          is_active: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onBanner({ type: 'err', text: data.error || 'Could not save coupon.' });
        return;
      }
      const saved = data.coupon as Coupon;
      setCoupons((prev) => [saved, ...prev.filter((c) => c.id !== saved.id)]);
      onBanner({ type: 'ok', text: `Coupon ${saved.code} saved.` });
      resetForm();
    } catch {
      onBanner({ type: 'err', text: 'Network error saving coupon.' });
    } finally {
      setSavingForm(false);
    }
  };

  const runCouponAction = async (
    couponId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setBusyId(couponId);
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: couponId, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        onBanner({ type: 'err', text: data.error || 'Action failed.' });
        return;
      }
      if (data.coupon) {
        setCoupons((prev) =>
          prev.map((c) => (c.id === couponId ? (data.coupon as Coupon) : c))
        );
      }
      onBanner({ type: 'ok', text: successMsg });
    } catch {
      onBanner({ type: 'err', text: 'Network error.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleResend = async (c: Coupon) => {
    setBusyId(c.id);
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resend', couponId: c.id }),
      });
      const data = await res.json();
      if (Array.isArray(data.messageLogs)) {
        setMessageLogs((prev) => [
          ...(data.messageLogs as MessageLogRecord[]),
          ...prev.filter((m) => m.coupon_id !== c.id),
        ]);
      }
      onBanner({
        type: data.ok ? 'ok' : 'err',
        text: data.ok
          ? `Coupon ${c.code} resent.`
          : data.reason === 'channel not configured'
            ? 'WhatsApp / SMS channels not configured in env yet.'
            : `Resend status: ${data.reason || 'failed'}`,
      });
    } catch {
      onBanner({ type: 'err', text: 'Network error resending.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUnused = async (c: Coupon) => {
    setBusyId(c.id);
    try {
      const res = await fetch(`/api/admin/coupons?id=${encodeURIComponent(c.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        onBanner({ type: 'err', text: data.error || 'Could not delete coupon.' });
        return;
      }
      setCoupons((prev) => prev.filter((x) => x.id !== c.id));
      onBanner({ type: 'ok', text: `Coupon ${c.code} deleted.` });
    } catch {
      onBanner({ type: 'err', text: 'Network error deleting coupon.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Code',
      'Customer Name',
      'Mobile',
      'Type',
      'Value',
      'Max Cap',
      'Min Order',
      'Status',
      'Earned Order',
      'Used Order',
      'Issued Date',
      'Expiry Date',
      'WhatsApp Status',
      'SMS Status',
    ];
    const rows = filteredCoupons.map((c) => {
      const logs = logsByCouponId.get(c.id);
      return [
        c.code,
        c.customer_name || '',
        c.customer_phone || '',
        c.discount_type,
        c.discount_value,
        c.max_discount ?? '',
        c.min_order,
        computeEffectiveStatus(c),
        c.source_order_id ? orderNumberMap[c.source_order_id] || c.source_order_id : '',
        c.used_order_id ? orderNumberMap[c.used_order_id] || c.used_order_id : '',
        c.created_at?.slice(0, 10) || '',
        c.expires_at?.slice(0, 10) || '',
        logs?.whatsapp?.status || '',
        logs?.sms?.status || '',
      ];
    });
    const csv = [headers, ...rows]
      .map((r) => r.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chennai-gadgets-coupons-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-rg-rosewood">
            Coupons ({filteredCoupons.length} / {coupons.length})
          </h1>
          <p className="text-xs text-rg-muted-on-white">
            Manage post-purchase customer reward coupons &amp; manual promo codes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code or mobile..."
            className="px-3 py-2 rounded-xl border border-rg-border bg-white text-xs text-rg-rosewood"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-rg-border bg-white text-xs font-semibold text-rg-rosewood"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="used">Used</option>
            <option value="reserved">Reserved</option>
            <option value="scheduled">Scheduled</option>
            <option value="expired">Expired</option>
            <option value="voided">Voided</option>
          </select>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rg-border bg-white hover:bg-rg-tile text-xs font-bold text-rg-rosewood"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Create / Edit Manual Coupon */}
      <form
        onSubmit={handleSaveManualCoupon}
        className="rounded-2xl bg-white border border-rg-border p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <p className="text-xs font-extrabold text-rg-rosewood">
            {editingId ? `Edit Coupon (${cpCode})` : 'Create Manual Coupon'}
          </p>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-bold text-rg-accent hover:underline"
            >
              Cancel edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
          <input
            type="text"
            required
            value={cpCode}
            onChange={(e) => setCpCode(e.target.value.toUpperCase())}
            placeholder="CODE (e.g. SAVE50)"
            className="px-3 py-2 rounded-xl border border-rg-border uppercase font-mono"
          />
          <select
            value={cpType}
            onChange={(e) => setCpType(e.target.value as 'flat' | 'percent')}
            className="px-3 py-2 rounded-xl border border-rg-border"
          >
            <option value="flat">Flat ₹</option>
            <option value="percent">% Off</option>
          </select>
          <input
            type="number"
            min={1}
            required
            value={cpVal}
            onChange={(e) => setCpVal(e.target.value)}
            placeholder="Value"
            className="px-3 py-2 rounded-xl border border-rg-border"
          />
          <input
            type="number"
            min={1}
            value={cpCap}
            onChange={(e) => setCpCap(e.target.value)}
            placeholder="Cap ₹ (optional)"
            className="px-3 py-2 rounded-xl border border-rg-border"
          />
          <input
            type="number"
            min={0}
            value={cpMin}
            onChange={(e) => setCpMin(e.target.value)}
            placeholder="Min Order ₹"
            className="px-3 py-2 rounded-xl border border-rg-border"
          />
          <input
            type="date"
            value={cpExpiryDate}
            onChange={(e) => setCpExpiryDate(e.target.value)}
            aria-label="Expiry Date"
            className="px-3 py-2 rounded-xl border border-rg-border"
          />
          <input
            type="tel"
            maxLength={10}
            value={cpPhone}
            onChange={(e) => setCpPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
            placeholder="Phone lock (opt)"
            className="px-3 py-2 rounded-xl border border-rg-border"
          />
          <input
            type="number"
            min={1}
            value={cpUsageLimit}
            onChange={(e) => setCpUsageLimit(e.target.value)}
            placeholder="Max uses (blank ∞)"
            className="px-3 py-2 rounded-xl border border-rg-border"
          />
        </div>

        <button
          type="submit"
          disabled={savingForm}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
        >
          {savingForm ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{editingId ? 'Save Changes' : 'Add Coupon'}</span>
        </button>
      </form>

      {/* Coupons List */}
      <div className="rounded-2xl bg-white border border-rg-border divide-y divide-rg-border/70">
        {loadingList && coupons.length === 0 ? (
          <div className="p-6 text-center text-xs text-rg-muted-on-white">
            Loading coupons...
          </div>
        ) : filteredCoupons.length === 0 ? (
          <div className="p-8 text-center text-xs text-rg-muted-on-white">
            No coupons match your filter.
          </div>
        ) : (
          filteredCoupons.map((c) => {
            const effStatus = computeEffectiveStatus(c);
            const logs = logsByCouponId.get(c.id);
            const isBusy = busyId === c.id;
            const earnedOrderNum = c.source_order_id
              ? orderNumberMap[c.source_order_id]
              : null;
            const usedOrderNum = c.used_order_id ? orderNumberMap[c.used_order_id] : null;

            return (
              <div
                key={c.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-extrabold text-sm text-rg-rosewood">
                      {c.code}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        effStatus === 'active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : effStatus === 'used'
                            ? 'bg-blue-100 text-blue-800'
                            : effStatus === 'voided'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {effStatus}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-rg-tile text-rg-accent font-bold text-[10px]">
                      {c.created_by === 'auto' ? 'Auto Post-Purchase' : 'Manual'}
                    </span>
                    <span className="font-bold text-rg-rosewood">
                      {c.discount_type === 'percent'
                        ? `${c.discount_value}% off`
                        : `${formatINR(c.discount_value)} off`}
                      {c.max_discount ? ` (cap ${formatINR(c.max_discount)})` : ''} · Min{' '}
                      {formatINR(c.min_order)}
                    </span>
                  </div>

                  <p className="text-rg-muted-on-white">
                    {c.customer_name || c.customer_phone ? (
                      <>
                        Customer: <strong>{c.customer_name || 'Guest'}</strong>{' '}
                        {c.customer_phone ? `(${c.customer_phone})` : ''} ·{' '}
                      </>
                    ) : (
                      <>Open to any phone · </>
                    )}
                    Issued: {formatShortIST(c.created_at)} · Expires:{' '}
                    {formatShortIST(c.expires_at)}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-rg-muted-on-white">
                    {c.source_order_id && (
                      <span>
                        Earned on:{' '}
                        <Link
                          href={`/admin/orders/${encodeURIComponent(c.source_order_id)}`}
                          className="font-mono font-bold text-rg-accent hover:underline"
                        >
                          {earnedOrderNum || c.source_order_id.slice(0, 8)}
                        </Link>
                      </span>
                    )}
                    {c.used_order_id && (
                      <span>
                        Used on:{' '}
                        <Link
                          href={`/admin/orders/${encodeURIComponent(c.used_order_id)}`}
                          className="font-mono font-bold text-emerald-700 hover:underline"
                        >
                          {usedOrderNum || c.used_order_id.slice(0, 8)}
                        </Link>
                      </span>
                    )}
                    {(logs?.whatsapp || logs?.sms) && (
                      <span className="inline-flex items-center gap-1.5">
                        <MessageSquare className="w-3 h-3 text-rg-accent" />
                        {logs.whatsapp && (
                          <span
                            className={`px-1.5 py-0.5 rounded font-bold ${
                              logs.whatsapp.status === 'failed'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            WA: {logs.whatsapp.status}
                          </span>
                        )}
                        {logs.sms && (
                          <span
                            className={`px-1.5 py-0.5 rounded font-bold ${
                              logs.sms.status === 'failed'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            SMS: {logs.sms.status}
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {c.customer_phone && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleResend(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rg-primary hover:bg-rg-primary-hover text-white font-bold"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Resend coupon</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setEditingId(c.id);
                      setCpCode(c.code);
                      setCpType(c.discount_type);
                      setCpVal(String(c.discount_value));
                      setCpCap(c.max_discount ? String(c.max_discount) : '');
                      setCpMin(String(c.min_order ?? 0));
                      setCpExpiryDate(c.expires_at ? c.expires_at.slice(0, 10) : '');
                      setCpPhone(c.customer_phone || '');
                      setCpUsageLimit(c.usage_limit ? String(c.usage_limit) : '');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rg-border bg-white hover:bg-rg-tile font-bold text-rg-rosewood"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void runCouponAction(
                        c.id,
                        { action: 'extend', days: 30 },
                        `Extended ${c.code} expiry by 30 days.`
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rg-border bg-white hover:bg-rg-tile font-bold text-rg-rosewood"
                  >
                    <CalendarPlus className="w-3 h-3" />
                    <span>+30d</span>
                  </button>

                  {effStatus !== 'used' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runCouponAction(
                          c.id,
                          { action: 'toggle', is_active: effStatus !== 'active' },
                          effStatus === 'active'
                            ? `Disabled ${c.code}.`
                            : `Enabled ${c.code}.`
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-rg-border bg-white hover:bg-rg-tile font-bold text-rg-rosewood"
                    >
                      {effStatus === 'active' ? 'Disable' : 'Enable'}
                    </button>
                  )}

                  {effStatus !== 'voided' && effStatus !== 'used' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runCouponAction(
                          c.id,
                          { action: 'void' },
                          `Voided ${c.code}.`
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 font-bold"
                    >
                      <Ban className="w-3 h-3" />
                      <span>Void</span>
                    </button>
                  )}

                  {effStatus !== 'used' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteUnused(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 font-bold"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
