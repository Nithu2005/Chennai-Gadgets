import { redirect } from 'next/navigation';

/**
 * Legacy /products/[id] route kept as a clean redirect to canonical /product/[id].
 */
export default function LegacyProductRedirect({
  params,
}: {
  params: { id: string };
}) {
  redirect(`/product/${params.id}`);
}
