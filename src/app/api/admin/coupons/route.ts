import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import {
  dispatchCouponMessagesForOrder,
  formatShortDateIST,
  getEffectiveCouponSettings,
  processDueMessageRetries,
} from '@/lib/coupons/post-purchase';
import {
  formatCouponMessageText,
  normalizeIndianE164Phone,
  sendSms,
  sendWhatsApp,
} from '@/lib/messaging/providers';
import { SITE_CONFIG } from '@/lib/siteConfig';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { Coupon, MessageLogRecord, OrderRecord, StoreSettings } from '@/types/store';

/**
 * GET /api/admin/coupons
 * Owner-only list of all coupons, latest message delivery logs, and linked order numbers.
 */
export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const service = createServiceRoleClient() ?? auth.supabase;

  // Opportunistically process any scheduled retries that are due
  await processDueMessageRetries().catch(() => {});

  const [couponsRes, logsRes, ordersRes] = await Promise.all([
    service
      .from('coupons')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(400),
    service
      .from('message_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(800),
    service
      .from('orders')
      .select('id, order_number')
      .order('created_at', { ascending: false })
      .limit(500),
  ]);

  const orderNumberMap: Record<string, string> = {};
  for (const o of (ordersRes.data ?? []) as Array<{ id: string; order_number: string }>) {
    orderNumberMap[o.id] = o.order_number;
  }

  return NextResponse.json({
    coupons: (couponsRes.data ?? []) as Coupon[],
    messageLogs: (logsRes.data ?? []) as MessageLogRecord[],
    orderNumberMap,
  });
}

/**
 * POST /api/admin/coupons
 * Owner-only: create/edit manual coupons, void/enable/disable/extend expiry,
 * resend coupon messages, toggle customer opt-out, or send a test message.
 */
export async function POST(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const action = typeof body.action === 'string' ? body.action : 'save';
  const service = createServiceRoleClient() ?? auth.supabase;

  if (action === 'sendTest') {
    const rawPhone = String(body.phone ?? '').trim();
    const toE164 = normalizeIndianE164Phone(rawPhone);
    if (!toE164) {
      return NextResponse.json(
        { error: 'Enter a valid 10-digit Indian mobile number for test message.' },
        { status: 400 }
      );
    }

    const { data: settingsRow } = await service
      .from('store_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    const cfg = getEffectiveCouponSettings(settingsRow as StoreSettings | null);

    const vars = {
      name: 'Store Owner',
      orderNumber: 'CG-TEST01',
      couponCode: 'CG-7K3M9Q',
      couponValue: String(cfg.discount_value || 50),
      minOrder: String(cfg.min_order || 500),
      validTill: formatShortDateIST(
        new Date(Date.now() + (cfg.validity_days || 30) * 86_400_000).toISOString()
      ),
      shopLink: `${SITE_CONFIG.siteUrl}/shop`,
    };
    const templateText = formatCouponMessageText(
      typeof body.template === 'string' && body.template.trim()
        ? body.template
        : cfg.message_template,
      vars
    );

    const [wa, sms] = await Promise.all([
      cfg.whatsapp_enabled
        ? sendWhatsApp({ toE164, vars })
        : Promise.resolve({ ok: false, skipped: true, error: 'disabled' }),
      cfg.sms_enabled
        ? sendSms({ toE164, vars, messageText: templateText })
        : Promise.resolve({ ok: false, skipped: true, error: 'disabled' }),
    ]);

    return NextResponse.json({
      ok: wa.ok || sms.ok,
      whatsapp: wa,
      sms,
      previewText: templateText,
    });
  }

  if (action === 'setOptOut') {
    const phone = String(body.phone ?? '').replace(/\D/g, '').slice(-10);
    const optedOut = Boolean(body.optedOut);
    if (!/^[6-9][0-9]{9}$/.test(phone)) {
      return NextResponse.json({ error: 'Valid 10-digit phone required.' }, { status: 400 });
    }
    const { error } = await service
      .from('customers')
      .update({ opted_out: optedOut })
      .eq('phone', phone);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, phone, opted_out: optedOut });
  }

  if (action === 'void' || action === 'toggle' || action === 'extend') {
    const id = String(body.id ?? '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Coupon ID required.' }, { status: 400 });
    }

    const { data: existing } = await service
      .from('coupons')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: 'Coupon not found.' }, { status: 404 });
    }

    const updates: Record<string, unknown> = {};
    if (action === 'void') {
      updates.status = 'voided';
      updates.is_active = false;
    } else if (action === 'toggle') {
      const nextActive = Boolean(body.is_active);
      updates.is_active = nextActive;
      updates.status = nextActive ? 'active' : 'voided';
    } else if (action === 'extend') {
      const addDays = Math.max(1, Math.min(365, Math.round(Number(body.days) || 30)));
      const baseMs = existing.expires_at
        ? Math.max(Date.now(), new Date(existing.expires_at).getTime())
        : Date.now();
      updates.expires_at = new Date(baseMs + addDays * 86_400_000).toISOString();
      if (existing.status === 'expired') {
        updates.status = 'active';
        updates.is_active = true;
      }
    }

    const { data: updated, error } = await service
      .from('coupons')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ coupon: updated });
  }

  if (action === 'resend') {
    const couponId = String(body.couponId ?? '').trim();
    if (!couponId) {
      return NextResponse.json({ error: 'Coupon ID required.' }, { status: 400 });
    }

    const { data: couponRow } = await service
      .from('coupons')
      .select('*')
      .eq('id', couponId)
      .maybeSingle();

    if (!couponRow) {
      return NextResponse.json({ error: 'Coupon not found.' }, { status: 404 });
    }
    const coupon = couponRow as Coupon;

    let orderInfo: Pick<
      OrderRecord,
      'order_number' | 'customer_name' | 'customer_phone' | 'consent_messages' | 'marketing_consent'
    > = {
      order_number: 'CG-COUPON',
      customer_name: coupon.customer_name || 'Customer',
      customer_phone: coupon.customer_phone || '',
      consent_messages: true,
      marketing_consent: true,
    };

    if (coupon.source_order_id) {
      const { data: ord } = await service
        .from('orders')
        .select('order_number, customer_name, customer_phone, consent_messages, marketing_consent')
        .eq('id', coupon.source_order_id)
        .maybeSingle();
      if (ord) orderInfo = ord as typeof orderInfo;
    }

    const { data: settingsRow } = await service
      .from('store_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    const dispatchRes = await dispatchCouponMessagesForOrder({
      orderId: coupon.source_order_id || '',
      coupon,
      order: orderInfo,
      settings: settingsRow as StoreSettings | null,
      forceBypassConsentForAdminResend: true,
    });

    const { data: latestLogs } = await service
      .from('message_logs')
      .select('*')
      .eq('coupon_id', coupon.id)
      .order('created_at', { ascending: false });

    return NextResponse.json({
      ok: dispatchRes.sent,
      reason: 'reason' in dispatchRes ? dispatchRes.reason : undefined,
      messageLogs: (latestLogs ?? []) as MessageLogRecord[],
    });
  }

  // Default: create or edit manual coupon
  const id = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : null;
  const code = String(body.code ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  if (!code || code.length < 3 || code.length > 32) {
    return NextResponse.json(
      { error: 'Coupon code must be 3–32 uppercase alphanumeric characters.' },
      { status: 400 }
    );
  }

  const discountType = body.discount_type === 'percent' ? 'percent' : 'flat';
  const discountValue = Math.max(1, Math.round(Number(body.discount_value) || 0));
  const minOrder = Math.max(0, Math.round(Number(body.min_order) || 0));
  const maxDiscount =
    body.max_discount !== null &&
    body.max_discount !== undefined &&
    String(body.max_discount).trim() !== ''
      ? Math.max(1, Math.round(Number(body.max_discount) || 0))
      : null;

  const phoneDigits = String(body.customer_phone ?? '')
    .replace(/\D/g, '')
    .slice(-10);
  if (phoneDigits && !/^[6-9][0-9]{9}$/.test(phoneDigits)) {
    return NextResponse.json(
      { error: 'Optional customer phone lock must be a valid 10-digit Indian mobile number.' },
      { status: 400 }
    );
  }

  const usageLimitRaw = body.usage_limit;
  const usageLimit =
    usageLimitRaw === '' || usageLimitRaw === null || usageLimitRaw === undefined
      ? null
      : Math.max(1, Math.round(Number(usageLimitRaw) || 1));

  const expiresAt =
    typeof body.expires_at === 'string' && body.expires_at.trim()
      ? new Date(body.expires_at).toISOString()
      : null;

  const payload: Record<string, unknown> = {
    code,
    discount_type: discountType,
    discount_value: discountValue,
    min_order: minOrder,
    max_discount: maxDiscount,
    customer_phone: phoneDigits || null,
    customer_name: typeof body.customer_name === 'string' ? body.customer_name.trim() : '',
    usage_limit: usageLimit,
    expires_at: expiresAt,
    is_active: body.is_active !== false,
    status: body.is_active === false ? 'voided' : 'active',
  };

  if (!id) {
    payload.created_by = 'owner';
    payload.valid_from = new Date().toISOString();
    payload.used_count = 0;
  }

  const query = id
    ? service.from('coupons').update(payload).eq('id', id).select('*').single()
    : service
        .from('coupons')
        .upsert(payload, { onConflict: 'code' })
        .select('*')
        .single();

  const { data: saved, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ coupon: saved });
}

/**
 * DELETE /api/admin/coupons?id=...
 * Owner-only delete of unused coupons.
 */
export async function DELETE(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  let id = url.searchParams.get('id')?.trim() || '';
  if (!id) {
    try {
      const body = (await request.json()) as { id?: unknown };
      id = typeof body.id === 'string' ? body.id.trim() : '';
    } catch {
      id = '';
    }
  }
  if (!id) {
    return NextResponse.json({ error: 'Coupon ID required.' }, { status: 400 });
  }

  const service = createServiceRoleClient() ?? auth.supabase;
  const { data: existing } = await service
    .from('coupons')
    .select('id, status, used_count, used_order_id')
    .eq('id', id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: 'Coupon not found.' }, { status: 404 });
  }

  if (existing.status === 'used' || (existing.used_count ?? 0) > 0 || existing.used_order_id) {
    return NextResponse.json(
      { error: 'Used coupons are kept for order audit history. You can void instead of deleting.' },
      { status: 400 }
    );
  }

  const { error } = await service.from('coupons').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
