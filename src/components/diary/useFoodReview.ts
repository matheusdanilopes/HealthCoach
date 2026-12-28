'use client';

import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { FoodLog, FoodRating } from '@/types';

type Review = { id: string; review_rating: FoodRating; review_note: string | null };

export type ReviewToastState =
  | { status: 'loading' }
  | { status: 'done'; note: string; ratings: FoodRating[] };

/**
 * Asks Nina to review saved foods, merges the badges into the screen's logs
 * and drives the toast. A failure just hides it: the food is already saved.
 */
export function useFoodReview(setLogs: Dispatch<SetStateAction<FoodLog[]>>) {
  const [toast, setToast] = useState<ReviewToastState | null>(null);
  const latest = useRef(0);

  const requestReview = useCallback(async (saved: FoodLog[]) => {
    const ids = saved.filter((l) => l.calories >= 0 && !l.review_rating).map((l) => l.id);
    if (ids.length === 0) return;
    const request = ++latest.current;
    const show = (state: ReviewToastState | null) => {
      if (request === latest.current) setToast(state);
    };
    show({ status: 'loading' });
    try {
      const res = await fetch('/api/food/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      const data = res.ok ? await res.json() : null;
      const reviews: Review[] = data?.reviews ?? [];
      const byId = new Map(reviews.map((r) => [r.id, r]));
      if (byId.size > 0) {
        setLogs((prev) => prev.map((l) => (byId.has(l.id) ? { ...l, ...byId.get(l.id) } : l)));
      }
      const note = reviews.find((r) => r.review_note)?.review_note;
      show(note ? { status: 'done', note, ratings: reviews.map((r) => r.review_rating) } : null);
    } catch {
      show(null);
    }
  }, [setLogs]);

  const dismiss = useCallback(() => {
    latest.current++;
    setToast(null);
  }, []);

  return { toast, requestReview, dismiss };
}
