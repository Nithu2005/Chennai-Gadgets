import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import {
  getTelegramConfig,
  getVapidConfig,
  sendWebPushToAllOwnerDevices,
} from '@/lib/notifications/owner';
import { createServiceRoleClient } from '@/lib/supabase/server';

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const vapid = getVapidConfig();
  const telegram = getTelegramConfig();
  const service = createServiceRoleClient() ?? auth.supabase;

  let subscriptionCount = 0;
  try {
    const { count } = await service
      .from('push_subscriptions')
      .select('*', { count: 'exact', head: true });
    subscriptionCount = count ?? 0;
  } catch {
    subscriptionCount = 0;
  }

  return NextResponse.json({
    vapidConfigured: vapid.isConfigured,
    vapidPublicKey: vapid.publicKey,
    telegramConfigured: telegram.isConfigured,
    emailConfigured: Boolean(
      process.env.RESEND_API_KEY &&
        !process.env.RESEND_API_KEY.includes('your_resend_api_key')
    ),
    subscriptionCount,
  });
}

export async function POST(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  let body: {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
  const p256dh = typeof body.keys?.p256dh === 'string' ? body.keys.p256dh.trim() : '';
  const authSecret = typeof body.keys?.auth === 'string' ? body.keys.auth.trim() : '';

  if (!endpoint || !p256dh || !authSecret) {
    return NextResponse.json(
      { error: 'Invalid Web Push subscription payload.' },
      { status: 400 }
    );
  }

  const service = createServiceRoleClient() ?? auth.supabase;
  const { error } = await service.from('push_subscriptions').upsert(
    {
      owner_email: auth.user.email || '',
      endpoint,
      p256dh,
      auth: authSecret,
      user_agent: request.headers.get('user-agent')?.slice(0, 240) || '',
      last_used_at: new Date().toISOString(),
    },
    { onConflict: 'endpoint' }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const { count } = await service
    .from('push_subscriptions')
    .select('*', { count: 'exact', head: true });

  return NextResponse.json({ ok: true, subscriptionCount: count ?? 1 });
}

export async function DELETE(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  let body: { endpoint?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
  if (!endpoint) {
    return NextResponse.json({ error: 'Endpoint is required.' }, { status: 400 });
  }

  const service = createServiceRoleClient() ?? auth.supabase;
  await service.from('push_subscriptions').delete().eq('endpoint', endpoint);

  return NextResponse.json({ ok: true });
}

export async function PUT() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const vapid = getVapidConfig();
  if (!vapid.isConfigured) {
    return NextResponse.json(
      {
        error:
          'VAPID keys are not configured yet. Set NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.',
      },
      { status: 503 }
    );
  }

  const service = createServiceRoleClient() ?? auth.supabase;
  const result = await sendWebPushToAllOwnerDevices(service, {
    title: 'Chennai Gadgets Test Alert',
    body: 'Seller notifications are working on this device! Tap to open Orders.',
    url: '/admin/orders',
    tag: 'test-alert',
  });

  if (result.sent === 0 && result.failed === 0) {
    return NextResponse.json(
      {
        error:
          'No devices subscribed yet. Tap "Enable notifications on this phone" first.',
      },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true, ...result });
}
