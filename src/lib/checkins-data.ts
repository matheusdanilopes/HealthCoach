import { sql } from '@/lib/db';
import { findPatterns, type Checkin, type HabitPattern, type MealTotal } from '@/lib/checkins';
import { isMissingSchema } from '@/lib/food-log';
import { brazilNDaysAgo, brazilToday } from '@/lib/timezone';

export const PATTERN_DAYS = 45;

/** Patterns of the last weeks (today is still in progress, so it is left out). */
export async function getHabitPatterns(userId: string): Promise<HabitPattern[]> {
  const today = brazilToday();
  const start = brazilNDaysAgo(PATTERN_DAYS, today);
  const [meals, checkins] = await Promise.all([
    sql`
      SELECT log_date AS date, meal_type AS meal, SUM(calories)::int AS kcal FROM food_logs
      WHERE user_id = ${userId} AND calories > 0 AND meal_type IS NOT NULL
        AND log_date >= ${start} AND log_date < ${today}
      GROUP BY log_date, meal_type
    `,
    sql`
      SELECT log_date, meal_type, hunger, satiety, mood FROM meal_checkins
      WHERE user_id = ${userId} AND log_date >= ${start} AND log_date < ${today}
    `.catch((err) => {
      if (isMissingSchema(err)) return [];
      throw err;
    }),
  ]);
  return findPatterns(meals as MealTotal[], checkins as Checkin[]);
}
