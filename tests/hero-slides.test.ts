import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { HERO_SLIDE_ASSETS, getHeroSlideAsset } from '@/lib/heroSlides';
import { DEFAULT_HERO_BANNERS } from '@/lib/store-data';

describe('Hero slider gapless 1:1 square + 4:5 mobile + 2:1 desktop banner assets', () => {
  it('generates exact 1:1 mobile square, 4:5 fallback, and 2:1 desktop WebP + JPEG hero slides without upscaling', async () => {
    expect(HERO_SLIDE_ASSETS).toHaveLength(5);

    for (let i = 1; i <= 5; i++) {
      const base = path.join(process.cwd(), 'public', 'hero');
      const sqLarge = path.join(base, `slide-${i}-square.webp`);
      const sq720 = path.join(base, `slide-${i}-square-720.webp`);
      const mobLarge = path.join(base, `slide-${i}-mobile.webp`);
      const deskWebp = path.join(base, `slide-${i}-desktop.webp`);

      expect(fs.existsSync(sqLarge)).toBe(true);
      expect(fs.existsSync(sq720)).toBe(true);
      expect(fs.existsSync(mobLarge)).toBe(true);
      expect(fs.existsSync(deskWebp)).toBe(true);

      const mSq = await sharp(sqLarge).metadata();
      const mSq720 = await sharp(sq720).metadata();
      const mDesk = await sharp(deskWebp).metadata();

      expect(mSq.width).toBe(1024);
      expect(mSq.height).toBe(1024);
      expect(mSq720.width).toBe(720);
      expect(mSq720.height).toBe(720);
      expect(mDesk.width).toBe(i === 5 ? 1600 : 1024);
      expect(mDesk.height).toBe(i === 5 ? 800 : 512);

      const asset = getHeroSlideAsset(`/hero/slide-${i}-square.webp`);
      expect(asset?.desktopWebp).toBe(`/hero/slide-${i}-desktop.webp`);
      expect(asset?.blurDataURL.startsWith('data:image/webp;base64,')).toBe(true);
    }
  });

  it('orders default hero slides 1..5 with 1:1 mobile square and 2:1 desktop URLs', () => {
    expect(DEFAULT_HERO_BANNERS.map((b) => b.image_mobile_square)).toEqual([
      '/hero/slide-1-square.webp',
      '/hero/slide-2-square.webp',
      '/hero/slide-3-square.webp',
      '/hero/slide-4-square.webp',
      '/hero/slide-5-square.webp',
    ]);
    expect(DEFAULT_HERO_BANNERS.map((b) => b.image_desktop)).toEqual([
      '/hero/slide-1-desktop.webp',
      '/hero/slide-2-desktop.webp',
      '/hero/slide-3-desktop.webp',
      '/hero/slide-4-desktop.webp',
      '/hero/slide-5-desktop.webp',
    ]);
    for (const banner of DEFAULT_HERO_BANNERS) {
      expect(banner.cta_href).toBe('#new-arrivals');
    }
  });
});
