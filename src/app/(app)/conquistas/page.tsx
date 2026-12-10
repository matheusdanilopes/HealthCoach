import { redirect } from 'next/navigation';
import { getSession, getUserRow } from '@/lib/session';
import { brazilToday } from '@/lib/timezone';
import { getRewardsData } from '@/lib/rewards-data';
import { rewardTargets, summarize } from '@/lib/rewards';
import ConquistasView from '@/components/rewards/ConquistasView';

export const metadata = { title: 'Conquistas — HealthCoach' };

export default async function ConquistasPage() {
  const session = await getSession();
  if (!session?.user) redirect('/login');

  const userId = session.user.id;
  const today = brazilToday();
  const profile = await getUserRow(userId);
  const targets = rewardTargets(profile);
  const { base, today: todayRecord } = await getRewardsData(userId, today, targets);

  return <ConquistasView summary={summarize(base, todayRecord, targets)} />;
}
