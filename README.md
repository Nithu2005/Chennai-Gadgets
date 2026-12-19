# Chennai Gadgets — Your Trusted Gadget Store

Production-ready e-commerce storefront for **Chennai Gadgets** built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase** (PostgreSQL, Row Level Security, Storage, and Auth), and **Razorpay** Online Payments + Cash on Delivery (`COD`), with WhatsApp (`7305142434`) for customer product enquiries and a hidden, owner-only `/admin` management portal.

---

## Features

### Public Customer Storefront (No Login Required)
- **Design**: Rose-gold and white storefront with the official round gold-and-maroon Chennai Gadgets badge logo ([logo.png](public/logo.png)), gapless hero banner carousel, 6 category tiles (`Men's Watches`, `Women's Watches`, `Smart Watches`, `Earbuds & Headphones`, `Accessories`, `Home Gadgets`), auto-scrolling `"New Arrivals"` & `"Best Sellers"`, WhatsApp product/general enquiries, Instagram (`@chennai___gadgets`), and Nesapakkam store footer.
- **Dual COD / Prepaid Pricing**: Shows both normal Cash on Delivery price and discounted Online Prepaid price (configurable in Admin `Settings > Payments`, default `25% OFF`) everywhere via unified integer-paise math (`src/lib/pricing.ts`).
- **Product Pages (`/product/[id]` & clean category/slug URLs)**: Image gallery with zoom lightbox, dual COD/Prepaid pricing, `"Add to Cart"`, direct `"Buy Now"` (`/checkout?mode=buynow`), and `"WhatsApp"` enquiry button.
- **Direct Checkout (`/checkout`)**: Single-page mobile-first checkout supporting both Cart and Express Buy Now modes, pincode city/state autofill, Pay Online (Razorpay UPI/Cards/Netbanking/Wallets) with failure recovery (`Retry Online Payment` / `Switch to COD`), Cash on Delivery with pincode/limit/rate-limit protection, order confirmation (`/order/[orderNumber]`), and live order tracking (`/track-order`).
- **Floating WhatsApp Button**: Quick customer enquiry button on every public page.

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

### 3. Run the Database Schema, Migration & RLS SQL
1. Open **SQL Editor** in your Supabase Dashboard.
2. First run [`supabase/schema.sql`](supabase/schema.sql) (for fresh projects), then run [`supabase/migration_v4.sql`](supabase/migration_v4.sql) (creates `orders`, `order_items`, `store_settings`, `serviceable_pincodes`, `customers`, `checkout_rate_limits`, atomic stock RPCs `deduct_order_stock` / `restore_order_stock`, `order_number_seq` starting at `CG-10001`, and strict owner-only RLS).
3. Update the email inside `INSERT INTO public.store_admins (email) VALUES ('your-owner-email@gmail.com')` to match the exact owner email you created in Step 2.

### 4. Configure Razorpay, Email & Environment Variables
Copy `.env.example` to `.env.local` (and add the same secrets to Vercel):

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
OWNER_EMAIL=your-owner-email@gmail.com
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# Razorpay (Dashboard -> Account & Settings -> API Keys + Webhooks)
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_live_or_test_key_id
RAZORPAY_KEY_ID=rzp_live_or_test_key_id
RAZORPAY_KEY_SECRET=your_razorpay_key_secret
RAZORPAY_WEBHOOK_SECRET=your_razorpay_webhook_secret

# Email Notifications via Resend (optional, logs safely if omitted)
RESEND_API_KEY=re_your_resend_api_key
RESEND_FROM_EMAIL=Chennai Gadgets <orders@yourdomain.com>

NEXT_PUBLIC_SITE_URL=https://chennai-gadgets.vercel.app
```

**Razorpay Webhook Setup:**
1. In **Razorpay Dashboard → Account & Settings → Webhooks → Add New Webhook**:
   - **Webhook URL**: `https://your-domain.vercel.app/api/webhooks/razorpay`
   - **Secret**: Set the same string as `RAZORPAY_WEBHOOK_SECRET`
   - **Active Events**: check `payment.captured`, `payment.failed`, and `order.paid`.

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
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `OWNER_EMAIL`, `NEXT_PUBLIC_SITE_URL`
   - `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
   - `RESEND_API_KEY`, `RESEND_FROM_EMAIL` (optional for order emails)
4. Click **Deploy**.
5. In Supabase **Authentication → URL Configuration**, set **Site URL** to your Vercel URL.
