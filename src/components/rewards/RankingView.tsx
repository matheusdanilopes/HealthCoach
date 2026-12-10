import Link from 'next/link';
import { ChevronLeft, Crown, Flame, Trophy, Users } from 'lucide-react';
import { rankEntries, rankingStanding, type RankedEntry, type RankingEntry } from '@/lib/ranking';
import { cn } from '@/lib/utils';
import RankingOptInToggle from './RankingOptInToggle';

interface RankingViewProps {
  userId: string;
  optIn: boolean;
  /** Null when the ranking couldn't be loaded. */
  entries: RankingEntry[] | null;
}

const MEDALS = ['🥇', '🥈', '🥉'];

const PODIUM_STYLE: Record<number, { block: string; ring: string; height: string }> = {
  1: { block: 'from-amber-300 to-amber-500 text-amber-950', ring: 'ring-amber-400', height: 'h-24' },
  2: { block: 'from-zinc-200 to-zinc-400 text-zinc-800', ring: 'ring-zinc-300', height: 'h-16' },
  3: { block: 'from-orange-300 to-orange-500 text-orange-950', ring: 'ring-orange-400', height: 'h-12' },
};

const xpLabel = (xp: number) => `${xp.toLocaleString('pt-BR')} XP`;

function initials(name: string) {
  return name.replace('.', '').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}

function Avatar({ name, me, className }: { name: string; me: boolean; className?: string }) {
  return (
    <span
      className={cn(
        'flex-shrink-0 rounded-full flex items-center justify-center font-bold',
        me
          ? 'bg-emerald-500 text-white'
          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

/** Top 3 on steps: 2nd, 1st, 3rd. */
function Podium({ top, userId }: { top: RankedEntry[]; userId: string }) {
  const order = [top[1], top[0], top[2]].filter(Boolean) as RankedEntry[];
  return (
    <section className="rounded-3xl bg-gradient-to-br from-violet-600 to-indigo-700 px-4 pt-5 pb-0 shadow-lg shadow-violet-700/25 overflow-hidden">
      <div className="flex items-end justify-center gap-3">
        {order.map((e) => {
          const style = PODIUM_STYLE[Math.min(e.position, 3)];
          const me = e.userId === userId;
          return (
            <div key={e.userId} className="flex-1 max-w-[110px] flex flex-col items-center text-white">
              {e.position === 1 && <Crown className="w-5 h-5 text-amber-300 mb-1" fill="currentColor" />}
              <Avatar name={e.name} me={me} className={cn('h-12 w-12 text-[14px] ring-2 ring-offset-2 ring-offset-indigo-700', style.ring)} />
              <span className="mt-1.5 text-[12px] font-semibold truncate max-w-full">{me ? 'Você' : e.name}</span>
              <span className="text-[10px] text-violet-100/90 tabular-nums">Nv {e.level} · {xpLabel(e.xp)}</span>
              <div className={cn('mt-2 w-full rounded-t-xl bg-gradient-to-b flex items-start justify-center pt-1.5', style.block, style.height)}>
                <span className="text-[18px] leading-none">{MEDALS[e.position - 1] ?? e.position}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Row({ e, me }: { e: RankedEntry; me: boolean }) {
  return (
    <li
      className={cn(
        'flex items-center gap-3 px-3 py-2.5 rounded-2xl',
        me && 'bg-emerald-50 dark:bg-emerald-950/30 ring-1 ring-emerald-200 dark:ring-emerald-900/60',
      )}
    >
      <span className="w-7 text-center text-[13px] font-bold tabular-nums text-zinc-400 dark:text-zinc-500">
        {e.position <= 3 ? MEDALS[e.position - 1] : `${e.position}º`}
      </span>
      <Avatar name={e.name} me={me} className="h-9 w-9 text-[12px]" />
      <span className="flex-1 min-w-0">
        <span className="block text-[13px] font-semibold text-zinc-800 dark:text-zinc-100 truncate">
          {me ? `${e.name} (você)` : e.name}
        </span>
        <span className="block text-[11px] text-zinc-400 dark:text-zinc-500 truncate">
          Nível {e.level} · {e.title}
        </span>
      </span>
      <span className="flex-shrink-0 text-right">
        <span className="block text-[13px] font-bold tabular-nums text-violet-600 dark:text-violet-400">{xpLabel(e.xp)}</span>
        {e.streak > 0 && (
          <span className="flex items-center justify-end gap-0.5 text-[10px] font-semibold tabular-nums text-orange-500">
            <Flame className="w-3 h-3" fill="currentColor" />
            {e.streak}
          </span>
        )}
      </span>
    </li>
  );
}

/** The Ranking screen: users who opted in, by total XP. */
export default function RankingView({ userId, optIn, entries }: RankingViewProps) {
  const ranked = entries ? rankEntries(entries) : [];
  const standing = optIn && entries ? rankingStanding(entries, userId) : null;
  const others = ranked.filter((e) => e.userId !== userId).length;

  return (
    <div className="py-6 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Link
          href="/conquistas"
          aria-label="Voltar"
          className="h-8 w-8 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
        >
          <ChevronLeft size={16} className="text-zinc-600 dark:text-zinc-400" />
        </Link>
        <div>
          <h1 className="text-[17px] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">Ranking</h1>
          <p className="text-[12px] text-zinc-400 dark:text-zinc-500 mt-0.5">Quem mais acumulou XP</p>
        </div>
      </div>

      {entries === null && (
        <p className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/60 dark:border-zinc-800/60 p-4 text-[13px] text-zinc-500">
          Não foi possível carregar o ranking agora. Tente novamente em instantes.
        </p>
      )}

      {!optIn && entries !== null && (
        <section className="rounded-3xl bg-gradient-to-br from-violet-600 to-indigo-700 text-white p-5 shadow-lg shadow-violet-700/25 flex flex-col gap-3">
          <Trophy className="w-8 h-8 text-amber-300" />
          <div>
            <p className="text-[18px] font-bold tracking-tight">Entre no ranking</p>
            <p className="mt-1 text-[13px] text-violet-100/90 leading-snug">
              Compare seu XP com outras pessoas que usam o app e veja quem está mais constante.
              {others > 0
                ? ` ${others} ${others === 1 ? 'pessoa já participa' : 'pessoas já participam'}.`
                : ' Seja a primeira pessoa a participar!'}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-zinc-900 p-4">
            <RankingOptInToggle optIn={false} />
          </div>
        </section>
      )}

      {standing && (
        <>
          <section className="rounded-3xl bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 p-4 flex items-center gap-4">
            <div className="h-16 w-16 rounded-2xl bg-amber-50 dark:bg-amber-950/30 flex flex-col items-center justify-center flex-shrink-0">
              <span className="text-[24px] font-extrabold leading-none tabular-nums text-amber-600 dark:text-amber-400">
                {standing.position}º
              </span>
              <span className="text-[9px] font-semibold uppercase tracking-wider text-amber-700/70 dark:text-amber-400/70 mt-0.5">
                de {standing.total}
              </span>
            </div>
            <p className="flex-1 text-[13px] text-zinc-600 dark:text-zinc-300 leading-snug">
              {standing.ahead
                ? <>Faltam <b className="text-violet-600 dark:text-violet-400 tabular-nums">{xpLabel(standing.ahead.toPass)}</b> para passar <b>{standing.ahead.name}</b><span className="block mt-0.5 text-[12px] text-zinc-400 dark:text-zinc-500">Cumpra as missões do dia para subir!</span></>
                : standing.behind
                  ? <>Você lidera com <b className="text-violet-600 dark:text-violet-400 tabular-nums">{xpLabel(standing.behind.lead)}</b> à frente de <b>{standing.behind.name}</b> 👑<span className="block mt-0.5 text-[12px] text-zinc-400 dark:text-zinc-500">Mantenha o ritmo para continuar no topo.</span></>
                  : <>Você é a única pessoa no ranking por enquanto. Convide amigos para competir!</>}
            </p>
          </section>

          {ranked.length >= 2 && <Podium top={ranked.slice(0, 3)} userId={userId} />}

          <section className="rounded-3xl bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 p-2">
            <h2 className="px-3 pt-2 pb-1 flex items-center gap-1.5 text-[13px] font-semibold text-zinc-700 dark:text-zinc-300">
              <Users className="w-3.5 h-3.5 text-zinc-400" />
              Classificação <span className="text-zinc-400 font-normal">· {ranked.length} {ranked.length === 1 ? 'pessoa' : 'pessoas'}</span>
            </h2>
            <ul className="flex flex-col">
              {ranked.map((e) => <Row key={e.userId} e={e} me={e.userId === userId} />)}
            </ul>
          </section>
        </>
      )}

      {optIn && entries !== null && (
        <section className="rounded-3xl bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 p-4">
          <RankingOptInToggle optIn description="Desligue para sair do ranking. Seu XP e suas conquistas continuam iguais." />
        </section>
      )}

      <p className="px-1 text-[11px] text-zinc-400 dark:text-zinc-500 leading-snug">
        O ranking usa o XP total, o mesmo que define seu nível em Conquistas. Só participa quem ativar,
        e só aparecem nome curto, nível, XP e sequência.
      </p>
    </div>
  );
}
