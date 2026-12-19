export interface CompressedImageResult {
  file: File;
  originalWidth: number;
  originalHeight: number;
  isLowResolution: boolean;
  isWrongAspectRatio?: boolean;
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
      const isLowResolution = w > 0 && h > 0 && Math.min(w, h) < 800;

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

/**
 * Process a hero banner upload into an exact 1600x800 (2:1) frame.
 * Already ~2:1 banners fill cleanly edge-to-edge; other ratios use fit: contain
 * centred over a blurred cover copy of the same banner. Warns when width < 1200px.
 */
/**
 * Process a hero banner upload into an exact 4:5 (max 1296x1620) WebP file
 * using fit: contain (never cropped, never stretched, never upscaled).
 * Reports width < 1000px and non-4:5 aspect ratios for admin warnings.
 */
export async function processHeroBannerFile(
  file: File,
  targetW = 1296,
  targetH = 1620,
  quality = 0.92
): Promise<CompressedImageResult> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/')) {
    return {
      file,
      originalWidth: 0,
      originalHeight: 0,
      isLowResolution: false,
      isWrongAspectRatio: false,
    };
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const { naturalWidth: w, naturalHeight: h } = img;
      const isLowResolution = w > 0 && w < 1000;
      const srcRatio = h > 0 ? w / h : 0;
      const isWrongAspectRatio = w > 0 && h > 0 && Math.abs(srcRatio - 0.8) > 0.04;

      if (!w || !h) {
        resolve({
          file,
          originalWidth: 0,
          originalHeight: 0,
          isLowResolution: false,
          isWrongAspectRatio: false,
        });
        return;
      }

      // Snap cleanly to exact 4:5 without upscaling past source width
      const clampedW = Math.min(targetW, Math.max(w, 400));
      const outW = Math.max(4, Math.floor(clampedW / 4) * 4);
      const outH = Math.round((outW * 5) / 4);

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          file,
          originalWidth: w,
          originalHeight: h,
          isLowResolution,
          isWrongAspectRatio,
        });
        return;
      }

      // Blurred matching backdrop + centered contain foreground (zero crop, zero stretch, zero upscale)
      const coverScale = Math.max(outW / w, outH / h) * 1.08;
      const bgW = Math.round(w * coverScale);
      const bgH = Math.round(h * coverScale);
      ctx.save();
      ctx.filter = 'blur(24px)';
      ctx.drawImage(
        img,
        Math.floor((outW - bgW) / 2),
        Math.floor((outH - bgH) / 2),
        bgW,
        bgH
      );
      ctx.restore();

      const containScale = Math.min(1, outW / w, outH / h);
      const drawW = Math.max(1, Math.round(w * containScale));
      const drawH = Math.max(1, Math.round(h * containScale));
      ctx.drawImage(
        img,
        Math.floor((outW - drawW) / 2),
        Math.floor((outH - drawH) / 2),
        drawW,
        drawH
      );

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve({
              file,
              originalWidth: w,
              originalHeight: h,
              isLowResolution,
              isWrongAspectRatio,
            });
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'hero-banner';
          resolve({
            file: new File([blob], `${baseName}-${outW}x${outH}.webp`, {
              type: 'image/webp',
              lastModified: Date.now(),
            }),
            originalWidth: w,
            originalHeight: h,
            isLowResolution,
            isWrongAspectRatio,
          });
        },
        'image/webp',
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({
        file,
        originalWidth: 0,
        originalHeight: 0,
        isLowResolution: false,
        isWrongAspectRatio: false,
      });
    };

    img.src = objectUrl;
  });
}

/**
 * Process a desktop hero banner upload into an exact 2:1 (up to 1920x960) WebP file
 * without stretching or upscaling. Reports ratio !== 2:1 and width < 1200px.
 */
export async function processDesktopHeroBannerFile(
  file: File,
  targetW = 1920,
  targetH = 960,
  quality = 0.92
): Promise<CompressedImageResult> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/')) {
    return {
      file,
      originalWidth: 0,
      originalHeight: 0,
      isLowResolution: false,
      isWrongAspectRatio: false,
    };
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const { naturalWidth: w, naturalHeight: h } = img;
      const isLowResolution = w > 0 && w < 1200;
      const srcRatio = h > 0 ? w / h : 0;
      const isWrongAspectRatio = w > 0 && h > 0 && Math.abs(srcRatio - 2.0) > 0.05;

      if (!w || !h) {
        resolve({ file, originalWidth: 0, originalHeight: 0, isLowResolution: false, isWrongAspectRatio: false });
        return;
      }

      const outW = Math.min(targetW, Math.max(w, 800));
      const evenW = outW % 2 === 0 ? outW : outW - 1;
      const outH = Math.round(evenW / 2);

      const canvas = document.createElement('canvas');
      canvas.width = evenW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ file, originalWidth: w, originalHeight: h, isLowResolution, isWrongAspectRatio });
        return;
      }

      if (!isWrongAspectRatio) {
        ctx.drawImage(img, 0, 0, evenW, outH);
      } else {
        // Mirrored blurred backdrop + full-height center contain with 40px feathered join
        const centerW = Math.round(outH * (w / h));
        const centerX = Math.floor((evenW - centerW) / 2);

        ctx.save();
        ctx.filter = 'blur(32px)';
        ctx.translate(evenW, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, evenW, outH);
        ctx.restore();

        // Feather join onto an offscreen canvas for smooth 40px edges
        const fg = document.createElement('canvas');
        fg.width = centerW;
        fg.height = outH;
        const fgCtx = fg.getContext('2d');
        if (fgCtx) {
          fgCtx.drawImage(img, 0, 0, centerW, outH);
          fgCtx.globalCompositeOperation = 'destination-in';
          const grad = fgCtx.createLinearGradient(0, 0, centerW, 0);
          const featherFrac = Math.min(0.15, 40 / Math.max(1, centerW));
          grad.addColorStop(0, 'rgba(0,0,0,0)');
          grad.addColorStop(featherFrac, 'rgba(0,0,0,1)');
          grad.addColorStop(1 - featherFrac, 'rgba(0,0,0,1)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          fgCtx.fillStyle = grad;
          fgCtx.fillRect(0, 0, centerW, outH);
          ctx.drawImage(fg, centerX, 0);
        } else {
          ctx.drawImage(img, centerX, 0, centerW, outH);
        }
      }

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve({ file, originalWidth: w, originalHeight: h, isLowResolution, isWrongAspectRatio });
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'hero-desktop';
          resolve({
            file: new File([blob], `${baseName}-${evenW}x${outH}.webp`, {
              type: 'image/webp',
              lastModified: Date.now(),
            }),
            originalWidth: w,
            originalHeight: h,
            isLowResolution,
            isWrongAspectRatio,
          });
        },
        'image/webp',
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ file, originalWidth: 0, originalHeight: 0, isLowResolution: false, isWrongAspectRatio: false });
    };

    img.src = objectUrl;
  });
}

/**
 * Auto-extend a portrait 4:5 banner into a 1920x960 (2:1) desktop banner
 * with mirrored blurred edges and a 40px feathered join.
 */
export async function generateAutoDesktopBannerFromMobile(
  mobileFile: File
): Promise<File> {
  const res = await processDesktopHeroBannerFile(mobileFile, 1920, 960, 0.92);
  return res.file;
}

/**
 * Process a square mobile hero banner upload into 1:1 (up to 1200x1200) WebP
 * at quality 92 without upscaling or stretching. Reports ratio !== 1:1 and width < 800px.
 */
export async function processSquareHeroBannerFile(
  file: File,
  targetSize = 1200,
  quality = 0.92
): Promise<CompressedImageResult> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/')) {
    return {
      file,
      originalWidth: 0,
      originalHeight: 0,
      isLowResolution: false,
      isWrongAspectRatio: false,
    };
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const { naturalWidth: w, naturalHeight: h } = img;
      const isLowResolution = w > 0 && w < 800;
      const srcRatio = h > 0 ? w / h : 0;
      const isWrongAspectRatio = w > 0 && h > 0 && Math.abs(srcRatio - 1.0) > 0.05;

      if (!w || !h) {
        resolve({
          file,
          originalWidth: 0,
          originalHeight: 0,
          isLowResolution: false,
          isWrongAspectRatio: false,
        });
        return;
      }

      const outSize = Math.min(targetSize, Math.max(400, w));
      const canvas = document.createElement('canvas');
      canvas.width = outSize;
      canvas.height = outSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          file,
          originalWidth: w,
          originalHeight: h,
          isLowResolution,
          isWrongAspectRatio,
        });
        return;
      }

      if (!isWrongAspectRatio) {
        ctx.drawImage(img, 0, 0, outSize, outSize);
      } else {
        const coverScale = Math.max(outSize / w, outSize / h) * 1.08;
        const bgW = Math.round(w * coverScale);
        const bgH = Math.round(h * coverScale);
        ctx.save();
        ctx.filter = 'blur(24px)';
        ctx.drawImage(
          img,
          Math.floor((outSize - bgW) / 2),
          Math.floor((outSize - bgH) / 2),
          bgW,
          bgH
        );
        ctx.restore();

        const containScale = Math.min(1, outSize / w, outSize / h);
        const drawW = Math.max(1, Math.round(w * containScale));
        const drawH = Math.max(1, Math.round(h * containScale));
        ctx.drawImage(
          img,
          Math.floor((outSize - drawW) / 2),
          Math.floor((outSize - drawH) / 2),
          drawW,
          drawH
        );
      }

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve({
              file,
              originalWidth: w,
              originalHeight: h,
              isLowResolution,
              isWrongAspectRatio,
            });
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'hero-square';
          resolve({
            file: new File([blob], `${baseName}-${outSize}x${outSize}.webp`, {
              type: 'image/webp',
              lastModified: Date.now(),
            }),
            originalWidth: w,
            originalHeight: h,
            isLowResolution,
            isWrongAspectRatio,
          });
        },
        'image/webp',
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({
        file,
        originalWidth: 0,
        originalHeight: 0,
        isLowResolution: false,
        isWrongAspectRatio: false,
      });
    };

    img.src = objectUrl;
  });
}
