import { Link } from 'react-router-dom';
import { Scale } from 'lucide-react';
import { PublicLayout } from '../components/public/PublicLayout';

export function TermsPage() {
  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl space-y-8 px-4 py-12 sm:px-6 sm:py-16">
        <header className="space-y-3 border-b border-zinc-800 pb-6">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300 ring-1 ring-amber-500/30">
            <Scale className="h-3.5 w-3.5" />
            Service Terms
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-zinc-50">
            Terms &amp; Conditions
          </h1>
          <p className="text-xs text-zinc-400">Effective Date: December 8, 2026</p>
          <p className="text-sm leading-relaxed text-zinc-300">
            By accessing or using SyncChord, you agree to these Terms &amp; Conditions. Please read
            them carefully before creating or sharing Songbanks with your team.
          </p>
        </header>

        <section className="space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">1. Service Scope</h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            SyncChord is provided as a zero-login Progressive Web App for organizing chord charts,
            setlists, and real-time stage synchronization. SyncChord operates offline locally on your
            device and optionally synchronizes via cloud infrastructure or peer-to-peer WebRTC links.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">
            2. User Content &amp; Music Copyright Responsibility
          </h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            You retain full responsibility for all lyrics, ChordPro files, annotations, and setlists
            you enter or distribute inside a Songbank. By storing or sharing copyrighted worship or
            commercial songs, you represent that your band, church, or organization holds the
            necessary licenses or permissions (such as CCLI, OneLicense, or publisher authorization)
            to reproduce and display those charts for rehearsal and performance.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">3. Room Code Custody &amp; Band Roles</h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            Because SyncChord uses code-based entry without accounts, anyone holding a room&apos;s{' '}
            <code className="font-mono text-amber-300">MD-XXXX</code> or{' '}
            <code className="font-mono text-sky-300">EDIT-XXXX</code> code can exercise the
            corresponding permissions. Keep Music Director Master codes restricted to trusted
            leaders, and share <code className="font-mono text-zinc-200">JAM-XXXX</code> codes with
            general band members.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">4. Acceptable Use</h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            You agree not to abuse cloud endpoints, attempt unauthorized access to other teams&apos;
            Songbanks, overload Realtime channels with automated traffic, or upload unlawful or
            malicious content.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">
            5. Offline Backups &amp; Disclaimer of Warranties
          </h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            SyncChord is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without
            warranties of uninterrupted uptime or fitness for a particular purpose. While SyncChord is
            engineered for resilient offline caching, clearing browser site data or losing a device
            before cloud sync completes may erase local-only changes. Keep backups of critical
            charts before major live events.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-xl font-bold text-zinc-50">6. Related Policies</h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            For details on device storage and data handling, review our{' '}
            <Link to="/privacy" className="font-semibold text-amber-300 hover:underline">
              Data Privacy Policy
            </Link>{' '}
            and{' '}
            <Link to="/cookies" className="font-semibold text-amber-300 hover:underline">
              Cookies &amp; Local Storage Policy
            </Link>
            .
          </p>
        </section>
      </article>
    </PublicLayout>
  );
}
