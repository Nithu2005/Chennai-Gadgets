import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'hero');
const META_OUT = path.join(ROOT, 'src', 'lib', 'heroSlides.ts');

const TARGET_LARGE_W = 1024;
const TARGET_LARGE_H = 512;
const TARGET_MOBILE_W = 800;
const TARGET_MOBILE_H = 400;

const SLIDE_SOURCES = [
  {
    id: 'slide-1',
    src: path.join(ROOT, 'public', 'images', 'banners', 'hero-banner-1.jpg'),
    alt: 'Chennai Gadgets — Smart Living Starts Here. Best Gadgets. Best Prices., Shop Now',
  },
  {
    id: 'slide-2',
    src: path.join(ROOT, 'public', 'images', 'banners', 'hero-banner-2.jpg'),
    alt: 'Chennai Gadgets Time to Upgrade Your Style — Watches and Mobile Accessories Online Shopping Store, Shop Now',
  },
  {
    id: 'slide-3',
    src: path.join(ROOT, 'public', 'images', 'banners', 'hero-banner-3.jpg'),
    alt: 'Chennai Gadgets Trendy Watches for Every Style — rose gold watch, @chennai___gadgets, 7305 14 24 34, Shop Now',
  },
  {
    id: 'slide-4',
    src: path.join(ROOT, 'public', 'images', 'banners', 'hero-banner-4.jpg'),
    alt: 'Chennai Gadgets — Watches, Headphones, Chargers and Mobile Accessories, Shop Now',
  },
];

/**
 * Generates an exact 2:1 (targetW x targetH) banner frame:
 * - Already 2:1 banners fill edge-to-edge cleanly with no empty bars.
 * - Non-2:1 banners (e.g. 16:9) use fit: contain centered over a blurred,
 *   oversized copy of the same banner so small side margins blend seamlessly.
 */
async function buildTwoByOneBanner(inputBuffer, targetW, targetH) {
  const meta = await sharp(inputBuffer).metadata();
  const srcW = meta.width || targetW;
  const srcH = meta.height || targetH;
  const targetRatio = targetW / targetH;
  const srcRatio = srcW / srcH;

  // Already ~2:1: keep untouched proportions, exact 2:1 frame with zero bars
  if (Math.abs(srcRatio - targetRatio) <= 0.04) {
    if (srcW === targetW && srcH === targetH) {
      return sharp(inputBuffer).rotate().toBuffer();
    }
    return sharp(inputBuffer)
      .rotate()
      .resize(targetW, targetH, {
        fit: 'cover',
        position: 'centre',
        kernel: sharp.kernel.lanczos3,
      })
      .toBuffer();
  }

  // Non-2:1 (e.g. 16:9): fit: contain over blurred oversized copy of same banner
  const overW = Math.round(targetW * 1.16);
  const overH = Math.round(targetH * 1.16);
  const extractLeft = Math.floor((overW - targetW) / 2);
  const extractTop = Math.floor((overH - targetH) / 2);

  const blurredBg = await sharp(inputBuffer)
    .rotate()
    .resize(overW, overH, {
      fit: 'cover',
      position: 'centre',
      kernel: sharp.kernel.lanczos3,
    })
    .blur(26)
    .extract({ left: extractLeft, top: extractTop, width: targetW, height: targetH })
    .toBuffer();

  const fgBuf = await sharp(inputBuffer)
    .rotate()
    .resize(targetW, targetH, {
      fit: 'inside',
      kernel: sharp.kernel.lanczos3,
    })
    .toBuffer();

  return sharp(blurredBg)
    .composite([{ input: fgBuf, gravity: 'center' }])
    .toBuffer();
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const manifest = [];

  for (const slide of SLIDE_SOURCES) {
    if (!fs.existsSync(slide.src)) {
      throw new Error(`Missing source hero banner: ${slide.src}`);
    }

    const rawBuffer = fs.readFileSync(slide.src);
    const meta = await sharp(rawBuffer).metadata();

    const canvas1600 = await buildTwoByOneBanner(
      rawBuffer,
      TARGET_LARGE_W,
      TARGET_LARGE_H
    );
    const canvas800 = await buildTwoByOneBanner(
      rawBuffer,
      TARGET_MOBILE_W,
      TARGET_MOBILE_H
    );

    const webp1600Path = path.join(OUT_DIR, `${slide.id}.webp`);
    const jpg1600Path = path.join(OUT_DIR, `${slide.id}.jpg`);
    const webp800Path = path.join(OUT_DIR, `${slide.id}-800.webp`);
    const jpg800Path = path.join(OUT_DIR, `${slide.id}-800.jpg`);

    await sharp(canvas1600).webp({ quality: 92 }).toFile(webp1600Path);
    await sharp(canvas1600).jpeg({ quality: 92, mozjpeg: true }).toFile(jpg1600Path);
    await sharp(canvas800).webp({ quality: 92 }).toFile(webp800Path);
    await sharp(canvas800).jpeg({ quality: 92, mozjpeg: true }).toFile(jpg800Path);

    const blurBuffer = await sharp(canvas800)
      .resize(32, 16, { fit: 'cover' })
      .webp({ quality: 60 })
      .toBuffer();

    const check1600 = await sharp(webp1600Path).metadata();
    const check800 = await sharp(webp800Path).metadata();
    console.log(
      `${slide.id}: source=${meta.width}x${meta.height} -> 1600=${check1600.width}x${check1600.height}, 800=${check800.width}x${check800.height}`
    );

    manifest.push({
      id: slide.id,
      alt: slide.alt,
      webp1600: `/hero/${slide.id}.webp`,
      webp800: `/hero/${slide.id}-800.webp`,
      jpg1600: `/hero/${slide.id}.jpg`,
      jpg800: `/hero/${slide.id}-800.jpg`,
      width: TARGET_LARGE_W,
      height: TARGET_LARGE_H,
      blurDataURL: `data:image/webp;base64,${blurBuffer.toString('base64')}`,
    });
  }

  const tsContent = `// Auto-generated by scripts/generate-hero-slides.mjs — do not edit manually.
export interface HeroSlideAsset {
  id: string;
  alt: string;
  webp1600: string;
  webp800: string;
  jpg1600: string;
  jpg800: string;
  width: number;
  height: number;
  blurDataURL: string;
}

export const HERO_SLIDE_ASSETS: HeroSlideAsset[] = ${JSON.stringify(manifest, null, 2)};

export function getHeroSlideAsset(imageUrl: string): HeroSlideAsset | undefined {
  return HERO_SLIDE_ASSETS.find(
    (s) => s.webp1600 === imageUrl || s.jpg1600 === imageUrl || s.webp800 === imageUrl
  );
}
`;

  fs.writeFileSync(META_OUT, tsContent, 'utf8');
  console.log(`Generated ${manifest.length} 2:1 hero banners in /public/hero/ and ${META_OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
