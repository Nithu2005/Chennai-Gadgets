import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { HERO_SLIDE_ASSETS, getHeroSlideAsset } from '@/lib/heroSlides';
import { DEFAULT_HERO_BANNERS } from '@/lib/store-data';

describe('Hero slider processed 2:1 banner assets & configuration', () => {
  it('generates identical 1600x800 and 800x400 WebP + JPEG hero slides', async () => {
    expect(HERO_SLIDE_ASSETS).toHaveLength(4);

    for (let i = 1; i <= 4; i++) {
      const base = path.join(process.cwd(), 'public', 'hero');
      const webp1600 = path.join(base, `slide-${i}.webp`);
      const jpg1600 = path.join(base, `slide-${i}.jpg`);
      const webp800 = path.join(base, `slide-${i}-800.webp`);
      const jpg800 = path.join(base, `slide-${i}-800.jpg`);

      expect(fs.existsSync(webp1600)).toBe(true);
      expect(fs.existsSync(jpg1600)).toBe(true);
      expect(fs.existsSync(webp800)).toBe(true);
      expect(fs.existsSync(jpg800)).toBe(true);

      const m1600w = await sharp(webp1600).metadata();
      const m1600j = await sharp(jpg1600).metadata();
      const m800w = await sharp(webp800).metadata();
      const m800j = await sharp(jpg800).metadata();

      expect(m1600w.width).toBe(1024);
      expect(m1600w.height).toBe(512);
      expect(m1600j.width).toBe(1024);
      expect(m1600j.height).toBe(512);
      expect(m800w.width).toBe(800);
      expect(m800w.height).toBe(400);
      expect(m800j.width).toBe(800);
      expect(m800j.height).toBe(400);

      const asset = getHeroSlideAsset(`/hero/slide-${i}.webp`);
      expect(asset?.blurDataURL.startsWith('data:image/webp;base64,')).toBe(true);
    }
  });

  it('orders default hero slides 1..4 linking smoothly to New Arrivals / products', () => {
    expect(DEFAULT_HERO_BANNERS.map((b) => b.image_url)).toEqual([
      '/hero/slide-1.webp',
      '/hero/slide-2.webp',
      '/hero/slide-3.webp',
      '/hero/slide-4.webp',
    ]);
    for (const banner of DEFAULT_HERO_BANNERS) {
      expect(banner.cta_href).toBe('#new-arrivals');
    }
  });
});
