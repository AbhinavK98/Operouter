export function CatalogSkeleton({ count = 9 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 space-y-2">
              <div className="h-4 w-44 rounded skeleton-shimmer" />
              <div className="h-3 w-32 rounded skeleton-shimmer" />
            </div>
            <div className="h-6 w-12 rounded skeleton-shimmer" />
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-3 w-full rounded skeleton-shimmer" />
            <div className="h-3 w-3/4 rounded skeleton-shimmer" />
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
            <div className="h-3 w-40 rounded skeleton-shimmer" />
            <div className="h-6 w-24 rounded skeleton-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}
