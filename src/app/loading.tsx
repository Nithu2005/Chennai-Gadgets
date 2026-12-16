export default function StoreLoading() {
  return (
    <div className="min-h-screen bg-rg-blush">
      <div className="h-20 border-b border-rg-border bg-white" />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="h-56 sm:h-72 rounded-2xl bg-rg-tile animate-pulse" />
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-rg-tile animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-72 rounded-2xl bg-white border border-rg-border animate-pulse" />
          ))}
        </div>
      </div>
    </div>
  );
}
