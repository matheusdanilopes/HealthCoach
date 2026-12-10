import Link from 'next/link';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, Flame, Shield, Lock, Trophy, Medal } from 'lucide-react';
import { MAX_LEVEL, MAX_SHIELDS, SHIELD_EVERY, XP, type BadgeStatus, type RewardsSummary, type XpKey } from '@/lib/rewards';
import { cn } from '@/lib/utils';

const XP_RULES: Array<{ key: XpKey; emoji: string; label: string; xp: number }> = [
  { key: 'active', emoji: '📝', label: 'Registrar qualquer coisa no dia', xp: XP.active },
  { key: 'meals', emoji: '🍽️', label: 'Registrar 3 refeições', xp: XP.meals },
  { key: 'water', emoji: '💧', label: 'Bater a meta de água', xp: XP.water },
  { key: 'protein', emoji: '🥩', label: 'Atingir a proteína', xp: XP.protein },
  { key: 'calories', emoji: '🎯', label: 'Fechar no alvo de calorias (80–110%)', xp: XP.calories },
  { key: 'workout', emoji: '💪', label: 'Treinar (missão bônus)', xp: XP.workout },
  { key: 'perfect', emoji: '⭐', label: 'Dia perfeito (todas as missões)', xp: XP.perfect },
  { key: 'weighIn', emoji: '⚖️', label: 'Registrar o peso', xp: XP.weighIn },
];

const dayLabel = (date: string) => format(new Date(date + 'T12:00:00'), "d 'de' MMM yyyy", { locale: ptBR });

function BadgeCard({ b }: { b: BadgeStatus }) {
  const unlocked = !!b.unlockedOn;
  return (
    <li
      className={cn(
        'rounded-2xl border p-3 flex flex-col items-center text-center gap-1',
        unlocked
          ? 'bg-white dark:bg-zinc-900/80 border-amber-200/70 dark:border-amber-900/50 shadow-[0_2px_12px_-4px_rgb(245,158,11,0.25)]'
          : 'bg-zinc-50 dark:bg-zinc-900/40 border-zinc-200/60 dark:border-zinc-800/60',
      )}
    >
      <span className={cn('relative text-[30px] leading-none h-11 flex items-center', !unlocked && 'grayscale opacity-40')}>
        {b.emoji}
        {!unlocked && <Lock className="absolute -right-2 bottom-0 w-3.5 h-3.5 text-zinc-400" />}
      </span>
      <span className={cn('text-[12px] font-semibold leading-tight', unlocked ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400')}>
        {b.title}
      </span>
      <span className="text-[10px] text-zinc-400 dark:text-zinc-500 leading-tight">{b.description}</span>
      {unlocked ? (
        <span className="mt-1 text-[10px] font-medium text-amber-600 dark:text-amber-400">{dayLabel(b.unlockedOn!)}</span>
      ) : (
        <span className="mt-1 w-full">
          <span className="block h-1 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <span className="block h-full rounded-full bg-amber-400" style={{ width: `${(b.current / b.goal) * 100}%` }} />
          </span>
          <span className="block mt-0.5 text-[10px] tabular-nums text-zinc-400">
            {b.current.toLocaleString('pt-BR')} / {b.goal.toLocaleString('pt-BR')}
          </span>
        </span>
      )}
    </li>
  );
}

/** Level, streak, badges and XP rules (the Conquistas screen). */
export default function ConquistasView({ summary: s }: { summary: RewardsSummary }) {
  // Unlocked first (most recent on top), then the closest to unlocking.
  const badges = [...s.badges].sort((a, b) => {
    if (a.unlockedOn && b.unlockedOn) return b.unlockedOn.localeCompare(a.unlockedOn);
    if (a.unlockedOn) return -1;
    if (b.unlockedOn) return 1;
    return b.current / b.goal - a.current / a.goal;
  });

  return (
    <div className="py-6 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard"
          aria-label="Voltar"
          className="h-8 w-8 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
        >
          <ChevronLeft size={16} className="text-zinc-600 dark:text-zinc-400" />
        </Link>
        <div>
          <h1 className="text-[17px] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">Conquistas</h1>
          <p className="text-[12px] text-zinc-400 dark:text-zinc-500 mt-0.5">Nível, sequência e medalhas</p>
        </div>
      </div>

      {/* Level */}
      <section className="rounded-3xl bg-gradient-to-br from-violet-600 to-indigo-700 text-white p-5 shadow-lg shadow-violet-700/25">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-2xl bg-white/15 flex flex-col items-center justify-center flex-shrink-0">
            <span className="text-[9px] font-semibold uppercase tracking-wider opacity-80">Nível</span>
            <span className="text-[28px] font-extrabold leading-none tabular-nums">{s.level.level}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[20px] font-bold tracking-tight">{s.level.title}</p>
            <p className="text-[12px] text-violet-100/90 tabular-nums">
              {s.level.xp.toLocaleString('pt-BR')} XP no total
              {s.todayXp > 0 && ` · +${s.todayXp} hoje`}
            </p>
          </div>
        </div>
        <div className="mt-4 h-2 rounded-full bg-white/20 overflow-hidden">
          <div className="h-full rounded-full bg-white" style={{ width: `${Math.max(s.level.progress * 100, 2)}%` }} />
        </div>
        <p className="mt-1.5 text-[11px] text-violet-100/90 tabular-nums">
          {s.level.maxed
            ? 'Nível máximo alcançado'
            : `${s.level.toNext.toLocaleString('pt-BR')} XP para o nível ${s.level.level + 1} de ${MAX_LEVEL}`}
        </p>
      </section>

      {/* Ranking */}
      <Link
        href="/ranking"
        className="group flex items-center gap-3 rounded-3xl bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 p-4 active:scale-[0.99] transition-transform"
      >
        <span className="h-10 w-10 rounded-2xl bg-amber-50 dark:bg-amber-950/30 flex items-center justify-center flex-shrink-0">
          <Medal className="w-5 h-5 text-amber-500" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[13px] font-semibold text-zinc-800 dark:text-zinc-100">Ranking</span>
          <span className="block text-[11px] text-zinc-400 dark:text-zinc-500">Compare seu XP com outras pessoas do app</span>
        </span>
        <ChevronRight className="w-4 h-4 text-zinc-300 dark:text-zinc-600 flex-shrink-0 transition-transform group-hover:translate-x-0.5" />
      </Link>

      {/* Streak */}
      <section className="rounded-3xl bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 p-4 flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-orange-50 dark:bg-orange-950/30 py-3">
            <Flame className="w-5 h-5 mx-auto text-orange-500" fill="currentColor" />
            <p className="mt-1 text-[20px] font-bold tabular-nums text-zinc-900 dark:text-zinc-50">{s.streak.current}</p>
            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Sequência atual</p>
          </div>
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 py-3">
            <Trophy className="w-5 h-5 mx-auto text-amber-500" />
            <p className="mt-1 text-[20px] font-bold tabular-nums text-zinc-900 dark:text-zinc-50">{s.streak.best}</p>
            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Melhor sequência</p>
          </div>
          <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/30 py-3">
            <Shield className="w-5 h-5 mx-auto text-sky-500" fill="currentColor" />
            <p className="mt-1 text-[20px] font-bold tabular-nums text-zinc-900 dark:text-zinc-50">{s.streak.shields}/{MAX_SHIELDS}</p>
            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Escudos</p>
          </div>
        </div>
        <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-snug">
          {s.streak.atRisk
            ? s.streak.shieldDays > 0
              ? `Um escudo está protegendo ${s.streak.shieldDays === 1 ? 'o dia que faltou' : `os ${s.streak.shieldDays} dias que faltaram`}. Registre algo hoje para manter a sequência.`
              : 'Registre qualquer coisa hoje para manter sua sequência.'
            : s.streak.activeToday
              ? 'Sequência garantida hoje. 🔥'
              : 'Registre qualquer coisa hoje para começar uma nova sequência.'}{' '}
          A cada {SHIELD_EVERY} dias seguidos você ganha um escudo, que cobre um dia sem registro.
        </p>
      </section>

      {/* Badges */}
      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-[13px] font-semibold text-zinc-700 dark:text-zinc-300">
          Medalhas <span className="text-zinc-400 font-normal">· {s.unlockedCount} de {s.badges.length}</span>
        </h2>
        <ul className="grid grid-cols-3 gap-2">
          {badges.map((b) => <BadgeCard key={b.id} b={b} />)}
        </ul>
      </section>

      {/* XP rules */}
      <section className="rounded-3xl bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 p-4">
        <h2 className="text-[13px] font-semibold text-zinc-700 dark:text-zinc-300">Como ganhar XP</h2>
        <ul className="mt-2 divide-y divide-zinc-100 dark:divide-zinc-800/80">
          {XP_RULES.map((r) => {
            const earned = s.todayParts.some((p) => p.key === r.key);
            return (
              <li key={r.label} className="flex items-center gap-3 py-2">
                <span className="text-[16px] w-6 text-center" aria-hidden>{r.emoji}</span>
                <span className="flex-1 text-[12px] text-zinc-600 dark:text-zinc-300">{r.label}</span>
                <span className={cn('text-[11px] font-bold tabular-nums', earned ? 'text-emerald-600 dark:text-emerald-400' : 'text-violet-500')}>
                  {earned ? '✓ ' : ''}+{r.xp} XP
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-[11px] text-zinc-400 dark:text-zinc-500 leading-snug">
          Sem punição: dias abaixo da meta não tiram XP. As missões usam suas metas atuais do Perfil.
        </p>
      </section>
    </div>
  );
}
