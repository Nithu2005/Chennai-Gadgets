import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvFile(filename) {
  const fullPath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const content = fs.readFileSync(fullPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local'
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const BUCKET_NAME = 'product-images';

const STARTER_PRODUCTS = [
  {
    name: "Men's Silver Digital Sports Watch with Stainless Steel Strap",
    price: 160,
    mrp: null,
    category: 'Watches',
    brand: 'Generic',
    description: [
      'Retro-style digital sports watch with stainless steel strap. Free size.',
      '',
      '• Alarm, chronograph, backlight, and 12/24h time display',
      '• Durable metal case with adjustable stainless steel strap',
      '• Everyday water-resistant design',
    ].join('\n'),
    specifications: {
      'Display Type': 'Digital (alarm, chrono, light, 12/24h)',
      'Strap Material': 'Stainless Steel',
      'Case Material': 'Metal',
      'Dial Colour': 'Silver',
      Size: 'Free Size',
    },
    localImage: 'public/images/products/silver-digital-watch.jpg',
    storagePath: 'starter/silver-digital-watch-v2.jpg',
    legacyStoragePaths: ['starter/silver-digital-watch.jpg'],
  },
  {
    name: 'Men Luxury Silver Stainless Steel Analog Watch with Black Dial',
    price: 288,
    mrp: null,
    category: 'Watches',
    brand: '',
    description: [
      'Chronograph-style dial with date display and stainless steel bracelet. Package weight 128g.',
      '',
      '• Dual time dial with analog chronograph styling',
      '• Date display window',
      '• Stainless steel case/bezel and bracelet with clasp',
    ].join('\n'),
    specifications: {
      'Display Type': 'Analog chronograph style',
      'Date Display': 'Yes',
      Dial: 'Dual time dial',
      'Strap Material': 'Stainless Steel bracelet with clasp',
      'Case Material': 'Stainless Steel',
      'Dial Colour': 'Silver',
      Weight: '128g',
    },
    localImage: 'public/images/products/luxury-analog-watch.jpg',
    storagePath: 'starter/luxury-analog-watch.jpg',
    legacyStoragePaths: [],
  },
  {
    name: 'Rose Gold Vintage Digital Watch',
    price: 216,
    mrp: null,
    category: 'Watches',
    brand: '',
    description: [
      'Vintage-style digital watch in rose gold. Free size.',
      '',
      '• Classic retro digital display with 24h mode',
      '• Rose gold metal bracelet strap',
    ].join('\n'),
    specifications: {
      'Display Type': 'Digital',
      'Strap Material': 'Metal bracelet',
      'Dial Colour': 'Rose Gold',
      Size: 'Free Size',
    },
    localImage: 'public/images/products/rose-gold-digital-watch.jpg',
    storagePath: 'starter/rose-gold-digital-watch-v2.jpg',
    legacyStoragePaths: ['starter/rose-gold-digital-watch.jpg'],
  },
];

async function main() {
  const { data: buckets } = await supabase.storage.listBuckets();
  const exists = buckets?.some((b) => b.name === BUCKET_NAME);
  if (!exists) {
    const { error } = await supabase.storage.createBucket(BUCKET_NAME, {
      public: true,
    });
    if (error) throw error;
  }

  for (const item of STARTER_PRODUCTS) {
    const imageBuffer = fs.readFileSync(path.resolve(process.cwd(), item.localImage));
    const { error: uploadError } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(item.storagePath, imageBuffer, {
        contentType: 'image/jpeg',
        cacheControl: '31536000',
        upsert: true,
      });

    if (uploadError) throw uploadError;

    // Clean up old Meesho image files from Storage if present
    if (item.legacyStoragePaths.length > 0) {
      await supabase.storage.from(BUCKET_NAME).remove(item.legacyStoragePaths);
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from(BUCKET_NAME).getPublicUrl(item.storagePath);

    const { data: existing } = await supabase
      .from('products')
      .select('id')
      .eq('name', item.name)
      .maybeSingle();

    const basePayload = {
      price: item.price,
      category: item.category,
      description: item.description,
      image_url: publicUrl,
      in_stock: true,
    };

    const extendedPayload = {
      ...basePayload,
      mrp: item.mrp,
      brand: item.brand,
      extra_images: [],
      specifications: item.specifications,
    };

    if (existing) {
      let { error: updateErr } = await supabase
        .from('products')
        .update(extendedPayload)
        .eq('id', existing.id);

      // Graceful fallback if migration_v2.sql hasn't been run in Supabase yet
      if (updateErr && /column/i.test(updateErr.message || '')) {
        console.warn(
          `[Note] Run supabase/migration_v2.sql to enable brand/mrp/specifications columns. Updating core fields for: ${item.name}`
        );
        const fallbackRes = await supabase
          .from('products')
          .update(basePayload)
          .eq('id', existing.id);
        updateErr = fallbackRes.error;
      }

      if (updateErr) throw updateErr;
      console.log(`Updated starter product: ${item.name}`);
    } else {
      let { error: insertErr } = await supabase
        .from('products')
        .insert({ name: item.name, ...extendedPayload });

      if (insertErr && /column/i.test(insertErr.message || '')) {
        console.warn(
          `[Note] Run supabase/migration_v2.sql to enable brand/mrp/specifications columns. Inserting core fields for: ${item.name}`
        );
        const fallbackRes = await supabase
          .from('products')
          .insert({ name: item.name, ...basePayload });
        insertErr = fallbackRes.error;
      }

      if (insertErr) throw insertErr;
      console.log(`Inserted starter product: ${item.name}`);
    }
  }

  console.log('Seed completed successfully.');
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
