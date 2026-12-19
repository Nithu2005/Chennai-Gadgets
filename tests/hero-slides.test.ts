import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { HERO_SLIDE_ASSETS, getHeroSlideAsset } from '@/lib/heroSlides';
import { DEFAULT_HERO_BANNERS } from '@/lib/store-data';

describe('Hero slider gapless 4:5 mobile + 2:1 desktop banner assets', () => {
  it('generates exact 4:5 mobile and 2:1 desktop WebP + JPEG hero slides without upscaling', async () => {
    expect(HERO_SLIDE_ASSETS).toHaveLength(4);

    for (let i = 1; i <= 4; i++) {
      const base = path.join(process.cwd(), 'public', 'hero');
      const mobLarge = path.join(base, `slide-${i}-mobile.webp`);
      const mob720 = path.join(base, `slide-${i}-mobile-720.webp`);
      const deskWebp = path.join(base, `slide-${i}-desktop.webp`);
      const deskJpg = path.join(base, `slide-${i}-desktop.jpg`);

      expect(fs.existsSync(mobLarge)).toBe(true);
      expect(fs.existsSync(mob720)).toBe(true);
      expect(fs.existsSync(deskWebp)).toBe(true);
      expect(fs.existsSync(deskJpg)).toBe(true);

      const mMobLarge = await sharp(mobLarge).metadata();
      const mMob720 = await sharp(mob720).metadata();
      const mDesk = await sharp(deskWebp).metadata();

      expect(mMobLarge.width).toBe(816);
      expect(mMobLarge.height).toBe(1020);
      expect(mMob720.width).toBe(720);
      expect(mMob720.height).toBe(900);
      expect(mDesk.width).toBe(1024);
      expect(mDesk.height).toBe(512);

      const asset = getHeroSlideAsset(`/hero/slide-${i}-mobile.webp`);
      expect(asset?.desktopWebp).toBe(`/hero/slide-${i}-desktop.webp`);
      expect(asset?.blurDataURL.startsWith('data:image/webp;base64,')).toBe(true);
    }
  });

  it('orders default hero slides 1..4 linking smoothly to New Arrivals / products', () => {
    expect(DEFAULT_HERO_BANNERS.map((b) => b.image_url)).toEqual([
      '/hero/slide-1-mobile.webp',
      '/hero/slide-2-mobile.webp',
      '/hero/slide-3-mobile.webp',
      '/hero/slide-4-mobile.webp',
    ]);
    expect(DEFAULT_HERO_BANNERS.map((b) => b.image_desktop)).toEqual([
      '/hero/slide-1-desktop.webp',
      '/hero/slide-2-desktop.webp',
      '/hero/slide-3-desktop.webp',
      '/hero/slide-4-desktop.webp',
    ]);
    for (const banner of DEFAULT_HERO_BANNERS) {
      expect(banner.cta_href).toBe('#new-arrivals');
    }
  });
});
