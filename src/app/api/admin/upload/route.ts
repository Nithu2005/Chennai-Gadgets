import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import { PRODUCT_IMAGE_BUCKET } from '@/lib/constants';
import {
  deleteUnusedProductImages,
  extractProductStoragePath,
} from '@/lib/supabase/storage';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_SIZE_BYTES } from '@/lib/validation/product';

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export async function POST(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Expected multipart form data.' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
    return NextResponse.json({ error: 'Image file is required.' }, { status: 400 });
  }

  if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    return NextResponse.json(
      { error: 'Only JPEG, PNG, and WebP images are supported.' },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_IMAGE_SIZE_BYTES) {
    return NextResponse.json(
      { error: 'Image size must be between 1 byte and 5 MB.' },
      { status: 400 }
    );
  }

  const ext = MIME_TO_EXT[file.type] ?? 'jpg';
  const filePath = `products/${Date.now()}-${randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadError } = await auth.supabase.storage
    .from(PRODUCT_IMAGE_BUCKET)
    .upload(filePath, buffer, {
      contentType: file.type,
      cacheControl: '31536000',
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json(
      { error: uploadError.message || 'Image upload failed.' },
      { status: 403 }
    );
  }

  const {
    data: { publicUrl },
  } = auth.supabase.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(filePath);

  return NextResponse.json({ url: publicUrl }, { status: 201 });
}

export async function DELETE(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const rawUrls: string[] = [];
  if (typeof record.url === 'string' && record.url.trim()) {
    rawUrls.push(record.url.trim());
  }
  if (Array.isArray(record.urls)) {
    for (const u of record.urls) {
      if (typeof u === 'string' && u.trim()) rawUrls.push(u.trim());
    }
  }

  if (rawUrls.length === 0) {
    return NextResponse.json({ error: 'At least one image URL is required.' }, { status: 400 });
  }

  const validBucketUrls = rawUrls.filter((u) => extractProductStoragePath(u) !== null);
  if (validBucketUrls.length === 0) {
    return NextResponse.json({ deletedPaths: [] });
  }

  const { deletedPaths, error } = await deleteUnusedProductImages(
    auth.supabase,
    validBucketUrls
  );

  if (error) {
    return NextResponse.json({ error }, { status: 500 });
  }

  return NextResponse.json({ deletedPaths });
}
