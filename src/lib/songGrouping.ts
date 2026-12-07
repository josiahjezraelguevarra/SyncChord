export const VERSION_PRESETS = [
  'Original',
  'Acoustic',
  'Live',
  'Youth',
  'Short Cut',
  'Extended',
  'Bilingual',
] as const;

export function normalizeSongTitleKey(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function normalizeVersionLabel(label?: string | null): string {
  return (label ?? '').trim();
}

export function formatVersionBadge(label?: string | null, fallback = 'Default'): string {
  const clean = normalizeVersionLabel(label);
  return clean || fallback;
}

export function sortSongVersions<T extends { versionLabel?: string; updatedAt?: string }>(
  versions: T[],
): T[] {
  return [...versions].sort((a, b) => {
    const la = normalizeVersionLabel(a.versionLabel);
    const lb = normalizeVersionLabel(b.versionLabel);
    const aIsDefault = !la || la.toLowerCase() === 'original' || la.toLowerCase() === 'default';
    const bIsDefault = !lb || lb.toLowerCase() === 'original' || lb.toLowerCase() === 'default';
    if (aIsDefault && !bIsDefault) return -1;
    if (!aIsDefault && bIsDefault) return 1;
    const cmp = la.localeCompare(lb, undefined, { sensitivity: 'base' });
    if (cmp !== 0) return cmp;
    return (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
  });
}

export function groupSongsByTitle<
  T extends { id: string; title: string; versionLabel?: string; updatedAt?: string },
>(songs: T[]): Array<{ key: string; title: string; versions: T[] }> {
  const map = new Map<string, { key: string; title: string; versions: T[] }>();
  for (const song of songs) {
    const key = normalizeSongTitleKey(song.title) || song.id;
    const existing = map.get(key);
    if (existing) {
      existing.versions.push(song);
    } else {
      map.set(key, { key, title: song.title, versions: [song] });
    }
  }
  return Array.from(map.values())
    .map((g) => ({ ...g, versions: sortSongVersions(g.versions) }))
    .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
}

export function findSiblingVersions<
  T extends { id: string; title: string; versionLabel?: string; updatedAt?: string },
>(songs: T[], current: T | null): T[] {
  if (!current) return [];
  const key = normalizeSongTitleKey(current.title);
  if (!key) return [current];
  return sortSongVersions(songs.filter((s) => normalizeSongTitleKey(s.title) === key));
}
