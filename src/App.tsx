import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { CookieConsentBanner } from './components/public/CookieConsentBanner';
import { PwaUpdateToast } from './components/pwa/PwaUpdateToast';
import { db } from './db/dexie';
import { startSyncQueueAutoFlush } from './db/syncQueue';
import { getOrCreateDeviceId, getStageName } from './lib/deviceIdentity';
import { importOfflineBundleFromFile } from './lib/offlineBundle';
import { getRpcClient } from './lib/backend';
import { ChurchHubPage } from './pages/ChurchHubPage';
import { ChurchSongEditorPage } from './pages/ChurchSongEditorPage';
import { CookiesPolicyPage } from './pages/CookiesPolicyPage';
import { HomePage } from './pages/HomePage';
import { LandingPage } from './pages/LandingPage';
import { LiveStagePage } from './pages/LiveStagePage';
import { PairRedirectPage } from './pages/PairRedirectPage';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { SongbankPage } from './pages/SongbankPage';
import { SongEditorPage } from './pages/SongEditorPage';
import { TermsPage } from './pages/TermsPage';

function ScrollManager() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const id = hash.slice(1);
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0 });
  }, [pathname, hash]);

  return null;
}

function LaunchQueueHandler() {
  const navigate = useNavigate();

  useEffect(() => {
    const win = window as unknown as {
      launchQueue?: {
        setConsumer: (
          cb: (launchParams: { files?: Array<{ getFile: () => Promise<File> }> }) => void,
        ) => void;
      };
    };
    if (!win.launchQueue?.setConsumer) {
      return;
    }

    win.launchQueue.setConsumer((launchParams) => {
      const fileHandle = launchParams.files?.[0];
      if (!fileHandle) return;
      void fileHandle
        .getFile()
        .then((file) => importOfflineBundleFromFile(file, getStageName() || 'Musician', db))
        .then((summary) => {
          navigate(summary.targetRoute);
        })
        .catch(() => {
          // Ignore invalid launch file
        });
    });
  }, [navigate]);

  return null;
}

export default function App() {
  useEffect(() => {
    const client = getRpcClient();
    return startSyncQueueAutoFlush(db, client, getOrCreateDeviceId);
  }, []);

  return (
    <BrowserRouter>
      <ScrollManager />
      <LaunchQueueHandler />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/app" element={<HomePage />} />
        <Route path="/org/:churchId" element={<ChurchHubPage />} />
        <Route path="/org/:churchId/song/new" element={<ChurchSongEditorPage />} />
        <Route path="/org/:churchId/song/:songId/edit" element={<ChurchSongEditorPage />} />
        <Route path="/church/:churchId" element={<ChurchHubPage />} />
        <Route path="/church/:churchId/song/new" element={<ChurchSongEditorPage />} />
        <Route path="/church/:churchId/song/:songId/edit" element={<ChurchSongEditorPage />} />
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/cookies" element={<CookiesPolicyPage />} />
        <Route path="/bank/:songbankId" element={<SongbankPage />} />
        <Route path="/bank/:songbankId/song/new" element={<SongEditorPage />} />
        <Route path="/bank/:songbankId/song/:songId/edit" element={<SongEditorPage />} />
        <Route path="/bank/:songbankId/stage" element={<LiveStagePage />} />
        <Route path="/pair" element={<PairRedirectPage />} />
      </Routes>
      <CookieConsentBanner />
      <PwaUpdateToast />
    </BrowserRouter>
  );
}
