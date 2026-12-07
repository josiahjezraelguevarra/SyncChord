import { Shield, Trash2, Users } from 'lucide-react';
import type { LocalRosterMember, MemberRole } from '../../db/dexie';
import { ModalSheet } from '../ui/ModalSheet';

interface RosterModalProps {
  isOpen: boolean;
  myRole: MemberRole;
  myMemberId?: string;
  roster: LocalRosterMember[];
  onTogglePermission: (
    member: LocalRosterMember,
    field: 'canAddSongs' | 'canEditSongs' | 'canTransposeLive',
  ) => void;
  onRemoveMember: (member: LocalRosterMember) => void;
  onClose: () => void;
}

const ROLE_BADGES: Record<MemberRole, string> = {
  md: 'MD',
  collaborator: 'Collaborator',
  viewer: 'Musician',
};

export function RosterModal({
  isOpen,
  myRole,
  myMemberId,
  roster,
  onTogglePermission,
  onRemoveMember,
  onClose,
}: RosterModalProps) {
  if (!isOpen) {
    return null;
  }

  const isMd = myRole === 'md';

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Band Roster & Permissions"
      subtitle={
        isMd
          ? 'Toggle per-device editing and live transposition permissions.'
          : 'Only the Music Director can modify device permissions.'
      }
      icon={<Users className="h-5 w-5 text-amber-400" />}
      closeLabel="Close roster"
      maxWidth="lg"
    >
      <ul className="space-y-3">
        {roster.length === 0 ? (
          <li className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
            No devices recorded in roster cache yet.
          </li>
        ) : (
          roster.map((member) => {
            const isMe = member.memberId === myMemberId;
            const canManageTarget = isMd && member.role !== 'md';

            return (
              <li
                key={member.memberId}
                className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="truncate font-semibold text-zinc-100">{member.stageName}</span>
                    {isMe && (
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300">
                        You
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        member.role === 'md'
                          ? 'bg-amber-500/15 text-amber-300'
                          : member.role === 'collaborator'
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'bg-zinc-800 text-zinc-300'
                      }`}
                    >
                      {member.role === 'md' && <Shield className="h-2.5 w-2.5" />}
                      {ROLE_BADGES[member.role]}
                    </span>
                  </div>

                  {canManageTarget && (
                    <button
                      type="button"
                      onClick={() => onRemoveMember(member)}
                      aria-label={`Remove ${member.stageName}`}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(
                    [
                      { field: 'canAddSongs', label: 'Add Songs' },
                      { field: 'canEditSongs', label: 'Edit Songs' },
                      { field: 'canTransposeLive', label: 'Live Key' },
                    ] as const
                  ).map(({ field, label }) => {
                    const active = member[field];
                    return (
                      <button
                        key={field}
                        type="button"
                        disabled={!canManageTarget}
                        onClick={() => onTogglePermission(member, field)}
                        className={`min-h-[40px] rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                          active
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                        } ${canManageTarget ? 'hover:brightness-110' : 'cursor-default opacity-80'}`}
                      >
                        {label}: {active ? 'On' : 'Off'}
                      </button>
                    );
                  })}
                </div>
              </li>
            );
          })
        )}
      </ul>
    </ModalSheet>
  );
}
