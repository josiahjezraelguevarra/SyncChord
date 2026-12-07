import type { ParsedSection } from './chordEngine';

export interface SectionColorStyle {
  pill: string;
  pillActive: string;
  badge: string;
  badgeActive: string;
  cardActive: string;
}

const DARK_SECTION_STYLES: Record<ParsedSection['type'], SectionColorStyle> = {
  verse: {
    pill: 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/35 hover:bg-sky-500/25',
    pillActive: 'bg-sky-500 text-zinc-950 shadow',
    badge: 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/35',
    badgeActive: 'bg-sky-500 text-zinc-950',
    cardActive: 'border-sky-500/60 bg-sky-500/5 ring-1 ring-sky-400/30',
  },
  'pre-chorus': {
    pill: 'bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/35 hover:bg-indigo-500/25',
    pillActive: 'bg-indigo-500 text-white shadow',
    badge: 'bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/35',
    badgeActive: 'bg-indigo-500 text-white',
    cardActive: 'border-indigo-500/60 bg-indigo-500/5 ring-1 ring-indigo-400/30',
  },
  chorus: {
    pill: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/35 hover:bg-rose-500/25',
    pillActive: 'bg-rose-500 text-white shadow',
    badge: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/35',
    badgeActive: 'bg-rose-500 text-white',
    cardActive: 'border-rose-500/60 bg-rose-500/5 ring-1 ring-rose-400/30',
  },
  bridge: {
    pill: 'bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/35 hover:bg-violet-500/25',
    pillActive: 'bg-violet-500 text-white shadow',
    badge: 'bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/35',
    badgeActive: 'bg-violet-500 text-white',
    cardActive: 'border-violet-500/60 bg-violet-500/5 ring-1 ring-violet-400/30',
  },
  intro: {
    pill: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35 hover:bg-emerald-500/25',
    pillActive: 'bg-emerald-500 text-zinc-950 shadow',
    badge: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35',
    badgeActive: 'bg-emerald-500 text-zinc-950',
    cardActive: 'border-emerald-500/60 bg-emerald-500/5 ring-1 ring-emerald-400/30',
  },
  outro: {
    pill: 'bg-teal-500/15 text-teal-300 ring-1 ring-teal-500/35 hover:bg-teal-500/25',
    pillActive: 'bg-teal-500 text-zinc-950 shadow',
    badge: 'bg-teal-500/15 text-teal-300 ring-1 ring-teal-500/35',
    badgeActive: 'bg-teal-500 text-zinc-950',
    cardActive: 'border-teal-500/60 bg-teal-500/5 ring-1 ring-teal-400/30',
  },
  tag: {
    pill: 'bg-fuchsia-500/15 text-fuchsia-300 ring-1 ring-fuchsia-500/35 hover:bg-fuchsia-500/25',
    pillActive: 'bg-fuchsia-500 text-white shadow',
    badge: 'bg-fuchsia-500/15 text-fuchsia-300 ring-1 ring-fuchsia-500/35',
    badgeActive: 'bg-fuchsia-500 text-white',
    cardActive: 'border-fuchsia-500/60 bg-fuchsia-500/5 ring-1 ring-fuchsia-400/30',
  },
  section: {
    pill: 'bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/35 hover:bg-cyan-500/25',
    pillActive: 'bg-cyan-500 text-zinc-950 shadow',
    badge: 'bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/35',
    badgeActive: 'bg-cyan-500 text-zinc-950',
    cardActive: 'border-cyan-500/60 bg-cyan-500/5 ring-1 ring-cyan-400/30',
  },
};

const LIGHT_SECTION_STYLES: Record<ParsedSection['type'], SectionColorStyle> = {
  verse: {
    pill: 'bg-sky-100 text-sky-800 ring-1 ring-sky-300 hover:bg-sky-200',
    pillActive: 'bg-sky-600 text-white shadow',
    badge: 'bg-sky-100 text-sky-800 ring-1 ring-sky-300',
    badgeActive: 'bg-sky-600 text-white',
    cardActive: 'border-sky-500 bg-sky-50/70 ring-1 ring-sky-400/40',
  },
  'pre-chorus': {
    pill: 'bg-indigo-100 text-indigo-800 ring-1 ring-indigo-300 hover:bg-indigo-200',
    pillActive: 'bg-indigo-600 text-white shadow',
    badge: 'bg-indigo-100 text-indigo-800 ring-1 ring-indigo-300',
    badgeActive: 'bg-indigo-600 text-white',
    cardActive: 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-400/40',
  },
  chorus: {
    pill: 'bg-rose-100 text-rose-800 ring-1 ring-rose-300 hover:bg-rose-200',
    pillActive: 'bg-rose-600 text-white shadow',
    badge: 'bg-rose-100 text-rose-800 ring-1 ring-rose-300',
    badgeActive: 'bg-rose-600 text-white',
    cardActive: 'border-rose-500 bg-rose-50/70 ring-1 ring-rose-400/40',
  },
  bridge: {
    pill: 'bg-violet-100 text-violet-800 ring-1 ring-violet-300 hover:bg-violet-200',
    pillActive: 'bg-violet-600 text-white shadow',
    badge: 'bg-violet-100 text-violet-800 ring-1 ring-violet-300',
    badgeActive: 'bg-violet-600 text-white',
    cardActive: 'border-violet-500 bg-violet-50/70 ring-1 ring-violet-400/40',
  },
  intro: {
    pill: 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300 hover:bg-emerald-200',
    pillActive: 'bg-emerald-600 text-white shadow',
    badge: 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300',
    badgeActive: 'bg-emerald-600 text-white',
    cardActive: 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400/40',
  },
  outro: {
    pill: 'bg-teal-100 text-teal-800 ring-1 ring-teal-300 hover:bg-teal-200',
    pillActive: 'bg-teal-600 text-white shadow',
    badge: 'bg-teal-100 text-teal-800 ring-1 ring-teal-300',
    badgeActive: 'bg-teal-600 text-white',
    cardActive: 'border-teal-500 bg-teal-50/70 ring-1 ring-teal-400/40',
  },
  tag: {
    pill: 'bg-fuchsia-100 text-fuchsia-800 ring-1 ring-fuchsia-300 hover:bg-fuchsia-200',
    pillActive: 'bg-fuchsia-600 text-white shadow',
    badge: 'bg-fuchsia-100 text-fuchsia-800 ring-1 ring-fuchsia-300',
    badgeActive: 'bg-fuchsia-600 text-white',
    cardActive: 'border-fuchsia-500 bg-fuchsia-50/70 ring-1 ring-fuchsia-400/40',
  },
  section: {
    pill: 'bg-cyan-100 text-cyan-800 ring-1 ring-cyan-300 hover:bg-cyan-200',
    pillActive: 'bg-cyan-600 text-white shadow',
    badge: 'bg-cyan-100 text-cyan-800 ring-1 ring-cyan-300',
    badgeActive: 'bg-cyan-600 text-white',
    cardActive: 'border-cyan-500 bg-cyan-50/70 ring-1 ring-cyan-400/40',
  },
};

/**
 * Returns non-amber color classes per section type so section headings stay
 * visually distinct from amber chords and neutral lyrics.
 */
export function getSectionColorStyle(
  type: ParsedSection['type'],
  isLight = false,
): SectionColorStyle {
  const palette = isLight ? LIGHT_SECTION_STYLES : DARK_SECTION_STYLES;
  return palette[type] ?? palette.section;
}
