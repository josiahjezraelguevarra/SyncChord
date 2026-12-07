import { useEffect, useRef, useState } from 'react';
import { RefreshCw, ShieldCheck, WifiOff, X } from 'lucide-react';
import { createSongbankLocalFirst } from '../../lib/api';
import { generateSongbankCodes, type SongbankCodeBundle } from '../../lib/roomCodes';
import { isSupabaseConfigured } from '../../lib/supabase';

interface CreateSongbankModalProps {
  isOpen: boolean;
  stageName: string;
  isOnline: boolean;
  onClose: () => void;
  onCreated: (songbankId: string) => void;
}

export function CreateSongbankModal({
  isOpen,
  stageName,
  isOnline,
  onClose,
  onCreated,
}: CreateSongbankModalProps) {
  const [name, setName] = useState('');
  const [codes, setCodes] = useState<SongbankCodeBundle>(() => generateSongbankCodes());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setName('');
    setCodes(generateSongbankCodes());
    setError(null);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, submitting]);

  if (!isOpen) {
    return null;
  }

  const willSyncImmediately = isOnline && isSupabaseConfigured;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) {
      return;
    }
    setError(null);
    setSubmitting(true);

    try {
      const result = await createSongbankLocalFirst({
        name,
        stageName,
        codes,
        isOnline,
      });
      onCreated(result.songbank.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to create Songbank.');
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-songbank-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="create-songbank-title" className="text-lg font-bold text-zinc-50">
              Create New Songbank
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              You will be the Music Director (MD) for this room.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="songbank-name-input"
              className="block text-xs font-semibold uppercase tracking-wider text-zinc-300"
            >
              Songbank Name
            </label>
            <input
              ref={inputRef}
              id="songbank-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Sunday Morning Worship"
              maxLength={80}
              required
              className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/20"
            />
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Generated Access Codes
              </span>
              <button
                type="button"
                onClick={() => setCodes(generateSongbankCodes())}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-amber-300 hover:bg-zinc-800"
              >
                <RefreshCw className="h-3 w-3" />
                Regenerate
              </button>
            </div>

            <dl className="mt-2.5 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-2">
                <dt className="text-[10px] font-medium uppercase text-amber-300">MD Master</dt>
                <dd className="mt-0.5 font-mono text-xs font-bold text-amber-100">
                  {codes.mdMasterCode}
                </dd>
              </div>
              <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2 py-2">
                <dt className="text-[10px] font-medium uppercase text-sky-300">Collaborator</dt>
                <dd className="mt-0.5 font-mono text-xs font-bold text-sky-100">
                  {codes.collabCode}
                </dd>
              </div>
              <div className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-2">
                <dt className="text-[10px] font-medium uppercase text-zinc-400">Musician</dt>
                <dd className="mt-0.5 font-mono text-xs font-bold text-zinc-100">
                  {codes.viewCode}
                </dd>
              </div>
            </dl>
          </div>

          {!willSyncImmediately ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                {isSupabaseConfigured
                  ? 'You are currently offline. This Songbank will save locally now and auto-sync to the cloud when connected.'
                  : 'Running in Local Offline Mode (Supabase env not configured). Saved locally and ready for Hotspot P2P.'}
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>Will sync immediately to the cloud and cache locally for offline stage use.</span>
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Creating...' : 'Create Songbank'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
