export default function CartLoading() {
  return (
    <main className="min-h-screen bg-world-bone text-carbon w-full max-w-full overflow-hidden">
      <div className="bg-[#122A27] border-b border-carbon-border pt-28 pb-14 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-4">
          <div className="h-3 w-36 bg-carbon-surface animate-pulse rounded-sm" />
          <div className="h-12 w-72 bg-carbon-surface animate-pulse rounded-sm" />
          <div className="h-4 w-96 max-w-full bg-carbon-surface animate-pulse rounded-sm" />
        </div>
      </div>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-4">
          <div className="h-32 bg-bone-surface border border-bone-border animate-pulse rounded-sm" />
          <div className="h-32 bg-bone-surface border border-bone-border animate-pulse rounded-sm" />
        </div>
        <div className="lg:col-span-5">
          <div className="h-80 bg-carbon border border-carbon-border animate-pulse rounded-sm" />
        </div>
      </div>
    </main>
  );
}
