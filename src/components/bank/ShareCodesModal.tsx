import { useState } from 'react';
import { Check, Copy, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { LocalSongbank, MemberRole } from '../../db/dexie';
import { redactSongbankForRole } from '../../lib/roomCodes';
import { ModalSheet } from '../ui/ModalSheet';

interface ShareCodesModalProps {
  isOpen: boolean;
  songbank: LocalSongbank;
  role: MemberRole;
  onClose: () => void;
}

export function ShareCodesModal({ isOpen, songbank, role, onClose }: ShareCodesModalProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  const redacted = redactSongbankForRole(songbank, role);
  const tiers: Array<{ label: string; desc: string; code: string; tone: string }> = [];

  if (redacted.mdMasterCode) {
    tiers.push({
      label: 'MD Master Key',
      desc: 'Full control: manage roster, permissions, songs, and live sync.',
      code: redacted.mdMasterCode,
      tone: 'border-amber-500/35 bg-amber-500/10 text-amber-200',
    });
  }
  if (redacted.collabCode) {
    tiers.push({
      label: 'Collaborator Code',
      desc: 'Can add/edit songs, build setlists, and transpose live.',
      code: redacted.collabCode,
      tone: 'border-sky-500/35 bg-sky-500/10 text-sky-200',
    });
  }
  tiers.push({
    label: 'Musician View Code',
    desc: 'Read-only band view with personal Capo, Lock View, and Nashville overrides.',
    code: redacted.viewCode,
    tone: 'border-zinc-700 bg-zinc-950 text-zinc-100',
  });

  async function handleCopy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS/restricted contexts
    }
  }

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Share Room Codes"
      subtitle={songbank.name}
      icon={<QrCode className="h-5 w-5 text-amber-400" />}
      closeLabel="Close share codes"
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
