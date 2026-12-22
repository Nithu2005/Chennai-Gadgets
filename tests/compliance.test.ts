import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkProductCompliance,
  FORBIDDEN_GATEWAY_WORDS,
  FORBIDDEN_WORD_ERROR,
} from '@/lib/compliance';
import { getDefaultPolicyContent, type PolicySlug } from '@/lib/policies';
import { DEFAULT_STORE_SETTINGS } from '@/lib/pricing';
import { SITE_CONFIG } from '@/lib/siteConfig';
import { validateProductPayload } from '@/lib/validation/product';

describe('Payment-gateway forbidden-words & compliance checks', () => {
  it('blocks forbidden counterfeit/trademark terms in checkProductCompliance and validateProductPayload', () => {
    for (const badName of [
      'Casio Vintage Watch',
      'AirPods Pro Master Copy',
      'Rolex First Copy Dial',
      'Apple Watch Clone',
      'Fossil AAA Watch',
    ]) {
      const check = checkProductCompliance({ name: badName });
      expect(check.ok).toBe(false);
      if (!check.ok) {
        expect(check.error).toContain(FORBIDDEN_WORD_ERROR);
      }

      const apiValidation = validateProductPayload({
        name: badName,
        price: 499,
        category: "Men's Watches",
        image_url: 'https://example.com/watch.jpg',
        images: ['https://example.com/watch.jpg'],
        description: 'Clean description',
      });
      expect(apiValidation.ok).toBe(false);
      if (!apiValidation.ok) {
        expect(apiValidation.error).toContain(FORBIDDEN_WORD_ERROR);
      }
    }
  });

  it('allows clean generic gadget titles and specifications', () => {
    const clean = checkProductCompliance({
      name: 'Retro Digital Watch — Rose Gold Mesh Strap',
      brand: 'Generic',
      description: 'Classic digital wristwatch with metal bracelet and 24h mode.',
      specifications: {
        'Display Type': 'Digital',
        'Strap Material': 'Metal bracelet',
        Warranty: 'No warranty',
      },
    });
    expect(clean.ok).toBe(true);
  });

  it('verifies seed-products.mjs has zero forbidden words or lorem/dummy strings', () => {
    const seedPath = path.resolve(process.cwd(), 'scripts', 'seed-products.mjs');
    const seedContent = fs.readFileSync(seedPath, 'utf8');
    expect(seedContent.toLowerCase()).not.toContain('lorem ipsum');
    expect(seedContent.toLowerCase()).not.toContain('coming soon');
    expect(seedContent.toLowerCase()).not.toContain('under construction');
    for (const word of FORBIDDEN_GATEWAY_WORDS) {
      const regex = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      expect(regex.test(seedContent)).toBe(false);
    }
  });
});

describe('Policy & SiteConfig consistency for Razorpay verification', () => {
  it('uses consistent phone, email, and dynamic shipping settings across all policies', () => {
    const customSettings = {
      ...DEFAULT_STORE_SETTINGS,
      shipping_charge: 90,
      free_shipping_limit: 599,
    };

    const slugs: PolicySlug[] = [
      'about',
      'contact',
      'shipping',
      'returns',
      'cancellation',
      'privacy',
      'terms',
      'faq',
    ];

    for (const slug of slugs) {
      const text = getDefaultPolicyContent(slug, customSettings);
      expect(text.length).toBeGreaterThan(80);
      expect(text.toLowerCase()).not.toContain('lorem ipsum');
      expect(text.toLowerCase()).not.toContain('coming soon');
      expect(text.toLowerCase()).not.toContain('under construction');
      expect(text.toLowerCase()).not.toContain('test mode');
    }

    const shippingPolicy = getDefaultPolicyContent('shipping', customSettings);
    expect(shippingPolicy).toContain('₹90');
    expect(shippingPolicy).toContain('₹599');
    expect(shippingPolicy).toContain('/track-order');

    const contactText = getDefaultPolicyContent('contact', customSettings);
    expect(contactText).toContain(SITE_CONFIG.email);
    expect(contactText).toContain(SITE_CONFIG.phoneDisplay);
    expect(contactText).toContain(SITE_CONFIG.address);

    const termsText = getDefaultPolicyContent('terms', customSettings);
    expect(termsText).toContain('Chennai, Tamil Nadu');

    const privacyText = getDefaultPolicyContent('privacy', customSettings);
    expect(privacyText).toContain('DPDP');
    expect(privacyText).toContain('Razorpay');
    expect(privacyText).toContain('STOP');
  });

  it('verifies cropped 800x800 and 400x400 category assets exist with zero legacy category folders', async () => {
    const sharp = (await import('sharp')).default;
    const catDir = path.resolve(process.cwd(), 'public', 'categories');
    const legacyDir = path.resolve(process.cwd(), 'public', 'images', 'categories');
    expect(fs.existsSync(legacyDir)).toBe(false);

    const slugs = [
      'men-watches',
      'women-watches',
      'smart-watches',
      'earbuds-headphones',
      'accessories',
      'home-gadgets',
    ];
    for (const slug of slugs) {
      for (const ext of ['.webp', '.jpg']) {
        const full800 = path.join(catDir, `${slug}${ext}`);
        const full400 = path.join(catDir, `${slug}-400${ext}`);
        expect(fs.existsSync(full800)).toBe(true);
        expect(fs.existsSync(full400)).toBe(true);
        const m800 = await sharp(full800).metadata();
        const m400 = await sharp(full400).metadata();
        expect(m800.width).toBe(800);
        expect(m800.height).toBe(800);
        expect(m400.width).toBe(400);
        expect(m400.height).toBe(400);
      }
    }
  });
});
