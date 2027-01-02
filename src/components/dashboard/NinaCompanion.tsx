'use client';

import { memo } from 'react';
import Link from 'next/link';
import CoachAvatar from '@/components/chat/CoachAvatar';
import { COACH_NAME } from '@/lib/coach-persona';
import { ninaStage, ninaState } from '@/lib/nina-companion';
import { dayMissions, type DayRecord, type RewardTargets } from '@/lib/rewards';
import { useClock } from '@/lib/use-clock';
import { cn } from '@/lib/utils';

interface NinaCompanionProps {
  record: DayRecord;
  targets: RewardTargets;
  level: number;
}

/** Nina reacting to the day; her plant grows with the user's level. */
export default memo(function NinaCompanion({ record, targets, level }: NinaCompanionProps) {
  const clock = useClock();
  const { mood, line } = ninaState(record, targets, clock?.hour ?? 12);
  const { stage, next } = ninaStage(level);
  const done = dayMissions(record, targets).filter((m) => m.done).length;

  return (
    <Link
      href="/nina"
      aria-label={`${COACH_NAME}: ${line} Conversar`}
      className="flex items-center gap-3 rounded-3xl bg-gradient-to-r from-emerald-50 to-teal-50/50 dark:from-emerald-950/40 dark:to-teal-950/20 border border-emerald-100 dark:border-emerald-900/40 p-3 active:scale-[0.99] transition-transform"
    >
      {/* The key replays the hop each time a mission is completed. */}
      <span key={done} className={cn('flex-shrink-0', done > 0 && 'nina-cheer')}>
        <span className={cn('block', mood === 'party' ? 'nina-float' : undefined)}>
          <CoachAvatar size={60} mood={mood} stage={stage.index} />
        </span>
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug">{clock ? line : 'Oi! Que bom te ver.'}</span>
        <span className="block text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
          Fase {stage.name}{next ? ` · ${next.name} no nível ${next.from}` : ' · fase final'}
        </span>
      </span>
    </Link>
  );
});
