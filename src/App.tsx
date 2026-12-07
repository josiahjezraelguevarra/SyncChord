import { useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { db } from './db/dexie';
import { startSyncQueueAutoFlush } from './db/syncQueue';
import { getOrCreateDeviceId } from './lib/deviceIdentity';
import { getRpcClient } from './lib/supabase';
import { HomePage } from './pages/HomePage';
import { LiveStagePage } from './pages/LiveStagePage';
import { PairRedirectPage } from './pages/PairRedirectPage';
import { SongbankPage } from './pages/SongbankPage';
import { SongEditorPage } from './pages/SongEditorPage';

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
        <Route path="/bank/:songbankId/stage" element={<LiveStagePage />} />
        <Route path="/pair" element={<PairRedirectPage />} />
      </Routes>
    </BrowserRouter>
  );
}
