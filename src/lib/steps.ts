import { insertInto, sql, updateWhere, type Row } from '@/lib/db';
import { calculateStepsCalories } from '@/lib/calculations';

// Prefix that identifies a day's steps entry in food_logs (one per day).
const STEPS_PREFIX = '👣 Passos';

export async function computeSteps(userId: string, steps: number) {
  const [[profile], [bodyMetrics]] = await Promise.all([
    sql`SELECT current_weight, sex, height_cm FROM users WHERE id = ${userId}`,
    sql`SELECT weight FROM body_metrics WHERE user_id = ${userId} ORDER BY date DESC LIMIT 1`,
  ]);

  const weight = bodyMetrics?.weight ?? profile?.current_weight ?? 75;
  const result = calculateStepsCalories(steps, weight, profile?.height_cm ?? null, profile?.sex ?? null);
  return { steps, weightKg: weight, ...result };
}

/**
 * Saves the day's steps, replacing any earlier entry for the same date.
 * null when the count is still within the user's activity level (no kcal).
 */
export async function saveSteps(
  userId: string,
  steps: number,
  date: string,
): Promise<{ log: Row; removedIds: string[]; replaced: boolean } | null> {
  const { calories } = await computeSteps(userId, steps);
  if (calories <= 0) return null;

  const fields = {
    food_name: `${STEPS_PREFIX} · ${steps.toLocaleString('pt-BR')}`,
    meal_type: 'snack',
    calories: -calories,
  };
  const [keep, ...extras] = await sql`
    SELECT id FROM food_logs
    WHERE user_id = ${userId} AND log_date = ${date} AND food_name LIKE ${`${STEPS_PREFIX}%`}
    ORDER BY created_at ASC
  `;
  const [log] = keep
    ? await updateWhere('food_logs', fields, { id: keep.id, user_id: userId }, { returning: '*' })
    : await insertInto('food_logs', { ...fields, user_id: userId, log_date: date }, { returning: '*' });

  // Clean up duplicates left by entries saved before the one-per-day rule.
  const removedIds = extras.map((e) => e.id as string);
  if (removedIds.length) {
    await sql`DELETE FROM food_logs WHERE id = ANY(${removedIds}::uuid[]) AND user_id = ${userId}`;
  }
  return { log, removedIds, replaced: Boolean(keep) };
}
