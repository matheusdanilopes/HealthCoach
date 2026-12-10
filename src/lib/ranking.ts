// Ranking between users, by total XP (the same XP that drives the levels).
//
// Only users who opt in (users.ranking_opt_in) take part, and only what the
// rewards already show is exposed: a short name, level, XP and streak —
// never weight, diet or any other health data.

export interface RankingEntry {
  userId: string;
  name: string;      // short display name ("Ana S.")
  xp: number;
  level: number;
  title: string;
  streak: number;
}

export interface RankedEntry extends RankingEntry {
  /** 1-based; users with the same XP share the position (1, 2, 2, 4…). */
  position: number;
}

/** "Ana Souza Lima" → "Ana L."; one name stays as is. */
export function rankingDisplayName(fullName: string | null | undefined): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Usuário';
  const first = parts[0];
  if (parts.length === 1) return first;
  const last = parts[parts.length - 1];
  return `${first} ${last[0].toUpperCase()}.`;
}

/** Sorted by XP (ties by name), with shared positions on equal XP. */
export function rankEntries(entries: ReadonlyArray<RankingEntry>): RankedEntry[] {
  const sorted = [...entries].sort(
    (a, b) => b.xp - a.xp || a.name.localeCompare(b.name, 'pt-BR') || a.userId.localeCompare(b.userId),
  );
  let position = 0;
  return sorted.map((e, i) => {
    if (i === 0 || e.xp !== sorted[i - 1].xp) position = i + 1;
    return { ...e, position };
  });
}

export interface RankingStanding {
  position: number;
  total: number;
  me: RankedEntry;
  /** The closest user with more XP, and how much XP passes them (gap + 1). */
  ahead: { name: string; toPass: number } | null;
  /** When leading (alone or tied): the next user below and the lead in XP. */
  behind: { name: string; lead: number } | null;
}

/**
 * Where the user stands. `liveXp` replaces the user's own XP (the dashboard
 * updates it as things are logged) before ranking. Null if not in the list.
 */
export function rankingStanding(
  entries: ReadonlyArray<RankingEntry>,
  userId: string,
  liveXp?: number,
): RankingStanding | null {
  if (!entries.some((e) => e.userId === userId)) return null;
  const list = liveXp == null ? entries : entries.map((e) => (e.userId === userId ? { ...e, xp: liveXp } : e));
  const ranked = rankEntries(list);
  const index = ranked.findIndex((e) => e.userId === userId);
  const me = ranked[index];

  // Closest user with strictly more XP.
  let ahead: RankingStanding['ahead'] = null;
  for (let i = index - 1; i >= 0; i--) {
    if (ranked[i].xp > me.xp) {
      ahead = { name: ranked[i].name, toPass: ranked[i].xp - me.xp + 1 };
      break;
    }
  }

  let behind: RankingStanding['behind'] = null;
  if (!ahead) {
    const next = ranked.find((e) => e.xp < me.xp);
    if (next) behind = { name: next.name, lead: me.xp - next.xp };
  }

  return { position: me.position, total: ranked.length, me, ahead, behind };
}
