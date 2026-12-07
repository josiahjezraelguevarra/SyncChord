import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { PublicLayout } from '../components/public/PublicLayout';

export function PrivacyPolicyPage() {
  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl space-y-8 px-4 py-12 sm:px-6 sm:py-16">
        <header className="space-y-3 border-b border-zinc-800 pb-6">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
            <ShieldCheck className="h-3.5 w-3.5" />
            Privacy &amp; Data Protection
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-zinc-50">
            Data Privacy Policy
          </h1>
          <p className="text-xs text-zinc-400">Effective Date: December 8, 2026</p>
          <p className="text-sm leading-relaxed text-zinc-300">
            SyncChord is designed around a strict zero-login philosophy. We do not ask for email
            addresses, passwords, phone numbers, or user profiles, and we never run advertising or
            behavioral tracking scripts.
          </p>
        </header>

        <nav
          aria-label="Privacy policy sections"
          className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 text-xs"
        >
          <span className="font-bold uppercase tracking-wider text-zinc-400">On this page</span>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-amber-300">
            <li>
              <a href="#local-data" className="hover:underline">
                1. On-Device Data
              </a>
            </li>
            <li>
              <a href="#cloud-sync" className="hover:underline">
                2. Optional Cloud Sync
              </a>
            </li>
            <li>
              <a href="#p2p-sync" className="hover:underline">
                3. Offline P2P Sync
              </a>
            </li>
            <li>
              <a href="#security" className="hover:underline">
                4. Access Control &amp; Security
              </a>
            </li>
            <li>
              <a href="#erasure" className="hover:underline">
                5. Retention &amp; Deletion
              </a>
            </li>
          </ul>
        </nav>

        <section id="local-data" className="scroll-mt-24 space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">1. Data Stored Locally on Your Device</h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            When you open SyncChord, your browser generates a random UUID{' '}
            <code className="font-mono text-amber-300">deviceId</code> and stores your chosen{' '}
            <code className="font-mono text-amber-300">stageName</code>, stage display preferences
            (theme, font size, columns, accidental spelling), and cached Songbanks, Songs, and
            Setlists inside <code className="font-mono text-zinc-200">localStorage</code> and{' '}
            <code className="font-mono text-zinc-200">IndexedDB</code>. If you run SyncChord in
            Local Offline Mode without cloud configuration, your data never leaves your device or
            local Wi-Fi hotspot.
          </p>
        </section>

        <section id="cloud-sync" className="scroll-mt-24 space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">2. Optional Cloud Sync (Supabase)</h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            When cloud sync is enabled and your device is online, creating or joining a Songbank
            sends only the data necessary for band collaboration:
          </p>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-zinc-300">
            <li>
              Songbank name, generated room codes, and private{' '}
              <code className="font-mono text-zinc-200">realtime_topic</code> identifier.
            </li>
            <li>
              Your chosen Stage Name, role, and permission flags (paired internally with your random
              device identifier).
            </li>
            <li>ChordPro song charts, titles, artists, keys, BPMs, and gig setlists you save.</li>
            <li>
              Ephemeral live performance messages (active song, target key, section ID, and
              online presence) broadcast over Realtime channels without database logging.
            </li>
          </ul>
        </section>

        <section id="p2p-sync" className="scroll-mt-24 space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">3. Direct Peer-to-Peer Stage Sync</h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            Offline QR pairing uses serverless WebRTC (<code className="font-mono">RTCPeerConnection</code>{' '}
            with empty ICE servers). Signaling SDP payloads are compressed directly into the QR code
            or <code className="font-mono">SC1:</code> token you exchange with bandmates, and
            subsequent live state and song transfers flow directly between connected devices over your
            local hotspot.
          </p>
        </section>

        <section id="security" className="scroll-mt-24 space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">4. Access Control &amp; Security</h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            Cloud database access is enforced exclusively through parameterized{' '}
            <code className="font-mono">SECURITY DEFINER</code> RPCs with raw public table{' '}
            <code className="font-mono">SELECT</code> access disabled. Other bandmates see an opaque{' '}
            <code className="font-mono">member_id</code> and your Stage Name—never your raw{' '}
            <code className="font-mono">deviceId</code>. Higher-tier room codes (MD Master and
            Collaborator) are automatically redacted from lower-privilege responses.
          </p>
        </section>

        <section id="erasure" className="scroll-mt-24 space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">5. Retention &amp; Self-Service Deletion</h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            You can clear all locally stored Songbanks, songs, preferences, and device identifiers at
            any time from the{' '}
            <Link to="/cookies#device-controls" className="font-semibold text-amber-300 hover:underline">
              Cookies &amp; Local Storage controls
            </Link>
            . A Music Director can also remove any device from a Songbank roster or delete songs and
            setlists directly from the Songbank library.
          </p>
        </section>
      </article>
    </PublicLayout>
  );
}
