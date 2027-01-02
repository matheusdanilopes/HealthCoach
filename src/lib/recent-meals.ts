import type { LogItem } from '@/lib/food-log';
import type { MealType } from '@/types';

// Meals the user can log again in one tap, rebuilt from past entries.

export interface RepeatableMeal {
  /** Favorite id, or a key derived from the foods. */
  id: string;
  name: string;
  meal_type: MealType;
  calories: number;
  items: LogItem[];
  /** How many times it was logged in the period (recent meals). */
  times?: number;
  date?: string;
}

export interface LoggedFood extends LogItem {
  log_date: string;
  meal_type: MealType | 'snack' | null;
}

const MAX_RECENT = 5;

export const mealTypeOf = (t: LoggedFood['meal_type']): MealType =>
  t === 'snack' ? 'afternoon_snack' : t ?? 'other';

const totalKcal = (items: LogItem[]) => items.reduce((s, i) => s + i.calories, 0);

/** "Arroz, Feijão e Frango" — without the quantities kept in parentheses. */
export function mealName(items: Array<{ food_name: string }>): string {
  const names = items.map((i) => i.food_name.replace(/\s*\([^()]*\)\s*$/, '').trim() || i.food_name);
  if (names.length === 1) return names[0];
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`;
  return `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}`;
}

/**
 * Groups entries into meals (day + meal type) for `meal`: yesterday's one
 * apart, and the others without duplicates, most repeated first.
 */
export function recentMeals(
  rows: LoggedFood[],
  meal: MealType,
  yesterday: string,
): { yesterday: RepeatableMeal | null; recent: RepeatableMeal[] } {
  const byDay = new Map<string, LogItem[]>();
  for (const row of rows) {
    if (row.calories < 0 || mealTypeOf(row.meal_type) !== meal) continue;
    byDay.set(row.log_date, [...(byDay.get(row.log_date) ?? []), {
      food_name: row.food_name, calories: row.calories, protein: row.protein, carbs: row.carbs, fat: row.fat,
      hydration_ml: row.hydration_ml ?? 0, fiber: row.fiber ?? null, food_group: row.food_group ?? null,
      ultra_processed: row.ultra_processed ?? null,
    }]);
  }

  const unique = new Map<string, RepeatableMeal>();
  // Newest first: the latest version of a repeated meal is the one kept.
  for (const [date, items] of [...byDay.entries()].sort(([a], [b]) => b.localeCompare(a))) {
    const id = items.map((i) => i.food_name.trim().toLowerCase()).sort().join('|');
    const seen = unique.get(id);
    if (seen) seen.times = (seen.times ?? 1) + 1;
    else unique.set(id, { id, name: mealName(items), meal_type: meal, calories: totalKcal(items), items, times: 1, date });
  }
  const all = [...unique.values()];
  const last = all.find((m) => m.date === yesterday) ?? null;
  return {
    yesterday: last,
    recent: all
      .filter((m) => m !== last)
      .sort((a, b) => (b.times ?? 0) - (a.times ?? 0) || (b.date ?? '').localeCompare(a.date ?? ''))
      .slice(0, MAX_RECENT),
  };
}
