// Target weight: validation and the estimated date, from the same weekly pace
// as the dashboard projection.

export const MIN_HEALTHY_BMI = 18.5;
export const MAX_MOTIVATION_CHARS = 160;
/** Beyond this an estimate says nothing useful. */
const MAX_WEEKS = 156;
/** Within this distance (kg) the goal counts as reached. */
const REACHED_KG = 0.3;
/** Fastest pace considered sustainable: 1% of the body weight per week. */
const MAX_WEEKLY_SHARE = 0.01;
const MIN_WEEKLY_KG = 0.05;

export function minHealthyWeight(heightCm: number): number {
  return Math.ceil(MIN_HEALTHY_BMI * (heightCm / 100) ** 2 * 10) / 10;
}

/** Error message, or null when the target is fine (or empty). */
export function targetWeightError(target: number | null, heightCm: number): string | null {
  if (target == null) return null;
  if (!Number.isFinite(target) || target <= 0 || target >= 500) return 'Meta de peso inválida.';
  if (heightCm > 0 && target < minHealthyWeight(heightCm)) {
    return `Para a sua altura, a meta precisa ser de pelo menos ${minHealthyWeight(heightCm).toLocaleString('pt-BR')} kg (IMC ${MIN_HEALTHY_BMI.toLocaleString('pt-BR')}).`;
  }
  return null;
}

/** Empty → null; anything else → number (NaN when it isn't one). */
export function parseTargetWeight(value: unknown): number | null {
  if (value == null || value === '') return null;
  return Math.round(Number(String(value).replace(',', '.')) * 10) / 10;
}

export function parseMotivation(value: unknown): string | null {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, MAX_MOTIVATION_CHARS) : '';
  return text || null;
}

export type GoalEstimate =
  | { status: 'reached' }
  | { status: 'eta'; remainingKg: number; weeks: number; date: string; capped: boolean }
  /** Stable or moving away from the goal: no honest date to give. */
  | { status: 'off-pace'; remainingKg: number };

/**
 * When the target would be reached at the current pace. Weight loss slows
 * down over time, so this is the optimistic end and is shown as "por volta de".
 */
export function estimateGoal(input: {
  current: number;
  target: number;
  /** Expected weekly change in kg (negative = loss); null when unknown. */
  weeklyChangeKg: number | null;
  today: string;
}): GoalEstimate {
  const diff = input.target - input.current;
  const remainingKg = Math.round(Math.abs(diff) * 10) / 10;
  if (Math.abs(diff) <= REACHED_KG) return { status: 'reached' };
  const rate = input.weeklyChangeKg;
  if (rate == null || Math.abs(rate) < MIN_WEEKLY_KG || Math.sign(rate) !== Math.sign(diff)) {
    return { status: 'off-pace', remainingKg };
  }
  const maxRate = input.current * MAX_WEEKLY_SHARE;
  const capped = Math.abs(rate) > maxRate;
  const weeks = Math.ceil(Math.abs(diff) / Math.min(Math.abs(rate), maxRate));
  if (weeks > MAX_WEEKS) return { status: 'off-pace', remainingKg };
  const date = new Date(input.today + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + weeks * 7);
  return { status: 'eta', remainingKg, weeks, date: date.toISOString().slice(0, 10), capped };
}

/** Weekly change the calorie plan aims for (7700 kcal per kg), or null. */
export function plannedWeeklyChange(targetCalories?: number | null, tdee?: number | null): number | null {
  return targetCalories && tdee ? ((targetCalories - tdee) * 7) / 7700 : null;
}
