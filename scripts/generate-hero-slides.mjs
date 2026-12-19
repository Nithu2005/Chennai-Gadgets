import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'hero');
const META_OUT = path.join(ROOT, 'src', 'lib', 'heroSlides.ts');

const SLIDE_SOURCES = [
  {
    id: 'slide-1',
    mobileSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-banner-1.jpg'),
    desktopSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-desktop-1.jpg'),
    alt: 'Chennai Gadgets — Smart living starts here. Best gadgets. Best prices. Shop now',
  },
  {
    id: 'slide-2',
    mobileSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-banner-2.jpg'),
    desktopSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-desktop-2.jpg'),
    alt: 'Chennai Gadgets — Feel Every Beat. Deep Bass, Clear Sound, All-Day Comfort. Shop Now',
  },
  {
    id: 'slide-3',
    mobileSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-banner-3.jpg'),
    desktopSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-desktop-3.jpg'),
    alt: 'Chennai Gadgets — See The Future Clearly. Smart Glasses, Style Meets Technology. Shop Now',
  },
  {
    id: 'slide-4',
    mobileSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-banner-4.jpg'),
    desktopSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-desktop-4.jpg'),
    alt: 'Chennai Gadgets — Track Every Step. Heart Rate, Steps, Sleep, Fitness. Shop Now',
  },
];

/**
 * Generates an exact integer ratio banner (4:5 mobile or 2:1 desktop)
 * without cropping or upscaling past the source resolution.
 */
async function buildRatioBanner(inputBuffer, ratioW, ratioH, maxW, maxH) {
  const meta = await sharp(inputBuffer).metadata();
  const srcW = meta.width || maxW;
  const srcH = meta.height || maxH;

  const maxUnit = Math.floor(
    Math.min(maxW / ratioW, maxH / ratioH, srcW / ratioW, srcH / ratioH)
  );
  const targetW = Math.max(ratioW, maxUnit * ratioW);
  const targetH = Math.max(ratioH, maxUnit * ratioH);

  // If already exact ratio (2:1 or 4:5), keep pixel-clean resize/original without cropping
  const srcRatio = srcW / srcH;
  const targetRatio = targetW / targetH;
  if (Math.abs(srcRatio - targetRatio) <= 0.015) {
    if (srcW === targetW && srcH === targetH) {
      return { buffer: await sharp(inputBuffer).rotate().toBuffer(), width: targetW, height: targetH };
    }
    return {
      buffer: await sharp(inputBuffer)
        .rotate()
        .resize(targetW, targetH, {
          fit: 'fill',
          kernel: sharp.kernel.lanczos3,
        })
        .toBuffer(),
      width: targetW,
      height: targetH,
    };
  }

  // Fallback for non-matching aspect ratio: blurred cover backdrop + centered full-height/inside foreground
  const overW = targetW + 24;
  const overH = targetH + 24;
  const blurredBg = await sharp(inputBuffer)
    .rotate()
    .resize(overW, overH, { fit: 'cover', position: 'centre', kernel: sharp.kernel.lanczos3 })
    .blur(20)
    .extract({ left: 12, top: 12, width: targetW, height: targetH })
    .toBuffer();

  const fgBuf = await sharp(inputBuffer)
    .rotate()
    .resize(targetW, targetH, {
      fit: 'inside',
      withoutEnlargement: true,
      kernel: sharp.kernel.lanczos3,
    })
    .toBuffer();

  return {
    buffer: await sharp(blurredBg).composite([{ input: fgBuf, gravity: 'center' }]).toBuffer(),
    width: targetW,
    height: targetH,
  };
}

/**
 * Generates an auto-extended 1920x960 (2:1) desktop banner from a portrait 4:5 image
 * using mirrored, heavily blurred side strips with a 40px feathered join (zero bars, zero seam).
 */
async function buildAutoDesktopFromPortrait(portraitBuffer, targetW = 1920, targetH = 960) {
  const portraitFit = await sharp(portraitBuffer)
    .rotate()
    .resize(Math.round((targetH * 4) / 5), targetH, {
      fit: 'contain',
      kernel: sharp.kernel.lanczos3,
    })
    .toBuffer();

  const blurredBase = await sharp(portraitBuffer)
    .rotate()
    .flop()
    .resize(targetW, targetH, { fit: 'cover', position: 'centre', kernel: sharp.kernel.lanczos3 })
    .blur(36)
    .toBuffer();

  return sharp(blurredBase)
    .composite([{ input: portraitFit, gravity: 'center' }])
    .toBuffer();
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const manifest = [];

  for (const slide of SLIDE_SOURCES) {
    if (!fs.existsSync(slide.mobileSrc)) {
      throw new Error(`Missing mobile hero banner: ${slide.mobileSrc}`);
    }
    const mobileRaw = fs.readFileSync(slide.mobileSrc);
    const hasDesktopSrc = fs.existsSync(slide.desktopSrc);
    const desktopRaw = hasDesktopSrc
      ? fs.readFileSync(slide.desktopSrc)
      : await buildAutoDesktopFromPortrait(mobileRaw, 1920, 960);

    // Mobile 4:5 (full native non-upscaled + 720x900)
    const mobLarge = await buildRatioBanner(mobileRaw, 4, 5, 1296, 1620);
    const mob720 = await buildRatioBanner(mobileRaw, 4, 5, 720, 900);

    await sharp(mobLarge.buffer).webp({ quality: 92 }).toFile(path.join(OUT_DIR, `${slide.id}-mobile.webp`));
    await sharp(mobLarge.buffer).jpeg({ quality: 92, mozjpeg: true }).toFile(path.join(OUT_DIR, `${slide.id}-mobile.jpg`));
    await sharp(mob720.buffer).webp({ quality: 92 }).toFile(path.join(OUT_DIR, `${slide.id}-mobile-720.webp`));
    await sharp(mob720.buffer).jpeg({ quality: 92, mozjpeg: true }).toFile(path.join(OUT_DIR, `${slide.id}-mobile-720.jpg`));

    // Desktop 2:1 (full native non-upscaled)
    const deskLarge = await buildRatioBanner(desktopRaw, 2, 1, 1920, 960);
    await sharp(deskLarge.buffer).webp({ quality: 92 }).toFile(path.join(OUT_DIR, `${slide.id}-desktop.webp`));
    await sharp(deskLarge.buffer).jpeg({ quality: 92, mozjpeg: true }).toFile(path.join(OUT_DIR, `${slide.id}-desktop.jpg`));

    const blurBuf = await sharp(mob720.buffer)
      .resize(24, 30, { fit: 'cover' })
      .webp({ quality: 60 })
      .toBuffer();

    console.log(
      `${slide.id}: mobile=${mobLarge.width}x${mobLarge.height} & ${mob720.width}x${mob720.height}, desktop=${deskLarge.width}x${deskLarge.height} (auto=${!hasDesktopSrc})`
    );

    manifest.push({
      id: slide.id,
      alt: slide.alt,
      mobileWebpLarge: `/hero/${slide.id}-mobile.webp`,
      mobileWebp720: `/hero/${slide.id}-mobile-720.webp`,
      mobileJpgLarge: `/hero/${slide.id}-mobile.jpg`,
      mobileJpg720: `/hero/${slide.id}-mobile-720.jpg`,
      mobileWidth: mobLarge.width,
      mobileHeight: mobLarge.height,
      desktopWebp: `/hero/${slide.id}-desktop.webp`,
      desktopJpg: `/hero/${slide.id}-desktop.jpg`,
      desktopWidth: deskLarge.width,
      desktopHeight: deskLarge.height,
      desktopAutoGenerated: !hasDesktopSrc,
      blurDataURL: `data:image/webp;base64,${blurBuf.toString('base64')}`,
    });
  }

  const tsContent = `// Auto-generated by scripts/generate-hero-slides.mjs — do not edit manually.
export interface HeroSlideAsset {
  id: string;
  alt: string;
  mobileWebpLarge: string;
  mobileWebp720: string;
  mobileJpgLarge: string;
  mobileJpg720: string;
  mobileWidth: number;
  mobileHeight: number;
  desktopWebp: string;
  desktopJpg: string;
  desktopWidth: number;
  desktopHeight: number;
  desktopAutoGenerated: boolean;
  blurDataURL: string;
}

export const HERO_SLIDE_ASSETS: HeroSlideAsset[] = ${JSON.stringify(manifest, null, 2)};

export function getHeroSlideAsset(imageUrl: string): HeroSlideAsset | undefined {
  return HERO_SLIDE_ASSETS.find(
    (s) =>
      s.mobileWebpLarge === imageUrl ||
      s.mobileWebp720 === imageUrl ||
      s.mobileJpgLarge === imageUrl ||
      s.desktopWebp === imageUrl ||
      s.desktopJpg === imageUrl
  );
}
`;

  fs.writeFileSync(META_OUT, tsContent, 'utf8');
  console.log(`Generated ${manifest.length} mobile (4:5) + desktop (2:1) hero slides in /public/hero/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
