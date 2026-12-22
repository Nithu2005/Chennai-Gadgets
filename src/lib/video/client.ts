import {
  MAX_VIDEO_DURATION_SECONDS,
  MAX_VIDEO_MB,
  MAX_VIDEO_SECONDS,
  MAX_VIDEO_SIZE_BYTES,
} from '@/lib/constants';
import {
  ALLOWED_VIDEO_MIME_TYPES,
  hasValidVideoMagicBytes,
} from '@/lib/validation/product';

export interface ValidatedLocalVideo {
  mimeType: (typeof ALLOWED_VIDEO_MIME_TYPES)[number];
  sizeBytes: number;
  durationSeconds: number;
  canDecodeInBrowser: boolean;
  codecWarning?: string;
}

export function inferVideoMimeType(
  file: File
): (typeof ALLOWED_VIDEO_MIME_TYPES)[number] | null {
  const raw = (file.type || '').trim().toLowerCase();
  if ((ALLOWED_VIDEO_MIME_TYPES as readonly string[]).includes(raw)) {
    return raw as (typeof ALLOWED_VIDEO_MIME_TYPES)[number];
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  return null;
}

export function formatVideoDuration(seconds: number | null | undefined): string {
  const safe = Math.max(0, Math.round(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSizeMB(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

/**
 * Validate video type, magic bytes (blocks renamed PDFs), size (<= 20 MB),
 * and duration (<= 30s) right inside the browser before requesting an upload URL.
 */
export async function validateVideoFileInBrowser(
  file: File
): Promise<
  | { ok: true; meta: ValidatedLocalVideo }
  | { ok: false; error: string }
> {
  const mimeType = inferVideoMimeType(file);
  if (!mimeType) {
    return {
      ok: false,
      error: `"${file.name}" is not a supported video format. Use MP4 (H.264), WebM, or MOV (iPhone).`,
    };
  }

  if (file.size <= 0) {
    return { ok: false, error: `"${file.name}" is an empty file.` };
  }

  if (file.size > MAX_VIDEO_SIZE_BYTES) {
    const rawMb = file.size / (1024 * 1024);
    const sizeLabel = rawMb >= MAX_VIDEO_MB + 1 ? String(Math.round(rawMb)) : rawMb.toFixed(1);
    return {
      ok: false,
      error: `This video is ${sizeLabel} MB. The limit is ${MAX_VIDEO_MB} MB.`,
    };
  }

  // Check actual magic bytes to reject renamed PDFs, images, text files, etc.
  const headerSlice = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  if (!hasValidVideoMagicBytes(headerSlice)) {
    return {
      ok: false,
      error: `"${file.name}" is not a valid MP4, WebM, or MOV video file (invalid file header).`,
    };
  }

  // Probe duration and decodeability via temporary <video> element
  const objectUrl = URL.createObjectURL(file);
  try {
    const probe = await new Promise<{
      duration: number;
      width: number;
      height: number;
      decodeError: boolean;
    }>((resolve) => {
      const vid = document.createElement('video');
      vid.preload = 'metadata';
      vid.muted = true;
      vid.playsInline = true;

      let settled = false;
      const done = (res: {
        duration: number;
        width: number;
        height: number;
        decodeError: boolean;
      }) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(res);
      };

      const timer = window.setTimeout(() => {
        done({ duration: 0, width: 0, height: 0, decodeError: true });
      }, 6000);

      vid.onloadedmetadata = () => {
        done({
          duration: Number.isFinite(vid.duration) ? vid.duration : 0,
          width: vid.videoWidth || 0,
          height: vid.videoHeight || 0,
          decodeError: false,
        });
      };

      vid.onerror = () => {
        done({ duration: 0, width: 0, height: 0, decodeError: true });
      };

      vid.src = objectUrl;
    });

    if (probe.decodeError && mimeType !== 'video/quicktime') {
      return {
        ok: false,
        error: `Cannot read "${file.name}". Please upload a valid H.264 MP4 or WebM video.`,
      };
    }

    if (probe.duration > MAX_VIDEO_DURATION_SECONDS) {
      return {
        ok: false,
        error: `This video is ${Math.round(probe.duration)} seconds. The limit is ${MAX_VIDEO_SECONDS} seconds.`,
      };
    }

    const canDecode = !probe.decodeError && probe.width > 0 && probe.height > 0;
    const codecWarning = !canDecode
      ? 'This browser cannot preview this MOV/HEVC codec. H.264 MP4 is recommended for all phones.'
      : undefined;

    return {
      ok: true,
      meta: {
        mimeType,
        sizeBytes: file.size,
        durationSeconds: Number((probe.duration || 0).toFixed(2)),
        canDecodeInBrowser: canDecode,
        codecWarning,
      },
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Extract a JPEG poster thumbnail Blob from a video File or URL at a specific timestamp (seconds).
 */
export async function captureVideoFrameBlob(
  source: File | string,
  targetSecond = 0.5
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const isFile = source instanceof File;
  const srcUrl = isFile ? URL.createObjectURL(source) : source;

  try {
    const vid = document.createElement('video');
    vid.crossOrigin = 'anonymous';
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'auto';

    const loaded = await new Promise<boolean>((resolve) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      }, 6000);

      vid.onloadeddata = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(true);
        }
      };
      vid.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(false);
        }
      };
      vid.src = srcUrl;
    });

    if (!loaded || vid.videoWidth <= 0 || vid.videoHeight <= 0) {
      return null;
    }

    const maxTime = Math.max(0.1, (vid.duration || 1) - 0.1);
    const seekTo = Math.max(0, Math.min(targetSecond, maxTime));

    await new Promise<void>((resolve) => {
      const t = window.setTimeout(() => resolve(), 2500);
      vid.onseeked = () => {
        window.clearTimeout(t);
        resolve();
      };
      try {
        vid.currentTime = seekTo;
      } catch {
        window.clearTimeout(t);
        resolve();
      }
    });

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(vid.videoWidth, vid.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vid.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(vid.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.85);
    });
  } catch {
    return null;
  } finally {
    if (isFile) {
      URL.revokeObjectURL(srcUrl);
    }
  }
}

/**
 * Direct browser-to-Supabase Storage signed upload via XMLHttpRequest
 * with live upload percentage progress and abort/cancel support.
 */
export function uploadVideoToSignedUrl(params: {
  signedUrl: string;
  file: File;
  onProgress: (percent: number) => void;
  onXhrCreate?: (xhr: XMLHttpRequest) => void;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    params.onXhrCreate?.(xhr);

    xhr.open('PUT', params.signedUrl, true);
    xhr.setRequestHeader('x-upsert', 'false');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.max(1, Math.round((event.loaded / event.total) * 100)));
        params.onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        params.onProgress(100);
        resolve();
      } else {
        reject(
          new Error(
            `Storage upload failed (HTTP ${xhr.status}). Check Supabase Storage bucket & RLS.`
          )
        );
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network connection lost while uploading video. Tap Retry.'));
    };

    xhr.onabort = () => {
      reject(new Error('UPLOAD_CANCELLED'));
    };

    const formData = new FormData();
    formData.append('cacheControl', '31536000');
    formData.append('', params.file);
    xhr.send(formData);
  });
}
