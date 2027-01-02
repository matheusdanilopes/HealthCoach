'use client';

import { useEffect, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import Button from '@/components/ui/Button';
import { LESSONS } from '@/lib/lessons';
import { useReadLessons } from '@/lib/use-read-lessons';
import { cn } from '@/lib/utils';

export default function LessonsClient({ userId }: { userId: string }) {
  const { read, markRead } = useReadLessons(userId);
  const [openId, setOpenId] = useState<string | null>(null);

  // The dashboard card links straight to a lesson; the hash only exists on
  // the client, so it can't be part of the initial state.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!LESSONS.some((l) => l.id === id)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpenId(id);
    document.getElementById(id)?.scrollIntoView({ block: 'center' });
  }, []);

  return (
    <div className="flex flex-col gap-4 pt-4 pb-6">
      <header className="px-1">
        <h1 className="text-[22px] font-bold text-zinc-900 dark:text-zinc-50 tracking-tight">Aprender</h1>
        <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
          Lições de 1 minuto sobre comida e hábitos{read ? ` · ${read.length} de ${LESSONS.length} lidas` : ''}
        </p>
      </header>
      <ul className="flex flex-col gap-2">
        {LESSONS.map((l) => {
          const open = openId === l.id;
          const done = !!read?.includes(l.id);
          return (
            <li key={l.id} id={l.id} className="rounded-2xl bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 overflow-hidden">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : l.id)}
                className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
              >
                <span className="text-[20px]" aria-hidden>{l.emoji}</span>
                <span className="flex-1 text-[14px] font-semibold text-zinc-900 dark:text-zinc-50">{l.title}</span>
                {done && <Check size={15} className="text-emerald-600 dark:text-emerald-400" aria-label="Lida" />}
                <ChevronDown size={15} className={cn('text-zinc-400 transition-transform', open && 'rotate-180')} />
              </button>
              {open && (
                <div className="px-4 pb-4 flex flex-col gap-3 animate-fade-in">
                  {l.body.map((p) => <p key={p} className="text-[14px] leading-relaxed text-zinc-700 dark:text-zinc-300">{p}</p>)}
                  <p className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2.5 text-[13px] text-zinc-800 dark:text-zinc-100">
                    <strong className="font-semibold">Experimente:</strong> {l.tryIt}
                  </p>
                  {!done && (
                    <Button variant="secondary" onClick={() => { markRead(l.id); setOpenId(null); }} className="w-full">Marcar como lida</Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="px-1 text-[11px] text-zinc-500 dark:text-zinc-400">
        Conteúdo educativo. Não substitui nutricionista ou médico, principalmente na gravidez, com doenças crônicas ou histórico de transtorno alimentar.
      </p>
    </div>
  );
}
