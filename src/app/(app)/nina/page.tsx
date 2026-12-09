import { redirect } from 'next/navigation';
import { getSession, getUserRow } from '@/lib/session';
import { dayNetKcal, dayWaterTarget, getDayStatus, toTargets } from '@/lib/day-status';
import { brazilToday } from '@/lib/timezone';
import NinaChat, { type SavedConversation } from '@/components/chat/NinaChat';
import { loadLatestConversation } from '@/lib/chat/store';

export default async function NinaPage() {
  const session = await getSession();
  if (!session?.user) redirect('/login');

  const userId = session.user.id;
  const today = brazilToday();

  // Totais do dia: as sugestões de pergunta usam o que ainda falta, com a
  // mesma conta das outras telas (a parte creditada do treino volta para a meta e a meta
  // de água inclui o extra do treino).
  const [profile, day, conversation] = await Promise.all([
    getUserRow(userId),
    getDayStatus(userId, today),
    // O chat abre na conversa mais recente. Sem a tabela chat_messages (ou
    // com o banco instável), abre vazio em vez de quebrar a página.
    loadLatestConversation(userId).catch((err): SavedConversation | null => {
      console.error('[nina] latest conversation', err instanceof Error ? err.message : err);
      return null;
    }),
  ]);
  if (!profile) redirect('/login');


  return (
    <NinaChat
      profile={profile}
      initialConversation={conversation}
      initialCalories={dayNetKcal(day, toTargets(profile).credit)}
      initialProtein={day.protein}
      initialWater={day.waterMl}
      waterTargetMl={dayWaterTarget(toTargets(profile), day)}
    />
  );
}
