import { OrderConfirmationView } from '@/components/OrderConfirmationView';

export const dynamic = 'force-dynamic';

export default async function OrderConfirmationPage({
  params,
}: {
  params: { orderNumber: string };
}) {
  return <OrderConfirmationView orderNumberParam={params.orderNumber} />;
}
