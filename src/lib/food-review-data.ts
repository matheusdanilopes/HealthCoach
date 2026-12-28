import { generateJSON } from '@/lib/ai';
import { sql } from '@/lib/db';
import { MAX_REVIEW_ITEMS, REVIEW_SYSTEM, buildReviewPrompt, parseReview, type ReviewFood } from '@/lib/food-review';
import { rewardTargets } from '@/lib/rewards';
import { brazilNDaysAgo, brazilTime, brazilToday } from '@/lib/timezone';
import { getMealLabel } from '@/lib/utils';
import type { FoodRating } from '@/types';

type LogRow = ReviewFood & { log_date: string; review_rating?: FoodRating | null };

export interface SavedReview {
  id: string;
  review_rating: FoodRating;
  review_note: string | null;
}

/**
 * Reviews the given logs in a single AI call and stores the result. Logs that
 * already have a review are skipped, so repeated requests cost nothing.
 */
export async function reviewFoodLogs(userId: string, ids: string[]): Promise<SavedReview[]> {
  if (ids.length === 0) return [];
  // SELECT * on purpose: without migration 006 the review columns are missing,
  // and that must turn the feature off instead of failing.
  const picked = (await sql`
    SELECT * FROM food_logs
    WHERE user_id = ${userId} AND id = ANY(${ids}::uuid[]) AND calories >= 0
    ORDER BY created_at, id
  `) as LogRow[];
  if (picked.length === 0) return [];
  if (!('review_rating' in picked[0])) {
    console.warn('[food-review] disabled: run db/migrations/006_food_review.sql');
    return [];
  }
  const pending = picked.filter((l) => !l.review_rating);
  if (pending.length === 0) return [];

  // One request is one meal; anything else is left out.
  const { log_date: date, meal_type: meal } = pending[0];
  const items = pending.filter((l) => l.log_date === date && l.meal_type === meal).slice(0, MAX_REVIEW_ITEMS);
  const previousDate = brazilNDaysAgo(1, date);

  const [logs, [profile]] = await Promise.all([
    sql`
      SELECT id, food_name, meal_type, calories, protein, carbs, fat, exercise_source, log_date
      FROM food_logs
      WHERE user_id = ${userId} AND log_date IN (${date}, ${previousDate})
    `,
    sql`SELECT * FROM users WHERE id = ${userId}`,
  ]);
  const rows = logs as LogRow[];

  const prompt = buildReviewPrompt({
    items,
    day: rows.filter((l) => l.log_date === date),
    previousDay: rows.filter((l) => l.log_date === previousDate),
    targets: rewardTargets(profile),
    mealLabel: getMealLabel(meal ?? 'other'),
    time: date === brazilToday() ? brazilTime(new Date().toISOString()) : null,
  });

  const data = await generateJSON({
    label: 'food-review',
    system: REVIEW_SYSTEM,
    parts: [{ text: prompt }],
    maxOutputTokens: 300,
    temperature: 0.5,
    timeoutMs: 12_000,
    thinking: 'minimal',
    validate: (d) => parseReview(d, items.length) !== null,
  });
  const review = parseReview(data, items.length)!;

  // The sentence is about the whole batch: it lives on the last item only.
  const lastId = items[items.length - 1].id;
  return (await sql`
    UPDATE food_logs f
    SET review_rating = r.rating,
        review_note = CASE WHEN f.id = ${lastId}::uuid THEN ${review.note}::text END
    FROM unnest(${items.map((i) => i.id)}::uuid[], ${review.ratings}::text[]) AS r(id, rating)
    WHERE f.id = r.id AND f.user_id = ${userId}
    RETURNING f.id, f.review_rating, f.review_note
  `) as SavedReview[];
}

/**
 * Drops the review of a log that is about to change to different food or
 * numbers, so it gets reviewed again. Moving it to another meal keeps it.
 */
export async function clearStaleReview(
  userId: string,
  id: string,
  next: { food_name: string; calories: number; protein: number | null; carbs: number | null; fat: number | null },
): Promise<void> {
  try {
    await sql`
      UPDATE food_logs SET review_rating = NULL, review_note = NULL
      WHERE id = ${id} AND user_id = ${userId} AND review_rating IS NOT NULL
        AND (food_name, calories, protein, carbs, fat) IS DISTINCT FROM
            (${next.food_name}::text, ${next.calories}::integer, ${next.protein}::numeric, ${next.carbs}::numeric, ${next.fat}::numeric)
    `;
  } catch (err) {
    // Never blocks the edit itself (e.g. migration 006 not applied yet).
    console.warn('[food-review] could not clear review:', err instanceof Error ? err.message : err);
  }
}
