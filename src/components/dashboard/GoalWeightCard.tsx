import Link from 'next/link';
import { Flag, Heart, Pencil } from 'lucide-react';
import { estimateGoal, plannedWeeklyChange } from '@/lib/goal-weight';
import type { Profile } from '@/types';
import type { WeightProjection } from '@/lib/weight-projection';

interface GoalWeightCardProps {
  profile: Profile;
  currentWeight: number;
  projection: WeightProjection | null;
  today: string;
}

const kg = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg`;

function when(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  const part = d <= 10 ? 'início' : d <= 20 ? 'meados' : 'fim';
  const month = new Date(y, m - 1, 15).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return `${part} de ${month}`;
}

/** Goal weight, the user's own reason and the estimated date at today's pace. */
export default function GoalWeightCard({ profile, currentWeight, projection, today }: GoalWeightCardProps) {
  // Column absent: db/migrations/006 hasn't run yet.
  if (!('target_weight' in profile)) return null;
  const target = profile.target_weight == null ? null : Number(profile.target_weight);
  const shell = 'rounded-3xl border border-zinc-200/60 dark:border-zinc-800/60 bg-white dark:bg-zinc-900/80 p-4 shadow-[0_1px_3px_0_rgb(0,0,0,0.04)] dark:shadow-none';

  if (!target || !currentWeight) {
    return (
      <Link href="/profile#meta" className={`${shell} flex items-center gap-3`}>
        <span className="h-10 w-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center flex-shrink-0">
          <Flag className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
        </span>
        <span className="min-w-0">
          <span className="block text-[14px] font-semibold text-zinc-900 dark:text-zinc-50">Aonde você quer chegar?</span>
          <span className="block text-[12px] text-zinc-500 dark:text-zinc-400">Defina um peso e o seu motivo para ver uma data estimada.</span>
        </span>
      </Link>
    );
  }

  const plan = plannedWeeklyChange(profile.target_calories, profile.tdee);
  const real = estimateGoal({ current: currentWeight, target, weeklyChangeKg: projection?.changeKg ?? null, today });
  // Without a pace of its own yet, the date comes from the calorie plan.
  const usesPlan = real.status === 'off-pace';
  const goal = usesPlan ? estimateGoal({ current: currentWeight, target, weeklyChangeKg: plan, today }) : real;

  return (
    <section aria-label="Meta de peso" className={`${shell} flex flex-col gap-3`}>
      <div className="flex items-center gap-3">
        <span className="h-10 w-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center flex-shrink-0">
          <Flag className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
        </span>
        <div className="flex-1 min-w-0">
          <h2 className="text-[15px] font-bold tabular-nums text-zinc-900 dark:text-zinc-50 tracking-tight">
            {goal.status === 'reached' ? `Você chegou aos ${kg(target)}` : `Meta de ${kg(target)}`}
          </h2>
          <p className="text-[12px] text-zinc-500 dark:text-zinc-400 tabular-nums">
            {goal.status === 'reached' ? 'Agora o foco é manter, com calma.' : `Faltam ${kg(goal.remainingKg)}`}
          </p>
        </div>
        <Link href="/profile#meta" aria-label="Alterar meta de peso" className="h-9 w-9 rounded-xl flex items-center justify-center text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800">
          <Pencil className="w-3.5 h-3.5" />
        </Link>
      </div>

      {goal.status === 'eta' && (
        <p className="text-[13px] text-zinc-700 dark:text-zinc-200 leading-snug">
          {usesPlan ? 'Seguindo a sua meta de calorias, você chega por volta do ' : 'No ritmo atual, você chega por volta do '}
          <strong className="font-semibold text-emerald-700 dark:text-emerald-400">{when(goal.date)}</strong>.
          <span className="block text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            {goal.capped ? 'Conta com um ritmo sustentável, de até 1% do peso por semana.' : 'É uma estimativa: o ritmo costuma diminuir aos poucos, e tudo bem.'}
          </span>
        </p>
      )}
      {goal.status === 'off-pace' && (
        <p className="text-[13px] text-zinc-600 dark:text-zinc-300 leading-snug">
          A data aparece quando a sua meta de calorias apontar para esse peso. Você pode revisar as duas no perfil.
        </p>
      )}

      {profile.motivation && (
        <p className="flex gap-2 rounded-2xl bg-rose-50/70 dark:bg-rose-950/20 px-3 py-2.5 text-[13px] text-zinc-700 dark:text-zinc-200 leading-snug">
          <Heart className="w-3.5 h-3.5 text-rose-500 flex-shrink-0 mt-0.5" aria-hidden />
          <span className="min-w-0 break-words"><span className="sr-only">Seu motivo: </span>{profile.motivation}</span>
        </p>
      )}
    </section>
  );
}
