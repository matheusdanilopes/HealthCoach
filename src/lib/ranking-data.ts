import { sql } from '@/lib/db';
import { brazilNDaysAgo } from '@/lib/timezone';
import { foldDays, emptyDay, rewardTargets, summarize } from '@/lib/rewards';
import { getDayRecordsForUsers, HISTORY_DAYS } from '@/lib/rewards-data';
import { rankingDisplayName, type RankingEntry } from '@/lib/ranking';

// Loads the ranking: every user who opted in, with the XP, level and streak
// computed exactly as on their own Conquistas screen (history + today).

/** Whether the users row has the opt-in column (db/migrations/005 ran). */
export function rankingAvailable(profile: object | null | undefined): boolean {
  return !!profile && 'ranking_opt_in' in profile;
}

export function isRankingOptIn(profile: { ranking_opt_in?: unknown } | null | undefined): boolean {
  return profile?.ranking_opt_in === true;
}

export async function getRankingEntries(today: string): Promise<RankingEntry[]> {
  // SELECT * so the targets fall back to their defaults when an optional
  // column is missing; the rows never leave the server.
  const users = (await sql`SELECT * FROM users WHERE ranking_opt_in = true`) as Array<
    Parameters<typeof rewardTargets>[0] & { id: string; full_name: string | null }
  >;
  if (users.length === 0) return [];

  const records = await getDayRecordsForUsers(
    users.map((u) => String(u.id)),
    brazilNDaysAgo(HISTORY_DAYS, today),
    today,
  );

  return users.map((u) => {
    const id = String(u.id);
    const targets = rewardTargets(u);
    const days = records.get(id) ?? [];
    const base = foldDays(days.filter((r) => r.date < today), targets);
    const todayRecord = days.find((r) => r.date === today) ?? emptyDay(today);
    const s = summarize(base, todayRecord, targets);
    return {
      userId: id,
      name: rankingDisplayName(u.full_name),
      xp: s.level.xp,
      level: s.level.level,
      title: s.level.title,
      streak: s.streak.current,
    };
  });
}
