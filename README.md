# Chennai Gadgets — Your Trusted Gadget Store

Production-ready e-commerce storefront for **Chennai Gadgets** built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Supabase** (PostgreSQL, Row Level Security, Storage, and Auth), featuring instant **WhatsApp checkout** (`7305142434`) and a hidden, owner-only `/admin` product management portal.

---

## Features

### Public Customer Storefront (No Login Required)
- **Design**: Rose-gold and white storefront with the official round gold-and-maroon Chennai Gadgets badge logo ([logo.png](public/logo.png)), gapless hero banner carousel, 6 category tiles (`Men's Watches`, `Women's Watches`, `Smart Watches`, `Earbuds & Headphones`, `Accessories`, `Home Gadgets`), auto-scrolling `"New Arrivals"` & `"Best Sellers"`, `"Order on WhatsApp 73 05 14 24 34"`, Instagram (`@chennai___gadgets`), and Nesapakkam store footer.
- **Search & Category Filtering**: Filter by category or search products by name/description in real time.
- **Product Detail Pages (`/products/[id]`)**: Full product image, INR pricing (`₹1,999` format), stock badge, description, `"Add to Cart"`, and `"Buy on WhatsApp"` pre-filled message.
- **Persistent Cart (`localStorage`)**: Add, remove, adjust quantities, view cart drawer or `/cart` page, and place orders via `"Order on WhatsApp"` with itemized products, quantities, prices, grand total, and `"Name & delivery address:"`.
- **Floating WhatsApp Button**: Quick customer support chat button on every public page.

### Hidden Owner-Only Admin (`/admin`)
- Zero Add/Edit/Delete buttons or `/admin` links appear anywhere on the public storefront.
- Protected by **Supabase Auth** (`email` + `password`) with public sign-ups disabled.
- Server-side & middleware verification against `OWNER_EMAIL` **plus** PostgreSQL Row Level Security (`public.is_store_owner()`) on both `public.products` and `storage.objects` (`product-images` bucket).
- Add, edit, delete (with confirmation dialog), toggle stock status, and upload product photos directly to Supabase Storage.

---

## Project Structure

```text
├── public/images/
│   ├── hero-gadgets.jpg
│   └── products/                 # Cropped starter watch photos
├── scripts/
│   └── seed-products.mjs         # Uploads starter images to Storage & seeds DB
├── supabase/
│   ├── schema.sql                # Tables, RLS policies, and Storage bucket/policies
│   └── seed.sql                  # SQL fallback seed
├── src/
│   ├── app/
│   │   ├── admin/                # Hidden owner portal (/admin & /admin/login)
│   │   ├── api/admin/            # Protected API routes (products, upload, login/out)
│   │   ├── cart/                 # Full cart page
│   │   ├── products/[id]/        # Dynamic SEO product detail page
│   │   ├── layout.tsx            # Root metadata, CartProvider, floating WhatsApp
│   │   └── page.tsx              # Storefront home page
│   ├── components/               # Reusable storefront & admin UI components
│   ├── context/CartContext.tsx   # localStorage-backed shopping cart state
│   ├── lib/
│   │   ├── auth/owner.ts         # Server-side owner session & email verification
│   ├── siteConfig.ts             # Central store contact details, Instagram, logo & Maps URL
│   │   ├── supabase/             # Browser & cookie-aware SSR Supabase clients
│   │   ├── validation/product.ts # Input & upload validation
│   │   ├── format.ts             # Indian Rupee (₹) formatting
│   │   └── whatsapp.ts           # WhatsApp order message builders
│   └── middleware.ts             # Route protection for /admin and /api/admin/*
└── tests/                        # Unit & API security tests (Vitest)
```

---

## Step-by-Step Setup Instructions

### 1. Create the Supabase Project
1. Go to [supabase.com](https://supabase.com) and create a new project (choose a region close to India, e.g., **Mumbai (`ap-south-1`)**).
2. From **Project Settings → API**, copy:
   - **Project URL** (`NEXT_PUBLIC_SUPABASE_URL`)
   - **anon public key** (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - **service_role key** (`SUPABASE_SERVICE_ROLE_KEY`) — used **only** locally for seeding; never commit or expose to the browser.

### 2. Create the Owner User & Disable Public Sign-ups
1. In the Supabase Dashboard, go to **Authentication → Providers → Email**.
2. Create your single owner account under **Authentication → Users → Add user → Create new user** (e.g., your owner email and a strong password; check **Auto Confirm User**).
3. Go to **Authentication → Sign In / Providers** (or **Authentication → Settings**) and turn **OFF** **"Allow new users to sign up"** so nobody else can register.

### 3. Run the Database Schema & RLS SQL
1. Open **SQL Editor** in your Supabase Dashboard.
2. Copy the contents of [`supabase/schema.sql`](supabase/schema.sql).
3. Update the email inside `INSERT INTO public.store_admins (email) VALUES ('your-owner-email@gmail.com')` to match the exact owner email you created in Step 2.
4. Click **Run**. This creates:
   - `public.products` table
   - `public.store_admins` allowlist + `public.is_store_owner()` helper
   - Row Level Security policies (everyone can `SELECT`, only the owner can `INSERT`/`UPDATE`/`DELETE`)
   - Public `product-images` Storage bucket + owner-only upload/delete policies.

### 4. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your values:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
OWNER_EMAIL=your-owner-email@gmail.com
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

### 5. Install Dependencies & Seed Starter Products
```bash
npm install
npm run seed
```
`npm run seed` uploads the 3 cropped watch photos from `public/images/products/` to your Supabase `product-images` Storage bucket and inserts the 3 starter watches into `public.products`.

### 6. Run Locally & Verify Security Tests
```bash
npm test
npm run dev
```
- Public store: `http://localhost:3000`
- Hidden owner login: `http://localhost:3000/admin` (redirects to `/admin/login` when logged out)

### 7. Deploy to Vercel
1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the repository in [vercel.com](https://vercel.com).
3. Add the environment variables in **Vercel Project Settings → Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `OWNER_EMAIL`
   - `NEXT_PUBLIC_SITE_URL` (your production `https://...vercel.app` URL)
   *(Do not add `SUPABASE_SERVICE_ROLE_KEY` to Vercel unless needed; the app never uses it at runtime.)*
4. Click **Deploy**.
5. In Supabase **Authentication → URL Configuration**, set **Site URL** to your Vercel URL.
