import { useEffect } from 'react';
import { BrowserRouter, Link, Route, Routes, useParams } from 'react-router-dom';
import { db } from './db/dexie';
import { startSyncQueueAutoFlush } from './db/syncQueue';
import { getOrCreateDeviceId } from './lib/deviceIdentity';
import { getRpcClient } from './lib/supabase';
import { HomePage } from './pages/HomePage';
import { PairRedirectPage } from './pages/PairRedirectPage';
import { SongbankPage } from './pages/SongbankPage';
import { SongEditorPage } from './pages/SongEditorPage';

function StubRoutePage({ title }: { title: string }) {
  const params = useParams();
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col items-start justify-center gap-4 px-6 py-10">
      <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-300 ring-1 ring-amber-400/30">
        Route Scaffolded (Coming in Sprints 3–5)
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
  useEffect(() => {
    const client = getRpcClient();
    return startSyncQueueAutoFlush(db, client, getOrCreateDeviceId);
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/bank/:songbankId" element={<SongbankPage />} />
        <Route path="/bank/:songbankId/song/new" element={<SongEditorPage />} />
        <Route path="/bank/:songbankId/song/:songId/edit" element={<SongEditorPage />} />
        <Route path="/bank/:songbankId/stage" element={<StubRoutePage title="Live Stage View" />} />
        <Route path="/pair" element={<PairRedirectPage />} />
      </Routes>
    </BrowserRouter>
  );
}
