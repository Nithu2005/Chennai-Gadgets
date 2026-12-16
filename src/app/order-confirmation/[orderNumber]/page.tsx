import Link from 'next/link';
import { CheckCircle2, PackageCheck, Search } from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { formatINR } from '@/lib/format';
import { fetchStoreSettings } from '@/lib/store-data';
import { createServiceRoleClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function OrderConfirmationPage({
  params,
}: {
  params: { orderNumber: string };
}) {
  const settings = await fetchStoreSettings();
  const service = createServiceRoleClient();
  const orderNumber = decodeURIComponent(params.orderNumber).toUpperCase();

  let order: {
    order_number: string;
    customer_name: string;
    city: string;
    state: string;
    total_amount: number;
    prepaid_discount: number;
    payment_status: string;
    order_status: string;
  } | null = null;

  if (service) {
    const { data } = await service
      .from('orders')
      .select(
        'order_number, customer_name, city, state, total_amount, prepaid_discount, payment_status, order_status'
      )
      .eq('order_number', orderNumber)
      .maybeSingle();
    order = data;
  }

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <StoreHeader announcements={settings.announcements} />

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-12">
        <div className="rounded-2xl border border-emerald-200 bg-[#F7FAFF] p-6 sm:p-8 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A2558]">
            Order Confirmed!
          </h1>
          <p className="text-sm text-slate-600">
            Thank you{order?.customer_name ? `, ${order.customer_name}` : ''}! Your order{' '}
            <span className="font-mono font-bold text-[#0A2558]">{orderNumber}</span>{' '}
            has been received.
          </p>

          {order && (
            <div className="rounded-xl bg-white border border-slate-200 p-4 text-left text-xs sm:text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Order Status</span>
                <span className="font-bold text-[#0D5BC6]">{order.order_status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment</span>
                <span className="font-bold uppercase text-emerald-700">
                  {order.payment_status}
                </span>
              </div>
              {order.prepaid_discount > 0 && (
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>Prepaid Savings</span>
                  <span>{formatINR(order.prepaid_discount)}</span>
                </div>
              )}
              <div className="flex justify-between font-extrabold text-[#0A2558] pt-1 border-t border-slate-100">
                <span>Total Amount</span>
                <span>{formatINR(order.total_amount)}</span>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/track-order"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0D5BC6] text-white text-sm font-bold"
            >
              <Search className="w-4 h-4" />
              <span>Track Order</span>
            </Link>
            <Link
              href="/shop"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-200 bg-white text-[#0A2558] text-sm font-bold"
            >
              <PackageCheck className="w-4 h-4" />
              <span>Continue Shopping</span>
            </Link>
          </div>
        </div>
      </main>

      <TrustFooter settings={settings} />
    </div>
  );
}
