import { redirect } from 'next/navigation';
import { getSession, getUserRow } from '@/lib/session';
import { brazilToday } from '@/lib/timezone';
import { getRankingEntries, isRankingOptIn, rankingAvailable } from '@/lib/ranking-data';
import RankingView from '@/components/rewards/RankingView';

export const metadata = { title: 'Ranking — HealthCoach' };

export default async function RankingPage() {
  const session = await getSession();
  if (!session?.user) redirect('/login');

  const userId = session.user.id;
  const profile = await getUserRow(userId);
  const entries = rankingAvailable(profile)
    ? await getRankingEntries(brazilToday()).catch((err) => {
        console.error('[ranking] failed:', err instanceof Error ? err.message : err);
        return null;
      })
    : null;

  return <RankingView userId={userId} optIn={isRankingOptIn(profile)} entries={entries} />;
}
