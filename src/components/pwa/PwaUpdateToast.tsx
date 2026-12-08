import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { RefreshCw, X } from 'lucide-react';
import {
  applyPwaUpdate,
  dismissPwaUpdate,
  subscribePwaState,
  type PwaRuntimeState,
} from '../../lib/pwaRuntime';

/**
 * Displays a non-intrusive refresh toast when an app update finishes downloading,
 * suppressed automatically inside Live Stage so it never interrupts performance.
 */
export function PwaUpdateToast() {
  const { pathname } = useLocation();
  const [state, setState] = useState<PwaRuntimeState>({ needRefresh: false, offlineReady: false });

  useEffect(() => subscribePwaState(setState), []);

  const isStageRoute = pathname.endsWith('/stage');
  if (isStageRoute || !state.needRefresh) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="safe-mb animate-sc-sheet fixed bottom-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-zinc-900/95 px-4 py-3 text-xs text-zinc-100 shadow-2xl backdrop-blur-md"
    >
      <div className="min-w-0">
        <p className="font-bold text-amber-300">Update Ready</p>
        <p className="truncate text-zinc-300">Refresh to load the latest SyncChord improvements.</p>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => void applyPwaUpdate()}
          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-400"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
        <button
          type="button"
          aria-label="Dismiss update notice"
          onClick={dismissPwaUpdate}
          className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
