import { useEffect, useRef, useState } from 'react';
import { RefreshCw, ShieldCheck, WifiOff } from 'lucide-react';
import { createSongbankLocalFirst } from '../../lib/api';
import { generateSongbankCodes, type SongbankCodeBundle } from '../../lib/roomCodes';
import { isCloudBackendConfigured } from '../../lib/backend';
import { ModalSheet } from '../ui/ModalSheet';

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

    return () => {
      window.clearTimeout(timer);
    };
  }, [isOpen]);

  const willSyncImmediately = isOnline && isCloudBackendConfigured;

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
    <ModalSheet
      isOpen={isOpen}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="Create New Songbank"
      subtitle="You will be the Music Director (MD) for this room."
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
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
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-base text-zinc-50 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/20 sm:text-sm"
          />
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Generated Access Codes
            </span>
            <button
              type="button"
              onClick={() => setCodes(generateSongbankCodes())}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-zinc-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Regenerate
            </button>
          </div>

          <dl className="mt-2.5 grid grid-cols-1 gap-2 text-center sm:grid-cols-3">
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2">
              <dt className="text-[10px] font-medium uppercase text-amber-300">MD Master</dt>
              <dd className="mt-0.5 font-mono text-sm font-bold text-amber-100 sm:text-xs">
                {codes.mdMasterCode}
              </dd>
            </div>
            <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-2">
              <dt className="text-[10px] font-medium uppercase text-sky-300">Collaborator</dt>
              <dd className="mt-0.5 font-mono text-sm font-bold text-sky-100 sm:text-xs">
                {codes.collabCode}
              </dd>
            </div>
            <div className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2">
              <dt className="text-[10px] font-medium uppercase text-zinc-400">Musician</dt>
              <dd className="mt-0.5 font-mono text-sm font-bold text-zinc-100 sm:text-xs">
                {codes.viewCode}
              </dd>
            </div>
          </dl>
        </div>

        {!willSyncImmediately ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              {isCloudBackendConfigured
                ? 'You are currently offline. This Songbank will save locally now and auto-sync to the cloud when connected.'
                : 'Running in Local Offline Mode. Saved locally and ready for Hotspot P2P.'}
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
            className="min-h-[44px] rounded-xl px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="min-h-[44px] rounded-xl bg-amber-500 px-5 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Creating...' : 'Create Songbank'}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
