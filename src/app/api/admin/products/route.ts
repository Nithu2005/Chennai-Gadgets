import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import { revalidateStorefrontPages } from '@/lib/revalidate-store';
import {
  attachVideosToProducts,
  saveProductRowWithFallback,
  syncProductVideos,
  verifyUploadedVideoFiles,
} from '@/lib/supabase/product-write';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { normalizeProductRow, validateProductPayload } from '@/lib/validation/product';

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from('products')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: 'Failed to load products.' },
      { status: 500 }
    );
  }

  const normalized = (data ?? []).map((row) =>
    normalizeProductRow(row as Record<string, unknown>)
  );
  const products = await attachVideosToProducts(
    createServiceRoleClient() ?? auth.supabase,
    normalized
  );

  return NextResponse.json({ products });
}

export async function POST(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = validateProductPayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const db = createServiceRoleClient() ?? auth.supabase;
  const videos = parsed.data.videos ?? [];
  if (videos.length > 0) {
    const check = await verifyUploadedVideoFiles(db, videos);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
  }

  const { data, error } = await saveProductRowWithFallback(
    auth.supabase,
    parsed.data
  );

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || 'Failed to create product.' },
      { status: 403 }
    );
  }

  const product = normalizeProductRow(data as Record<string, unknown>);
  if (videos.length > 0) {
    const syncRes = await syncProductVideos(db, product.id, videos);
    if (syncRes.error) {
      return NextResponse.json({ error: syncRes.error }, { status: 400 });
    }
    product.videos = syncRes.saved;
  } else {
    product.videos = [];
  }

  revalidateStorefrontPages([product.id]);

  return NextResponse.json({ product }, { status: 201 });
}
