import { memo } from 'react';
import Link from 'next/link';
import { ChevronRight, Flame, Shield } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { RewardsSummary } from '@/lib/rewards';

interface RewardsBarProps {
  summary: RewardsSummary;
}

/** Level, XP and streak at a glance; opens the Conquistas screen. */
export default memo(function RewardsBar({ summary }: RewardsBarProps) {
  const { level, streak } = summary;
  const flameOn = streak.current > 0 && streak.activeToday;

  return (
    <Link
      href="/conquistas"
      aria-label={`Nível ${level.level}, ${level.title}. Sequência de ${streak.current} dias. Ver conquistas`}
      className="group flex items-center gap-3 rounded-2xl bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 px-3 py-2.5 shadow-[0_1px_3px_0_rgb(0,0,0,0.04)] dark:shadow-none active:scale-[0.99] transition-transform"
    >
      {/* Level */}
      <span className="relative h-10 w-10 flex-shrink-0 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white flex flex-col items-center justify-center shadow-sm shadow-violet-600/30">
        <span className="text-[8px] font-semibold uppercase tracking-wider opacity-80 leading-none">Nível</span>
        <span className="text-[16px] font-extrabold tabular-nums leading-none mt-0.5">{level.level}</span>
      </span>

      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-1.5 min-w-0">
          <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">{level.title}</span>
          {summary.todayXp > 0 && (
            <span className="flex-shrink-0 text-[10px] font-bold tabular-nums text-violet-600 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/40 px-1.5 py-px rounded-md">
              +{summary.todayXp} XP hoje
            </span>
          )}
        </span>
        <span className="mt-1.5 block h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
          <span
            className="block h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-500 transition-[width] duration-700 ease-out"
            style={{ width: `${Math.max(level.progress * 100, 3)}%` }}
          />
        </span>
        <span className="mt-1 block text-[10px] tabular-nums text-zinc-400 dark:text-zinc-500 truncate">
          {level.maxed ? 'Nível máximo alcançado' : `${level.toNext.toLocaleString('pt-BR')} XP para o nível ${level.level + 1}`}
        </span>
      </span>

      {/* Streak */}
      <span
        className={cn(
          'flex-shrink-0 flex items-center gap-1 h-9 pl-2 pr-2.5 rounded-xl',
          flameOn ? 'bg-orange-50 dark:bg-orange-950/30' : 'bg-zinc-100 dark:bg-zinc-800/80',
        )}
      >
        <Flame
          className={cn('w-4 h-4', flameOn ? 'text-orange-500 animate-flame' : 'text-zinc-400')}
          fill={flameOn ? 'currentColor' : 'none'}
        />
        <span className={cn('text-[14px] font-bold tabular-nums', flameOn ? 'text-orange-600 dark:text-orange-400' : 'text-zinc-500')}>
          {streak.current}
        </span>
        {streak.shields > 0 && (
          <span className="flex items-center gap-0.5 ml-0.5" aria-label={`${streak.shields} escudo(s)`}>
            <Shield className="w-3 h-3 text-sky-500" fill="currentColor" />
            {streak.shields > 1 && <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400">{streak.shields}</span>}
          </span>
        )}
      </span>

      <ChevronRight className="w-4 h-4 text-zinc-300 dark:text-zinc-600 flex-shrink-0 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
});
