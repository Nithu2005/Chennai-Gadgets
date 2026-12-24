'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Camera, CheckCircle2, Loader2, Plus, Star, X } from 'lucide-react';
import { MAX_REVIEW_PHOTOS } from '@/lib/reviews/photos';

interface ProductReviewFormBoxProps {
  productId: string;
  productName: string;
  defaultCustomerName?: string;
  onSubmitted?: (reviewData: unknown) => void;
  onCancel?: () => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

export function ProductReviewFormBox({
  productId,
  productName,
  defaultCustomerName = '',
  onSubmitted,
  onCancel,
}: ProductReviewFormBoxProps) {
  const [name, setName] = useState(defaultCustomerName);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = MAX_REVIEW_PHOTOS - photos.length;
    if (remaining <= 0) {
      setFeedback({
        type: 'err',
        text: `Maximum ${MAX_REVIEW_PHOTOS} photos per review.`,
      });
      return;
    }

    setUploading(true);
    setFeedback(null);
    const uploaded: string[] = [];

    try {
      for (const file of Array.from(files).slice(0, remaining)) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/reviews/upload', {
          method: 'POST',
          body: fd,
        });
        const data = await res.json();
        if (!res.ok || !data.url) {
          setFeedback({
            type: 'err',
            text: data.error || 'Could not upload photo.',
          });
        } else {
          uploaded.push(String(data.url));
        }
      }
      if (uploaded.length > 0) {
        setPhotos((prev) => [...prev, ...uploaded].slice(0, MAX_REVIEW_PHOTOS));
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error uploading photo.' });
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading || submitting) return;
    setFeedback(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productId,
          customer_name: name,
          rating,
          comment,
          photo_urls: photos,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: 'err',
          text: data.error || 'Unable to submit review.',
        });
        return;
      }

      try {
        const key = 'cg_reviewed_products_v1';
        const prev = JSON.parse(window.localStorage.getItem(key) || '[]') as string[];
        if (!prev.includes(productId)) {
          window.localStorage.setItem(key, JSON.stringify([...prev, productId]));
        }
      } catch {
        // Ignore
      }

      setFeedback({
        type: 'ok',
        text: data.message || 'Review published! Thank you.',
      });
      onSubmitted?.(data.review);
    } catch {
      setFeedback({ type: 'err', text: 'Network error submitting review.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-rg-border bg-white p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-rg-rosewood truncate">
            Rate &amp; Review: {productName}
          </p>
          <p className="text-[11px] text-rg-muted-on-white">
            Give star rating and upload real product photos (like Meesho).
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close review box"
            className="p-1 rounded-full text-rg-muted-on-white hover:bg-rg-tile"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-lg px-3 py-2 text-xs font-bold flex items-center gap-1.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          {feedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your Name *"
          className="px-3 py-2 rounded-xl border border-rg-border bg-rg-blush/35 text-xs sm:text-sm text-rg-rosewood"
        />

        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border border-rg-border bg-rg-blush/35">
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                aria-label={`Rate ${star} stars`}
                className="p-0.5 hover:scale-110 transition-transform"
              >
                <Star
                  className={`w-5 h-5 ${
                    star <= rating
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-rg-border'
                  }`}
                />
              </button>
            ))}
          </div>
          <span className="text-[11px] font-bold text-amber-700 shrink-0">
            {RATING_LABELS[rating]}
          </span>
        </div>
      </div>

      <textarea
        rows={2}
        required
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="How was the product quality? Share your feedback..."
        className="w-full px-3 py-2 rounded-xl border border-rg-border bg-rg-blush/35 text-xs sm:text-sm text-rg-rosewood"
      />

      <div className="rounded-xl border border-dashed border-rg-border bg-rg-blush/30 p-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-rg-rosewood inline-flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-rg-accent" />
            <span>
              Product Photos ({photos.length}/{MAX_REVIEW_PHOTOS})
            </span>
          </span>

          {photos.length < MAX_REVIEW_PHOTOS && (
            <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rg-tile hover:bg-rg-border border border-rg-border text-[11px] font-bold text-rg-rosewood cursor-pointer">
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>{uploading ? 'Uploading...' : 'Add Photos'}</span>
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={uploading}
                onChange={(e) => {
                  void handlePhotoUpload(e.target.files);
                  e.currentTarget.value = '';
                }}
                className="sr-only"
              />
            </label>
          )}
        </div>

        {photos.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {photos.map((src, idx) => (
              <div
                key={`${src}-${idx}`}
                className="relative w-14 h-14 rounded-lg overflow-hidden border border-rg-border bg-white"
              >
                <Image
                  src={src}
                  alt={`Uploaded review photo ${idx + 1}`}
                  fill
                  sizes="56px"
                  className="object-cover"
                />
                <button
                  type="button"
                  onClick={() =>
                    setPhotos((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label="Remove photo"
                  className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/75 text-white flex items-center justify-center"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-xl border border-rg-border text-xs font-bold text-rg-rosewood hover:bg-rg-tile"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting || uploading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold disabled:opacity-60"
        >
          {(submitting || uploading) && (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          )}
          <span>Submit Review</span>
        </button>
      </div>
    </form>
  );
}
