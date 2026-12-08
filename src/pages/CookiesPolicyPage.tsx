import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Cookie, Download, Trash2, Upload } from 'lucide-react';
import { PublicLayout } from '../components/public/PublicLayout';
import { db } from '../db/dexie';
import { getStageName } from '../lib/deviceIdentity';
import {
  createFullBackupFile,
  importOfflineBundleFromFile,
  shareOrDownloadBundleFile,
} from '../lib/offlineBundle';
import {
  acknowledgeStorageConsent,
  clearAllLocalSyncChordData,
  getStorageConsent,
} from '../lib/storageConsent';

const STORAGE_INVENTORY = [
  {
    name: 'Anonymous Device Identifier',
    type: 'Browser Storage',
    purpose: 'Random identifier generated on your device to keep your band permissions intact.',
    persistence: 'Saved until cleared',
  },
  {
    name: 'Stage Name',
    type: 'Browser Storage',
    purpose: 'Remembers your display name on the band roster without requiring an account.',
    persistence: 'Saved until cleared',
  },
  {
    name: 'Display Preferences',
    type: 'Browser Storage',
    purpose: 'Stores your Dark/Sunlight theme, font size, 1/2-column layout, and Nashville toggle.',
    persistence: 'Saved until cleared',
  },
  {
    name: 'Notice Preference',
    type: 'Browser Storage',
    purpose: 'Remembers whether you dismissed the essential storage notice banner.',
    persistence: 'Saved until cleared',
  },
  {
    name: 'Offline Songbank Library',
    type: 'On-Device Database',
    purpose: 'Caches your Songbanks, songs, setlists, roster, and pending offline edits.',
    persistence: 'Saved until cleared',
  },
  {
    name: 'Offline App Files',
    type: 'Offline Browser Cache',
    purpose: 'Keeps the app screens and icons available so SyncChord opens with zero signal.',
    persistence: 'Updated automatically when online',
  },
] as const;

export function CookiesPolicyPage() {
  const [counts, setCounts] = useState({ songbanks: 0, songs: 0, setlists: 0 });
  const [consent, setConsent] = useState(() => getStorageConsent());
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearedBanner, setClearedBanner] = useState(false);
  const [backupBanner, setBackupBanner] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const loadCounts = useCallback(async () => {
    try {
      const [songbanks, songs, setlists] = await Promise.all([
        db.songbanks.count(),
        db.songs.count(),
        db.setlists.count(),
      ]);
      setCounts({ songbanks, songs, setlists });
    } catch {
      // Ignore in environments without offline database support
    }
  }, []);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  async function handleClearAll() {
    await clearAllLocalSyncChordData(db);
    setConfirmClear(false);
    setBackupBanner(null);
    setClearedBanner(true);
    setConsent(getStorageConsent());
    await loadCounts();
  }

  async function handleDownloadBackup() {
    setBackupError(null);
    const file = await createFullBackupFile(db);
    const outcome = await shareOrDownloadBundleFile(file, 'SyncChord Device Backup');
    if (outcome !== 'cancelled') {
      setBackupBanner('Device backup saved! Store it safely to restore on another phone or browser.');
    }
  }

  async function handleRestoreBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupError(null);
    setClearedBanner(false);
    try {
      const summary = await importOfflineBundleFromFile(file, getStageName() || 'Musician', db);
      await loadCounts();
      setBackupBanner(
        `Restored "${summary.name}" (${summary.songsImported} songs, ${summary.setlistsImported} setlists).`,
      );
    } catch (err: unknown) {
      setBackupError(err instanceof Error ? err.message : 'Unable to restore backup file.');
    }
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
            Instead, it uses strictly necessary on-device browser storage to remember your Stage
            Name, display settings, and offline Songbank library so everything works reliably on
            stage.
          </p>
        </header>

        {/* Storage Inventory Table */}
        <section className="space-y-3">
          <h2 className="text-xl font-bold text-zinc-50">Strictly Necessary Storage Inventory</h2>
          <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/60">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950/80 text-zinc-400">
                  <th className="px-4 py-3 font-semibold">Item</th>
                  <th className="px-4 py-3 font-semibold">Storage Type</th>
                  <th className="px-4 py-3 font-semibold">Purpose</th>
                  <th className="px-4 py-3 font-semibold">Persistence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 text-zinc-300">
                {STORAGE_INVENTORY.map((item) => (
                  <tr key={item.name}>
                    <td className="px-4 py-3 text-xs font-semibold text-amber-300">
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

          <dl className="grid grid-cols-1 gap-2.5 text-center sm:grid-cols-3 sm:gap-3">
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

          {backupBanner && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              {backupBanner}
            </div>
          )}

          {backupError && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {backupError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void handleDownloadBackup()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-xs font-semibold text-zinc-100 hover:bg-zinc-800"
            >
              <Download className="h-4 w-4 text-amber-400" />
              Download Device Backup
            </button>

            <input
              ref={restoreInputRef}
              type="file"
              accept=".syncchord,application/octet-stream"
              onChange={(e) => void handleRestoreBackup(e)}
              className="sr-only"
              aria-label="Restore device backup file"
            />
            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-xs font-semibold text-zinc-100 hover:bg-zinc-800"
            >
              <Upload className="h-4 w-4 text-emerald-400" />
              Restore Backup
            </button>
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
