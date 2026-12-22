'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Film,
  ImagePlus,
  Link2,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Video,
  X,
} from 'lucide-react';
import {
  MAX_TOTAL_VIDEOS,
  MAX_UPLOADED_VIDEOS,
  MAX_VIDEO_DURATION_SECONDS,
  MAX_VIDEO_MB,
  MAX_VIDEO_SECONDS,
  MAX_VIDEO_SIZE_BYTES,
} from '@/lib/constants';
import { compressImageFile } from '@/lib/image/compress';
import {
  captureVideoFrameBlob,
  formatFileSizeMB,
  formatVideoDuration,
  uploadVideoToSignedUrl,
  validateVideoFileInBrowser,
} from '@/lib/video/client';
import { parseVideoLink } from '@/lib/video/links';
import type { ProductVideo } from '@/types/product';

export type VideoUploadStatus = 'uploading' | 'processing' | 'ready' | 'failed';

export interface AdminVideoDraft {
  localId: string;
  file?: File;
  fileName: string;
  previewThumbUrl?: string;
  status: VideoUploadStatus;
  progress: number;
  errorMsg?: string;
  codecWarning?: string;
  coverSecond: number;
  video: ProductVideo;
}

interface AdminVideoUploaderProps {
  productId?: string;
  items: AdminVideoDraft[];
  onChange: React.Dispatch<React.SetStateAction<AdminVideoDraft[]>>;
  onStorageCreated: (video: ProductVideo) => void;
  onStorageRemoved: (video: ProductVideo) => void;
}

async function uploadPosterBlob(blob: Blob): Promise<string> {
  const posterFile = new File([blob], `poster-${Date.now()}.jpg`, {
    type: 'image/jpeg',
  });
  const compressed = await compressImageFile(posterFile);
  const fd = new FormData();
  fd.append('file', compressed.file);
  const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Poster upload failed.');
  }
  return data.url as string;
}

export function getVideoDraftDisplayTitle(v: ProductVideo, fallbackIndex: number): string {
  const provider = v.provider || 'upload';
  if (provider === 'youtube') {
    return `YouTube (${v.external_id || 'video'})`;
  }
  if (provider === 'vimeo') {
    return `Vimeo (${v.external_id || 'video'})`;
  }
  if (provider === 'file') {
    try {
      const u = new URL(v.external_url || v.public_url);
      return u.pathname.split('/').filter(Boolean).pop() || u.hostname;
    } catch {
      return `Video link ${fallbackIndex + 1}`;
    }
  }
  return (v.storage_path || '').split('/').pop() || `Video ${fallbackIndex + 1}`;
}

export function AdminVideoUploader({
  productId,
  items,
  onChange,
  onStorageCreated,
  onStorageRemoved,
}: AdminVideoUploaderProps) {
  const [dragOver, setDragOver] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [frameEditorId, setFrameEditorId] = useState<string | null>(null);
  const [updatingCoverId, setUpdatingCoverId] = useState<string | null>(null);
  const [linkInput, setLinkInput] = useState('');
  const [addingLink, setAddingLink] = useState(false);
  const xhrMapRef = useRef<Map<string, XMLHttpRequest>>(new Map());

  useEffect(() => {
    const map = xhrMapRef.current;
    return () => {
      map.forEach((xhr) => {
        try {
          xhr.abort();
        } catch {
          // Ignore
        }
      });
      map.clear();
    };
  }, []);

  const uploadSingleDraft = async (
    localId: string,
    file: File,
    mimeType: string,
    sizeBytes: number,
    durationSeconds: number
  ) => {
    onChange((prev) =>
      prev.map((d) =>
        d.localId === localId
          ? { ...d, status: 'uploading', progress: 2, errorMsg: undefined }
          : d
      )
    );

    try {
      const initialSecond = Math.min(1, Math.max(0.2, durationSeconds * 0.25));
      const [signRes, initialPosterBlob] = await Promise.all([
        fetch('/api/admin/video-upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            mimeType,
            sizeBytes,
            durationSeconds,
            productId,
          }),
        }),
        captureVideoFrameBlob(file, initialSecond),
      ]);

      const signData = await signRes.json();
      if (!signRes.ok) {
        throw new Error(signData.error || 'Could not initialize video upload.');
      }

      if (initialPosterBlob) {
        const previewUrl = URL.createObjectURL(initialPosterBlob);
        onChange((prev) =>
          prev.map((d) =>
            d.localId === localId ? { ...d, previewThumbUrl: previewUrl } : d
          )
        );
      }

      await uploadVideoToSignedUrl({
        signedUrl: signData.signedUrl,
        file,
        onProgress: (pct) => {
          onChange((prev) =>
            prev.map((d) =>
              d.localId === localId ? { ...d, progress: pct } : d
            )
          );
        },
        onXhrCreate: (xhr) => {
          xhrMapRef.current.set(localId, xhr);
        },
      });

      xhrMapRef.current.delete(localId);

      onChange((prev) =>
        prev.map((d) =>
          d.localId === localId
            ? { ...d, status: 'processing', progress: 100 }
            : d
        )
      );

      let posterUrl = '';
      if (initialPosterBlob) {
        try {
          posterUrl = await uploadPosterBlob(initialPosterBlob);
        } catch {
          posterUrl = '';
        }
      }

      const uploadedVideo: ProductVideo = {
        id: `tmp-${localId}`,
        provider: 'upload',
        external_id: null,
        external_url: null,
        storage_path: signData.storagePath,
        public_url: signData.publicUrl,
        poster_url: posterUrl,
        duration_seconds: durationSeconds,
        size_bytes: sizeBytes,
        mime_type: mimeType,
        position: 0,
      };

      onStorageCreated(uploadedVideo);

      onChange((prev) =>
        prev.map((d) =>
          d.localId === localId
            ? {
                ...d,
                status: 'ready',
                progress: 100,
                coverSecond: Number(initialSecond.toFixed(1)),
                video: uploadedVideo,
              }
            : d
        )
      );
    } catch (err) {
      xhrMapRef.current.delete(localId);
      const message =
        err instanceof Error ? err.message : 'Video upload failed.';
      if (message === 'UPLOAD_CANCELLED') {
        onChange((prev) => prev.filter((d) => d.localId !== localId));
        return;
      }
      onChange((prev) =>
        prev.map((d) =>
          d.localId === localId
            ? { ...d, status: 'failed', errorMsg: message }
            : d
        )
      );
    }
  };

  const uploadedCount = items.filter(
    (d) => (d.video.provider || 'upload') === 'upload'
  ).length;
  const remainingTotalSlots = MAX_TOTAL_VIDEOS - items.length;
  const remainingUploadSlots = Math.min(
    remainingTotalSlots,
    MAX_UPLOADED_VIDEOS - uploadedCount
  );

  const handleSelectedVideos = async (files: File[]) => {
    setVideoError(null);
    if (remainingTotalSlots <= 0) {
      setVideoError(
        `Maximum ${MAX_TOTAL_VIDEOS} videos per product. Remove a video first.`
      );
      return;
    }
    if (remainingUploadSlots <= 0) {
      setVideoError(
        `Maximum ${MAX_UPLOADED_VIDEOS} uploaded videos per product. You can still add a YouTube, Vimeo, or direct link.`
      );
      return;
    }

    if (files.length > remainingUploadSlots) {
      setVideoError(
        `Maximum ${MAX_UPLOADED_VIDEOS} uploaded videos per product. Extra ${
          files.length - remainingUploadSlots
        } video(s) could not be added.`
      );
    }

    const toProcess = files.slice(0, remainingUploadSlots);
    const validationErrors: string[] = [];

    for (const file of toProcess) {
      const check = await validateVideoFileInBrowser(file);
      if (!check.ok) {
        validationErrors.push(check.error);
        continue;
      }

      const localId = `vid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const draft: AdminVideoDraft = {
        localId,
        file,
        fileName: file.name,
        status: 'uploading',
        progress: 0,
        codecWarning: check.meta.codecWarning,
        coverSecond: 0.5,
        video: {
          id: localId,
          provider: 'upload',
          external_id: null,
          external_url: null,
          storage_path: '',
          public_url: '',
          poster_url: '',
          duration_seconds: check.meta.durationSeconds,
          size_bytes: check.meta.sizeBytes,
          mime_type: check.meta.mimeType,
          position: items.length,
        },
      };

      onChange((prev) => [...prev, draft]);
      void uploadSingleDraft(
        localId,
        file,
        check.meta.mimeType,
        check.meta.sizeBytes,
        check.meta.durationSeconds
      );
    }

    if (validationErrors.length > 0) {
      setVideoError(validationErrors.join(' '));
    }
  };

  const handleAddVideoLink = async () => {
    setVideoError(null);
    if (remainingTotalSlots <= 0) {
      setVideoError(
        `Maximum ${MAX_TOTAL_VIDEOS} videos per product. Remove a video first.`
      );
      return;
    }

    const clientCheck = parseVideoLink(linkInput);
    if (!clientCheck.ok) {
      setVideoError(clientCheck.error);
      return;
    }

    setAddingLink(true);
    try {
      const res = await fetch('/api/admin/video-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: linkInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVideoError(data.error || 'Could not add video link.');
        return;
      }

      const linkedVideo = data.video as ProductVideo;

      // Best-effort browser poster capture for direct .mp4/.webm links when CORS permits
      if (linkedVideo.provider === 'file' && !linkedVideo.poster_url && linkedVideo.public_url) {
        const blob = await captureVideoFrameBlob(linkedVideo.public_url, 0.5);
        if (blob) {
          try {
            linkedVideo.poster_url = await uploadPosterBlob(blob);
          } catch {
            // Leave empty if upload fails
          }
        }
      }

      if (linkedVideo.poster_url && linkedVideo.poster_url.includes('supabase.co')) {
        onStorageCreated(linkedVideo);
      }

      const localId = `lnk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const draft: AdminVideoDraft = {
        localId,
        fileName: getVideoDraftDisplayTitle(linkedVideo, items.length),
        previewThumbUrl: linkedVideo.poster_url || undefined,
        status: 'ready',
        progress: 100,
        coverSecond: 0.5,
        video: {
          ...linkedVideo,
          position: items.length,
        },
      };

      onChange((prev) => [...prev, draft]);
      setLinkInput('');
    } catch {
      setVideoError('Network error validating video link.');
    } finally {
      setAddingLink(false);
    }
  };

  const handleCancelOrRemove = (draft: AdminVideoDraft) => {
    const activeXhr = xhrMapRef.current.get(draft.localId);
    if (activeXhr) {
      xhrMapRef.current.delete(draft.localId);
      activeXhr.abort();
    }
    if (draft.previewThumbUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(draft.previewThumbUrl);
    }
    onChange((prev) => prev.filter((d) => d.localId !== draft.localId));
    if (draft.video.storage_path || draft.video.poster_url) {
      onStorageRemoved(draft.video);
    }
  };

  const handleApplyCoverFrame = async (draft: AdminVideoDraft) => {
    const source = draft.file || draft.video.public_url;
    if (!source) return;
    setUpdatingCoverId(draft.localId);
    setVideoError(null);
    try {
      const blob = await captureVideoFrameBlob(source, draft.coverSecond);
      if (!blob) {
        throw new Error(
          'Could not capture frame from this video codec. Try uploading a cover image instead.'
        );
      }
      const nextPosterUrl = await uploadPosterBlob(blob);
      const previousPoster = draft.video.poster_url;
      onChange((prev) =>
        prev.map((d) =>
          d.localId === draft.localId
            ? {
                ...d,
                previewThumbUrl: nextPosterUrl,
                video: { ...d.video, poster_url: nextPosterUrl },
              }
            : d
        )
      );
      if (
        previousPoster &&
        previousPoster !== nextPosterUrl &&
        previousPoster.includes('supabase.co')
      ) {
        void fetch('/api/admin/upload', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: previousPoster }),
        }).catch(() => {});
      }
      setFrameEditorId(null);
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Cover frame update failed.');
    } finally {
      setUpdatingCoverId(null);
    }
  };

  const handleUploadCustomCover = async (draft: AdminVideoDraft, file: File) => {
    setUpdatingCoverId(draft.localId);
    setVideoError(null);
    try {
      const nextPosterUrl = await uploadPosterBlob(file);
      const previousPoster = draft.video.poster_url;
      onChange((prev) =>
        prev.map((d) =>
          d.localId === draft.localId
            ? {
                ...d,
                previewThumbUrl: nextPosterUrl,
                video: { ...d.video, poster_url: nextPosterUrl },
              }
            : d
        )
      );
      if (
        previousPoster &&
        previousPoster !== nextPosterUrl &&
        previousPoster.includes('supabase.co')
      ) {
        void fetch('/api/admin/upload', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: previousPoster }),
        }).catch(() => {});
      }
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Cover image upload failed.');
    } finally {
      setUpdatingCoverId(null);
    }
  };

  const handleMoveVideo = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= items.length) return;
    onChange((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next.map((d, idx) => ({
        ...d,
        video: { ...d.video, position: idx },
      }));
    });
  };

  const atTotalLimit = items.length >= MAX_TOTAL_VIDEOS;
  const atUploadLimit = uploadedCount >= MAX_UPLOADED_VIDEOS;

  return (
    <div className="rounded-xl border border-rg-border bg-rg-blush p-3.5 space-y-3 flex flex-col h-full">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-extrabold text-rg-rosewood">
            Product Videos (optional)
          </p>
          <p className="text-[11px] text-rg-muted">
            Up to {MAX_UPLOADED_VIDEOS} videos, MP4/MOV/WebM, max {MAX_VIDEO_MB} MB each, up to{' '}
            {MAX_VIDEO_SECONDS} seconds
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0 ${
            atTotalLimit
              ? 'bg-amber-100 text-amber-800'
              : 'bg-rg-tile text-rg-accent'
          }`}
        >
          {items.length}/{MAX_TOTAL_VIDEOS} videos
        </span>
      </div>

      {videoError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-2.5 text-xs font-semibold text-red-700"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{videoError}</span>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={async (e) => {
          e.preventDefault();
          setDragOver(false);
          const dropped = Array.from(e.dataTransfer.files ?? []);
          if (dropped.length) await handleSelectedVideos(dropped);
        }}
        className={`rounded-xl border-2 border-dashed p-4 text-center transition-colors min-h-[118px] flex flex-col items-center justify-center gap-2 ${
          dragOver
            ? 'border-rg-accent bg-rg-tile'
            : 'border-rg-border bg-white hover:border-rg-accent'
        }`}
      >
        <Film className="w-5 h-5 text-rg-accent" />
        <p className="text-xs font-bold text-rg-rosewood">
          {atTotalLimit
            ? `Maximum ${MAX_TOTAL_VIDEOS} videos reached (remove one to replace)`
            : atUploadLimit
              ? `Maximum ${MAX_UPLOADED_VIDEOS} uploaded files reached (paste a link below)`
              : 'Drop product videos here or choose files'}
        </p>

        {!atTotalLimit && !atUploadLimit && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold">
              <Video className="w-3.5 h-3.5" />
              <span>Choose videos</span>
              <input
                type="file"
                multiple
                accept="video/mp4,video/webm,video/quicktime"
                className="sr-only"
                onChange={async (e) => {
                  const picked = Array.from(e.target.files ?? []);
                  e.target.value = '';
                  if (picked.length) await handleSelectedVideos(picked);
                }}
              />
            </label>

            <label className="sm:hidden cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rg-border bg-rg-tile text-rg-accent text-xs font-bold">
              <Camera className="w-3.5 h-3.5" />
              <span>Record</span>
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                capture="environment"
                className="sr-only"
                onChange={async (e) => {
                  const picked = Array.from(e.target.files ?? []);
                  e.target.value = '';
                  if (picked.length) await handleSelectedVideos(picked);
                }}
              />
            </label>
          </div>
        )}
      </div>

      {/* Or paste a video link */}
      <div className="rounded-xl border border-rg-border bg-white p-2.5 space-y-1.5">
        <label
          htmlFor="admin-video-link-input"
          className="flex items-center gap-1.5 text-[11px] font-bold text-rg-rosewood"
        >
          <Link2 className="w-3.5 h-3.5 text-rg-accent" />
          <span>Or paste a video link</span>
        </label>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input
            id="admin-video-link-input"
            type="url"
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleAddVideoLink();
              }
            }}
            placeholder="Paste a YouTube, Vimeo or direct .mp4 link"
            disabled={atTotalLimit || addingLink}
            className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-rg-border bg-rg-blush/40 text-xs text-rg-rosewood placeholder:text-rg-muted/80 focus:outline-none focus:border-rg-accent disabled:opacity-50"
          />
          <button
            type="button"
            onClick={() => void handleAddVideoLink()}
            disabled={atTotalLimit || addingLink}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold disabled:opacity-50"
          >
            {addingLink && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{addingLink ? 'Adding...' : 'Add link'}</span>
          </button>
        </div>
      </div>

      <p className="text-[11px] text-rg-muted leading-snug">
        Tip: record in 720p (HD) at 30 fps for 15 to 30 seconds. That is usually under 15 MB.
      </p>

      {items.length > 0 && (
        <div className="space-y-2.5">
          {items.map((draft, idx) => {
            const provider = draft.video.provider || 'upload';
            const isUpload = provider === 'upload';
            const isFileLink = provider === 'file';
            const providerLabel =
              provider === 'youtube'
                ? 'YouTube'
                : provider === 'vimeo'
                  ? 'Vimeo'
                  : provider === 'file'
                    ? 'Link'
                    : null;
            const isLargeLegacyFile =
              isUpload &&
              ((draft.video.size_bytes ?? 0) > MAX_VIDEO_SIZE_BYTES ||
                (draft.video.duration_seconds ?? 0) > MAX_VIDEO_DURATION_SECONDS);
            const thumb = draft.video.poster_url || draft.previewThumbUrl || '';
            const maxDur = Math.max(
              1,
              Math.floor(draft.video.duration_seconds || 10)
            );

            return (
              <div
                key={draft.localId}
                className="rounded-xl border border-rg-border bg-white p-2.5 space-y-2"
              >
                <div className="flex items-start gap-2.5">
                  <div className="relative w-16 h-16 rounded-lg bg-slate-900 border border-rg-border shrink-0 overflow-hidden flex items-center justify-center">
                    {thumb ? (
                      <Image
                        src={thumb}
                        alt={draft.fileName}
                        fill
                        sizes="64px"
                        unoptimized
                        className="object-cover"
                      />
                    ) : (
                      <Film className="w-5 h-5 text-white/70" />
                    )}
                    <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/75 text-white text-[9px] font-bold">
                      {providerLabel || formatVideoDuration(draft.video.duration_seconds)}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-rg-rosewood truncate">
                        {draft.fileName}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleCancelOrRemove(draft)}
                        aria-label={`Remove video ${idx + 1}`}
                        className="p-1 rounded-full bg-red-600 text-white hover:bg-red-700 shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-rg-muted-on-white">
                      {isUpload ? (
                        <>
                          <span>{formatFileSizeMB(draft.video.size_bytes)}</span>
                          <span>·</span>
                          <span>{formatVideoDuration(draft.video.duration_seconds)}</span>
                        </>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-rg-tile text-rg-accent text-[10px] font-extrabold uppercase">
                          {providerLabel}
                        </span>
                      )}

                      {isLargeLegacyFile && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Large file</span>
                        </span>
                      )}

                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                          draft.status === 'ready'
                            ? 'bg-emerald-100 text-emerald-800'
                            : draft.status === 'failed'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {draft.status === 'uploading'
                          ? `Uploading ${draft.progress}%`
                          : draft.status === 'processing'
                            ? 'Processing'
                            : draft.status === 'failed'
                              ? 'Failed'
                              : 'Ready'}
                      </span>
                    </div>

                    {(draft.status === 'uploading' || draft.status === 'processing') && (
                      <div className="space-y-1">
                        <div className="h-1.5 w-full rounded-full bg-rg-tile overflow-hidden">
                          <div
                            className="h-full bg-rg-primary transition-all duration-150"
                            style={{ width: `${draft.progress}%` }}
                          />
                        </div>
                        {draft.status === 'uploading' && (
                          <button
                            type="button"
                            onClick={() => handleCancelOrRemove(draft)}
                            className="text-[11px] font-bold text-red-600 hover:underline"
                          >
                            Cancel upload
                          </button>
                        )}
                      </div>
                    )}

                    {draft.status === 'failed' && (
                      <div className="space-y-1">
                        <p className="text-[11px] text-red-600 font-semibold">
                          {draft.errorMsg || 'Upload failed.'}
                        </p>
                        {draft.file && (
                          <button
                            type="button"
                            onClick={() =>
                              void uploadSingleDraft(
                                draft.localId,
                                draft.file!,
                                draft.video.mime_type || 'video/mp4',
                                draft.video.size_bytes || draft.file!.size,
                                draft.video.duration_seconds || 0
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rg-primary text-white text-[11px] font-bold"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Retry</span>
                          </button>
                        )}
                      </div>
                    )}

                    {draft.codecWarning && (
                      <p className="text-[10px] text-amber-800 font-medium">
                        ⚠ {draft.codecWarning}
                      </p>
                    )}
                  </div>
                </div>

                {draft.status === 'ready' && (
                  <div className="space-y-2 pt-1 border-t border-rg-border/60">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(isUpload || isFileLink) && (
                          <button
                            type="button"
                            onClick={() =>
                              setFrameEditorId((cur) =>
                                cur === draft.localId ? null : draft.localId
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rg-tile hover:bg-rg-border text-rg-accent font-bold"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>Set cover frame</span>
                          </button>
                        )}

                        <label className="cursor-pointer inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rg-border hover:bg-rg-blush text-rg-rosewood font-bold">
                          <ImagePlus className="w-3 h-3" />
                          <span>Upload cover image</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            onChange={async (e) => {
                              const picked = e.target.files?.[0];
                              e.target.value = '';
                              if (picked) await handleUploadCustomCover(draft, picked);
                            }}
                          />
                        </label>
                      </div>

                      {items.length > 1 && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveVideo(idx, idx - 1)}
                            aria-label="Move video earlier"
                            className="p-1 rounded border border-rg-border disabled:opacity-30"
                          >
                            <ArrowLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === items.length - 1}
                            onClick={() => handleMoveVideo(idx, idx + 1)}
                            aria-label="Move video later"
                            className="p-1 rounded border border-rg-border disabled:opacity-30"
                          >
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    {frameEditorId === draft.localId && (isUpload || isFileLink) && (
                      <div className="rounded-lg bg-rg-blush/70 p-2.5 flex items-center gap-2 text-[11px]">
                        <input
                          type="range"
                          min={0}
                          max={maxDur}
                          step={0.5}
                          value={draft.coverSecond}
                          onChange={(e) =>
                            onChange((prev) =>
                              prev.map((d) =>
                                d.localId === draft.localId
                                  ? { ...d, coverSecond: Number(e.target.value) }
                                  : d
                              )
                            )
                          }
                          className="flex-1 accent-rg-accent"
                        />
                        <span className="font-mono font-bold text-rg-rosewood shrink-0">
                          {draft.coverSecond}s
                        </span>
                        <button
                          type="button"
                          disabled={updatingCoverId === draft.localId}
                          onClick={() => void handleApplyCoverFrame(draft)}
                          className="px-2.5 py-1 rounded-lg bg-rg-primary text-white font-bold inline-flex items-center gap-1"
                        >
                          {updatingCoverId === draft.localId && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          <span>Capture</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
