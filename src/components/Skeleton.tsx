// Loading placeholders (DESIGN.md "Loading"): rounded shapes in the layout of
// what's coming, with a slow shimmer, so there are no blank moments.

export function SkeletonBlock({ className }: { className: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />
}

/** A placeholder for a list of transactions or category rows */
export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-4" role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <SkeletonBlock className="size-10 shrink-0" />
          <div className="flex flex-1 flex-col gap-2">
            <SkeletonBlock className="h-3 w-2/3" />
            <SkeletonBlock className="h-2.5 w-1/3" />
          </div>
          <SkeletonBlock className="h-3 w-14" />
        </div>
      ))}
    </div>
  )
}
