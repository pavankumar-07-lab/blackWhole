export function TrackListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading tracks">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl p-2">
          <div className="bw-skeleton h-12 w-12 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <div className="bw-skeleton h-3.5 w-2/3 rounded-full" />
            <div className="bw-skeleton h-3 w-1/3 rounded-full" />
          </div>
          <div className="bw-skeleton h-3 w-10 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function CardGridSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
      {Array.from({ length: cards }).map((_, i) => (
        <div key={i} className="space-y-2">
          <div className="bw-skeleton aspect-square w-full rounded-2xl" />
          <div className="bw-skeleton h-3.5 w-3/4 rounded-full" />
          <div className="bw-skeleton h-3 w-1/2 rounded-full" />
        </div>
      ))}
    </div>
  );
}
