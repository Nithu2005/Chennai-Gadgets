import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import {
  MAX_VIDEO_DURATION_SECONDS,
  MAX_VIDEO_MB,
  MAX_VIDEO_SECONDS,
  MAX_VIDEO_SIZE_BYTES,
  PRODUCT_VIDEO_BUCKET,
} from '@/lib/constants';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { deleteUnusedProductVideos, extractProductVideoPath } from '@/lib/supabase/storage';
import { ALLOWED_VIDEO_MIME_TYPES } from '@/lib/validation/product';

const VIDEO_MIME_TO_EXT: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

async function ensureVideoBucketExists() {
  const service = createServiceRoleClient();
  if (!service) return;
  try {
    const { data: buckets } = await service.storage.listBuckets();
    const existing = (buckets ?? []).find((b) => b.name === PRODUCT_VIDEO_BUCKET);
    if (!existing) {
      await service.storage.createBucket(PRODUCT_VIDEO_BUCKET, {
        public: true,
        fileSizeLimit: MAX_VIDEO_SIZE_BYTES,
        allowedMimeTypes: [...ALLOWED_VIDEO_MIME_TYPES],
      });
    } else if (existing.file_size_limit !== MAX_VIDEO_SIZE_BYTES) {
      await service.storage.updateBucket(PRODUCT_VIDEO_BUCKET, {
        public: true,
        fileSizeLimit: MAX_VIDEO_SIZE_BYTES,
        allowedMimeTypes: [...ALLOWED_VIDEO_MIME_TYPES],
      });
    }
  } catch {
    // Non-fatal if managed externally via migration SQL
  }
}

/**
 * POST /api/admin/video-upload
 * Issues a direct-to-Supabase signed upload URL after owner authentication & metadata validation,
 * so video files up to 20 MB upload directly from the browser with real progress & zero Next.js server buffering.
 */
export async function POST(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  let body: {
    fileName?: unknown;
    mimeType?: unknown;
    sizeBytes?: unknown;
    durationSeconds?: unknown;
    productId?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const mimeType =
    typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
  const sizeBytes = Math.round(Number(body.sizeBytes) || 0);
  const durationSeconds = Number(body.durationSeconds || 0);
  const rawProductId =
    typeof body.productId === 'string' && /^[a-f0-9-]{36}$/i.test(body.productId.trim())
      ? body.productId.trim()
      : `temp-${randomUUID()}`;

  if (!(ALLOWED_VIDEO_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return NextResponse.json(
      { error: 'Unsupported video format. Please upload MP4, WebM, or MOV (iPhone).' },
      { status: 400 }
    );
  }

  if (sizeBytes <= 0 || sizeBytes > MAX_VIDEO_SIZE_BYTES) {
    const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(0);
    return NextResponse.json(
      { error: `This video is ${sizeMb} MB. The limit is ${MAX_VIDEO_MB} MB.` },
      { status: 400 }
    );
  }

  if (
    !Number.isFinite(durationSeconds) ||
    durationSeconds < 0 ||
    durationSeconds > MAX_VIDEO_DURATION_SECONDS
  ) {
    return NextResponse.json(
      {
        error: `This video is ${Math.round(durationSeconds)} seconds. The limit is ${MAX_VIDEO_SECONDS} seconds.`,
      },
      { status: 400 }
    );
  }

  await ensureVideoBucketExists();

  const ext = VIDEO_MIME_TO_EXT[mimeType] || 'mp4';
  const storagePath = `${rawProductId}/${randomUUID()}.${ext}`;

  const storageClient = createServiceRoleClient() ?? auth.supabase;
  const { data: signedData, error: signedErr } = await storageClient.storage
    .from(PRODUCT_VIDEO_BUCKET)
    .createSignedUploadUrl(storagePath);

  if (signedErr || !signedData?.signedUrl) {
    return NextResponse.json(
      {
        error:
          signedErr?.message ||
          'Failed to initialize signed video upload URL. Ensure product-videos bucket exists.',
      },
      { status: 500 }
    );
  }

  const {
    data: { publicUrl },
  } = storageClient.storage.from(PRODUCT_VIDEO_BUCKET).getPublicUrl(storagePath);

  return NextResponse.json(
    {
      signedUrl: signedData.signedUrl,
      token: signedData.token,
      path: signedData.path || storagePath,
      storagePath,
      publicUrl,
      bucket: PRODUCT_VIDEO_BUCKET,
    },
    { status: 201 }
  );
}

/**
 * DELETE /api/admin/video-upload
 * Removes a video object (and its cover poster if provided) from Supabase Storage.
 */
export async function DELETE(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  let body: { storagePath?: unknown; publicUrl?: unknown; posterUrl?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const storagePath =
    (typeof body.storagePath === 'string' && body.storagePath.trim()) ||
    (typeof body.publicUrl === 'string'
      ? extractProductVideoPath(body.publicUrl)
      : '') ||
    '';

  const posterUrl = typeof body.posterUrl === 'string' ? body.posterUrl.trim() : '';

  if (!storagePath && !posterUrl) {
    return NextResponse.json({ ok: true });
  }

  const storageClient = createServiceRoleClient() ?? auth.supabase;
  await deleteUnusedProductVideos(storageClient, [
    {
      provider: storagePath ? 'upload' : 'file',
      storage_path: storagePath,
      public_url: typeof body.publicUrl === 'string' ? body.publicUrl : '',
      poster_url: posterUrl,
    },
  ]);

  return NextResponse.json({ ok: true });
}
