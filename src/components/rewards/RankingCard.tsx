'use client';

import { memo, useCallback, useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ChevronRight, TrendingUp, Trophy, X } from 'lucide-react';
import { rankingStanding, type RankingEntry } from '@/lib/ranking';

interface RankingCardProps {
  userId: string;
  optIn: boolean;
  /** Ranking from the server (null if it failed or isn't available). */
  entries: RankingEntry[] | null;
  /** The user's XP as of now, so the position moves as things are logged. */
  liveXp: number;
}

// The invite to join can be dismissed for good on this device.
const DISMISS_KEY = 'hc:ranking-invite-dismissed';
const DISMISS_EVENT = 'hc:ranking-invite-dismissed';

function subscribe(onChange: () => void) {
  window.addEventListener(DISMISS_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(DISMISS_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}
function readDismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

const xpLabel = (xp: number) => `${xp.toLocaleString('pt-BR')} XP`;

/** Dashboard card: position in the ranking, or an invite to join it. */
export default memo(function RankingCard({ userId, optIn, entries, liveXp }: RankingCardProps) {
  // Hidden on the server and until the device says it wasn't dismissed.
  const dismissed = useSyncExternalStore(subscribe, readDismissed, () => true);
  const dismiss = useCallback(() => {
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch { /* private mode: hide for this visit only */ }
    window.dispatchEvent(new Event(DISMISS_EVENT));
  }, []);

  const standing = useMemo(
    () => (optIn && entries ? rankingStanding(entries, userId, liveXp) : null),
    [optIn, entries, userId, liveXp],
  );
  const loadedPosition = useMemo(
    () => (optIn && entries ? rankingStanding(entries, userId)?.position ?? null : null),
    [optIn, entries, userId],
  );

  if (!entries) return null;

  if (!optIn) {
    if (dismissed) return null;
    const others = entries.length;
    return (
      <div className="relative rounded-3xl bg-gradient-to-br from-violet-600 to-indigo-700 text-white p-4 pr-10 shadow-lg shadow-violet-700/20">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dispensar convite do ranking"
          className="absolute top-2.5 right-2.5 h-7 w-7 rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
        <Link href="/ranking" className="flex items-center gap-3">
          <span className="h-10 w-10 rounded-2xl bg-white/15 flex items-center justify-center flex-shrink-0">
            <Trophy className="w-5 h-5 text-amber-300" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[14px] font-bold">Entre no ranking</span>
            <span className="block text-[12px] text-violet-100/90 leading-snug">
              {others > 0
                ? `${others} ${others === 1 ? 'pessoa já compete' : 'pessoas já competem'} por XP. Veja sua posição!`
                : 'Compare seu XP com outras pessoas do app.'}
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-white/70 flex-shrink-0" />
        </Link>
      </div>
    );
  }

  if (!standing) return null;
  const climbed = loadedPosition != null ? loadedPosition - standing.position : 0;

  return (
    <Link
      href="/ranking"
      aria-label={`${standing.position}º lugar de ${standing.total} no ranking. Ver ranking`}
      className="group flex items-center gap-3 rounded-3xl bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 p-4 shadow-[0_1px_3px_0_rgb(0,0,0,0.04)] dark:shadow-none active:scale-[0.99] transition-transform"
    >
      <span className="h-12 w-12 rounded-2xl bg-amber-50 dark:bg-amber-950/30 flex flex-col items-center justify-center flex-shrink-0">
        <span className="text-[18px] font-extrabold leading-none tabular-nums text-amber-600 dark:text-amber-400">
          {standing.position}º
        </span>
        <span className="text-[9px] font-semibold text-amber-700/70 dark:text-amber-400/70 mt-0.5">de {standing.total}</span>
      </span>
      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-1.5">
          <span className="text-[13px] font-semibold text-zinc-800 dark:text-zinc-100">
            {standing.position === 1 && standing.total > 1 ? 'Você lidera o ranking!' : 'Ranking'}
          </span>
          {climbed > 0 && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 animate-mission-check">
              <TrendingUp className="w-3 h-3" />
              subiu {climbed}
            </span>
          )}
        </span>
        <span className="block mt-0.5 text-[12px] text-zinc-500 dark:text-zinc-400 leading-snug">
          {standing.ahead
            ? <>Faltam <b className="text-violet-600 dark:text-violet-400 tabular-nums">{xpLabel(standing.ahead.toPass)}</b> para passar {standing.ahead.name}</>
            : standing.behind
              ? <><b className="text-violet-600 dark:text-violet-400 tabular-nums">{xpLabel(standing.behind.lead)}</b> à frente de {standing.behind.name}</>
              : 'Só você por enquanto. Convide amigos!'}
        </span>
      </span>
      <ChevronRight className="w-4 h-4 text-zinc-300 dark:text-zinc-600 flex-shrink-0 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
});
