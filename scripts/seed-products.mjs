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
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const BUCKET_NAME = 'product-images';

const STARTER_PRODUCTS = [
  {
    name: "Men's Silver Digital Sports Watch with Stainless Steel Strap",
    slug: 'mens-silver-digital-sports-watch',
    price: 160,
    mrp: 399,
    category: "Men's Watches",
    sub_category: "Men's Watches",
    watch_gender: 'Men',
    show_in_new_arrivals: true,
    brand: 'Generic',
    colour: 'Silver',
    warranty: 'Seller Replacement (7 Days)',
    tags: ['Best Seller', 'Special Offer'],
    popularity_score: 95,
    is_placeholder: false,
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
    storagePath: 'starter/silver-digital-watch-1.jpg',
    galleryImages: [
      {
        localImage: 'public/images/products/silver-digital-watch-closeup.jpg',
        storagePath: 'starter/silver-digital-watch-2.jpg',
      },
      {
        localImage: 'public/images/products/silver-digital-watch-wrist.jpg',
        storagePath: 'starter/silver-digital-watch-3.jpg',
      },
    ],
  },
  {
    name: 'Men Luxury Silver Stainless Steel Analog Watch with Black Dial',
    slug: 'men-luxury-silver-stainless-steel-analog-watch',
    price: 288,
    mrp: 599,
    category: "Men's Watches",
    sub_category: "Men's Watches",
    watch_gender: 'Men',
    show_in_new_arrivals: true,
    brand: 'Generic',
    colour: 'Silver',
    warranty: 'Seller Replacement (7 Days)',
    tags: ['Best Seller'],
    popularity_score: 88,
    is_placeholder: false,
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
    storagePath: 'starter/luxury-analog-watch-1.jpg',
    galleryImages: [
      {
        localImage: 'public/images/products/luxury-analog-watch-views.jpg',
        storagePath: 'starter/luxury-analog-watch-2.jpg',
      },
      {
        localImage: 'public/images/products/luxury-analog-watch-features.jpg',
        storagePath: 'starter/luxury-analog-watch-3.jpg',
      },
      {
        localImage: 'public/images/products/luxury-analog-watch-back.jpg',
        storagePath: 'starter/luxury-analog-watch-4.jpg',
      },
    ],
  },
  {
    name: 'Rose Gold Vintage Digital Watch',
    slug: 'rose-gold-vintage-digital-watch',
    price: 216,
    mrp: 499,
    category: "Women's Watches",
    sub_category: "Women's Watches",
    watch_gender: 'Women',
    show_in_new_arrivals: true,
    brand: 'Generic',
    colour: 'Rose Gold',
    warranty: 'Seller Replacement (7 Days)',
    tags: ['Best Seller', 'New Arrival'],
    popularity_score: 92,
    is_placeholder: false,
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
    storagePath: 'starter/rose-gold-digital-watch-1.jpg',
    galleryImages: [
      {
        localImage: 'public/images/products/rose-gold-digital-watch-views.jpg',
        storagePath: 'starter/rose-gold-digital-watch-2.jpg',
      },
      {
        localImage: 'public/images/products/rose-gold-digital-watch-features.jpg',
        storagePath: 'starter/rose-gold-digital-watch-3.jpg',
      },
      {
        localImage: 'public/images/products/rose-gold-digital-watch-unisex.jpg',
        storagePath: 'starter/rose-gold-digital-watch-4.jpg',
      },
    ],
  },
];

async function writeProductAdaptive(supabaseClient, existingId, initialPayload) {
  const payload = { ...initialPayload };
  let strippedCols = [];
  let droppedNewCategory = false;

  for (let attempt = 0; attempt < 15; attempt++) {
    const query = existingId
      ? supabaseClient.from('products').update(payload).eq('id', existingId)
      : supabaseClient.from('products').insert(payload);

    const { error } = await query;
    if (!error) {
      return { strippedCols, droppedNewCategory };
    }

    const colMatch = /Could not find the '([^']+)' column/i.exec(error.message || '');
    if (colMatch && colMatch[1] in payload) {
      const col = colMatch[1];
      delete payload[col];
      strippedCols.push(col);
      continue;
    }

    if (
      /products_category_check|violates check constraint/i.test(error.message || '') &&
      (payload.category === "Men's Watches" || payload.category === "Women's Watches")
    ) {
      payload.category = 'Watches';
      droppedNewCategory = true;
      continue;
    }

    throw error;
  }

  throw new Error('Exceeded retries adapting product payload to schema.');
}

async function uploadImage(localPath, storagePath) {
  const imageBuffer = fs.readFileSync(path.resolve(process.cwd(), localPath));
  const { error } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(storagePath, imageBuffer, {
      contentType: 'image/jpeg',
      cacheControl: '31536000',
      upsert: true,
    });
  if (error) throw error;
  return supabase.storage.from(BUCKET_NAME).getPublicUrl(storagePath).data.publicUrl;
}

async function main() {
  const { data: buckets } = await supabase.storage.listBuckets();
  if (!buckets?.some((b) => b.name === BUCKET_NAME)) {
    const { error } = await supabase.storage.createBucket(BUCKET_NAME, { public: true });
    if (error) throw error;
  }

  for (const item of STARTER_PRODUCTS) {
    const publicUrl = await uploadImage(item.localImage, item.storagePath);
    const extraUrls = [];
    for (const extra of item.galleryImages ?? []) {
      extraUrls.push(await uploadImage(extra.localImage, extra.storagePath));
    }
    const allImages = [publicUrl, ...extraUrls].slice(0, 5);

    const { data: existing } = await supabase
      .from('products')
      .select('id')
      .eq('name', item.name)
      .maybeSingle();

    const basePayload = {
      name: item.name,
      slug: item.slug,
      price: item.price,
      mrp: item.mrp,
      category: item.category,
      sub_category: item.sub_category,
      watch_gender: item.watch_gender,
      brand: item.brand,
      colour: item.colour,
      warranty: item.warranty,
      tags: item.tags,
      popularity_score: item.popularity_score,
      is_placeholder: item.is_placeholder,
      description: item.description,
      specifications: item.specifications,
      image_url: allImages[0],
      extra_images: allImages.slice(1),
      in_stock: true,
      show_in_new_arrivals: item.show_in_new_arrivals ?? true,
    };

    const payloadWithImages = { ...basePayload, images: allImages };
    const result = await writeProductAdaptive(
      supabase,
      existing?.id ?? null,
      payloadWithImages
    );
    const suffix = result.strippedCols.length
      ? ` [run migrations to store: ${result.strippedCols.join(', ')}]`
      : '';
    console.log(
      `${existing ? 'Updated' : 'Inserted'}: ${item.name} (${allImages.length} image(s))${suffix}`
    );
  }

  // Clean up old replaced watch screenshots & legacy hero banners from storage if present
  await supabase.storage
    .from(BUCKET_NAME)
    .remove([
      'starter/rose-gold-digital-watch.jpg',
      'starter/rose-gold-digital-watch-v2.jpg',
      'starter/luxury-analog-watch.jpg',
      'starter/silver-digital-watch.jpg',
      'starter/silver-digital-watch-v2.jpg',
      'starter/sample-headphones.jpg',
      'starter/hero-gadgets.jpg',
      'starter/banner-1.jpg',
      'starter/banner-2.jpg',
      'starter/banner-3.jpg',
      'starter/banner-4.jpg',
    ]);

  // Seed / refresh official Chennai Gadgets hero banners if hero_banners table exists
  try {
    const { data: existingBanners, error: bannerSelectErr } = await supabase
      .from('hero_banners')
      .select('id, image_url');
    if (!bannerSelectErr) {
      if (existingBanners && existingBanners.length > 0) {
        await supabase
          .from('hero_banners')
          .delete()
          .in(
            'id',
            existingBanners.map((b) => b.id)
          );
      }
      await supabase.from('hero_banners').insert([
        {
          title: 'Chennai Gadgets — Smart living starts here. Best gadgets. Best prices.',
          subtitle: 'Trusted quality | Fast delivery | Great deals',
          cta_text: 'Shop now',
          cta_href: '#new-arrivals',
          image_url: '/hero/slide-1-mobile.webp',
          bg_gradient: 'cover',
          sort_order: 1,
          is_active: true,
        },
        {
          title: 'Chennai Gadgets — Feel Every Beat',
          subtitle: 'Deep Bass | Clear Sound | All-Day Comfort',
          cta_text: 'Shop Now',
          cta_href: '#new-arrivals',
          image_url: '/hero/slide-2-mobile.webp',
          bg_gradient: 'cover',
          sort_order: 2,
          is_active: true,
        },
        {
          title: 'Chennai Gadgets — See The Future Clearly',
          subtitle: 'Smart Glasses | Style Meets Technology',
          cta_text: 'Shop Now',
          cta_href: '#new-arrivals',
          image_url: '/hero/slide-3-mobile.webp',
          bg_gradient: 'cover',
          sort_order: 3,
          is_active: true,
        },
        {
          title: 'Chennai Gadgets — Track Every Step',
          subtitle: 'Heart Rate | Steps | Sleep | Fitness',
          cta_text: 'Shop Now',
          cta_href: '#new-arrivals',
          image_url: '/hero/slide-4-mobile.webp',
          bg_gradient: 'cover',
          sort_order: 4,
          is_active: true,
        },
      ]);
      console.log('Seeded 4 official Chennai Gadgets hero banners.');
    }
  } catch {
    // hero_banners table is optional
  }

  // Seed Chennai Nesapakkam serviceable pincode
  await supabase.from('serviceable_pincodes').upsert(
    {
      pincode: '600078',
      city: 'Chennai',
      state: 'Tamil Nadu',
      delivery_days: 2,
      cod_available: true,
      is_active: true,
    },
    { onConflict: 'pincode' }
  );

  // Sync official contact details on store_settings row 1
  await supabase.from('store_settings').upsert(
    {
      id: 1,
      whatsapp_number: '7305142434',
      shop_address: 'No.7, 1st Gandhi Street, Dr Kanu Nagar, Nesapakkam, Chennai 600078',
      support_email: 'chennaigadgets4u@gmail.com',
    },
    { onConflict: 'id' }
  );

  console.log('Seed completed successfully.');
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
