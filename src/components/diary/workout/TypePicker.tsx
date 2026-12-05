'use client';

import { useState } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  DEFAULT_QUICK_TYPES,
  WORKOUT_TYPES,
  getWorkoutType,
  searchWorkoutTypes,
  type WorkoutTypeDef,
} from '@/lib/workout-types';
import { loadRecentTypes } from './form';
import { SectionLabel, StepHeader } from './ui';

function TypeButton({ type, selected, onSelect }: { type: WorkoutTypeDef; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex flex-col items-center gap-1.5 py-3 px-1.5 rounded-2xl border text-[11px] font-semibold transition-all duration-150 active:scale-95',
        selected
          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-300 shadow-sm'
          : 'bg-zinc-50 dark:bg-zinc-800/40 border-zinc-200 dark:border-zinc-700/40 text-zinc-500 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-600 hover:bg-white dark:hover:bg-zinc-800/60'
      )}
    >
      <span className="text-[22px] leading-none">{type.emoji}</span>
      <span className="leading-tight text-center">{type.label}</span>
    </button>
  );
}

export default function TypePicker({
  selected,
  onSelect,
}: {
  selected: string | null;
  onSelect: (type: WorkoutTypeDef) => void;
}) {
  const [query, setQuery] = useState('');
  // Recentes primeiro; completa com as mais comuns.
  const [quick] = useState(() => {
    const values = [...loadRecentTypes(), ...DEFAULT_QUICK_TYPES].filter((v, i, a) => a.indexOf(v) === i);
    return values.map(getWorkoutType).filter((t): t is WorkoutTypeDef => !!t).slice(0, 6);
  });
  const [hasRecent] = useState(() => loadRecentTypes().length > 0);

  const results = query.trim() ? searchWorkoutTypes(query) : null;

  const grid = (types: WorkoutTypeDef[]) => (
    <div className="grid grid-cols-3 gap-2">
      {types.map((t) => (
        <TypeButton key={t.value} type={t} selected={selected === t.value} onSelect={() => onSelect(t)} />
      ))}
    </div>
  );

  return (
    <div className="animate-fade-in flex flex-col gap-4">
      <StepHeader title="Qual foi o treino?" subtitle="Escolha a modalidade que você praticou" />

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar (ex.: natação, jiu-jitsu, zumba)"
          aria-label="Buscar modalidade"
          className={cn(
            'w-full rounded-xl border bg-zinc-50 dark:bg-zinc-800/60 pl-9 pr-9 py-2.5',
            'border-zinc-200 dark:border-zinc-700/60 text-[13px] text-zinc-800 dark:text-zinc-100',
            'focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400/60 transition-all',
            'placeholder:text-zinc-400 dark:placeholder:text-zinc-500 [&::-webkit-search-cancel-button]:hidden'
          )}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Limpar busca"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-600"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {results ? (
        results.length > 0 ? (
          grid(results)
        ) : (
          <div className="flex flex-col items-center gap-2 py-4 text-center">
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400">Nenhuma modalidade encontrada.</p>
            <button
              type="button"
              onClick={() => onSelect(getWorkoutType('outro')!)}
              className="text-[13px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Registrar como &quot;Outro&quot; e descrever
            </button>
          </div>
        )
      ) : (
        <div className="flex flex-col gap-4">
          <div>
            <SectionLabel>{hasRecent ? 'Recentes' : 'Mais comuns'}</SectionLabel>
            {grid(quick)}
          </div>
          {CATEGORY_ORDER.map((cat) => {
            const types = WORKOUT_TYPES.filter((t) => t.category === cat);
            return (
              <div key={cat}>
                <SectionLabel>{CATEGORY_LABEL[cat]}</SectionLabel>
                {grid(types)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
