import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import { normalizeProductRow, validateProductPayload } from '@/lib/validation/product';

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

    return NextResponse.json({
      product: normalizeProductRow(data as Record<string, unknown>),
    });
  }

  const parsed = validateProductPayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  let { data, error } = await auth.supabase
    .from('products')
    .update(parsed.data)
    .eq('id', id)
    .select('*')
    .maybeSingle();

  if (error && /schema cache|column/i.test(error.message || '')) {
    const hasV2Data =
      parsed.data.mrp !== null ||
      Boolean(parsed.data.brand) ||
      parsed.data.extra_images.length > 0 ||
      Object.keys(parsed.data.specifications).length > 0;

    if (!hasV2Data) {
      const fallback = await auth.supabase
        .from('products')
        .update({
          name: parsed.data.name,
          price: parsed.data.price,
          category: parsed.data.category,
          description: parsed.data.description,
          image_url: parsed.data.image_url,
          in_stock: parsed.data.in_stock,
        })
        .eq('id', id)
        .select('*')
        .maybeSingle();
      data = fallback.data;
      error = fallback.error;
    } else {
      return NextResponse.json(
        {
          error:
            'Please run supabase/migration_v2.sql in Supabase SQL Editor to enable MRP, Brand, Extra Images, and Specifications.',
        },
        { status: 400 }
      );
    }
  }

  if (error) {
    return NextResponse.json(
      { error: error.message || 'Failed to update product.' },
      { status: 403 }
    );
  }

  if (!data) {
    return NextResponse.json({ error: 'Product not found.' }, { status: 404 });
  }

  return NextResponse.json({
    product: normalizeProductRow(data as Record<string, unknown>),
  });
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

  const { data, error } = await auth.supabase
    .from('products')
    .delete()
    .eq('id', id)
    .select('id')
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

  return NextResponse.json({ deletedId: data.id });
}
