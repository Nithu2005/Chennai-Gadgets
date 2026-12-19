import { OrderConfirmationView } from '@/components/OrderConfirmationView';

export const dynamic = 'force-dynamic';

export default async function OrderReceiptPage({
  params,
}: {
  params: { orderNumber: string };
}) {
  return <OrderConfirmationView orderNumberParam={params.orderNumber} />;
}
