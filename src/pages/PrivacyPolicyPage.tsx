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
            SyncChord is built without user accounts. We do not ask for email addresses, passwords,
            phone numbers, or personal profiles, and we never run advertising or behavioral tracking
            scripts.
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
                1. Information Saved on Your Device
              </a>
            </li>
            <li>
              <a href="#cloud-sync" className="hover:underline">
                2. Optional Cloud Sync
              </a>
            </li>
            <li>
              <a href="#p2p-sync" className="hover:underline">
                3. Direct Device-to-Device Sync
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
          <h2 className="text-xl font-bold text-zinc-50">1. Information Saved on Your Device</h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            When you open SyncChord, your browser generates a random anonymous device identifier
            and saves your chosen Stage Name, display preferences (theme, font size, columns, and
            key spelling), and cached Songbanks, songs, and setlists directly on your device so
            everything stays available offline. When you use SyncChord in offline-only mode, your
            data never leaves your device or local stage hotspot.
          </p>
        </section>

        <section id="cloud-sync" className="scroll-mt-24 space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">2. Optional Cloud Sync</h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            When online cloud sync is enabled and your device is connected to the internet, creating
            or joining a Songbank shares only what is needed for band collaboration:
          </p>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-zinc-300">
            <li>Songbank name, generated room codes, and private room channel identifier.</li>
            <li>
              Your chosen Stage Name, band role, and permission settings (associated with your
              random device identifier).
            </li>
            <li>Song titles, artists, keys, tempos, lyric/chord charts, and gig setlists.</li>
            <li>
              Live stage cues (currently selected song, key, active section, and who is online in
              the room), relayed in real time without keeping a log of live cue history.
            </li>
          </ul>
        </section>

        <section id="p2p-sync" className="scroll-mt-24 space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">3. Direct Device-to-Device Sync</h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            Offline QR pairing connects phones and tablets directly over your local Wi-Fi hotspot.
            Connection details are passed directly through the QR code or pairing code you share
            with bandmates, and live stage cues and missing songs travel straight between connected
            devices without passing through external cloud servers.
          </p>
        </section>

        <section id="security" className="scroll-mt-24 space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">4. Access Control &amp; Security</h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            Room access is enforced on the server so only members who have joined a Songbank can
            view its roster, songs, or setlists. Other bandmates see your Stage Name and a room-only
            member label—never your private device identifier. Higher-privilege room codes (such as
            the Music Director code) are hidden from lower-privilege roles.
          </p>
        </section>

        <section id="erasure" className="scroll-mt-24 space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">5. Retention &amp; Self-Service Deletion</h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            You can clear all locally saved Songbanks, songs, preferences, and device identifiers at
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
