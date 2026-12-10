'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { LEVEL_CURVE_VERSION, XP, type BadgeStatus, type RewardsSummary } from '@/lib/rewards';

// Instant feedback for progress: a toast for each mission completed while the
// app is open, and a full-screen celebration for level-ups and new badges.
// Which level/badges were already celebrated is kept on the device, so the
// celebration also shows up for progress made elsewhere (e.g. Telegram).

type Toast = { id: number; emoji: string; heading: string; text: string; xp: number };
type Overlay = { intro: boolean; level: { level: number; title: string } | null; badges: BadgeStatus[] };
/** v = level curve the saved level was computed on (missing = first curve). */
type Seen = { level: number; badges: string[]; v?: number };

const MISSION_EMOJI: Record<string, string> = { meals: '🍽️', water: '💧', protein: '🥩', calories: '🎯', workout: '💪' };
const CONFETTI_COLORS = ['#10b981', '#8b5cf6', '#f59e0b', '#0ea5e9', '#f43f5e', '#facc15'];

function seenKey(userId: string) {
  return `hc:rewards-seen:${userId}`;
}

function readSeen(userId: string): Seen | null {
  try {
    const raw = localStorage.getItem(seenKey(userId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSeen(userId: string, seen: Seen) {
  try { localStorage.setItem(seenKey(userId), JSON.stringify(seen)); } catch { /* storage blocked */ }
}

function Confetti() {
  const pieces = useMemo(
    () => Array.from({ length: 36 }, (_, i) => ({
      left: (i * 37) % 100,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      delay: ((i * 53) % 60) / 100,
      dur: 2 + ((i * 29) % 15) / 10,
      drift: ((i * 71) % 120) - 60,
      spin: 360 + ((i * 97) % 540),
    })),
    [],
  );
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: `${p.left}%`,
            background: p.color,
            '--delay': `${p.delay}s`,
            '--dur': `${p.dur}s`,
            '--drift': `${p.drift}px`,
            '--spin': `${p.spin}deg`,
          } as React.CSSProperties}
        />
      ))}
    </div>
  );
}

export default function RewardsCelebration({ userId, summary }: { userId: string; summary: RewardsSummary }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const prevDone = useRef<Set<string> | null>(null);
  const prevPerfect = useRef<boolean | null>(null);
  const nextId = useRef(0);

  // ── Missions completed during this visit ──
  const doneKey = summary.missions.filter((m) => m.done).map((m) => m.key).join(',');
  useEffect(() => {
    const done = new Set(doneKey ? doneKey.split(',') : []);
    const before = prevDone.current;
    const wasPerfect = prevPerfect.current;
    prevDone.current = done;
    prevPerfect.current = summary.perfectToday;
    if (!before) return;

    const fresh: Toast[] = summary.missions
      .filter((m) => m.done && !before.has(m.key))
      .map((m) => ({ id: nextId.current++, emoji: MISSION_EMOJI[m.key] ?? '✅', heading: 'Missão cumprida!', text: m.title, xp: m.xp }));
    if (summary.perfectToday && wasPerfect === false) {
      fresh.push({ id: nextId.current++, emoji: '⭐', heading: 'Dia perfeito!', text: 'Todas as missões cumpridas', xp: XP.perfect });
    }
    if (fresh.length) {
      setToasts((t) => [...t, ...fresh]);
    }
  }, [doneKey, summary.missions, summary.perfectToday]);

  useEffect(() => {
    if (toasts.length === 0) return;
    const id = setTimeout(() => setToasts((t) => t.slice(1)), 2800);
    return () => clearTimeout(id);
  }, [toasts]);

  // ── Level-ups and badges (persisted) ──
  const unlockedIds = summary.badges.filter((b) => b.unlockedOn).map((b) => b.id).join(',');
  useEffect(() => {
    if (overlay) return;
    const unlocked = unlockedIds ? unlockedIds.split(',') : [];
    const seen = readSeen(userId);
    const now: Seen = { level: summary.level.level, badges: unlocked, v: LEVEL_CURVE_VERSION };

    if (!seen) {
      writeSeen(userId, now);
      if (unlocked.length > 0 || summary.level.level > 1) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setOverlay({
          intro: true,
          level: { level: summary.level.level, title: summary.level.title },
          badges: summary.badges.filter((b) => b.unlockedOn),
        });
      }
      return;
    }

    // A level saved on an older curve is replaced by today's level without a
    // celebration, so level-ups on the new curve are celebrated from here on.
    const seenLevel = seen.v === LEVEL_CURVE_VERSION ? seen.level : now.level;
    const newBadges = summary.badges.filter((b) => b.unlockedOn && !seen.badges.includes(b.id));
    const levelUp = summary.level.level > seenLevel;
    writeSeen(userId, {
      level: Math.max(seenLevel, now.level),
      badges: [...new Set([...seen.badges, ...unlocked])],
      v: LEVEL_CURVE_VERSION,
    });
    if (newBadges.length || levelUp) {
      setOverlay({
        intro: false,
        level: levelUp ? { level: summary.level.level, title: summary.level.title } : null,
        badges: newBadges,
      });
    }
  }, [userId, unlockedIds, summary.level.level, summary.level.title, summary.badges, overlay]);

  return (
    <>
      {/* Toasts */}
      {toasts[0] && (
        <div
          key={toasts[0].id}
          role="status"
          className="fixed left-1/2 z-[60] w-max max-w-[90vw] animate-toast-in"
          style={{ top: 'calc(64px + env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2.5 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 pl-3 pr-3.5 py-2.5 shadow-xl shadow-black/20 max-w-[90vw]">
            <span className="text-[18px] leading-none animate-reward-pop">{toasts[0].emoji}</span>
            <span className="min-w-0 leading-tight">
              <span className="block text-[10px] font-semibold uppercase tracking-wide opacity-70">{toasts[0].heading}</span>
              <span className="block text-[13px] font-semibold truncate">{toasts[0].text}</span>
            </span>
            <span className="flex-shrink-0 text-[11px] font-bold text-violet-300 dark:text-violet-600">+{toasts[0].xp} XP</span>
          </div>
        </div>
      )}

      {/* Level-up / badges */}
      {overlay && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-6" role="dialog" aria-modal="true" aria-labelledby="celebration-title">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-fade-in" onClick={() => setOverlay(null)} />
          <Confetti />
          <div className="relative w-full max-w-sm rounded-3xl bg-white dark:bg-zinc-900 p-6 text-center shadow-2xl animate-pop-in">
            {overlay.level && (
              <div className="mx-auto h-20 w-20 rounded-3xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white flex flex-col items-center justify-center shadow-lg shadow-violet-600/30 animate-reward-pop">
                <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Nível</span>
                <span className="text-[32px] font-extrabold leading-none">{overlay.level.level}</span>
              </div>
            )}
            {!overlay.level && overlay.badges[0] && (
              <div className="mx-auto h-20 w-20 rounded-3xl bg-amber-50 dark:bg-amber-950/40 flex items-center justify-center text-[44px] animate-reward-pop">
                {overlay.badges[0].emoji}
              </div>
            )}

            <h2 id="celebration-title" className="mt-4 text-[20px] font-bold text-zinc-900 dark:text-zinc-50 tracking-tight">
              {overlay.intro
                ? 'Seu esforço já rendeu frutos!'
                : overlay.level
                  ? `Você subiu para o nível ${overlay.level.level}!`
                  : overlay.badges.length > 1 ? 'Novas conquistas!' : 'Nova conquista!'}
            </h2>
            <p className="mt-1 text-[13px] text-zinc-500 dark:text-zinc-400">
              {overlay.intro
                ? `Pelo seu histórico, você está no nível ${overlay.level?.level} (${overlay.level?.title})${overlay.badges.length ? ` e já tem ${overlay.badges.length} ${overlay.badges.length === 1 ? 'medalha' : 'medalhas'}` : ''}. Cada registro agora vale XP.`
                : overlay.level
                  ? `Agora você é ${overlay.level.title}. Continue assim!`
                  : overlay.badges.length === 1 ? overlay.badges[0].description : 'Você desbloqueou novas medalhas.'}
            </p>

            {overlay.badges.length > 0 && (overlay.level || overlay.badges.length > 1) && (
              <ul className="mt-4 flex flex-wrap justify-center gap-2">
                {overlay.badges.slice(0, 6).map((b) => (
                  <li key={b.id} className="flex items-center gap-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1.5">
                    <span className="text-[16px]">{b.emoji}</span>
                    <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-200">{b.title}</span>
                  </li>
                ))}
                {overlay.badges.length > 6 && (
                  <li className="text-[11px] font-semibold text-zinc-400 self-center">+{overlay.badges.length - 6}</li>
                )}
              </ul>
            )}

            <div className="mt-6 flex gap-2">
              <Link
                href="/conquistas"
                onClick={() => setOverlay(null)}
                className="flex-1 h-11 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-[13px] font-semibold flex items-center justify-center"
              >
                Ver conquistas
              </Link>
              <button
                onClick={() => setOverlay(null)}
                className={cn('flex-1 h-11 rounded-2xl text-white text-[13px] font-semibold', 'bg-emerald-600 hover:bg-emerald-500 shadow-sm shadow-emerald-600/25')}
              >
                Continuar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
