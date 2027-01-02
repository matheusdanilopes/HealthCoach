import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { buildCoachSnapshot } from '@/lib/coach-data';
import { getHabitPatterns } from '@/lib/checkins-data';
import CoachClient from './CoachClient';

export default async function CoachPage() {
  const session = await getSession();
  if (!session?.user) redirect('/login');

  // Only the user's own numbers are loaded here — the AI is called from the
  // client when the user explicitly asks for an analysis.
  const [snapshot, patterns] = await Promise.all([
    buildCoachSnapshot(session.user.id),
    getHabitPatterns(session.user.id).catch((err) => {
      console.error('[coach] patterns failed:', err instanceof Error ? err.message : err);
      return [];
    }),
  ]);

  return <CoachClient userId={session.user.id} snapshot={snapshot} patterns={patterns} />;
}
