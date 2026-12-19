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
    squareSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-square-1.jpg'),
    desktopSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-desktop-1.jpg'),
    alt: 'Chennai Gadgets — Smart living starts here. Best gadgets. Best prices. Shop now',
  },
  {
    id: 'slide-2',
    mobileSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-banner-2.jpg'),
    squareSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-square-2.jpg'),
    desktopSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-desktop-2.jpg'),
    alt: 'Chennai Gadgets — Feel Every Beat. Deep Bass, Clear Sound, All-Day Comfort. Shop Now',
  },
  {
    id: 'slide-3',
    mobileSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-banner-3.jpg'),
    squareSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-square-3.jpg'),
    desktopSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-desktop-3.jpg'),
    alt: 'Chennai Gadgets — See The Future Clearly. Smart Glasses, Style Meets Technology. Shop Now',
  },
  {
    id: 'slide-4',
    mobileSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-banner-4.jpg'),
    squareSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-square-4.jpg'),
    desktopSrc: path.join(ROOT, 'public', 'images', 'banners', 'hero-desktop-4.jpg'),
    alt: 'Chennai Gadgets — Track Every Step. Heart Rate, Steps, Sleep, Fitness. Shop Now',
  },
];

async function buildRatioBanner(inputBuffer, ratioW, ratioH, maxW, maxH) {
  const meta = await sharp(inputBuffer).metadata();
  const srcW = meta.width || maxW;
  const srcH = meta.height || maxH;

  const maxUnit = Math.floor(
    Math.min(maxW / ratioW, maxH / ratioH, srcW / ratioW, srcH / ratioH)
  );
  const targetW = Math.max(ratioW, maxUnit * ratioW);
  const targetH = Math.max(ratioH, maxUnit * ratioH);

  const srcRatio = srcW / srcH;
  const targetRatio = targetW / targetH;
  if (Math.abs(srcRatio - targetRatio) <= 0.015) {
    if (srcW === targetW && srcH === targetH) {
      return { buffer: await sharp(inputBuffer).rotate().toBuffer(), width: targetW, height: targetH };
    }
    return {
      buffer: await sharp(inputBuffer)
        .rotate()
        .resize(targetW, targetH, { fit: 'fill', kernel: sharp.kernel.lanczos3 })
        .toBuffer(),
      width: targetW,
      height: targetH,
    };
  }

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

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const manifest = [];

  for (const slide of SLIDE_SOURCES) {
    const mobileRaw = fs.readFileSync(slide.mobileSrc);
    const squareRaw = fs.readFileSync(slide.squareSrc);
    const desktopRaw = fs.readFileSync(slide.desktopSrc);

    // 4:5 fallback
    const mobLarge = await buildRatioBanner(mobileRaw, 4, 5, 1296, 1620);
    const mob720 = await buildRatioBanner(mobileRaw, 4, 5, 720, 900);
    await sharp(mobLarge.buffer).webp({ quality: 92 }).toFile(path.join(OUT_DIR, `${slide.id}-mobile.webp`));
    await sharp(mobLarge.buffer).jpeg({ quality: 92, mozjpeg: true }).toFile(path.join(OUT_DIR, `${slide.id}-mobile.jpg`));
    await sharp(mob720.buffer).webp({ quality: 92 }).toFile(path.join(OUT_DIR, `${slide.id}-mobile-720.webp`));
    await sharp(mob720.buffer).jpeg({ quality: 92, mozjpeg: true }).toFile(path.join(OUT_DIR, `${slide.id}-mobile-720.jpg`));

    // 1:1 square mobile (non-upscaled + 720x720)
    const sqLarge = await buildRatioBanner(squareRaw, 1, 1, 1200, 1200);
    const sq720 = await buildRatioBanner(squareRaw, 1, 1, 720, 720);
    await sharp(sqLarge.buffer).webp({ quality: 92 }).toFile(path.join(OUT_DIR, `${slide.id}-square.webp`));
    await sharp(sqLarge.buffer).jpeg({ quality: 92, mozjpeg: true }).toFile(path.join(OUT_DIR, `${slide.id}-square.jpg`));
    await sharp(sq720.buffer).webp({ quality: 92 }).toFile(path.join(OUT_DIR, `${slide.id}-square-720.webp`));
    await sharp(sq720.buffer).jpeg({ quality: 92, mozjpeg: true }).toFile(path.join(OUT_DIR, `${slide.id}-square-720.jpg`));

    // 2:1 desktop
    const deskLarge = await buildRatioBanner(desktopRaw, 2, 1, 1920, 960);
    await sharp(deskLarge.buffer).webp({ quality: 92 }).toFile(path.join(OUT_DIR, `${slide.id}-desktop.webp`));
    await sharp(deskLarge.buffer).jpeg({ quality: 92, mozjpeg: true }).toFile(path.join(OUT_DIR, `${slide.id}-desktop.jpg`));

    const blurBuf = await sharp(sq720.buffer)
      .resize(24, 24, { fit: 'cover' })
      .webp({ quality: 60 })
      .toBuffer();

    console.log(
      `${slide.id}: square=${sqLarge.width}x${sqLarge.height} & 720, mobile45=${mobLarge.width}x${mobLarge.height}, desktop=${deskLarge.width}x${deskLarge.height}`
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
      squareWebp: `/hero/${slide.id}-square.webp`,
      squareWebp720: `/hero/${slide.id}-square-720.webp`,
      squareJpg: `/hero/${slide.id}-square.jpg`,
      squareJpg720: `/hero/${slide.id}-square-720.jpg`,
      squareWidth: sqLarge.width,
      squareHeight: sqLarge.height,
      desktopWebp: `/hero/${slide.id}-desktop.webp`,
      desktopJpg: `/hero/${slide.id}-desktop.jpg`,
      desktopWidth: deskLarge.width,
      desktopHeight: deskLarge.height,
      desktopAutoGenerated: false,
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
  squareWebp: string;
  squareWebp720: string;
  squareJpg: string;
  squareJpg720: string;
  squareWidth: number;
  squareHeight: number;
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
      s.squareWebp === imageUrl ||
      s.squareWebp720 === imageUrl ||
      s.desktopWebp === imageUrl ||
      s.desktopJpg === imageUrl
  );
}
`;

  fs.writeFileSync(META_OUT, tsContent, 'utf8');
  console.log(`Generated ${manifest.length} square (1:1), 4:5, and 2:1 hero slides in /public/hero/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
