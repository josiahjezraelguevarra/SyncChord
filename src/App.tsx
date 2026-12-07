import { useEffect, useState } from 'react';
import { BrowserRouter, Link, Route, Routes, useParams } from 'react-router-dom';
import { Database, Music2, Radio, ShieldCheck, Smartphone, Wifi, WifiOff } from 'lucide-react';
import { db } from './db/dexie';
import { getOrCreateDeviceId, getStageName } from './lib/deviceIdentity';

function FoundationDiagnosticsPage() {
  const [deviceId] = useState(() => getOrCreateDeviceId());
  const [stageName] = useState(() => getStageName());
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [cachedBankCount, setCachedBankCount] = useState<number | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    db.songbanks
      .count()
      .then((count) => setCachedBankCount(count))
      .catch((err: unknown) => {
        setDbError(err instanceof Error ? err.message : 'IndexedDB unavailable');
      });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-between px-4 py-8 sm:px-6">
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 ring-1 ring-amber-400/30">
              <Music2 className="h-6 w-6 text-amber-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-zinc-50">SyncChord</h1>
              <p className="text-xs text-zinc-400">Offline &amp; Online Band Chord Sync PWA</p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ${
              isOnline
                ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30'
                : 'bg-amber-500/10 text-amber-300 ring-amber-500/30'
            }`}
          >
            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {isOnline ? 'Online' : 'Offline Mode'}
          </span>
        </header>

        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 shadow-lg">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-400">
              Sprint 1 Foundation Ready
            </h2>
            <span className="rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-xs text-zinc-300">
              branch: dev
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Smartphone className="h-4 w-4 text-amber-400" />
                <span>Persistent Device ID</span>
              </div>
              <p className="mt-1.5 font-mono text-sm font-semibold text-zinc-100">
                {deviceId.slice(0, 8)}...{deviceId.slice(-4)}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Stage Name: {stageName ? stageName : 'Not set yet (Sprint 2)'}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Database className="h-4 w-4 text-amber-400" />
                <span>Dexie Offline Store</span>
              </div>
              <p className="mt-1.5 text-sm font-semibold text-zinc-100">
                {dbError ? (
                  <span className="text-rose-400">{dbError}</span>
                ) : cachedBankCount === null ? (
                  'Checking IndexedDB...'
                ) : (
                  `${cachedBankCount} cached Songbank${cachedBankCount === 1 ? '' : 's'}`
                )}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Tables: songbanks, songs, setlists, memberships, mutationQueue
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>PWA &amp; Workbox Shell</span>
              </div>
              <p className="mt-1.5 text-sm font-semibold text-zinc-100">
                Precached SPA Shell
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Configured for Cloudflare Workers Static Assets
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Radio className="h-4 w-4 text-sky-400" />
                <span>Next Up: Sprint 2</span>
              </div>
              <p className="mt-1.5 text-sm font-semibold text-zinc-100">
                Supabase RPCs &amp; Home Entry
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Zero-login Create/Join codes + offline mutation flusher
              </p>
            </div>
          </div>
        </section>
      </div>

      <footer className="mt-8 border-t border-zinc-800/80 pt-4 text-xs text-zinc-500">
        SyncChord v0.1.0 &middot; Zero-login, zero-router stage sync
      </footer>
    </main>
  );
}

function StubRoutePage({ title }: { title: string }) {
  const params = useParams();
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col items-start justify-center gap-4 px-6 py-10">
      <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-300 ring-1 ring-amber-400/30">
        Route Scaffolded (Sprint 1)
      </span>
      <h1 className="text-2xl font-bold text-zinc-50">{title}</h1>
      <p className="text-sm text-zinc-400">
        Route parameters: <code className="font-mono text-zinc-200">{JSON.stringify(params)}</code>
      </p>
      <Link
        to="/"
        className="rounded-lg bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-100 hover:bg-zinc-700"
      >
        Back to Home
      </Link>
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<FoundationDiagnosticsPage />} />
        <Route path="/bank/:songbankId" element={<StubRoutePage title="Songbank Library" />} />
        <Route path="/bank/:songbankId/song/new" element={<StubRoutePage title="New Song Editor" />} />
        <Route
          path="/bank/:songbankId/song/:songId/edit"
          element={<StubRoutePage title="Edit Song" />}
        />
        <Route path="/bank/:songbankId/stage" element={<StubRoutePage title="Live Stage View" />} />
        <Route path="/pair" element={<StubRoutePage title="Offline QR Pairing" />} />
      </Routes>
    </BrowserRouter>
  );
}
