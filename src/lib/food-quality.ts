import type { MealType } from '@/types';

// Food quality beyond calories: fiber, food group and ultra-processed items.
// The feedback after a meal is rule-based (instant and free) and never labels
// food as good or bad: it names what went well and offers one small addition
// or swap for the next meal.

export const FOOD_GROUPS = [
  'vegetable', 'fruit', 'protein', 'legume', 'grain', 'dairy', 'fat', 'sweet', 'drink', 'mixed', 'other',
] as const;
export type FoodGroup = (typeof FOOD_GROUPS)[number];

/** null means unknown (old, manual or unlabelled entries), never zero. */
export interface FoodQuality {
  fiber: number | null;
  food_group: FoodGroup | null;
  ultra_processed: boolean | null;
}

export const UNKNOWN_QUALITY: FoodQuality = { fiber: null, food_group: null, ultra_processed: null };

export function normalizeQuality(raw: Record<string, unknown>): FoodQuality {
  const text = typeof raw.fiber === 'string' ? raw.fiber.replace(',', '.') : raw.fiber;
  const fiber = text == null || text === '' ? NaN : Number(text);
  const group = raw.food_group;
  return {
    fiber: Number.isFinite(fiber) && fiber >= 0 ? Math.min(Math.round(fiber * 10) / 10, 200) : null,
    food_group: FOOD_GROUPS.includes(group as FoodGroup) ? (group as FoodGroup) : null,
    ultra_processed: typeof raw.ultra_processed === 'boolean' ? raw.ultra_processed : null,
  };
}

export interface MealItem extends Partial<FoodQuality> {
  calories: number;
  protein?: number | null;
}

export interface MealFeedback {
  /** What went well (up to 2). */
  positives: string[];
  /** One small step for next time, or null when there is nothing to add. */
  suggestion: string | null;
}

const MAIN: MealType[] = ['breakfast', 'lunch', 'dinner'];
const BIG: MealType[] = ['lunch', 'dinner'];

/**
 * Feedback for one meal (every item logged in it so far). Absences ("faltou
 * verdura") are only mentioned when all the items have a known group.
 */
export function mealFeedback(
  items: MealItem[],
  opts: { mealType: MealType; proteinTarget?: number | null },
): MealFeedback {
  const foods = items.filter((i) => i.calories >= 0);
  if (foods.length === 0) return { positives: [], suggestion: null };

  const main = MAIN.includes(opts.mealType);
  const big = BIG.includes(opts.mealType);
  const kcal = foods.reduce((s, i) => s + i.calories, 0);
  const protein = foods.reduce((s, i) => s + (Number(i.protein) || 0), 0);
  const fiber = foods.reduce((s, i) => s + (Number(i.fiber) || 0), 0);
  const fiberKnown = foods.every((i) => i.fiber != null);
  const groupsKnown = foods.every((i) => i.food_group != null && i.food_group !== 'mixed');
  const has = (g: FoodGroup) => foods.some((i) => i.food_group === g);
  const ultraKcal = foods.filter((i) => i.ultra_processed).reduce((s, i) => s + i.calories, 0);
  const onlyDrinks = groupsKnown && foods.every((i) => i.food_group === 'drink');
  if (onlyDrinks || kcal < 30) return { positives: ['Registrado. Cada registro deixa o seu dia mais claro.'], suggestion: null };

  // About a quarter of the day's protein in a main meal, a tenth in a snack.
  const proteinGoal = main
    ? Math.min(Math.max((opts.proteinTarget ?? 100) * 0.25, 20), 40)
    : 10;

  const positives: string[] = [];
  if (protein >= proteinGoal) positives.push(`Boa proteína (${Math.round(protein)} g), que ajuda a segurar a fome.`);
  if (has('vegetable')) positives.push('Tem verdura ou legume no prato: mais volume com poucas calorias.');
  if (fiber >= (main ? 7 : 4)) positives.push(`Boa dose de fibras (${Math.round(fiber)} g).`);
  if (has('legume') && has('grain')) positives.push('Arroz com feijão e parecidos formam uma ótima base.');
  if (has('fruit')) positives.push('Fruta conta a favor: fibra e vitaminas.');
  if (positives.length === 0) positives.push('Registrado. Saber o que você come já é metade do caminho.');

  let suggestion: string | null = null;
  if (big && groupsKnown && !has('vegetable')) {
    suggestion = 'Na próxima, some uma porção de salada ou legume: sacia mais sem pesar nas calorias.';
  } else if (protein < proteinGoal * 0.7) {
    suggestion = main
      ? 'Um ovo, um iogurte natural ou uma porção de frango deixaria essa refeição mais saciante.'
      : 'Se bater fome logo, um iogurte natural ou um queijo branco junto ajuda a segurar.';
  } else if (kcal > 0 && ultraKcal / kcal >= 0.5) {
    suggestion = 'Quando der, troque um item pronto por algo caseiro ou por uma fruta. Um de cada vez já conta.';
  } else if (main && fiberKnown && fiber < 4) {
    suggestion = 'Para render mais saciedade, inclua uma fibra: fruta com casca, aveia, feijão ou pão integral.';
  }
  return { positives: positives.slice(0, 2), suggestion };
}
