import { insertInto, updateWhere, type Row } from '@/lib/db';
import { detectBeverage } from '@/lib/beverages';
import { normalizeQuality, type FoodQuality } from '@/lib/food-quality';
import type { MealType } from '@/types';

// Writing to food_logs, shared by the diary, the chat and Telegram.

export const LOG_MEAL_TYPES: MealType[] = [
  'breakfast', 'morning_snack', 'lunch', 'afternoon_snack', 'dinner', 'supper', 'pre_workout', 'post_workout', 'other',
];
export const MAX_BATCH_ITEMS = 30;

const QUALITY_COLUMNS = ['fiber', 'food_group', 'ultra_processed'];

/** True for "column/table does not exist": db/migrations/006 hasn't run yet. */
export function isMissingSchema(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return code === '42703' || code === '42P01';
}

function withoutQuality(row: Row): Row {
  return Object.fromEntries(Object.entries(row).filter(([k]) => !QUALITY_COLUMNS.includes(k)));
}

// Until the migration runs, logging keeps working without the new columns.
export async function insertFoodLogs(rows: Row[]): Promise<Row[]> {
  try {
    return await insertInto('food_logs', rows, { returning: '*' });
  } catch (err) {
    if (!isMissingSchema(err)) throw err;
    return insertInto('food_logs', rows.map(withoutQuality), { returning: '*' });
  }
}

export async function updateFoodLog(id: string, userId: string, patch: Row): Promise<Row | null> {
  const where = { id, user_id: userId };
  try {
    return (await updateWhere('food_logs', patch, where, { returning: '*' }))[0] ?? null;
  } catch (err) {
    if (!isMissingSchema(err)) throw err;
    return (await updateWhere('food_logs', withoutQuality(patch), where, { returning: '*' }))[0] ?? null;
  }
}

/** One food of a saved meal (favorites, repeats, Telegram). */
export interface LogItem extends FoodQuality {
  food_name: string;
  calories: number;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  hydration_ml: number;
}

const macro = (v: unknown) => {
  const n = Number(v);
  return v != null && v !== '' && Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n * 10) / 10, 2000) : null;
};

/** Valid items only; null when there is nothing usable. Never accepts workouts. */
export function normalizeItems(raw: unknown): LogItem[] | null {
  if (!Array.isArray(raw)) return null;
  const items = raw.slice(0, MAX_BATCH_ITEMS).flatMap((entry): LogItem[] => {
    if (typeof entry !== 'object' || entry === null) return [];
    const r = entry as Record<string, unknown>;
    const name = typeof r.food_name === 'string' ? r.food_name.trim().slice(0, 200) : '';
    const calories = r.calories == null ? NaN : Math.round(Number(r.calories));
    if (!name || !Number.isFinite(calories) || calories < 0 || calories > 5000) return [];
    const hydration = Number(r.hydration_ml);
    return [{
      food_name: name,
      calories,
      protein: macro(r.protein),
      carbs: macro(r.carbs),
      fat: macro(r.fat),
      hydration_ml: r.hydration_ml != null && Number.isFinite(hydration)
        ? Math.min(Math.max(Math.round(hydration), 0), 5000)
        : detectBeverage(name).estimatedMl,
      ...normalizeQuality(r),
    }];
  });
  return items.length ? items : null;
}

export function logMeal(userId: string, mealType: MealType, date: string, items: LogItem[]): Promise<Row[]> {
  return insertFoodLogs(items.map((i) => ({
    ...i,
    user_id: userId,
    meal_type: mealType,
    log_date: date,
    hydration_source: i.hydration_ml > 0 ? 'meal' : null,
    hydration_confidence: i.hydration_ml > 0 ? 'medium' : null,
  })));
}

export const isMealType = (v: unknown): v is MealType => LOG_MEAL_TYPES.includes(v as MealType);
export const isDate = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
