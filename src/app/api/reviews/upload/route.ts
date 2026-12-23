import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { PRODUCT_IMAGE_BUCKET } from '@/lib/constants';
import { enforceKeyedRateLimit, extractClientIp } from '@/lib/orders/server';
import { createServiceRoleClient } from '@/lib/supabase/server';

const MAX_REVIEW_UPLOAD_BYTES = 6 * 1024 * 1024;

/**
 * Customer review photo upload endpoint (Meesho-style real product photos).
 * Compresses & auto-rotates to WebP (max 1200x1200) and stores under `product-images/reviews/`.
 */
export async function POST(request: Request) {
  const ip = extractClientIp(request);
  const rateCheck = await enforceKeyedRateLimit({
    keys: [ip && ip !== 'unknown' ? `revupload:ip:${ip}` : 'revupload:global'],
    maxAttempts: 24,
    windowMs: 15 * 60 * 1000,
    errorMessage: 'Too many review photo uploads. Please wait a few minutes.',
  });
  if (!rateCheck.ok) {
    return NextResponse.json({ error: rateCheck.error }, { status: 429 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid upload request.' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
    return NextResponse.json({ error: 'Photo file is required.' }, { status: 400 });
  }

  if (!file.type.startsWith('image/')) {
    return NextResponse.json(
      { error: 'Only image files (JPG, PNG, WebP) are allowed.' },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_REVIEW_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: 'Each review photo must be under 6 MB.' },
      { status: 400 }
    );
  }

  const service = createServiceRoleClient();
  if (!service) {
    return NextResponse.json(
      { error: 'Photo storage service is temporarily unavailable.' },
      { status: 503 }
    );
  }

  try {
    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const { default: sharp } = await import('sharp');
    const webpBuffer = await sharp(rawBuffer)
      .rotate()
      .resize(1200, 1200, {
        fit: 'inside',
        withoutEnlargement: true,
        kernel: sharp.kernel.lanczos3,
      })
      .webp({ quality: 86 })
      .toBuffer();

    const filePath = `reviews/${Date.now()}-${randomUUID()}.webp`;
    const { error: uploadError } = await service.storage
      .from(PRODUCT_IMAGE_BUCKET)
      .upload(filePath, webpBuffer, {
        contentType: 'image/webp',
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        { error: uploadError.message || 'Could not upload review photo.' },
        { status: 500 }
      );
    }

    const {
      data: { publicUrl },
    } = service.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(filePath);

    return NextResponse.json({ ok: true, url: publicUrl }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Could not process image. Try a JPG, PNG, or WebP photo.' },
      { status: 400 }
    );
  }
}
