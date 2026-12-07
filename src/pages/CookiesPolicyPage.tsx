import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Cookie, Trash2 } from 'lucide-react';
import { PublicLayout } from '../components/public/PublicLayout';
import { db } from '../db/dexie';
import {
  acknowledgeStorageConsent,
  clearAllLocalSyncChordData,
  getStorageConsent,
} from '../lib/storageConsent';

const STORAGE_INVENTORY = [
  {
    name: 'syncchord:device_id',
    type: 'localStorage',
    purpose: 'Random client-generated UUID identifying this device for Songbank permissions.',
    persistence: 'Persistent until cleared',
  },
  {
    name: 'syncchord:stage_name',
    type: 'localStorage',
    purpose: 'Remembers your display name on the band roster without requiring an account.',
    persistence: 'Persistent until cleared',
  },
  {
    name: 'syncchord:stage_prefs',
    type: 'localStorage',
    purpose: 'Stores your Dark/Sunlight theme, font size, 1/2-column layout, and NNS preference.',
    persistence: 'Persistent until cleared',
  },
  {
    name: 'syncchord:storage_consent',
    type: 'localStorage',
    purpose: 'Remembers whether you dismissed the functional storage notice banner.',
    persistence: 'Persistent until cleared',
  },
  {
    name: 'SyncChordDB',
    type: 'IndexedDB (Dexie.js)',
    purpose: 'Caches your Songbanks, songs, setlists, roster, and pending offline edits.',
    persistence: 'Persistent until cleared',
  },
  {
    name: 'workbox-precache-*',
    type: 'Service Worker Cache',
    purpose: 'Stores app HTML, JS, CSS, and icons so SyncChord boots offline with zero signal.',
    persistence: 'Managed automatically on PWA update',
  },
] as const;

export function CookiesPolicyPage() {
  const [counts, setCounts] = useState({ songbanks: 0, songs: 0, setlists: 0 });
  const [consent, setConsent] = useState(() => getStorageConsent());
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearedBanner, setClearedBanner] = useState(false);

  const loadCounts = useCallback(async () => {
    try {
      const [songbanks, songs, setlists] = await Promise.all([
        db.songbanks.count(),
        db.songs.count(),
        db.setlists.count(),
      ]);
      setCounts({ songbanks, songs, setlists });
    } catch {
      // Ignore in environments without IndexedDB
    }
  }, []);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  async function handleClearAll() {
    await clearAllLocalSyncChordData(db);
    setConfirmClear(false);
    setClearedBanner(true);
    setConsent(getStorageConsent());
    await loadCounts();
  }

  return (
    <PublicLayout>
      <article className="mx-auto max-w-4xl space-y-8 px-4 py-12 sm:px-6 sm:py-16">
        <header className="space-y-3 border-b border-zinc-800 pb-6">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300 ring-1 ring-amber-500/30">
            <Cookie className="h-3.5 w-3.5" />
            Cookies &amp; Browser Storage
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-zinc-50">
            Cookies &amp; Local Storage Policy
          </h1>
          <p className="text-xs text-zinc-400">Effective Date: December 8, 2026</p>
          <p className="text-sm leading-relaxed text-zinc-300">
            <strong>SyncChord uses zero advertising, analytics, or third-party tracking cookies.</strong>{' '}
            Instead, we rely exclusively on strictly necessary browser storage (
            <code className="font-mono text-zinc-200">localStorage</code>,{' '}
            <code className="font-mono text-zinc-200">IndexedDB</code>, and Service Worker caches)
            to power zero-login permissions and offline stage reliability.
          </p>
        </header>

        {/* Storage Inventory Table */}
        <section className="space-y-3">
          <h2 className="text-xl font-bold text-zinc-50">Strictly Necessary Storage Inventory</h2>
          <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/60">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950/80 text-zinc-400">
                  <th className="px-4 py-3 font-semibold">Key / Store</th>
                  <th className="px-4 py-3 font-semibold">Mechanism</th>
                  <th className="px-4 py-3 font-semibold">Purpose</th>
                  <th className="px-4 py-3 font-semibold">Persistence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 text-zinc-300">
                {STORAGE_INVENTORY.map((item) => (
                  <tr key={item.name}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-amber-300">
                      {item.name}
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-400">{item.type}</td>
                    <td className="px-4 py-3 text-xs leading-relaxed">{item.purpose}</td>
                    <td className="px-4 py-3 text-xs text-zinc-400">{item.persistence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Self-Service Device Controls */}
        <section
          id="device-controls"
          className="scroll-mt-24 space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-zinc-50">Manage Local Device Data</h2>
              <p className="mt-1 text-xs text-zinc-400">
                Inspect or erase all SyncChord data cached in this browser.
              </p>
            </div>
            <span className="rounded-lg bg-zinc-950 px-3 py-1 text-xs font-medium text-zinc-300 ring-1 ring-zinc-800">
              Notice status: {consent.acknowledged ? 'Acknowledged' : 'Not yet dismissed'}
            </span>
          </div>

          <dl className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <dt className="text-[11px] uppercase text-zinc-400">Cached Songbanks</dt>
              <dd className="mt-1 font-mono text-lg font-bold text-zinc-100">{counts.songbanks}</dd>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <dt className="text-[11px] uppercase text-zinc-400">Cached Songs</dt>
              <dd className="mt-1 font-mono text-lg font-bold text-zinc-100">{counts.songs}</dd>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <dt className="text-[11px] uppercase text-zinc-400">Cached Setlists</dt>
              <dd className="mt-1 font-mono text-lg font-bold text-zinc-100">{counts.setlists}</dd>
            </div>
          </dl>

          {clearedBanner && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              All local Songbanks, songs, preferences, and device identifiers on this browser have
              been cleared.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {!consent.acknowledged && (
              <button
                type="button"
                onClick={() => {
                  setConsent(acknowledgeStorageConsent());
                }}
                className="inline-flex min-h-[44px] items-center rounded-xl bg-amber-500 px-4 text-xs font-bold text-zinc-950 hover:bg-amber-400"
              >
                Acknowledge Essential Storage
              </button>
            )}

            {confirmClear ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleClearAll()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-500"
                >
                  Confirm Erase All Local Data
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-zinc-800 px-4 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setClearedBanner(false);
                  setConfirmClear(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
              >
                <Trash2 className="h-4 w-4" />
                Clear All Local Device Data
              </button>
            )}
          </div>
        </section>
      </article>
    </PublicLayout>
  );
}
