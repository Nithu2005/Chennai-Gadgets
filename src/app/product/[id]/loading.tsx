export default function ProductLoading() {
  return (
    <div className="min-h-screen bg-white">
      <div className="h-20 border-b border-slate-100 bg-white" />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <div className="h-5 w-44 rounded bg-slate-100 animate-pulse mb-6" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 aspect-square rounded-2xl bg-[#EEF4FF] animate-pulse" />
          <div className="lg:col-span-6 space-y-4">
            <div className="h-8 w-3/4 rounded bg-slate-100 animate-pulse" />
            <div className="h-10 w-36 rounded bg-[#EEF4FF] animate-pulse" />
            <div className="h-7 w-24 rounded-full bg-emerald-50 animate-pulse" />
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="h-12 rounded-xl bg-[#EEF4FF] animate-pulse" />
              <div className="h-12 rounded-xl bg-emerald-100 animate-pulse" />
            </div>
            <div className="h-44 w-full rounded-2xl bg-slate-100 animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  );
}
