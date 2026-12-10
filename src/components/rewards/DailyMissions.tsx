import { memo } from 'react';
import { Check, Droplets, Dumbbell, Flame, Beef, UtensilsCrossed, Target, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Mission, MissionKey, RewardsSummary } from '@/lib/rewards';

const ICONS: Record<MissionKey, typeof Check> = {
  meals: UtensilsCrossed,
  water: Droplets,
  protein: Beef,
  calories: Target,
  workout: Dumbbell,
};

const COLORS: Record<MissionKey, { bar: string; chip: string; icon: string }> = {
  meals:    { bar: 'bg-emerald-500', chip: 'bg-emerald-50 dark:bg-emerald-950/40', icon: 'text-emerald-500' },
  water:    { bar: 'bg-sky-500',     chip: 'bg-sky-50 dark:bg-sky-950/40',         icon: 'text-sky-500' },
  protein:  { bar: 'bg-rose-500',    chip: 'bg-rose-50 dark:bg-rose-950/40',       icon: 'text-rose-500' },
  calories: { bar: 'bg-amber-500',   chip: 'bg-amber-50 dark:bg-amber-950/40',     icon: 'text-amber-500' },
  workout:  { bar: 'bg-orange-500',  chip: 'bg-orange-50 dark:bg-orange-950/40',   icon: 'text-orange-500' },
};

function MissionRow({ m }: { m: Mission }) {
  const Icon = ICONS[m.key];
  const c = COLORS[m.key];
  return (
    <li className="flex items-center gap-3 py-2">
      <span
        className={cn(
          'h-8 w-8 flex-shrink-0 rounded-[10px] flex items-center justify-center transition-colors',
          m.done ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/30' : c.chip,
        )}
      >
        {m.done
          ? <Check key="done" className="w-4 h-4 animate-mission-check" strokeWidth={3} />
          : <Icon className={cn('w-4 h-4', c.icon)} />}
      </span>
      <span className="flex-1 min-w-0">
        <span className="flex items-center justify-between gap-2">
          <span className={cn('text-[13px] font-semibold truncate', m.done ? 'text-zinc-500 dark:text-zinc-400' : 'text-zinc-800 dark:text-zinc-100')}>
            {m.title}
            {m.bonus && <span className="ml-1.5 text-[9px] font-bold uppercase tracking-wide text-orange-500 align-middle">bônus</span>}
          </span>
          <span
            className={cn(
              'flex-shrink-0 text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-md',
              m.done ? 'bg-violet-100 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300' : 'text-zinc-400 dark:text-zinc-500',
            )}
          >
            +{m.xp} XP
          </span>
        </span>
        <span className="mt-1 flex items-center gap-2">
          <span className="flex-1 h-1 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
            <span
              className={cn('block h-full rounded-full transition-[width] duration-700 ease-out', m.done ? 'bg-emerald-500' : m.over ? 'bg-amber-400' : c.bar)}
              style={{ width: `${Math.max(m.progress * 100, m.progress > 0 ? 4 : 0)}%` }}
            />
          </span>
          <span className="flex-shrink-0 text-[10px] text-zinc-400 dark:text-zinc-500 tabular-nums max-w-[55%] truncate">{m.detail}</span>
        </span>
      </span>
    </li>
  );
}

/** Today's missions with progress, XP and the perfect-day banner. */
export default memo(function DailyMissions({ summary }: { summary: RewardsSummary }) {
  const core = summary.missions.filter((m) => !m.bonus);
  const doneCore = core.filter((m) => m.done).length;

  return (
    <section
      aria-labelledby="missions-title"
      className="rounded-3xl bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 p-4 shadow-[0_1px_3px_0_rgb(0,0,0,0.04)] dark:shadow-none"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-xl bg-violet-50 dark:bg-violet-950/40 flex items-center justify-center">
            <Flame className="w-[18px] h-[18px] text-violet-500" />
          </span>
          <div>
            <h2 id="missions-title" className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100 leading-tight">
              Missões de hoje
            </h2>
            <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
              {summary.perfectToday ? 'Todas cumpridas!' : `${doneCore} de ${core.length} cumpridas`}
            </p>
          </div>
        </div>
        <span className="text-[12px] font-bold tabular-nums text-violet-600 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/40 px-2.5 py-1 rounded-lg">
          +{summary.todayXp} XP
        </span>
      </div>

      {summary.perfectToday && (
        <div className="mt-3 flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-100 to-yellow-50 dark:from-amber-950/40 dark:to-yellow-950/20 px-3 py-2 animate-pop-in">
          <Sparkles className="w-4 h-4 text-amber-500 flex-shrink-0" />
          <p className="text-[12px] font-semibold text-amber-800 dark:text-amber-200">
            Dia perfeito! +25 XP de bônus ⭐
          </p>
        </div>
      )}

      <ul className="mt-2 divide-y divide-zinc-100 dark:divide-zinc-800/80">
        {summary.missions.map((m) => <MissionRow key={m.key} m={m} />)}
      </ul>
    </section>
  );
});
