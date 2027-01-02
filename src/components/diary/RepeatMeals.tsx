'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, Plus, Star, X } from 'lucide-react';
import { cn, getMealLabel } from '@/lib/utils';
import type { RepeatableMeal } from '@/lib/recent-meals';
import type { FoodLog, MealType } from '@/types';

interface RepeatMealsProps {
  mealType: MealType;
  date: string;
  onLogged: (logs: FoodLog[]) => void;
}

type Data = { yesterday: RepeatableMeal | null; recent: RepeatableMeal[]; favorites: RepeatableMeal[] };

const COLLAPSED = 3;

/** One-tap logging: yesterday's meal, favorites and the most repeated ones. */
export default function RepeatMeals({ mealType, date, onLogged }: RepeatMealsProps) {
  const key = `${mealType}|${date}`;
  const [loaded, setLoaded] = useState<{ key: string; data: Data } | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/food/repeat?meal=${mealType}&date=${date}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: Data) => setLoaded({ key, data }))
      // A shortcut only: without it the usual ways to log are right below.
      .catch(() => {});
    return () => controller.abort();
  }, [key, mealType, date]);

  async function repeat(rowId: string, meal: RepeatableMeal) {
    setSavingId(rowId);
    setError(null);
    try {
      const res = await fetch('/api/food/repeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meal_type: mealType, log_date: date, items: meal.items }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.logs) throw new Error(data?.error ?? 'Não foi possível registrar. Tente novamente.');
      onLogged(data.logs as FoodLog[]);
    } catch (e) {
      setError(e instanceof TypeError ? 'Sem conexão. Tente novamente.' : e instanceof Error ? e.message : 'Erro ao registrar.');
      setSavingId(null);
    }
  }

  async function removeFavorite(id: string) {
    const res = await fetch(`/api/food/favorites?id=${id}`, { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) { setError('Não foi possível remover a favorita.'); return; }
    setLoaded((prev) => prev && { ...prev, data: { ...prev.data, favorites: prev.data.favorites.filter((f) => f.id !== id) } });
  }

  const data = loaded?.key === key ? loaded.data : null;
  if (!data) return null;
  const rows = [
    ...(data.yesterday ? [{ meal: data.yesterday, rowId: 'yesterday', hint: 'Igual a ontem', favorite: false }] : []),
    ...data.favorites.map((meal) => ({
      meal, rowId: `f:${meal.id}`, favorite: true,
      hint: meal.meal_type === mealType ? 'Favorita' : `Favorita · ${getMealLabel(meal.meal_type)}`,
    })),
    ...data.recent.map((meal) => ({
      meal, rowId: `r:${meal.id}`, favorite: false,
      hint: (meal.times ?? 1) > 1 ? `${meal.times}× nos últimos 30 dias` : 'Recente',
    })),
  ];
  if (rows.length === 0) return null;
  const visible = expanded ? rows : rows.slice(0, COLLAPSED);

  return (
    <section aria-label="Repetir refeição" className="flex flex-col gap-1.5">
      <h4 className="text-[12px] font-semibold text-zinc-600 dark:text-zinc-300">Repetir em um toque</h4>
      <ul className="flex flex-col gap-1.5">
        {visible.map(({ meal, rowId, hint, favorite }) => (
          <li key={rowId} className="flex items-stretch rounded-xl border border-zinc-200/80 dark:border-zinc-700/50 bg-white dark:bg-zinc-800/40 overflow-hidden">
            <button
              type="button"
              onClick={() => repeat(rowId, meal)}
              disabled={savingId !== null}
              aria-label={`Registrar ${meal.name}, ${meal.calories} kcal`}
              className="flex-1 min-w-0 flex items-center gap-2.5 px-3 py-2.5 text-left hover:bg-emerald-50/60 dark:hover:bg-emerald-950/20 transition-colors disabled:opacity-60"
            >
              <span className="flex-1 min-w-0">
                <span className="block text-[13px] font-semibold text-zinc-800 dark:text-zinc-100 truncate">{meal.name}</span>
                <span className="flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {favorite && <Star size={10} className="text-amber-500" fill="currentColor" aria-hidden />}
                  {hint}
                </span>
              </span>
              <span className="text-[12px] font-bold tabular-nums text-zinc-600 dark:text-zinc-300 flex-shrink-0">
                {meal.calories.toLocaleString('pt-BR')} kcal
              </span>
              <span className="h-7 w-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center flex-shrink-0">
                {savingId === rowId
                  ? <span className="h-3 w-3 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  : <Plus size={14} strokeWidth={2.5} />}
              </span>
            </button>
            {favorite && (
              <button
                type="button"
                onClick={() => removeFavorite(meal.id)}
                aria-label={`Remover ${meal.name} das favoritas`}
                className="w-9 flex items-center justify-center border-l border-zinc-100 dark:border-zinc-700/50 text-zinc-400 hover:text-red-500 transition-colors"
              >
                <X size={13} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {rows.length > COLLAPSED && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="self-center flex items-center gap-1 h-8 px-3 text-[12px] font-medium text-zinc-500 dark:text-zinc-400"
        >
          {expanded ? 'Ver menos' : `Ver mais ${rows.length - COLLAPSED}`}
          <ChevronDown size={12} className={cn('transition-transform', expanded && 'rotate-180')} />
        </button>
      )}
      {error && <p role="alert" className="text-[12px] text-red-500 dark:text-red-400 text-center">{error}</p>}
    </section>
  );
}
