'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';

interface RankingOptInToggleProps {
  optIn: boolean;
  label?: string;
  description?: string;
  className?: string;
}

/** Switch that joins or leaves the ranking, then refreshes the page data. */
export default function RankingOptInToggle({
  optIn: initial,
  label = 'Participar do ranking',
  description = 'Aparece seu primeiro nome com a inicial do sobrenome, nível, XP e sequência. Peso e dieta nunca são exibidos.',
  className,
}: RankingOptInToggleProps) {
  const router = useRouter();
  const [optIn, setOptIn] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [, startTransition] = useTransition();

  async function toggle() {
    const next = !optIn;
    setSaving(true);
    setError('');
    setOptIn(next);
    try {
      const res = await fetch('/api/ranking', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ optIn: next }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Erro ao salvar.');
      startTransition(() => router.refresh());
    } catch (err) {
      setOptIn(!next);
      setError(err instanceof Error ? err.message : 'Erro ao salvar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <button
        type="button"
        role="switch"
        aria-checked={optIn}
        disabled={saving}
        onClick={toggle}
        className="flex items-center gap-3 text-left disabled:opacity-70"
      >
        <span className="flex-1 min-w-0">
          <span className="block text-[13px] font-semibold text-zinc-800 dark:text-zinc-100">{label}</span>
          {description && (
            <span className="block mt-0.5 text-[11px] leading-snug text-zinc-400 dark:text-zinc-500">{description}</span>
          )}
        </span>
        <span
          aria-hidden
          className={cn(
            'relative h-6 w-11 flex-shrink-0 rounded-full transition-colors duration-200',
            optIn ? 'bg-emerald-500' : 'bg-zinc-200 dark:bg-zinc-700',
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200',
              optIn && 'translate-x-5',
            )}
          />
        </span>
      </button>
      {error && <p className="text-[11px] text-red-500">{error}</p>}
    </div>
  );
}
