import * as webpush from 'web-push';
import {
  escapeHtml,
  formatISTDateTime,
  sendCustomerOrderConfirmationEmail,
  sendOwnerNewOrderEmail,
} from '@/lib/email';
import { formatINR } from '@/lib/format';
import {
  sendAutomaticCustomerSmsConfirmation,
  sendAutomaticCustomerWhatsAppInvoice,
} from '@/lib/messaging/providers';
import { DEFAULT_STORE_SETTINGS, isOnlinePaymentMethod } from '@/lib/pricing';
import { SITE_CONFIG } from '@/lib/siteConfig';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type {
  NotificationSettings,
  OrderItemSnapshot,
  OrderRecord,
} from '@/types/store';

export function getVapidConfig() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || '';
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || '';
  const subject =
    process.env.VAPID_SUBJECT?.trim() || `mailto:${SITE_CONFIG.email}`;

  return {
    publicKey,
    privateKey,
    subject,
    isConfigured: Boolean(publicKey) && Boolean(privateKey),
  };
}

export function getTelegramConfig() {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim() || '';
  return {
    botToken,
    chatId,
    isConfigured: Boolean(botToken) && Boolean(chatId),
  };
}

/**
 * Append an entry to public.order_events safely (never throws into checkout).
 */
export async function recordOrderEvent(
  service: ReturnType<typeof createServiceRoleClient>,
  orderId: string,
  event: string,
  detail = ''
) {
  if (!service || !orderId) return;
  try {
    await service.from('order_events').insert({
      order_id: orderId,
      event,
      detail,
    });
  } catch {
    // Non-fatal if order_events table is not migrated yet
  }
}

async function withRetry<T>(
  fn: () => Promise<T>,
  attempts = 3,
  baseDelayMs = 250
): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, baseDelayMs * (i + 1)));
      }
    }
  }
  throw lastErr;
}

/**
 * Schedule an async notification job without blocking checkout responses,
 * using Vercel waitUntil when running in a serverless runtime.
 */
export function dispatchBackgroundTask(task: Promise<unknown>) {
  const safeTask = task.catch((err) => {
    console.error('[Background notification task failed]', err);
  });

  try {
    const reqCtxSymbol = Symbol.for('@vercel/request-context');
    const ctx = (globalThis as Record<symbol, unknown>)[reqCtxSymbol] as
      | { get?: () => { waitUntil?: (p: Promise<unknown>) => void } }
      | undefined;
    const waitUntil = ctx?.get?.()?.waitUntil;
    if (typeof waitUntil === 'function') {
      waitUntil(safeTask);
      return;
    }
  } catch {
    // Not in Vercel request-context
  }

  void safeTask;
}

export function resolveOwnerEmailRecipients(
  notificationSettings?: Partial<NotificationSettings> | null
): string[] {
  const set = new Set<string>();
  const envOwner = process.env.OWNER_EMAIL?.trim();
  if (envOwner) set.add(envOwner);
  set.add(SITE_CONFIG.email);

  if (Array.isArray(notificationSettings?.owner_emails)) {
    for (const em of notificationSettings.owner_emails) {
      if (typeof em === 'string' && em.trim()) {
        set.add(em.trim());
      }
    }
  }
  return Array.from(set);
}

/**
 * Send Web Push notifications to all stored owner browser/PWA subscriptions.
 * Automatically removes expired (404 / 410) endpoints.
 */
export async function sendWebPushToAllOwnerDevices(
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  payload: {
    title: string;
    body: string;
    url: string;
    tag?: string;
  }
): Promise<{ sent: number; failed: number; removed: number }> {
  const vapid = getVapidConfig();
  if (!vapid.isConfigured) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  const { data: subs, error } = await service
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth');

  if (error || !subs || subs.length === 0) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  let sent = 0;
  let failed = 0;
  let removed = 0;

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          JSON.stringify(payload),
          { TTL: 86400 }
        );
        sent += 1;
        await service
          .from('push_subscriptions')
          .update({ last_used_at: new Date().toISOString() })
          .eq('id', sub.id);
      } catch (err) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          removed += 1;
          await service.from('push_subscriptions').delete().eq('id', sub.id);
        } else {
          failed += 1;
        }
      }
    })
  );

  return { sent, failed, removed };
}

/**
 * Send instant Telegram order alert if TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID are set.
 */
async function sendTelegramOwnerAlert(order: OrderRecord) {
  const tg = getTelegramConfig();
  if (!tg.isConfigured) return { sent: false, reason: 'unconfigured' };

  const isOnline = isOnlinePaymentMethod(order.payment_method);
  const items = Array.isArray(order.items)
    ? (order.items as OrderItemSnapshot[])
    : [];
  const itemLines = items
    .map(
      (i) =>
        `• ${escapeHtml(i.name)} × ${i.quantity} (${escapeHtml(formatINR(i.price * i.quantity))})`
    )
    .join('\n');

  const adminUrl = `${SITE_CONFIG.siteUrl}/admin/orders/${encodeURIComponent(order.id)}`;
  const text = [
    `<b>New Order ${escapeHtml(order.order_number)}</b>`,
    `Amount: <b>${escapeHtml(formatINR(order.total_amount))}</b> (${isOnline ? 'PAID ONLINE' : 'CASH ON DELIVERY'})`,
    `Time: ${escapeHtml(formatISTDateTime(order.created_at))}`,
    '',
    '<b>Items:</b>',
    itemLines,
    '',
    `<b>Customer:</b> ${escapeHtml(order.customer_name)} (${escapeHtml(order.customer_phone)})`,
    `<b>Address:</b> ${escapeHtml(order.shipping_address)}, ${escapeHtml(order.city)}, ${escapeHtml(order.state)} - ${escapeHtml(order.pincode)}`,
    '',
    `<a href="${adminUrl}">Open Order in Admin</a>`,
  ].join('\n');

  const res = await fetch(
    `https://api.telegram.org/bot${tg.botToken}/sendMessage`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: tg.chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Telegram HTTP ${res.status}: ${errText}`);
  }
  return { sent: true };
}

/**
 * Future integration point for WhatsApp Business Cloud API alerts to the store owner.
 * Personal WhatsApp automation is intentionally NOT used.
 */
export async function sendWhatsAppOwnerAlert(_order: OrderRecord): Promise<void> {
  // Placeholder for Meta WhatsApp Business Cloud API template dispatch.
  return;
}

/**
 * Atomic, idempotent owner notification dispatcher.
 * Uses `UPDATE orders SET notified_at = NOW() WHERE id = $1 AND notified_at IS NULL`
 * so double callbacks or retried webhooks NEVER send duplicate notifications.
 */
export async function notifyOwnerForOrderOnce(
  orderId: string,
  options?: { trigger?: string }
): Promise<{ notified: boolean; reason?: string }> {
  const service = createServiceRoleClient();
  if (!service) return { notified: false, reason: 'service_unavailable' };

  const nowIso = new Date().toISOString();
  const { data: claimedOrder, error: claimErr } = await service
    .from('orders')
    .update({ notified_at: nowIso, updated_at: nowIso })
    .eq('id', orderId)
    .is('notified_at', null)
    .select('*')
    .maybeSingle();

  if (claimErr || !claimedOrder) {
    return { notified: false, reason: 'already_notified_or_missing' };
  }

  const order = claimedOrder as OrderRecord;
  const items = Array.isArray(order.items)
    ? (order.items as OrderItemSnapshot[])
    : [];

  // Fetch notification and shipping settings cleanly
  let notifSettings = DEFAULT_STORE_SETTINGS.notification_settings!;
  let configuredShippingCharge = DEFAULT_STORE_SETTINGS.shipping_charge;
  let freeShippingLimit = DEFAULT_STORE_SETTINGS.free_shipping_limit;
  try {
    const { data: settingsRow } = await service
      .from('store_settings')
      .select('notification_settings, shipping_charge, free_shipping_limit')
      .eq('id', 1)
      .maybeSingle();
    if (
      settingsRow?.notification_settings &&
      typeof settingsRow.notification_settings === 'object'
    ) {
      notifSettings = {
        ...notifSettings,
        ...(settingsRow.notification_settings as Partial<NotificationSettings>),
      };
    }
    if (typeof settingsRow?.shipping_charge === 'number') {
      configuredShippingCharge = settingsRow.shipping_charge;
    }
    if (typeof settingsRow?.free_shipping_limit === 'number') {
      freeShippingLimit = settingsRow.free_shipping_limit;
    }
  } catch {
    // Use defaults
  }

  const ownerEmails = resolveOwnerEmailRecipients(notifSettings);
  const isOnline = isOnlinePaymentMethod(order.payment_method);
  const firstName = (order.customer_name || 'Customer').trim().split(/\s+/)[0];

  await recordOrderEvent(
    service,
    order.id,
    'notification_dispatch',
    `Triggered by ${options?.trigger || 'order_flow'}`
  );

  const channelResults = await Promise.allSettled([
    // A) Owner Email + Customer Confirmation Email (with 3 retries on failure)
    (async () => {
      if (notifSettings.email_enabled) {
        try {
          const emailRes = await withRetry(
            () =>
              sendOwnerNewOrderEmail({
                orderId: order.id,
                orderNumber: order.order_number,
                createdAt: order.created_at,
                customerName: order.customer_name,
                customerPhone: order.customer_phone,
                customerEmail: order.customer_email,
                shippingAddress: order.shipping_address,
                city: order.city,
                state: order.state,
                pincode: order.pincode,
                items,
                subtotal: order.subtotal,
                discountAmount:
                  order.discount_amount ||
                  order.prepaid_discount ||
                  order.coupon_discount ||
                  0,
                deliveryCharge:
                  order.delivery_charge ?? order.shipping_charge ?? 0,
                configuredShippingCharge,
                freeShippingLimit,
                totalAmount: order.total_amount,
                paymentMethod: order.payment_method,
                paymentStatus: order.payment_status,
                recipients: ownerEmails,
              }),
            3,
            300
          );
          await recordOrderEvent(
            service,
            order.id,
            emailRes.sent ? 'notification_sent' : 'notification_skipped',
            emailRes.sent
              ? `Owner email sent to ${ownerEmails.join(', ')}`
              : `Email skipped: ${emailRes.reason}`
          );
        } catch (err) {
          await recordOrderEvent(
            service,
            order.id,
            'notification_failed',
            `Owner email failed after 3 attempts: ${err instanceof Error ? err.message : 'unknown'}`
          );
        }
      }

      // Customer confirmation email (independent of owner email toggle; includes earned coupon if qualifying)
      if (order.customer_email) {
        try {
          const { fetchOrderCouponSummary } = await import('@/lib/coupons/post-purchase');
          const couponInfo = await fetchOrderCouponSummary(service, order.id);
          const earned = couponInfo.earnedCoupon;
          const custEmailRes = await withRetry(
            () =>
              sendCustomerOrderConfirmationEmail({
                orderNumber: order.order_number,
                createdAt: order.created_at,
                customerName: order.customer_name,
                customerEmail: order.customer_email,
                shippingAddress: order.shipping_address,
                city: order.city,
                state: order.state,
                pincode: order.pincode,
                items,
                subtotal: order.subtotal,
                discountAmount:
                  order.discount_amount ||
                  order.prepaid_discount ||
                  order.coupon_discount ||
                  0,
                deliveryCharge: order.delivery_charge ?? order.shipping_charge ?? 0,
                configuredShippingCharge,
                freeShippingLimit,
                totalAmount: order.total_amount,
                paymentMethod: order.payment_method,
                paymentStatus: order.payment_status,
                estimatedDeliveryDate: order.estimated_delivery_date || undefined,
                earnedCoupon: earned
                  ? {
                      code: earned.code,
                      discountType: earned.discount_type,
                      discountValue: earned.discount_value,
                      minOrder: earned.min_order,
                      expiresAt: earned.expires_at,
                      status: earned.status,
                    }
                  : null,
              }),
            3,
            300
          );
          await recordOrderEvent(
            service,
            order.id,
            custEmailRes.sent ? 'customer_email_sent' : 'customer_email_skipped',
            custEmailRes.sent
              ? `Customer confirmation email sent to ${order.customer_email}`
              : `Customer email skipped: ${custEmailRes.reason}`
          );
        } catch (err) {
          await recordOrderEvent(
            service,
            order.id,
            'customer_email_failed',
            `Customer email failed: ${err instanceof Error ? err.message : 'unknown'}`
          );
        }
      }
    })(),

    // C) Web Push (no phone/address/email in push payload)
    (async () => {
      if (!notifSettings.push_enabled) return;
      try {
        const pushRes = await withRetry(
          () =>
            sendWebPushToAllOwnerDevices(service, {
              title: `New order ${order.order_number}`,
              body: `${formatINR(order.total_amount)} - ${isOnline ? 'Paid online' : 'Cash on Delivery'} - ${firstName}, ${order.city}`,
              url: `/admin/orders/${encodeURIComponent(order.id)}`,
              tag: `order-${order.order_number}`,
            }),
          3,
          300
        );
        if (pushRes.sent > 0 || pushRes.removed > 0) {
          await recordOrderEvent(
            service,
            order.id,
            'notification_sent',
            `Web Push: sent=${pushRes.sent}, failed=${pushRes.failed}, removed=${pushRes.removed}`
          );
        }
      } catch (err) {
        await recordOrderEvent(
          service,
          order.id,
          'notification_failed',
          `Web Push failed: ${err instanceof Error ? err.message : 'unknown'}`
        );
      }
    })(),

    // D) Telegram Bot Alert (if configured)
    (async () => {
      if (!notifSettings.telegram_enabled) return;
      try {
        const tgRes = await withRetry(() => sendTelegramOwnerAlert(order), 3, 300);
        if (tgRes.sent) {
          await recordOrderEvent(
            service,
            order.id,
            'notification_sent',
            'Telegram owner alert delivered'
          );
        }
      } catch (err) {
        await recordOrderEvent(
          service,
          order.id,
          'notification_failed',
          `Telegram failed after 3 attempts: ${err instanceof Error ? err.message : 'unknown'}`
        );
      }
    })(),

    // E) Automatic WhatsApp Invoice to Customer Number (Meta Cloud API / Twilio WhatsApp)
    (async () => {
      try {
        const waRes = await withRetry(
          () =>
            sendAutomaticCustomerWhatsAppInvoice({
              order_number: order.order_number,
              created_at: order.created_at,
              customer_name: order.customer_name,
              customer_phone: order.customer_phone,
              shipping_address: order.shipping_address,
              city: order.city,
              state: order.state,
              pincode: order.pincode,
              items,
              subtotal: order.subtotal,
              prepaid_discount: order.prepaid_discount,
              coupon_discount: order.coupon_discount,
              discount_amount: order.discount_amount,
              coupon_code: order.coupon_code,
              delivery_charge:
                order.delivery_charge ?? order.shipping_charge ?? 0,
              shipping_charge:
                order.shipping_charge ?? order.delivery_charge ?? 0,
              total_amount: order.total_amount,
              total: order.total_amount,
              payment_method: order.payment_method,
              payment_status: order.payment_status,
              order_status: order.order_status,
              courier_name: order.courier_name,
              tracking_number: order.tracking_number,
              estimated_delivery_date: order.estimated_delivery_date,
            }),
          3,
          300
        );
        await recordOrderEvent(
          service,
          order.id,
          waRes.ok
            ? 'customer_whatsapp_invoice_sent'
            : waRes.skipped
              ? 'customer_whatsapp_invoice_skipped'
              : 'customer_whatsapp_invoice_failed',
          waRes.ok
            ? `Automatic WhatsApp invoice sent via ${waRes.channel || 'whatsapp'} (${waRes.providerMessageId || 'ok'})`
            : `WhatsApp invoice skipped/failed: ${waRes.error || 'unconfigured'}`
        );
      } catch (err) {
        await recordOrderEvent(
          service,
          order.id,
          'customer_whatsapp_invoice_failed',
          `Automatic WhatsApp invoice error: ${err instanceof Error ? err.message : 'unknown'}`
        );
      }
    })(),

    // F) Automatic SMS Order + Invoice Link Confirmation (if Twilio / Fast2SMS DLT configured)
    (async () => {
      try {
        const smsRes = await withRetry(
          () =>
            sendAutomaticCustomerSmsConfirmation({
              order_number: order.order_number,
              created_at: order.created_at,
              customer_name: order.customer_name,
              customer_phone: order.customer_phone,
              shipping_address: order.shipping_address,
              city: order.city,
              state: order.state,
              pincode: order.pincode,
              items,
              subtotal: order.subtotal,
              total_amount: order.total_amount,
              total: order.total_amount,
              payment_method: order.payment_method,
              payment_status: order.payment_status,
              order_status: order.order_status,
            }),
          2,
          250
        );
        if (smsRes.ok || !smsRes.skipped) {
          await recordOrderEvent(
            service,
            order.id,
            smsRes.ok ? 'customer_sms_sent' : 'customer_sms_failed',
            smsRes.ok
              ? `Order confirmation SMS sent (${smsRes.channel || 'sms'})`
              : `Order confirmation SMS failed: ${smsRes.error || 'error'}`
          );
        }
      } catch {
        // Non-fatal
      }
    })(),

    sendWhatsAppOwnerAlert(order),
  ]);

  void channelResults;
  return { notified: true };
}
