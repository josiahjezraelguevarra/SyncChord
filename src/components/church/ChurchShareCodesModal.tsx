import { useState } from 'react';
import { Check, Copy, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { ChurchRole, LocalChurch } from '../../db/dexie';
import { redactChurchForRole } from '../../lib/roomCodes';
import { ModalSheet } from '../ui/ModalSheet';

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
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Share Organization Access Codes"
      subtitle={church.name}
      icon={<QrCode className="h-5 w-5 text-amber-400" />}
      closeLabel="Close organization share codes"
      maxWidth="lg"
    >
      <div className="space-y-3.5">
        {tiers.map((tier) => (
          <div key={tier.label} className={`rounded-2xl border p-4 ${tier.tone}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs font-bold uppercase tracking-wider">{tier.label}</div>
                <p className="text-xs opacity-80">{tier.desc}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-lg font-bold tracking-wider">{tier.code}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(tier.code)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-black/25 px-3 py-1.5 text-xs font-semibold hover:bg-black/40"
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

              <div className="shrink-0 rounded-xl bg-white p-2">
                <QRCodeSVG value={tier.code} size={76} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </ModalSheet>
  );
}
