import { sql } from '@/lib/db';
import { brazilNDaysAgo } from '@/lib/timezone';
import { workoutMinutesFromName } from '@/lib/calculations';
import { emptyDay, foldDays, type DayRecord, type RewardTargets, type RewardsState } from '@/lib/rewards';

// Loads the day records the rewards are computed from: one per day with any
// food, water, workout or weigh-in, aggregated in SQL (for one user or many).

export const HISTORY_DAYS = 3 * 365;

type FoodDay = {
  user_id: string;
  log_date: string;
  kcal: number;
  protein: number;
  burned: number;
  burned_measured: number;
  food_water: number;
  entries: number;
  meal_types: string[] | null;
  workouts: string[] | null;
};

export async function getDayRecords(userId: string, from: string, to: string): Promise<DayRecord[]> {
  return (await getDayRecordsForUsers([userId], from, to)).get(userId) ?? [];
}

/** Day records of several users at once (three queries in all), by user id. */
export async function getDayRecordsForUsers(
  userIds: string[],
  from: string,
  to: string,
): Promise<Map<string, DayRecord[]>> {
  const result = new Map<string, DayRecord[]>();
  if (userIds.length === 0) return result;

  const [food, water, weights] = await Promise.all([
    sql`
      SELECT user_id, log_date,
        COALESCE(SUM(calories)      FILTER (WHERE calories > 0), 0)  AS kcal,
        COALESCE(SUM(protein)       FILTER (WHERE calories > 0), 0)  AS protein,
        COALESCE(-SUM(calories)     FILTER (WHERE calories < 0), 0)  AS burned,
        COALESCE(-SUM(calories)     FILTER (WHERE calories < 0 AND exercise_source = 'measured'), 0) AS burned_measured,
        COALESCE(SUM(hydration_ml)  FILTER (WHERE calories >= 0), 0) AS food_water,
        COUNT(*)                    FILTER (WHERE calories > 0)      AS entries,
        array_agg(DISTINCT meal_type) FILTER (WHERE calories > 0)    AS meal_types,
        array_agg(food_name)          FILTER (WHERE calories < 0)    AS workouts
      FROM food_logs
      WHERE user_id = ANY(${userIds}::uuid[]) AND log_date >= ${from} AND log_date <= ${to}
      GROUP BY user_id, log_date
    `,
    sql`
      SELECT user_id, log_date, SUM(amount_ml) AS ml
      FROM water_logs
      WHERE user_id = ANY(${userIds}::uuid[]) AND log_date >= ${from} AND log_date <= ${to}
      GROUP BY user_id, log_date
    `,
    sql`
      SELECT user_id, date, weight FROM body_metrics
      WHERE user_id = ANY(${userIds}::uuid[]) AND date >= ${from} AND date <= ${to}
    `,
  ]);

  const days = new Map<string, Map<string, DayRecord>>();
  const day = (userId: string, date: string) => {
    let byDate = days.get(userId);
    if (!byDate) days.set(userId, (byDate = new Map()));
    let r = byDate.get(date);
    if (!r) byDate.set(date, (r = emptyDay(date)));
    return r;
  };

  for (const f of food as FoodDay[]) {
    const r = day(String(f.user_id), f.log_date);
    const workouts = f.workouts ?? [];
    r.consumedKcal = Number(f.kcal) || 0;
    r.protein = Number(f.protein) || 0;
    r.burnedKcal = Number(f.burned) || 0;
    r.burnedMeasuredKcal = Number(f.burned_measured) || 0;
    r.waterMl += Number(f.food_water) || 0;
    r.foodEntries = Number(f.entries) || 0;
    r.mealTypes = (f.meal_types ?? []).filter(Boolean);
    r.hasWorkout = workouts.length > 0;
    r.workoutMinutes = workouts.reduce((s, name) => s + workoutMinutesFromName(name), 0);
  }
  for (const w of water as Array<{ user_id: string; log_date: string; ml: number }>) {
    day(String(w.user_id), w.log_date).waterMl += Number(w.ml) || 0;
  }
  for (const b of weights as Array<{ user_id: string; date: string; weight: number }>) {
    const weight = Number(b.weight);
    if (!(weight > 0)) continue;
    const r = day(String(b.user_id), b.date);
    r.weighed = true;
    r.weight = weight;
  }

  for (const [userId, byDate] of days) {
    result.set(userId, [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)));
  }
  return result;
}

export interface RewardsData {
  /** State up to yesterday; the screens apply today on top of it. */
  base: RewardsState;
  today: DayRecord;
}

export async function getRewardsData(userId: string, today: string, targets: RewardTargets): Promise<RewardsData> {
  const records = await getDayRecords(userId, brazilNDaysAgo(HISTORY_DAYS, today), today);
  const past = records.filter((r) => r.date < today);
  return {
    base: foldDays(past, targets),
    today: records.find((r) => r.date === today) ?? emptyDay(today),
  };
}
