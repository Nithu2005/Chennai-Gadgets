export default function AdminOrdersLoading() {
  return (
    <div className="min-h-screen bg-rg-blush p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-4 animate-pulse">
        <div className="h-12 w-56 rounded-xl bg-white border border-rg-border" />
        <div className="h-14 rounded-2xl bg-white border border-rg-border" />
        <div className="space-y-3">
          <div className="h-28 rounded-2xl bg-white border border-rg-border" />
          <div className="h-28 rounded-2xl bg-white border border-rg-border" />
          <div className="h-28 rounded-2xl bg-white border border-rg-border" />
        </div>
      </div>
    </div>
  );
}
