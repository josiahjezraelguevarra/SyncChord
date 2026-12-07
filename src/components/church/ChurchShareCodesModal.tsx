import { useState } from 'react';
import { Check, Copy, QrCode, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { ChurchRole, LocalChurch } from '../../db/dexie';
import { redactChurchForRole } from '../../lib/roomCodes';

interface ChurchShareCodesModalProps {
  isOpen: boolean;
  church: LocalChurch;
  role: ChurchRole;
  onClose: () => void;
}

export function ChurchShareCodesModal({
  isOpen,
  church,
  role,
  onClose,
}: ChurchShareCodesModalProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  if (!isOpen) return null;

  const redacted = redactChurchForRole(church, role);
  const tiers: Array<{ label: string; desc: string; code: string; tone: string }> = [];

  if (redacted.adminCode) {
    tiers.push({
      label: 'Organization Admin Code',
      desc: 'Full control over Organization songs, singers, keys, codes, and all Songbanks (MD access).',
      code: redacted.adminCode,
      tone: 'border-amber-500/35 bg-amber-500/10 text-amber-200',
    });
  }
  if (redacted.leaderCode) {
    tiers.push({
      label: 'Team Leader Code',
      desc: 'Add/edit master songs, singer keys, and create or edit Organization Songbanks.',
      code: redacted.leaderCode,
      tone: 'border-sky-500/35 bg-sky-500/10 text-sky-200',
    });
  }
  tiers.push({
    label: 'Team Member Code',
    desc: 'Browse all Organization songs & singer keys and open any Organization Songbank with zero extra codes.',
    code: redacted.memberCode,
    tone: 'border-zinc-700 bg-zinc-950 text-zinc-100',
  });

  async function handleCopy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // Clipboard blocked
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="church-share-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <QrCode className="h-5 w-5 text-amber-400" />
            <div>
              <h2 id="church-share-title" className="text-lg font-bold text-zinc-50">
                Share Organization Access Codes
              </h2>
              <p className="text-xs text-zinc-400">{church.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close organization share codes"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-3.5">
          {tiers.map((tier) => (
            <div key={tier.label} className={`rounded-2xl border p-4 ${tier.tone}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wider">{tier.label}</div>
                  <p className="text-xs opacity-80">{tier.desc}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="font-mono text-lg font-bold tracking-wider">{tier.code}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(tier.code)}
                      className="inline-flex items-center gap-1 rounded-lg bg-black/25 px-2.5 py-1 text-xs font-semibold hover:bg-black/40"
                    >
                      {copiedCode === tier.code ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-white p-2">
                  <QRCodeSVG value={tier.code} size={76} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
