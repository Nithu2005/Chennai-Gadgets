import type { Metadata } from 'next';
import { CheckoutClient } from '@/components/CheckoutClient';
import { fetchStoreSettings } from '@/lib/store-data';
import { createPublicAnonClient } from '@/lib/supabase/server';
import { normalizeProductRow } from '@/lib/validation/product';
import type { Product } from '@/types/product';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Checkout — Pay Online & Save or Cash on Delivery',
  description:
    'Complete your Chennai Gadgets order securely via Razorpay (UPI, Cards, Netbanking) or Cash on Delivery.',
};

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams?: { mode?: string; product?: string; qty?: string };
}) {
  const settings = await fetchStoreSettings();
  const isBuyNow = searchParams?.mode === 'buynow' && Boolean(searchParams?.product);
  const initialQty = Math.max(
    1,
    Math.min(20, Math.floor(Number(searchParams?.qty) || 1))
  );

  let buyNowProduct: Product | null = null;
  let buyNowError: string | null = null;

  if (isBuyNow && searchParams?.product) {
    const supabase = createPublicAnonClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('id', searchParams.product)
        .maybeSingle();

      if (error || !data) {
        buyNowError = 'This product could not be found or is no longer available.';
      } else {
        buyNowProduct = normalizeProductRow(data as Record<string, unknown>);
      }
    }
  }

  return (
    <CheckoutClient
      settings={settings}
      isBuyNowMode={Boolean(isBuyNow)}
      buyNowProduct={buyNowProduct}
      buyNowError={buyNowError}
      initialBuyNowQty={initialQty}
    />
  );
}
