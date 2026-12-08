import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  FileText,
  KeyRound,
  Layers,
  QrCode,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { InteractiveHeroPreview } from '../components/public/InteractiveHeroPreview';
import { PublicLayout } from '../components/public/PublicLayout';
import { InstallAppPrompt } from '../components/pwa/InstallAppPrompt';
import { db } from '../db/dexie';

const HOW_TO_STEPS = [
  {
    step: '01',
    title: 'Pick a Stage Name & Enter a Code',
    desc: 'Open the Workspace, type your stage name, and create a Songbank or join with a 4-character room code (MD, EDIT, or JAM). No email or password required.',
    icon: KeyRound,
  },
  {
    step: '02',
    title: 'Paste Chords or Tap-to-Drop',
    desc: 'Paste standard chords-over-lyrics and format them into a clean interactive chart in one click, or tap any word to drop chords. Organize gigs into ordered Setlists with custom keys.',
    icon: FileText,
  },
  {
    step: '03',
    title: 'Sync Online or Over Phone Hotspot',
    desc: 'Connected to the internet? Changes sync automatically. No venue Wi-Fi? Connect phones over a standard mobile hotspot by scanning two quick QR codes—missing songs transfer directly too.',
    icon: QrCode,
  },
  {
    step: '04',
    title: 'Play Live with Personal Overrides',
    desc: 'When your MD steps the key or jumps to the Chorus, every screen follows. Need Capo 2, Nashville numbers, or a locked screen? Toggle Local Override just for yourself.',
    icon: SlidersHorizontal,
  },
] as const;

const ROLE_TIERS = [
  {
    code: 'MD-XXXX',
    role: 'Music Director (MD)',
    tone: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
    badge: 'bg-amber-500 text-zinc-950',
    summary:
      'Creates the Songbank, manages the band roster, adjusts member permissions, leads live song and section jumps, and controls band-wide transpositions.',
  },
  {
    code: 'EDIT-XXXX',
    role: 'Collaborator',
    tone: 'border-sky-500/35 bg-sky-500/10 text-sky-200',
    badge: 'bg-sky-500 text-zinc-950',
    summary:
      'Adds and edits songs, builds gig setlists, and can transpose the live room when permitted—while MD Master codes stay hidden.',
  },
  {
    code: 'JAM-XXXX',
    role: 'Musician View',
    tone: 'border-zinc-700 bg-zinc-900/80 text-zinc-200',
    badge: 'bg-zinc-700 text-zinc-100',
    summary:
      'Follows live charts with full personal freedom: Lock View, Capo 0–11, Sharps/Flats, Nashville Number System, font sizing, and 1/2-column layout.',
  },
] as const;

const FAQ_ITEMS = [
  {
    q: 'Do my bandmates need to create an account or download an app?',
    a: 'No. SyncChord runs right in your browser and can be added to your home screen if you like. Every musician opens the link, enters their stage name once, and joins with a room code or stage QR.',
  },
  {
    q: 'How does offline sync work without a Wi-Fi router?',
    a: 'Turn on a standard mobile Wi-Fi hotspot on any phone (cellular data can be on or off). Pair devices by scanning two quick QR codes—or pasting a short pairing code—to connect phones and tablets directly on stage.',
  },
  {
    q: 'What if the Music Director is offline, but a vocalist is remote or online?',
    a: 'Any single device on stage that has both internet access and a local hotspot pairing automatically bridges the two groups—keeping offline stage players and online members in sync without duplicates.',
  },
  {
    q: 'Will changing my Capo or Nashville Numbers affect the rest of the band?',
    a: 'Never. Your Local Override settings (Capo 0–11, Nashville Numbers, Lock My View, Sharp/Flat spelling, Font Size, Columns, and Dark/Sunlight theme) stay strictly on your own device.',
  },
] as const;

export function LandingPage() {
  const [cachedBankCount, setCachedBankCount] = useState(0);

  useEffect(() => {
    db.songbanks
      .count()
      .then((count) => setCachedBankCount(count))
      .catch(() => {
        // Ignore storage unavailability in restricted environments
      });
  }, []);

  return (
    <PublicLayout>
      {/* HERO SECTION */}
      <section className="relative overflow-hidden border-b border-zinc-800/80 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-500/10 via-zinc-950 to-zinc-950">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-10 sm:gap-10 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1 text-xs font-semibold text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              No Login &middot; No Router &middot; Free &amp; Works Offline
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-zinc-50 sm:text-5xl sm:leading-[1.1]">
              Keep your whole band in the same key—even offline.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-zinc-300 sm:text-lg">
              SyncChord lets Music Directors and musicians share chord &amp; lyric charts, gig
              setlists, live key transpositions, and section jumps across phones and tablets—online
              or completely offline over a phone hotspot.
            </p>

            <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                to="/app"
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 text-sm font-bold text-zinc-950 shadow-lg shadow-amber-500/15 transition hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 sm:w-auto"
              >
                Launch Workspace
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                to="/#how-to-use"
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-5 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 sm:w-auto"
              >
                How to Use
              </Link>

              <InstallAppPrompt variant="button" />
            </div>

            {cachedBankCount > 0 && (
              <div>
                <Link
                  to="/app"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20"
                >
                  Resume on this device: {cachedBankCount} cached Songbank
                  {cachedBankCount === 1 ? '' : 's'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>

          <div className="lg:col-span-6">
            <InteractiveHeroPreview />
          </div>
        </div>
      </section>

      {/* ABOUT SECTION */}
      <section id="about" className="scroll-mt-20 border-b border-zinc-800/80 py-12 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
              About SyncChord
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
              Built for real stages where Wi-Fi drops and keys change mid-set.
            </h2>
            <p className="text-sm leading-relaxed text-zinc-400 sm:text-base">
              Most chord apps trap teams behind paid per-seat accounts or fail the moment church or
              venue internet cuts out. SyncChord saves your charts right on your device first and
              keeps everyone connected online or directly over a local phone hotspot.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            <article className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                <WifiOff className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-zinc-50">
                Works Offline &amp; Device-to-Device
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                Once opened or added to your home screen, SyncChord boots immediately with zero
                signal and shares missing songs directly between devices on stage.
              </p>
            </article>

            <article className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <Radio className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-zinc-50">
                Seamless Online &amp; Offline Bridging
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                If one bandmate has internet while others are offline on a hotspot, that device
                automatically bridges updates so the whole team stays together.
              </p>
            </article>

            <article className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                <Layers className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-zinc-50">Musician-Grade Stage Tools</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                Includes one-click text-to-chart formatting, Tap-to-Drop chord placement, smart
                sharps/flats, Capo math, Nashville Numbers, keep-screen-awake, and auto-scroll.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* HOW TO USE SECTION */}
      <section id="how-to-use" className="scroll-mt-20 border-b border-zinc-800/80 py-12 sm:py-20">
        <div className="mx-auto max-w-6xl space-y-14 px-4 sm:px-6">
          <div className="max-w-2xl space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
              How to Use SyncChord
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
              From blank chart to synchronized stage in four steps.
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_TO_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.step}
                  className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-amber-400">
                        STEP {item.step}
                      </span>
                      <Icon className="h-5 w-5 text-zinc-400" />
                    </div>
                    <h3 className="mt-3 text-base font-bold text-zinc-50">{item.title}</h3>
                    <p className="mt-2 text-xs leading-relaxed text-zinc-400">{item.desc}</p>
                  </div>
                </article>
              );
            })}
          </div>

          {/* 3-Tier Access Codes */}
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-zinc-50">Three No-Login Access Tiers</h3>
            <div className="grid gap-4 md:grid-cols-3">
              {ROLE_TIERS.map((tier) => (
                <div key={tier.code} className={`rounded-2xl border p-5 ${tier.tone}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold">{tier.role}</span>
                    <span className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${tier.badge}`}>
                      {tier.code}
                    </span>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed opacity-90">{tier.summary}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Native Exclusive FAQ Accordion */}
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-zinc-50">Frequently Asked Questions</h3>
            <div className="space-y-2.5">
              {FAQ_ITEMS.map((faq) => (
                <details
                  key={faq.q}
                  name="syncchord-faq"
                  className="group rounded-2xl border border-zinc-800 bg-zinc-900/60 transition open:border-amber-500/40"
                >
                  <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-4 px-5 py-3.5 text-sm font-semibold text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
                    <span>{faq.q}</span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200 group-open:rotate-180 group-open:text-amber-400" />
                  </summary>
                  <div className="border-t border-zinc-800/80 px-5 py-3.5 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                    {faq.a}
                  </div>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* PRIVACY & LEGAL SUMMARY BAND */}
      <section className="py-14 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-6 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 sm:flex-row sm:items-center sm:p-8">
            <div className="max-w-xl space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                Privacy-First &amp; Transparent
              </div>
              <h2 className="text-xl font-bold text-zinc-50">
                Your charts stay yours—with zero tracking cookies.
              </h2>
              <p className="text-sm text-zinc-400">
                Read clearly how offline device storage, optional cloud rooms, and direct
                device-to-device stage links handle your data.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <Link
                to="/privacy"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
              >
                Data Privacy
              </Link>
              <Link
                to="/terms"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
              >
                Terms &amp; Conditions
              </Link>
              <Link
                to="/cookies"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
              >
                Cookies &amp; Storage
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
