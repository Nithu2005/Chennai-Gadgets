import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import { revalidateStorefrontPages } from '@/lib/revalidate-store';
import {
  saveProductRowWithFallback,
  syncProductVideos,
  verifyUploadedVideoFiles,
} from '@/lib/supabase/product-write';
import { createServiceRoleClient } from '@/lib/supabase/server';
import {
  deleteUnusedProductImages,
  deleteUnusedProductVideos,
} from '@/lib/supabase/storage';
import { normalizeProductRow, validateProductPayload } from '@/lib/validation/product';
import type { ProductVideo } from '@/types/product';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  context: { params: { id: string } }
) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const { id } = context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid product ID.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  // Allow fast stock-only toggle `{ in_stock: boolean }` from the admin product list
  if (
    body &&
    typeof body === 'object' &&
    Object.keys(body as Record<string, unknown>).length === 1 &&
    typeof (body as Record<string, unknown>).in_stock === 'boolean'
  ) {
    const inStock = (body as { in_stock: boolean }).in_stock;
    const { data, error } = await auth.supabase
      .from('products')
      .update({ in_stock: inStock })
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: error.message || 'Failed to update stock status.' },
        { status: 403 }
      );
    }

    if (!data) {
      return NextResponse.json({ error: 'Product not found.' }, { status: 404 });
    }

    revalidateStorefrontPages([id]);
    return NextResponse.json({
      product: normalizeProductRow(data as Record<string, unknown>),
    });
  }

  const db = createServiceRoleClient() ?? auth.supabase;

  let previousVideos: ProductVideo[] = [];
  const hasVideosField = (body as Record<string, unknown>).videos !== undefined;
  if (hasVideosField) {
    try {
      const { data: prevVidRows } = await db
        .from('product_videos')
        .select('*')
        .eq('product_id', id);
      previousVideos = (prevVidRows ?? []) as ProductVideo[];
    } catch {
      previousVideos = [];
    }
  }

  const existingUploadPaths = new Set(
    previousVideos
      .filter((v) => (!v.provider || v.provider === 'upload') && Boolean(v.storage_path))
      .map((v) => String(v.storage_path))
  );

  const parsed = validateProductPayload(body, { existingUploadPaths });
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const nextVideos = parsed.data.videos ?? [];
  if (nextVideos.length > 0) {
    const check = await verifyUploadedVideoFiles(db, nextVideos);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
  }

  const { data: existingRow } = await auth.supabase
    .from('products')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  const previousImages = existingRow
    ? normalizeProductRow(existingRow as Record<string, unknown>).images
    : [];

  const { data, error } = await saveProductRowWithFallback(
    auth.supabase,
    parsed.data,
    id
  );

  if (error) {
    return NextResponse.json(
      { error: error.message || 'Failed to update product.' },
      { status: 403 }
    );
  }

  if (!data) {
    return NextResponse.json({ error: 'Product not found.' }, { status: 404 });
  }

  const nextImageSet = new Set(parsed.data.images);
  const removedImages = previousImages.filter((url) => !nextImageSet.has(url));
  if (removedImages.length > 0) {
    await deleteUnusedProductImages(db, removedImages);
  }

  const product = normalizeProductRow(data as Record<string, unknown>);
  if (hasVideosField) {
    const syncRes = await syncProductVideos(db, id, nextVideos);
    if (syncRes.error) {
      return NextResponse.json({ error: syncRes.error }, { status: 400 });
    }
    product.videos = syncRes.saved;

    const nextPaths = new Set(
      nextVideos.map((v) => v.storage_path).filter((p): p is string => Boolean(p))
    );
    const nextPosters = new Set(
      nextVideos.map((v) => v.poster_url).filter(Boolean)
    );
    const removedVideos = previousVideos.filter(
      (v) =>
        (v.storage_path && !nextPaths.has(v.storage_path)) ||
        (v.poster_url && !nextPosters.has(v.poster_url))
    );
    if (removedVideos.length > 0) {
      await deleteUnusedProductVideos(db, removedVideos);
    }
  } else {
    try {
      const { data: vidRows } = await db
        .from('product_videos')
        .select('*')
        .eq('product_id', id)
        .order('position', { ascending: true });
      product.videos = (vidRows ?? []) as ProductVideo[];
    } catch {
      product.videos = [];
    }
  }

  revalidateStorefrontPages([id]);
  return NextResponse.json({ product });
}

export async function DELETE(
  _request: Request,
  context: { params: { id: string } }
) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const { id } = context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid product ID.' }, { status: 400 });
  }

  const db = createServiceRoleClient() ?? auth.supabase;
  let productVideosToDelete: ProductVideo[] = [];
  try {
    const { data: vidRows } = await db
      .from('product_videos')
      .select('*')
      .eq('product_id', id);
    productVideosToDelete = (vidRows ?? []) as ProductVideo[];
  } catch {
    productVideosToDelete = [];
  }

  const { data, error } = await auth.supabase
    .from('products')
    .delete()
    .eq('id', id)
    .select('*')
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: error.message || 'Failed to delete product.' },
      { status: 403 }
    );
  }

  if (!data) {
    return NextResponse.json({ error: 'Product not found.' }, { status: 404 });
  }

  const deletedProductImages = normalizeProductRow(
    data as Record<string, unknown>
  ).images;
  if (deletedProductImages.length > 0) {
    await deleteUnusedProductImages(db, deletedProductImages);
  }

  if (productVideosToDelete.length > 0) {
    await deleteUnusedProductVideos(db, productVideosToDelete);
  }

  revalidateStorefrontPages([id]);
  return NextResponse.json({ deletedId: data.id });
}
