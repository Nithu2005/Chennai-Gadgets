'use client';

import React from 'react';
import Image from 'next/image';
import { Play } from 'lucide-react';
import {
  getVimeoEmbedUrl,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
} from '@/lib/video/links';
import type { ProductVideo } from '@/types/product';

interface ProductGalleryVideoProps {
  video: ProductVideo;
  productName: string;
  fallbackPosterUrl: string;
  slideKey: string;
  isActiveEmbed: boolean;
  onActivateEmbed: (slideKey: string) => void;
  videoRefCallback: (el: HTMLVideoElement | null) => void;
  isUnplayable: boolean;
  onVideoError: () => void;
}

export function getVideoThumbnailPoster(
  video: ProductVideo,
  fallbackPosterUrl: string
): string {
  if (video.poster_url) return video.poster_url;
  if (video.provider === 'youtube' && video.external_id) {
    return getYouTubeThumbnailUrl(video.external_id) || fallbackPosterUrl;
  }
  return fallbackPosterUrl;
}

export function ProductGalleryVideo({
  video,
  productName,
  fallbackPosterUrl,
  slideKey,
  isActiveEmbed,
  onActivateEmbed,
  videoRefCallback,
  isUnplayable,
  onVideoError,
}: ProductGalleryVideoProps) {
  const provider = video.provider || 'upload';
  const poster = getVideoThumbnailPoster(video, fallbackPosterUrl);

  // YouTube & Vimeo: privacy-first click-to-load facade until tapped
  if (provider === 'youtube' || provider === 'vimeo') {
    const embedUrl =
      provider === 'youtube'
        ? getYouTubeEmbedUrl(video.external_id || '')
        : getVimeoEmbedUrl(video.external_id || '');
    const providerLabel = provider === 'youtube' ? 'YouTube' : 'Vimeo';

    if (!embedUrl) {
      return (
        <div className="p-6 text-center text-white text-xs">
          Invalid video link.
        </div>
      );
    }

    if (isActiveEmbed) {
      return (
        <iframe
          src={embedUrl}
          title={`${productName} ${providerLabel} video`}
          loading="lazy"
          allow="autoplay; fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
          className="w-full h-full border-0 bg-black"
        />
      );
    }

    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onActivateEmbed(slideKey);
        }}
        aria-label={`Play ${providerLabel} video for ${productName}`}
        className="group relative w-full h-full bg-black flex items-center justify-center cursor-pointer"
      >
        {poster && (
          <Image
            src={poster}
            alt={`${productName} ${providerLabel} video cover`}
            fill
            quality={85}
            sizes="(max-width: 1024px) 100vw, 600px"
            className="object-contain opacity-90 group-hover:opacity-100 transition-opacity"
          />
        )}
        <span className="relative z-10 flex flex-col items-center gap-2">
          <span className="w-16 h-16 rounded-full bg-white/95 text-rg-primary shadow-xl flex items-center justify-center group-hover:scale-105 transition-transform">
            <Play className="w-7 h-7 fill-rg-primary ml-1" />
          </span>
          <span className="px-3 py-1 rounded-full bg-black/75 text-white text-xs font-bold">
            Tap to play {providerLabel} video
          </span>
        </span>
      </button>
    );
  }

  // Uploaded file OR external direct .mp4/.webm/.mov link
  const videoSrc =
    provider === 'file' ? video.external_url || video.public_url : video.public_url;

  if (isUnplayable || !videoSrc) {
    return (
      <div className="p-6 text-center text-white space-y-2 max-w-xs">
        <p className="text-sm font-bold">
          Video format not playable in this browser
        </p>
        <p className="text-xs text-white/75">
          Some MOV / HEVC files only play on Apple Safari. Please view the product photos or ask us on WhatsApp.
        </p>
      </div>
    );
  }

  return (
    <video
      ref={videoRefCallback}
      src={videoSrc}
      poster={poster || undefined}
      controls
      playsInline
      loop={false}
      preload="none"
      onError={onVideoError}
      className="w-full h-full object-contain bg-black"
    />
  );
}
