export default function AppLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>

      <div className="space-y-3">
        <div className="pal-skeleton h-3 w-24" />
        <div className="pal-skeleton h-8 w-56" />
        <div className="pal-skeleton h-4 w-72" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="pal-card p-5 lg:col-span-2 space-y-4">
          <div className="pal-skeleton h-4 w-32" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="pal-card-muted p-4 space-y-2">
                <div className="pal-skeleton h-3 w-16" />
                <div className="pal-skeleton h-7 w-24" />
              </div>
            ))}
          </div>
        </div>

        <div className="pal-card p-5 space-y-3">
          <div className="pal-skeleton h-4 w-28" />
          <div className="pal-skeleton h-10 w-16" />
          <div className="pal-skeleton h-4 w-40" />
        </div>
      </div>

      <div className="pal-card p-5 space-y-3">
        <div className="pal-skeleton h-4 w-32" />
        <div className="pal-skeleton h-12 w-full" />
        <div className="pal-skeleton h-12 w-full" />
      </div>
    </div>
  );
}