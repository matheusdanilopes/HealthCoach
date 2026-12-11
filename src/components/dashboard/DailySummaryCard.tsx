'use client';

import { memo, useMemo } from 'react';
import { Flame, Utensils } from 'lucide-react';
import { cn } from '@/lib/utils';
import { calorieBalance, type ExerciseBurn, type ExerciseCreditSettings } from '@/lib/calculations';

const MACRO_SPLIT = { protein: 0.3, carbs: 0.4, fat: 0.3 };
const KCAL_PER_G  = { protein: 4,   carbs: 4,   fat: 9   };

interface DailySummaryCardProps {
  consumed: number;
  /** Workout burn split by source (measured = watch/heart rate). */
  burned: ExerciseBurn;
  /** % of each kind of burn credited back to the target (Profile). */
  creditSettings: ExerciseCreditSettings;
  target: number;
  protein: number;
  carbs: number;
  fat: number;
  tdee?: number | null;
  /** Protein goal in grams; falls back to 30% of the calorie target. */
  proteinTarget?: number | null;
  isToday: boolean;
}

// 270° gauge geometry (compact, so the water card fits on the first screen)
const SIZE   = 112;
const STROKE = 10;
const R      = (SIZE - STROKE) / 2;
const CIRC   = 2 * Math.PI * R;
const ARC    = CIRC * 0.75;

function fmt(n: number) {
  return Math.round(n).toLocaleString('pt-BR');
}

const SideStat = memo(function SideStat({
  icon: Icon,
  label,
  value,
  iconClass,
  hint,
}: {
  icon: typeof Flame;
  label: string;
  value: number;
  iconClass: string;
  hint?: string;
}) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      <div className={cn('h-7 w-7 flex-shrink-0 rounded-lg flex items-center justify-center', iconClass)}>
        <Icon className="w-3.5 h-3.5" />
      </div>
      <div className="min-w-0 leading-none">
        <span className="block text-[15px] font-bold tabular-nums text-zinc-900 dark:text-zinc-50">{fmt(value)}</span>
        <span className="block text-[10px] font-medium text-zinc-400 dark:text-zinc-500 mt-0.5 truncate">
          {label}
          {hint && <span className="text-emerald-600/80 dark:text-emerald-400/80"> · {hint}</span>}
        </span>
      </div>
    </div>
  );
});

const MacroStat = memo(function MacroStat({
  label,
  value,
  target,
  barClass,
  trackClass,
}: {
  label: string;
  value: number;
  target: number;
  barClass: string;
  trackClass: string;
}) {
  const pct = target > 0 ? Math.min((value / target) * 100, 100) : 0;
  const isOver = target > 0 && value > target;
  return (
    <div className="grid grid-cols-[42px_1fr_auto] items-center gap-2 min-w-0">
      <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">{label}</span>
      <div className={cn('h-1.5 w-full rounded-full overflow-hidden', trackClass)}>
        <div
          className={cn('h-full rounded-full transition-all duration-700', isOver ? 'bg-red-500' : barClass)}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-[10px] tabular-nums text-zinc-400 dark:text-zinc-500 text-right">
        <span className={cn('font-semibold', isOver ? 'text-red-500' : 'text-zinc-700 dark:text-zinc-200')}>
          {Math.round(value)}
        </span>
        /{target} g
      </span>
    </div>
  );
});

export default memo(function DailySummaryCard({
  consumed,
  burned: burn,
  creditSettings,
  target,
  protein,
  carbs,
  fat,
  tdee,
  proteinTarget,
  isToday,
}: DailySummaryCardProps) {
  // Only part of the exercise burn goes back into the budget (calorieBalance).
  const { net, credited, burned, creditPct } = calorieBalance(consumed, burn, target, creditSettings);
  const remaining = target - net;
  const isOver    = remaining < 0;
  const pct       = target > 0 ? Math.min(net / target, 1) : 0;
  const isWarning = !isOver && pct > 0.85;

  const ringClass = isOver ? 'text-red-500' : isWarning ? 'text-amber-500' : 'text-emerald-500';

  // Protein follows the user's goal; fat stays at 30% and carbs take the rest.
  const macroTargets = useMemo(() => {
    const protein = proteinTarget && proteinTarget > 0
      ? Math.round(proteinTarget)
      : Math.round((target * MACRO_SPLIT.protein) / KCAL_PER_G.protein);
    const fat = Math.round((target * MACRO_SPLIT.fat) / KCAL_PER_G.fat);
    const carbsKcal = target - protein * KCAL_PER_G.protein - fat * KCAL_PER_G.fat;
    return { protein, carbs: Math.max(Math.round(carbsKcal / KCAL_PER_G.carbs), 0), fat };
  }, [target, proteinTarget]);

  // Actual balance of the day: daily expenditure minus what was eaten (net of credited exercise).
  const deficit = tdee ? tdee - net : null;

  return (
    <section
      aria-label="Resumo do dia"
      className="relative overflow-hidden rounded-3xl border border-zinc-200/60 dark:border-zinc-800/60 bg-white dark:bg-zinc-900/80 shadow-[0_4px_24px_-8px_rgb(0,0,0,0.08)] dark:shadow-none"
    >
      {/* Soft accent glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-56 w-72 rounded-full bg-emerald-400/15 dark:bg-emerald-500/10 blur-3xl"
      />

      <div className="relative p-4">
        <div className="flex items-baseline justify-between gap-2 mb-1">
          <h2 className="text-[15px] font-bold text-zinc-900 dark:text-zinc-50 tracking-tight">
            {isToday ? 'Resumo de hoje' : 'Resumo do dia'}
          </h2>
          <span className="text-[11px] font-semibold tabular-nums text-zinc-400 dark:text-zinc-500">
            Meta {fmt(target)} kcal
          </span>
        </div>
        {/* Daily energy (was a footer band) */}
        {tdee ? (
          <p className="text-[10px] text-zinc-400 dark:text-zinc-500 tabular-nums mb-1">
            Gasto diário <span className="font-semibold text-zinc-600 dark:text-zinc-300">{fmt(tdee)} kcal</span>
            {deficit !== null && deficit !== 0 && (
              <>
                {' · '}{deficit > 0 ? 'déficit' : 'superávit'}{' '}
                <span className={cn('font-semibold', deficit > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400')}>
                  {fmt(Math.abs(deficit))} kcal
                </span>
              </>
            )}
          </p>
        ) : null}

        {/* Gauge · consumed/burned and macros */}
        <div className="flex items-center gap-4">
          <div className="relative flex-shrink-0" style={{ width: SIZE, height: SIZE }}>
            <svg width={SIZE} height={SIZE} className="rotate-[135deg]" aria-hidden>
              <circle
                cx={SIZE / 2} cy={SIZE / 2} r={R}
                fill="none"
                stroke="currentColor"
                strokeWidth={STROKE}
                strokeLinecap="round"
                strokeDasharray={`${ARC} ${CIRC}`}
                className="text-zinc-100 dark:text-zinc-800"
              />
              <circle
                cx={SIZE / 2} cy={SIZE / 2} r={R}
                fill="none"
                stroke="currentColor"
                strokeWidth={STROKE}
                strokeLinecap="round"
                strokeDasharray={`${ARC * Math.max(pct, 0)} ${CIRC}`}
                className={cn(ringClass, 'transition-[stroke-dasharray,color] duration-700 ease-out')}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className={cn(
                  'text-[24px] font-bold tabular-nums leading-none tracking-tight',
                  isOver ? 'text-red-500' : 'text-zinc-900 dark:text-zinc-50'
                )}
              >
                {fmt(Math.abs(remaining))}
              </span>
              <span className="text-[10px] font-medium text-zinc-400 dark:text-zinc-500 mt-1 text-center leading-tight">
                {isOver ? 'kcal excedidas' : 'kcal restantes'}
              </span>
            </div>
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-2.5">
            <div className="grid grid-cols-2 gap-2">
              <SideStat
                icon={Utensils}
                label="ingeridas"
                value={consumed}
                iconClass="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400"
              />
              <SideStat
                icon={Flame}
                label="queimadas"
                value={burned}
                iconClass="bg-orange-50 dark:bg-orange-950/40 text-orange-500 dark:text-orange-400"
                hint={credited > 0 ? `+${fmt(credited)} (${creditPct}%)` : undefined}
              />
            </div>

            {/* Macros */}
            <div className="flex flex-col gap-1.5">
              <MacroStat
                label="Carbo"
                value={carbs}
                target={macroTargets.carbs}
                barClass="bg-amber-400"
                trackClass="bg-amber-100 dark:bg-amber-900/25"
              />
              <MacroStat
                label="Prot"
                value={protein}
                target={macroTargets.protein}
                barClass="bg-emerald-500"
                trackClass="bg-emerald-100 dark:bg-emerald-900/25"
              />
              <MacroStat
                label="Gord"
                value={fat}
                target={macroTargets.fat}
                barClass="bg-rose-400"
                trackClass="bg-rose-100 dark:bg-rose-900/25"
              />
            </div>
          </div>
        </div>
      </div>

    </section>
  );
});
