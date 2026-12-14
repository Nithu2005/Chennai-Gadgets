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
    category: 'Watches',
    description: 'Retro-style digital watch with stainless steel strap. Free size.',
    localImage: 'public/images/products/silver-digital-watch.jpg',
    storagePath: 'starter/silver-digital-watch.jpg',
  },
  {
    name: 'Men Luxury Silver Stainless Steel Analog Watch with Black Dial',
    price: 288,
    category: 'Watches',
    description:
      'Chronograph-style dial with date display and stainless steel bracelet. Package weight 128g.',
    localImage: 'public/images/products/luxury-analog-watch.jpg',
    storagePath: 'starter/luxury-analog-watch.jpg',
  },
  {
    name: 'Rose Gold Vintage Digital Watch',
    price: 216,
    category: 'Watches',
    description: 'Vintage-style digital watch in rose gold. Free size.',
    localImage: 'public/images/products/rose-gold-digital-watch.jpg',
    storagePath: 'starter/rose-gold-digital-watch.jpg',
  },
];

async function main() {
  // Ensure bucket exists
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

    const {
      data: { publicUrl },
    } = supabase.storage.from(BUCKET_NAME).getPublicUrl(item.storagePath);

    const { data: existing } = await supabase
      .from('products')
      .select('id')
      .eq('name', item.name)
      .maybeSingle();

    if (existing) {
      const { error: updateErr } = await supabase
        .from('products')
        .update({
          price: item.price,
          category: item.category,
          description: item.description,
          image_url: publicUrl,
          in_stock: true,
        })
        .eq('id', existing.id);
      if (updateErr) throw updateErr;
      console.log(`Updated starter product: ${item.name}`);
    } else {
      const { error: insertErr } = await supabase.from('products').insert({
        name: item.name,
        price: item.price,
        category: item.category,
        description: item.description,
        image_url: publicUrl,
        in_stock: true,
      });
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
