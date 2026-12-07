import { useEffect, useRef, useState } from 'react';
import { Building2, RefreshCw, ShieldCheck, WifiOff, X } from 'lucide-react';
import { createChurchLocalFirst } from '../../lib/churchApi';
import { generateChurchCodes, type ChurchCodeBundle } from '../../lib/roomCodes';
import { isCloudBackendConfigured } from '../../lib/backend';

interface CreateChurchModalProps {
  isOpen: boolean;
  stageName: string;
  isOnline: boolean;
  onClose: () => void;
  onCreated: (churchId: string) => void;
}

export function CreateChurchModal({
  isOpen,
  stageName,
  isOnline,
  onClose,
  onCreated,
}: CreateChurchModalProps) {
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [codes, setCodes] = useState<ChurchCodeBundle>(() => generateChurchCodes());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setLocation('');
    setCodes(generateChurchCodes());
    setError(null);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose, submitting]);

  if (!isOpen) return null;

  const willSyncImmediately = isOnline && isCloudBackendConfigured;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await createChurchLocalFirst({
        name,
        location,
        stageName,
        codes,
        isOnline,
      });
      onCreated(res.church.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to create Organization.');
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-church-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-amber-400" />
            <div>
              <h2 id="create-church-title" className="text-lg font-bold text-zinc-50">
                Create Organization Song Repo
              </h2>
              <p className="text-xs text-zinc-400">
                Centralize songs, every singer&apos;s key, and your organization&apos;s Songbanks.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close create organization modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="church-name-input"
              className="block text-xs font-semibold uppercase tracking-wider text-zinc-300"
            >
              Organization / Team Name
            </label>
            <input
              ref={inputRef}
              id="church-name-input"
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Grace Collective, City Acoustic Crew"
              className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="church-location-input"
              className="block text-xs font-semibold uppercase tracking-wider text-zinc-400"
            >
              Location / Branch (Optional)
            </label>
            <input
              id="church-location-input"
              type="text"
              maxLength={60}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Main Hall, Downtown Studio"
              className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Organization Access Codes
              </span>
              <button
                type="button"
                onClick={() => setCodes(generateChurchCodes())}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-amber-300 hover:bg-zinc-800"
              >
                <RefreshCw className="h-3 w-3" />
                Regenerate
              </button>
            </div>

            <dl className="mt-2.5 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-2">
                <dt className="text-[10px] font-medium uppercase text-amber-300">Admin</dt>
                <dd className="mt-0.5 font-mono text-xs font-bold text-amber-100">
                  {codes.adminCode}
                </dd>
              </div>
              <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2 py-2">
                <dt className="text-[10px] font-medium uppercase text-sky-300">Leader</dt>
                <dd className="mt-0.5 font-mono text-xs font-bold text-sky-100">
                  {codes.leaderCode}
                </dd>
              </div>
              <div className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-2">
                <dt className="text-[10px] font-medium uppercase text-zinc-400">Team</dt>
                <dd className="mt-0.5 font-mono text-xs font-bold text-zinc-100">
                  {codes.memberCode}
                </dd>
              </div>
            </dl>
          </div>

          {!willSyncImmediately ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Saved locally right now and queued to sync automatically when cloud connection is
                available.
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>Syncs immediately to the cloud and caches locally for offline access.</span>
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {submitting ? 'Creating...' : 'Create Organization'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
