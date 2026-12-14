import Link from 'next/link';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';

export default function ProductNotFound() {
  return (
    <div className="min-h-screen flex flex-col bg-white">
      <StoreHeader />
      <main className="flex-1 flex items-center justify-center px-4 py-16 text-center">
        <div className="max-w-md rounded-2xl border border-slate-100 bg-[#F7FAFF] p-8">
          <h1 className="text-2xl font-extrabold text-[#0A2558]">Product Not Found</h1>
          <p className="text-sm text-slate-600 mt-2">
            This gadget may have been removed or the link is incorrect.
          </p>
          <Link
            href="/"
            className="inline-block mt-5 px-6 py-2.5 rounded-xl bg-[#0D5BC6] hover:bg-[#0A4AA3] text-white text-sm font-semibold"
          >
            Browse All Products
          </Link>
        </div>
      </main>
      <TrustFooter />
    </div>
  );
}
