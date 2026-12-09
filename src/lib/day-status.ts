import { sql } from '@/lib/db';
import { brazilNDaysAgo } from '@/lib/timezone';
import {
  calorieBalance,
  exerciseCreditSettings,
  exerciseWaterMl,
  workoutMinutesFromName,
  DEFAULT_EXERCISE_CREDIT,
  type ExerciseCreditSettings,
} from '@/lib/calculations';

// Snapshot of one user's day — the single source of numbers for Telegram
// reminders, daily summaries and the /resumo command.

export type UserTargets = {
  firstName: string;
  calories: number | null;
  protein: number | null;
  waterMl: number;
  credit: ExerciseCreditSettings; // % of the workout burn credited back to the target
};

export type DayStatus = {
  date: string;
  waterMl: number;           // water logs + beverages from meals
  lastHydrationAt: string | null;
  consumedKcal: number;      // positive food entries
  burnedKcal: number;        // workouts (stored as negative calories)
  burnedMeasuredKcal: number; // part of burnedKcal measured by watch / heart rate
  workoutMinutes: number;    // from the workout names ("… · 45min")
  protein: number;
  carbs: number;
  fat: number;
  meals: Set<string>;        // meal_type values with at least one food entry
  hasWorkout: boolean;
};

type ProfileRow = {
  full_name?: string | null;
  target_calories?: number | string | null;
  target_protein_g?: number | string | null;
  target_water_ml?: number | string | null;
  exercise_credit_estimated?: number | string | null;
  exercise_credit_measured?: number | string | null;
};

const num = (v: unknown): number | null => {
  const n = v == null || v === '' ? NaN : Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

export function toTargets(p: ProfileRow | null): UserTargets {
  return {
    firstName: (p?.full_name ?? '').trim().split(' ')[0] || 'você',
    calories:  num(p?.target_calories),
    protein:   num(p?.target_protein_g),
    waterMl:   num(p?.target_water_ml) ?? 2500,
    credit:    exerciseCreditSettings(p),
  };
}

export async function getUserTargets(userId: string): Promise<UserTargets> {
  let data: ProfileRow | undefined;
  try {
    [data] = await sql`SELECT * FROM users WHERE id = ${userId}`;
    if (!data) console.warn(`[day-status] profile not found userId=${userId}`);
  } catch (err) {
    console.error(`[day-status] profile query failed userId=${userId}:`, err instanceof Error ? err.message : err);
  }
  return toTargets(data ?? null);
}

export async function getDayStatus(userId: string, date: string): Promise<DayStatus> {
  const [water, food] = await Promise.all([
    sql`SELECT amount_ml, created_at FROM water_logs WHERE user_id = ${userId} AND log_date = ${date}`,
    sql`
      SELECT food_name, meal_type, calories, protein, carbs, fat, hydration_ml, exercise_source, created_at
      FROM food_logs WHERE user_id = ${userId} AND log_date = ${date}
    `,
  ]);

  type FoodRow = {
    food_name: string; meal_type: string; calories: number; protein: number | null; carbs: number | null;
    fat: number | null; hydration_ml: number | null; exercise_source: string | null; created_at: string;
  };
  const waterRows = water as Array<{ amount_ml: number; created_at: string }>;
  const foodRows  = food as FoodRow[];

  const status: DayStatus = {
    date,
    waterMl: waterRows.reduce((s, r) => s + r.amount_ml, 0),
    lastHydrationAt: null,
    consumedKcal: 0,
    burnedKcal: 0,
    burnedMeasuredKcal: 0,
    workoutMinutes: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    meals: new Set(),
    hasWorkout: false,
  };

  const hydrationTimes = waterRows.map((r) => r.created_at);
  for (const f of foodRows) {
    if (f.calories < 0) {
      status.burnedKcal += -f.calories;
      if (f.exercise_source === 'measured') status.burnedMeasuredKcal += -f.calories;
      status.workoutMinutes += workoutMinutesFromName(f.food_name);
      status.hasWorkout = true;
      continue;
    }
    status.consumedKcal += f.calories;
    status.protein += Number(f.protein ?? 0);
    status.carbs   += Number(f.carbs ?? 0);
    status.fat     += Number(f.fat ?? 0);
    status.meals.add(f.meal_type);
    if ((f.hydration_ml ?? 0) > 0) {
      status.waterMl += f.hydration_ml ?? 0;
      hydrationTimes.push(f.created_at);
    }
  }
  status.lastHydrationAt = hydrationTimes.sort().at(-1) ?? null;
  return status;
}

/** The day's water target: base target plus ~500 ml per hour of workout. */
export function dayWaterTarget(t: UserTargets, s: Pick<DayStatus, 'workoutMinutes'>): number {
  return t.waterMl + exerciseWaterMl(s.workoutMinutes);
}

/**
 * The day's calories as every screen shows them: consumed minus the credited
 * part of the exercise burn (see calorieBalance in calculations.ts).
 */
export function dayNetKcal(
  s: Pick<DayStatus, 'consumedKcal' | 'burnedKcal' | 'burnedMeasuredKcal'>,
  credit: ExerciseCreditSettings = DEFAULT_EXERCISE_CREDIT,
): number {
  const burn = { estimated: s.burnedKcal - s.burnedMeasuredKcal, measured: s.burnedMeasuredKcal };
  return calorieBalance(s.consumedKcal, burn, null, credit).net;
}

/** Share (0–100) of the day's workout burn credited back to the target. */
export function dayCreditPct(
  s: Pick<DayStatus, 'consumedKcal' | 'burnedKcal' | 'burnedMeasuredKcal'>,
  credit: ExerciseCreditSettings = DEFAULT_EXERCISE_CREDIT,
): number {
  const burn = { estimated: s.burnedKcal - s.burnedMeasuredKcal, measured: s.burnedMeasuredKcal };
  return calorieBalance(s.consumedKcal, burn, null, credit).creditPct;
}

// Days since the last workout entry (0 = today, capped at 14).
export async function daysSinceLastWorkout(userId: string, today: string): Promise<number> {
  const data = await sql`
    SELECT log_date FROM food_logs
    WHERE user_id = ${userId} AND calories < 0 AND log_date >= ${brazilNDaysAgo(14, today)}
    ORDER BY log_date DESC
    LIMIT 1
  `;

  const last = (data as Array<{ log_date: string }>)[0]?.log_date;
  if (!last) return 14;
  const diff = new Date(today + 'T12:00:00').getTime() - new Date(last + 'T12:00:00').getTime();
  return Math.max(0, Math.round(diff / 86_400_000));
}
