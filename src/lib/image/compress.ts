export interface CompressedImageResult {
  file: File;
  originalWidth: number;
  originalHeight: number;
  isLowResolution: boolean;
}

/**
 * Compress an image file in the browser up to maxDimension (1600px) at ~85% quality.
 * Also reports original dimensions so admin can warn when < 800px.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1600,
  quality = 0.85
): Promise<CompressedImageResult> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/')) {
    return {
      file,
      originalWidth: 0,
      originalHeight: 0,
      isLowResolution: false,
    };
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const { naturalWidth: w, naturalHeight: h } = img;
      const isLowResolution = w > 0 && h > 0 && Math.max(w, h) < 800;

      if (!w || !h) {
        resolve({ file, originalWidth: 0, originalHeight: 0, isLowResolution: false });
        return;
      }

      const scale = Math.min(1, maxDimension / Math.max(w, h));
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ file, originalWidth: w, originalHeight: h, isLowResolution });
        return;
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const outputMime =
        file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
      const outputExt = outputMime === 'image/webp' ? 'webp' : 'jpg';

      canvas.toBlob(
        (blob) => {
          if (!blob || (scale === 1 && blob.size >= file.size)) {
            resolve({ file, originalWidth: w, originalHeight: h, isLowResolution });
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'product';
          resolve({
            file: new File([blob], `${baseName}.${outputExt}`, {
              type: outputMime,
              lastModified: Date.now(),
            }),
            originalWidth: w,
            originalHeight: h,
            isLowResolution,
          });
        },
        outputMime,
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ file, originalWidth: 0, originalHeight: 0, isLowResolution: false });
    };

    img.src = objectUrl;
  });
}
