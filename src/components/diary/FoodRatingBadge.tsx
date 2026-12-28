import { cn } from '@/lib/utils';
import type { FoodRating } from '@/types';

const RATINGS: Record<FoodRating, { label: string; cls: string; dot: string }> = {
  good: {
    label: 'Boa escolha',
    cls: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-100 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-400',
    dot: 'bg-emerald-500',
  },
  ok: {
    label: 'Ok',
    cls: 'bg-zinc-50 dark:bg-zinc-800 border-zinc-200/70 dark:border-zinc-700/60 text-zinc-600 dark:text-zinc-300',
    dot: 'bg-zinc-400',
  },
  attention: {
    label: 'Atenção',
    cls: 'bg-amber-50 dark:bg-amber-950/40 border-amber-100 dark:border-amber-900/40 text-amber-700 dark:text-amber-400',
    dot: 'bg-amber-500',
  },
};

export default function FoodRatingBadge({ rating, count }: { rating: FoodRating; count?: number }) {
  const { label, cls, dot } = RATINGS[rating];
  return (
    <span className={cn('inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] font-semibold leading-none flex-shrink-0', cls)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', dot)} aria-hidden />
      {count && count > 1 ? `${count}× ` : ''}{label}
    </span>
  );
}
