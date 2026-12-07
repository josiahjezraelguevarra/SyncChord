import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Cookie, ShieldCheck } from 'lucide-react';
import { acknowledgeStorageConsent, getStorageConsent } from '../../lib/storageConsent';

export function CookieConsentBanner() {
  const [acknowledged, setAcknowledged] = useState(() => getStorageConsent().acknowledged);

  if (acknowledged) {
    return null;
  }

  function handleAcknowledge() {
    acknowledgeStorageConsent();
    setAcknowledged(true);
  }

  return (
    <div
      role="region"
      aria-label="Cookies and local storage notice"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-zinc-800 bg-zinc-950/95 p-3 shadow-2xl backdrop-blur-md sm:p-4"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
            <Cookie className="h-4 w-4" />
          </span>
          <div className="text-xs leading-relaxed text-zinc-300 sm:text-sm">
            <p className="font-semibold text-zinc-100">
              No tracking or ad cookies — essential stage storage only.
            </p>
            <p className="mt-0.5 text-xs text-zinc-400">
              SyncChord stores your Stage Name, device ID, preferences, and offline Songbanks in
              browser <code className="font-mono text-zinc-300">localStorage</code> and{' '}
              <code className="font-mono text-zinc-300">IndexedDB</code> so charts work offline.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link
            to="/cookies"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            Storage &amp; Cookies Policy
          </Link>
          <button
            type="button"
            onClick={handleAcknowledge}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-bold text-zinc-950 transition hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <ShieldCheck className="h-4 w-4" />
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
