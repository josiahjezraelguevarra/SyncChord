interface PageSkeletonProps {
  variant: 'hub' | 'stage' | 'editor';
  label?: string;
}

/**
 * Animated loading skeleton tailored to Songbank/Org hubs, Live Stage, and Song Editors.
 */
export function PageSkeleton({ variant, label = 'Loading view...' }: PageSkeletonProps) {
  if (variant === 'stage') {
    return (
      <main
        role="status"
        aria-live="polite"
        className="flex h-dvh flex-col overflow-hidden bg-zinc-950 text-zinc-50"
      >
        <span className="sr-only">{label}</span>
        {/* Header skeleton */}
        <div className="safe-pt flex items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-900 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 animate-pulse rounded-xl bg-zinc-800" />
            <div className="space-y-1.5">
              <div className="h-4 w-40 animate-pulse rounded bg-zinc-800" />
              <div className="h-3 w-28 animate-pulse rounded bg-zinc-800/70" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-10 w-20 animate-pulse rounded-xl bg-zinc-800" />
            <div className="h-10 w-20 animate-pulse rounded-xl bg-amber-500/20" />
          </div>
        </div>

        {/* Transpose bar skeleton */}
        <div className="border-b border-zinc-800 bg-zinc-900/70 px-4 py-2.5">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div className="h-9 w-36 animate-pulse rounded-xl bg-zinc-800" />
            <div className="h-9 w-48 animate-pulse rounded-xl bg-zinc-800" />
          </div>
        </div>

        {/* Section pills skeleton */}
        <div className="flex gap-2 border-b border-zinc-800 bg-zinc-900/50 px-4 py-2.5">
          <div className="h-8 w-20 animate-pulse rounded-full bg-zinc-800" />
          <div className="h-8 w-24 animate-pulse rounded-full bg-zinc-800" />
          <div className="h-8 w-20 animate-pulse rounded-full bg-zinc-800" />
          <div className="h-8 w-16 animate-pulse rounded-full bg-zinc-800" />
        </div>

        {/* Chart blocks skeleton */}
        <div className="flex-1 space-y-5 px-4 py-5 sm:px-6">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="mx-auto max-w-6xl space-y-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-4"
            >
              <div className="h-5 w-24 animate-pulse rounded bg-zinc-800" />
              <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-800/70" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-zinc-800/60" />
              <div className="h-4 w-4/5 animate-pulse rounded bg-zinc-800/50" />
            </div>
          ))}
        </div>
      </main>
    );
  }

  if (variant === 'editor') {
    return (
      <main role="status" aria-live="polite" className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
        <span className="sr-only">{label}</span>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 animate-pulse rounded-xl bg-zinc-800" />
            <div className="space-y-1.5">
              <div className="h-5 w-36 animate-pulse rounded bg-zinc-800" />
              <div className="h-3 w-52 animate-pulse rounded bg-zinc-800/70" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-10 w-44 animate-pulse rounded-xl bg-zinc-800" />
            <div className="h-10 w-28 animate-pulse rounded-xl bg-amber-500/20" />
          </div>
        </div>

        <div className="grid gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:grid-cols-12">
          <div className="h-11 animate-pulse rounded-xl bg-zinc-800 sm:col-span-5" />
          <div className="h-11 animate-pulse rounded-xl bg-zinc-800 sm:col-span-3" />
          <div className="h-11 animate-pulse rounded-xl bg-zinc-800 sm:col-span-2" />
          <div className="h-11 animate-pulse rounded-xl bg-zinc-800 sm:col-span-2" />
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-80 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/60" />
          <div className="hidden h-80 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/40 lg:block" />
        </div>
      </main>
    );
  }

  // 'hub' (SongbankPage / ChurchHubPage)
  return (
    <main role="status" aria-live="polite" className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <span className="sr-only">{label}</span>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 animate-pulse rounded-xl bg-zinc-800" />
          <div className="space-y-1.5">
            <div className="h-6 w-48 animate-pulse rounded bg-zinc-800" />
            <div className="h-3 w-36 animate-pulse rounded bg-zinc-800/70" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-10 w-28 animate-pulse rounded-xl bg-zinc-800" />
          <div className="h-10 w-28 animate-pulse rounded-xl bg-amber-500/20" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="h-10 w-full animate-pulse rounded-xl bg-zinc-900 sm:w-72" />
        <div className="h-10 w-32 animate-pulse rounded-xl bg-amber-500/20" />
      </div>

      <div className="h-11 w-full animate-pulse rounded-xl bg-zinc-900" />

      <div className="space-y-3">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-24 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4"
          />
        ))}
      </div>
    </main>
  );
}
