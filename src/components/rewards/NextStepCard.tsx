'use client';

import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, ChevronRight } from 'lucide-react';
import CoachAvatar from '@/components/chat/CoachAvatar';
import { COACH_NAME } from '@/lib/coach-persona';
import { cn } from '@/lib/utils';
import { dailyGuide, type GuideAction, type GuideTip } from '@/lib/daily-guide';
import { isActiveDay, type DayRecord, type RewardTargets } from '@/lib/rewards';
import { useClock } from '@/lib/use-clock';

interface NextStepCardProps {
  userId: string;
  record: DayRecord;
  targets: RewardTargets;
  onAction: (action: GuideAction) => void;
}

type NinaTip = { tip: string; emoji: string };

// Nina's tip is asked once per period of the day and kept on the device; the
// user can ask for a new one a few times per period.
const MAX_REFRESH = 3;

function periodOf(hour: number) {
  return hour < 12 ? 'manha' : hour < 18 ? 'tarde' : 'noite';
}

function readCache(key: string): (NinaTip & { refreshes?: number }) | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const TONE = {
  nudge:  'bg-emerald-50 dark:bg-emerald-950/30',
  praise: 'bg-amber-50 dark:bg-amber-950/30',
  info:   'bg-sky-50 dark:bg-sky-950/30',
} as const;

function ActionButton({ action, onAction, small }: { action: GuideAction; onAction: (a: GuideAction) => void; small?: boolean }) {
  return (
    <button
      onClick={() => onAction(action)}
      className={cn(
        'flex-shrink-0 rounded-xl font-semibold transition-all active:scale-95',
        small
          ? 'h-7 px-2.5 text-[11px] bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700'
          : 'h-9 px-3.5 text-[12px] bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm shadow-emerald-600/25',
      )}
    >
      {action.label}
    </button>
  );
}

export default memo(function NextStepCard({ userId, record, targets, onAction }: NextStepCardProps) {
  const clock = useClock();
  const hour = clock?.hour ?? null;
  const minute = clock?.minute ?? 0;

  const tips: GuideTip[] = useMemo(
    () => (hour == null ? [] : dailyGuide(record, targets, hour, minute)),
    [record, targets, hour, minute],
  );
  const [main, ...others] = tips;

  // ── Nina (AI) ──
  const cacheKey = hour == null ? null : `hc:nina-tip:${userId}:${record.date}:${periodOf(hour)}`;
  const [nina, setNina] = useState<NinaTip | null>(null);
  const [ninaKey, setNinaKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = isActiveDay(record);

  const fetchTip = useCallback(async (key: string, refreshes: number) => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch('/api/coach/tip', { method: 'POST' });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json() as NinaTip;
      setNina({ tip: data.tip, emoji: data.emoji });
      try { localStorage.setItem(key, JSON.stringify({ ...data, refreshes })); } catch { /* storage full/blocked */ }
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  // New period (or first render on the client): use the cached tip, or ask
  // Nina once there is something logged to talk about (one try per period;
  // after a failure the user retries with the button).
  useEffect(() => {
    if (!cacheKey || cacheKey === ninaKey) return;
    const cached = readCache(cacheKey);
    if (!cached && !active) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNinaKey(cacheKey);
    if (cached) {
      setNina({ tip: cached.tip, emoji: cached.emoji });
    } else {
      setNina(null);
      void fetchTip(cacheKey, 0);
    }
  }, [cacheKey, ninaKey, active, fetchTip]);

  const refreshes = cacheKey ? readCache(cacheKey)?.refreshes ?? 0 : 0;
  const canRefresh = !!cacheKey && !loading && refreshes < MAX_REFRESH;

  if (hour == null) {
    return <section aria-hidden className="h-[132px] rounded-3xl animate-shimmer" />;
  }

  return (
    <section
      aria-labelledby="next-step-title"
      className="rounded-3xl bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 p-4 shadow-[0_1px_3px_0_rgb(0,0,0,0.04)] dark:shadow-none flex flex-col gap-3"
    >
      <h2 id="next-step-title" className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
        Próximo passo
      </h2>

      {main && (
        <div className={cn('flex items-start gap-3 rounded-2xl p-3', TONE[main.tone])}>
          <span className="text-[22px] leading-none mt-0.5" aria-hidden>{main.emoji}</span>
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug">{main.title}</p>
            <p className="text-[12px] text-zinc-600 dark:text-zinc-300 mt-0.5 leading-snug">{main.text}</p>
          </div>
          {main.action && <ActionButton action={main.action} onAction={onAction} />}
        </div>
      )}

      {/* Nina */}
      <div className="flex items-start gap-3">
        <CoachAvatar size={34} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">Dica da {COACH_NAME}</p>
            {(nina || failed) && (
              <button
                onClick={() => cacheKey && fetchTip(cacheKey, refreshes + 1)}
                disabled={!canRefresh}
                className="h-6 w-6 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 disabled:opacity-30 transition-colors"
                aria-label="Pedir outra dica"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
              </button>
            )}
          </div>
          {loading && !nina ? (
            <div className="mt-1.5 flex flex-col gap-1.5" aria-label="Carregando dica">
              <span className="h-2.5 w-full rounded animate-shimmer" />
              <span className="h-2.5 w-2/3 rounded animate-shimmer" />
            </div>
          ) : nina ? (
            <p className={cn('text-[13px] text-zinc-700 dark:text-zinc-200 leading-snug mt-0.5', loading && 'opacity-50')}>
              {nina.emoji} {nina.tip}
            </p>
          ) : failed ? (
            <p className="text-[12px] text-zinc-500 mt-0.5">Não consegui pensar numa dica agora. Tente de novo em instantes.</p>
          ) : (
            <button
              onClick={() => cacheKey && fetchTip(cacheKey, 0)}
              className="mt-0.5 inline-flex items-center gap-1 text-[12px] font-semibold text-zinc-600 dark:text-zinc-300 hover:text-emerald-600"
            >
              Pedir uma dica personalizada <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {others.length > 0 && (
        <ul className="flex flex-col gap-1 border-t border-zinc-100 dark:border-zinc-800/80 pt-2">
          {others.slice(0, 2).map((t) => (
            <li key={t.id} className="flex items-center gap-2.5 py-1">
              <span className="text-[15px] leading-none w-5 text-center" aria-hidden>{t.emoji}</span>
              <span className="flex-1 min-w-0 text-[12px] text-zinc-600 dark:text-zinc-300 leading-snug">
                <span className="font-semibold text-zinc-800 dark:text-zinc-100">{/[.!?]$/.test(t.title) ? t.title : `${t.title}.`}</span> {t.text}
              </span>
              {t.action && <ActionButton action={t.action} onAction={onAction} small />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
});
