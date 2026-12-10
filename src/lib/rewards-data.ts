import { sql } from '@/lib/db';
import { brazilNDaysAgo } from '@/lib/timezone';
import { workoutMinutesFromName } from '@/lib/calculations';
import { emptyDay, foldDays, type DayRecord, type RewardTargets, type RewardsState } from '@/lib/rewards';

// Loads the day records the rewards are computed from: one per day with any
// food, water, workout or weigh-in, aggregated in SQL.

const HISTORY_DAYS = 3 * 365;

type FoodDay = {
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
  const [food, water, weights] = await Promise.all([
    sql`
      SELECT log_date,
        COALESCE(SUM(calories)      FILTER (WHERE calories > 0), 0)  AS kcal,
        COALESCE(SUM(protein)       FILTER (WHERE calories > 0), 0)  AS protein,
        COALESCE(-SUM(calories)     FILTER (WHERE calories < 0), 0)  AS burned,
        COALESCE(-SUM(calories)     FILTER (WHERE calories < 0 AND exercise_source = 'measured'), 0) AS burned_measured,
        COALESCE(SUM(hydration_ml)  FILTER (WHERE calories >= 0), 0) AS food_water,
        COUNT(*)                    FILTER (WHERE calories > 0)      AS entries,
        array_agg(DISTINCT meal_type) FILTER (WHERE calories > 0)    AS meal_types,
        array_agg(food_name)          FILTER (WHERE calories < 0)    AS workouts
      FROM food_logs
      WHERE user_id = ${userId} AND log_date >= ${from} AND log_date <= ${to}
      GROUP BY log_date
    `,
    sql`
      SELECT log_date, SUM(amount_ml) AS ml
      FROM water_logs
      WHERE user_id = ${userId} AND log_date >= ${from} AND log_date <= ${to}
      GROUP BY log_date
    `,
    sql`
      SELECT date, weight FROM body_metrics
      WHERE user_id = ${userId} AND date >= ${from} AND date <= ${to}
    `,
  ]);

  const days = new Map<string, DayRecord>();
  const day = (date: string) => {
    let r = days.get(date);
    if (!r) days.set(date, (r = emptyDay(date)));
    return r;
  };

  for (const f of food as FoodDay[]) {
    const r = day(f.log_date);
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
  for (const w of water as Array<{ log_date: string; ml: number }>) {
    day(w.log_date).waterMl += Number(w.ml) || 0;
  }
  for (const b of weights as Array<{ date: string; weight: number }>) {
    const weight = Number(b.weight);
    if (!(weight > 0)) continue;
    const r = day(b.date);
    r.weighed = true;
    r.weight = weight;
  }

  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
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
