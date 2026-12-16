export default function CatalogLoading() {
  return (
    <div className="min-h-screen bg-white">
      <div className="h-28 border-b border-slate-100 bg-white" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="h-5 w-40 rounded bg-slate-100 animate-pulse" />
        <div className="h-10 w-64 rounded bg-slate-100 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="hidden lg:block lg:col-span-3 h-96 rounded-2xl bg-[#EEF4FF] animate-pulse" />
          <div className="lg:col-span-9 grid grid-cols-2 md:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-80 rounded-2xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
