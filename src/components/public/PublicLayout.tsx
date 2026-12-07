import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Menu, Music2, ShieldCheck, X } from 'lucide-react';

interface PublicLayoutProps {
  children: ReactNode;
}

const NAV_LINKS = [
  { label: 'About', to: '/#about' },
  { label: 'How to Use', to: '/#how-to-use' },
  { label: 'Privacy', to: '/privacy' },
  { label: 'Terms', to: '/terms' },
  { label: 'Cookies', to: '/cookies' },
] as const;

export function PublicLayout({ children }: PublicLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  return (
    <div className="flex min-h-dvh flex-col bg-zinc-950 text-zinc-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-xl focus:bg-amber-500 focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-zinc-950 focus:shadow-xl"
      >
        Skip to main content
      </a>

      <header className="safe-pt sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2.5 sm:gap-4 sm:px-6 sm:py-3">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="inline-flex min-h-[44px] min-w-0 items-center gap-2 rounded-xl pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 sm:gap-2.5 sm:pr-2"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 ring-1 ring-amber-400/35 sm:h-10 sm:w-10">
              <Music2 className="h-5 w-5 text-amber-400" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-base font-bold tracking-tight text-zinc-50">SyncChord</span>
              <span className="hidden truncate text-[11px] font-medium text-zinc-400 sm:block">
                Live Band Chord Sync
              </span>
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="inline-flex min-h-[44px] items-center rounded-xl px-3.5 text-sm font-medium text-zinc-300 transition hover:bg-zinc-900 hover:text-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/app"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500 px-3 text-xs font-bold text-zinc-950 transition hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 sm:px-4 sm:text-sm"
            >
              Launch App
              <ArrowRight className="h-4 w-4" />
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="public-mobile-nav"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            id="public-mobile-nav"
            aria-label="Mobile navigation"
            className="border-t border-zinc-800 bg-zinc-950 px-4 py-3 md:hidden"
          >
            <ul className="space-y-1">
              {NAV_LINKS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex min-h-[44px] items-center rounded-xl px-3 text-sm font-medium text-zinc-200 hover:bg-zinc-900"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>

      <main id="main-content" className="flex-1">
        {children}
      </main>

      <footer className="safe-pb border-t border-zinc-800/90 bg-zinc-950">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3 sm:col-span-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 ring-1 ring-amber-400/35">
                  <Music2 className="h-4 w-4 text-amber-400" />
                </span>
                <span className="text-base font-bold text-zinc-50">SyncChord</span>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-zinc-400">
                Zero-login chord and lyric synchronization for worship teams and live bands. Works
                online, offline over a mobile hotspot, and everywhere in between.
              </p>
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                <ShieldCheck className="h-4 w-4" />
                No accounts &middot; No tracking cookies
              </p>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Product
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-zinc-400">
                <li>
                  <Link to="/" className="hover:text-amber-300">
                    Home
                  </Link>
                </li>
                <li>
                  <Link to="/#about" className="hover:text-amber-300">
                    About SyncChord
                  </Link>
                </li>
                <li>
                  <Link to="/#how-to-use" className="hover:text-amber-300">
                    How to Use
                  </Link>
                </li>
                <li>
                  <Link to="/app" className="font-semibold text-amber-300 hover:text-amber-200">
                    Open Band Workspace
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Legal &amp; Transparency
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-zinc-400">
                <li>
                  <Link to="/privacy" className="hover:text-amber-300">
                    Data Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="hover:text-amber-300">
                    Terms &amp; Conditions
                  </Link>
                </li>
                <li>
                  <Link to="/cookies" className="hover:text-amber-300">
                    Cookies &amp; Local Storage
                  </Link>
                </li>
                <li>
                  <Link to="/cookies#device-controls" className="hover:text-amber-300">
                    Manage Device Data
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-6 text-xs text-zinc-500">
            <span>SyncChord &copy; {new Date().getFullYear()} &middot; Built for live musicians</span>
            <span>Works online &amp; offline</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
