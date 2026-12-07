import { useEffect, useState } from 'react';
import { Check, Copy, Lock, QrCode } from 'lucide-react';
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

type OrgTierId = 'member' | 'leader' | 'admin';

interface OrgTierOption {
  id: OrgTierId;
  tabLabel: string;
  label: string;
  desc: string;
  code: string;
  isPrivate: boolean;
  tone: string;
  tabActive: string;
}

export function ChurchShareCodesModal({
  isOpen,
  church,
  role,
  onClose,
}: ChurchShareCodesModalProps) {
  const [selectedTierId, setSelectedTierId] = useState<OrgTierId>('member');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedTierId('member');
      setCopiedCode(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const redacted = redactChurchForRole(church, role);
  const tiers: OrgTierOption[] = [
    {
      id: 'member',
      tabLabel: 'Team',
      label: 'Team Member Code',
      desc: 'Browse all Organization songs & singer keys and open any Organization Songbank with zero extra codes.',
      code: redacted.memberCode,
      isPrivate: false,
      tone: 'border-zinc-700 bg-zinc-950 text-zinc-100',
      tabActive: 'bg-zinc-100 text-zinc-950 shadow-sm',
    },
  ];

  if (redacted.leaderCode) {
    tiers.push({
      id: 'leader',
      tabLabel: 'Leader',
      label: 'Team Leader Code',
      desc: 'Add/edit master songs, singer keys, and create or edit Organization Songbanks.',
      code: redacted.leaderCode,
      isPrivate: true,
      tone: 'border-sky-500/35 bg-sky-500/10 text-sky-200',
      tabActive: 'bg-sky-500 text-zinc-950 shadow-sm',
    });
  }

  if (redacted.adminCode) {
    tiers.push({
      id: 'admin',
      tabLabel: 'Admin',
      label: 'Organization Admin Code',
      desc: 'Full control over Organization songs, singers, keys, codes, and all Songbanks (MD access).',
      code: redacted.adminCode,
      isPrivate: true,
      tone: 'border-amber-500/35 bg-amber-500/10 text-amber-200',
      tabActive: 'bg-amber-500 text-zinc-950 shadow-sm',
    });
  }

  const activeTier = tiers.find((t) => t.id === selectedTierId) ?? tiers[0];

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
      title="Share Organization Access Code"
      subtitle={church.name}
      icon={<QrCode className="h-5 w-5 text-amber-400" />}
      closeLabel="Close organization share codes"
      maxWidth="md"
    >
      <div className="space-y-4">
        {tiers.length > 1 && (
          <div
            role="tablist"
            aria-label="Choose organization access level to share"
            className="grid w-full rounded-xl bg-zinc-950 p-1 ring-1 ring-zinc-800"
            style={{ gridTemplateColumns: `repeat(${tiers.length}, minmax(0, 1fr))` }}
          >
            {tiers.map((tier) => {
              const isSelected = activeTier.id === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setSelectedTierId(tier.id);
                    setCopiedCode(null);
                  }}
                  className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                    isSelected ? tier.tabActive : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {tier.tabLabel}
                </button>
              );
            })}
          </div>
        )}

        <div className={`flex flex-col items-center rounded-2xl border p-5 text-center ${activeTier.tone}`}>
          <span className="text-xs font-bold uppercase tracking-wider">{activeTier.label}</span>
          <p className="mt-1 max-w-xs text-xs opacity-80">{activeTier.desc}</p>

          {activeTier.isPrivate && (
            <p className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-1 text-[11px] font-medium">
              <Lock className="h-3 w-3 shrink-0" />
              Share privately — grants elevated room controls
            </p>
          )}

          <div className="mt-4 rounded-2xl bg-white p-3 shadow-md">
            <QRCodeSVG value={activeTier.code} size={184} className="h-auto w-full max-w-[184px]" />
          </div>

          <div className="mt-4 font-mono text-2xl font-bold tracking-widest">
            {activeTier.code}
          </div>

          <button
            type="button"
            onClick={() => void handleCopy(activeTier.code)}
            className="mt-3 inline-flex min-h-[44px] w-full max-w-[220px] items-center justify-center gap-1.5 rounded-xl bg-black/30 px-4 py-2 text-xs font-semibold hover:bg-black/45"
          >
            {copiedCode === activeTier.code ? (
              <>
                <Check className="h-4 w-4 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy Code
              </>
            )}
          </button>
        </div>
      </div>
    </ModalSheet>
  );
}
