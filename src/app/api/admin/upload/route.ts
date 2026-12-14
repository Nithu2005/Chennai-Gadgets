import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import { PRODUCT_IMAGE_BUCKET } from '@/lib/constants';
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
