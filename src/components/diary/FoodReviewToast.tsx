'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';
import CoachAvatar from '@/components/chat/CoachAvatar';
import FoodRatingBadge from '@/components/diary/FoodRatingBadge';
import type { ReviewToastState } from '@/components/diary/useFoodReview';
import { COACH_NAME } from '@/lib/coach-persona';
import { FOOD_RATINGS } from '@/lib/food-review';

const VISIBLE_MS = 10_000;

export default function FoodReviewToast({ toast, onDismiss }: { toast: ReviewToastState | null; onDismiss: () => void }) {
  useEffect(() => {
    if (toast?.status !== 'done') return;
    const timer = setTimeout(onDismiss, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 z-40 px-4 pointer-events-none"
      style={{ bottom: 'calc(5.25rem + env(safe-area-inset-bottom))' }}
    >
      <div className="pointer-events-auto mx-auto max-w-md flex items-start gap-3 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 shadow-lg shadow-black/10 p-3.5 animate-slide-up">
        <CoachAvatar size={32} />
        <div className="flex-1 min-w-0">
          {toast.status === 'loading' ? (
            <p className="text-[13px] leading-8 text-zinc-500 dark:text-zinc-400">{COACH_NAME} está avaliando…</p>
          ) : (
            <>
              <p className="text-[13px] leading-snug text-zinc-800 dark:text-zinc-100">{toast.note}</p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {FOOD_RATINGS.map((rating) => {
                  const count = toast.ratings.filter((r) => r === rating).length;
                  return count > 0 && <FoodRatingBadge key={rating} rating={rating} count={count} />;
                })}
              </div>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fechar avaliação"
          className="h-8 w-8 -mr-1 -mt-1 flex-shrink-0 rounded-lg flex items-center justify-center text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
