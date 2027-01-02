'use client';

import { useState } from 'react';
import { Leaf, Lightbulb, Star, Undo2 } from 'lucide-react';
import Button from '@/components/ui/Button';
import CoachAvatar from '@/components/chat/CoachAvatar';
import { cn, getMealLabel } from '@/lib/utils';
import { HUNGER, MOODS, SATIETY, type Mood } from '@/lib/checkins';
import { mealFeedback } from '@/lib/food-quality';
import type { FoodLog, MealType } from '@/types';

interface MealDonePanelProps {
  mealType: MealType;
  date: string;
  /** Foods just saved. */
  logs: FoodLog[];
  /** Everything in that meal, including what was logged before. */
  mealLogs: FoodLog[];
  proteinTarget?: number | null;
  onUndone: (ids: string[]) => void;
  onClose: () => void;
}

const chip = (on: boolean) => cn(
  'h-9 px-3 rounded-xl border text-[12px] font-medium transition-colors active:scale-95',
  on
    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-400'
    : 'bg-white dark:bg-zinc-800/50 border-zinc-200 dark:border-zinc-700/50 text-zinc-600 dark:text-zinc-300',
);

function Scale({ label, options, value, onChange }: {
  label: string; options: readonly string[]; value: number | null; onChange: (v: number | null) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="text-[12px] font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o, i) => (
          <button key={o} type="button" aria-pressed={value === i + 1} onClick={() => onChange(value === i + 1 ? null : i + 1)} className={chip(value === i + 1)}>
            {o}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** After saving: feedback on the meal, favorite, undo and an optional check-in. */
export default function MealDonePanel({ mealType, date, logs, mealLogs, proteinTarget, onUndone, onClose }: MealDonePanelProps) {
  const [favorite, setFavorite] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [hunger, setHunger] = useState<number | null>(null);
  const [satiety, setSatiety] = useState<number | null>(null);
  const [mood, setMood] = useState<Mood | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const feedback = mealFeedback(mealLogs, { mealType, proteinTarget });
  const kcal = logs.reduce((s, l) => s + l.calories, 0);
  const hasCheckin = hunger != null || satiety != null || mood != null;

  async function saveFavorite() {
    setFavorite('saving');
    setError(null);
    const res = await fetch('/api/food/favorites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ meal_type: mealType, items: logs }),
    }).catch(() => null);
    if (res?.ok) { setFavorite('saved'); return; }
    setFavorite('idle');
    setError((await res?.json().catch(() => null))?.error ?? 'Não foi possível salvar a favorita.');
  }

  async function undo() {
    setBusy(true);
    setError(null);
    const results = await Promise.all(logs.map(async (l) => {
      const res = await fetch(`/api/food?id=${l.id}`, { method: 'DELETE' }).catch(() => null);
      return res?.ok ? l.id : null;
    }));
    const removed = results.filter((id): id is string => id !== null);
    if (removed.length) onUndone(removed);
    if (removed.length === logs.length) { onClose(); return; }
    setBusy(false);
    setError('Alguns itens não foram desfeitos. Remova-os pelo Diário.');
  }

  async function finish() {
    if (!hasCheckin) { onClose(); return; }
    setBusy(true);
    setError(null);
    const res = await fetch('/api/checkins', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ meal_type: mealType, log_date: date, hunger, satiety, mood }),
    }).catch(() => null);
    if (res?.ok) { onClose(); return; }
    setBusy(false);
    setError('A refeição está salva, mas o check-in não foi. Tente de novo ou feche.');
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3" role="status">
        <CoachAvatar size={48} mood="proud" />
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-bold text-zinc-900 dark:text-zinc-50">{getMealLabel(mealType)} registrado</p>
          <p className="text-[12px] tabular-nums text-zinc-500 dark:text-zinc-400">
            {logs.length} {logs.length === 1 ? 'item' : 'itens'} · {kcal.toLocaleString('pt-BR')} kcal
          </p>
        </div>
        <button
          type="button"
          onClick={undo}
          disabled={busy}
          className="flex items-center gap-1 h-9 px-2.5 rounded-lg text-[12px] font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
        >
          <Undo2 size={13} /> Desfazer
        </button>
      </div>

      <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 p-3.5 flex flex-col gap-2">
        {feedback.positives.map((p) => (
          <p key={p} className="flex gap-2 text-[13px] leading-snug text-zinc-700 dark:text-zinc-200">
            <Leaf size={14} className="text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" aria-hidden /> {p}
          </p>
        ))}
        {feedback.suggestion && (
          <p className="flex gap-2 text-[13px] leading-snug text-zinc-700 dark:text-zinc-200">
            <Lightbulb size={14} className="text-amber-500 flex-shrink-0 mt-0.5" aria-hidden /> {feedback.suggestion}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={saveFavorite}
        disabled={favorite !== 'idle'}
        className="flex items-center justify-center gap-2 h-10 rounded-xl border border-zinc-200 dark:border-zinc-700/60 text-[13px] font-medium text-zinc-700 dark:text-zinc-200 disabled:opacity-70"
      >
        <Star size={14} className="text-amber-500" fill={favorite === 'saved' ? 'currentColor' : 'none'} />
        {favorite === 'saved' ? 'Salva nas favoritas' : 'Salvar como favorita'}
      </button>

      <div className="flex flex-col gap-3 border-t border-zinc-100 dark:border-zinc-800 pt-4">
        <div>
          <p className="text-[13px] font-semibold text-zinc-800 dark:text-zinc-100">Como foi? <span className="font-normal text-zinc-500">(opcional)</span></p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Com alguns registros, a Nina mostra padrões que só você vê.</p>
        </div>
        <Scale label="Fome antes de comer" options={HUNGER} value={hunger} onChange={setHunger} />
        <Scale label="E depois" options={SATIETY} value={satiety} onChange={setSatiety} />
        <fieldset>
          <legend className="text-[12px] font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">Como você estava</legend>
          <div className="flex flex-wrap gap-1.5">
            {MOODS.map((m) => (
              <button key={m.value} type="button" aria-pressed={mood === m.value} onClick={() => setMood(mood === m.value ? null : m.value)} className={chip(mood === m.value)}>
                <span aria-hidden>{m.emoji}</span> {m.label}
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      {error && <p role="alert" className="text-[12px] text-red-500 dark:text-red-400 text-center">{error}</p>}
      <Button onClick={finish} loading={busy} className="w-full">{hasCheckin ? 'Salvar e concluir' : 'Concluir'}</Button>
    </div>
  );
}
