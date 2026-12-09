export type Sex = 'male' | 'female';

export function calculateTMB(
  weight: number,
  height: number,
  age: number,
  sex: Sex
): number {
  const base = 10 * weight + 6.25 * height - 5 * age;
  return Math.round(sex === 'male' ? base + 5 : base - 161);
}

export type ActivityLevel = 'sedentary' | 'moderate' | 'active';

// The activity level describes the day WITHOUT exercise (job and routine).
// Workouts and steps are logged separately and added to the day, so the
// multiplier must not count them again.
export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,   // seated work, little walking
  moderate: 1.375,  // standing or walking a good part of the day
  active: 1.55,     // physical labor
};

// The users table still accepts the legacy 'light' and 'very_active' values.
// The app only offers the three levels above, so map anything else onto them
// (light → sedentary, the conservative side) instead of producing NaN.
export function normalizeActivityLevel(level: unknown): ActivityLevel {
  if (level === 'moderate' || level === 'active' || level === 'sedentary') return level;
  if (level === 'very_active') return 'active';
  return 'sedentary';
}

export function calculateTDEE(tmb: number, activityLevel: ActivityLevel | string | null | undefined): number {
  return Math.round(tmb * ACTIVITY_MULTIPLIERS[normalizeActivityLevel(activityLevel)]);
}

// ── Calorie target ──────────────────────────────────────────────────────────
// Deficit of 20% of the TDEE, at most 750 kcal, never below the safe minimum
// for the sex (1.200 kcal women / 1.500 kcal men).
export const DEFICIT_PCT = 0.2;
export const MAX_DEFICIT_KCAL = 750;
export const MIN_CALORIES: Record<Sex, number> = { female: 1200, male: 1500 };

export function minCalories(sex: Sex | string | null | undefined): number {
  return sex === 'female' ? MIN_CALORIES.female : MIN_CALORIES.male;
}

export function calculateTargetCalories(tdee: number, sex: Sex | string | null | undefined): number {
  const deficit = Math.min(Math.round(tdee * DEFICIT_PCT), MAX_DEFICIT_KCAL);
  return Math.max(tdee - deficit, minCalories(sex));
}

// Target the app produced before the 20% rule (TDEE − 500, minimum 1.200).
function legacyTargetCalories(tdee: number): number {
  return Math.max(tdee - 500, 1200);
}

// True when the saved target is the automatic one for that TDEE (current or
// legacy formula), so it may follow the TDEE; otherwise it is a manual target.
export function isFormulaTarget(
  target: number | null | undefined,
  tdee: number | null | undefined,
  sex: Sex | string | null | undefined
): boolean {
  if (target == null) return true;
  if (tdee == null) return false;
  return target === calculateTargetCalories(tdee, sex) || target === legacyTargetCalories(tdee);
}

export function calculateAge(birthDate: string): number {
  const birth = new Date(birthDate);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

// ── Reference weight ────────────────────────────────────────────────────────
// Protein and water scale with lean mass, not with fat mass. Above BMI 25 the
// weight at BMI 25 for the height is used, so a person with obesity doesn't
// get inflated targets (130 kg → 234 g of protein / 4,5 L of water).
export const REFERENCE_BMI = 25;

export function referenceWeight(weight: number, heightCm: number | null | undefined): number {
  const h = Number(heightCm);
  if (!(h > 0)) return weight;
  const bmi25 = REFERENCE_BMI * (h / 100) ** 2;
  return Math.round(Math.min(weight, bmi25) * 10) / 10;
}

// ── Water ───────────────────────────────────────────────────────────────────
// 35 ml per kg of reference weight, between 1,5 L and 4 L. Each workout adds
// ~500 ml per hour on its day (see waterTargetForDay).
export const WATER_ML_PER_KG = 35;
export const MIN_WATER_ML = 1500;
export const MAX_WATER_TARGET_ML = 4000;
export const EXERCISE_WATER_ML_PER_HOUR = 500;

export function calculateWaterTarget(weight: number, heightCm?: number | null): number {
  const ml = referenceWeight(weight, heightCm) * WATER_ML_PER_KG;
  return Math.round(Math.min(Math.max(ml, MIN_WATER_ML), MAX_WATER_TARGET_ML) / 50) * 50;
}

// Workout entries are named "<emoji> <label> · <N>min" (diary and Treinos IA).
export function workoutMinutesFromName(name: string | null | undefined): number {
  const m = String(name ?? '').match(/(\d+)\s*min\b/i);
  const minutes = m ? parseInt(m[1], 10) : 0;
  return Number.isFinite(minutes) && minutes > 0 ? Math.min(minutes, 600) : 0;
}

export function exerciseWaterMl(workoutMinutes: number): number {
  if (!(workoutMinutes > 0)) return 0;
  return Math.round((workoutMinutes / 60) * EXERCISE_WATER_ML_PER_HOUR / 50) * 50;
}

/** Day's water target: base target plus the extra for that day's workouts. */
export function waterTargetForDay(
  baseMl: number,
  workouts: Array<{ food_name?: string | null; calories: number }>
): number {
  const minutes = workouts
    .filter((w) => w.calories < 0)
    .reduce((s, w) => s + workoutMinutesFromName(w.food_name), 0);
  return baseMl + exerciseWaterMl(minutes);
}

// ── Protein ─────────────────────────────────────────────────────────────────
// Suggested daily protein: 1.8 g per kg of reference weight, the middle of the
// 1.6–2.2 g/kg range used by the coach for both fat loss and muscle gain.
export const PROTEIN_G_PER_KG = 1.8;

export function calculateProteinTarget(weight: number, heightCm?: number | null): number {
  return Math.round(referenceWeight(weight, heightCm) * PROTEIN_G_PER_KG);
}

/**
 * Protein goal to use when the user hasn't set one: 1.8 g/kg of reference
 * weight, or 30% of the calorie target when the weight is unknown.
 */
export function defaultProteinTarget(opts: {
  weight?: number | string | null;
  heightCm?: number | string | null;
  targetCalories?: number | string | null;
}): number | null {
  const w = Number(opts.weight);
  if (w > 0) return calculateProteinTarget(w, Number(opts.heightCm) || null);
  const kcal = Number(opts.targetCalories);
  return kcal > 0 ? Math.round((kcal * 0.3) / 4) : null;
}

// ── Exercise in the day's balance ───────────────────────────────────────────
// Only part of the logged exercise burn goes back into the day's budget:
// exercise estimates run high and part of the burn is offset by eating more
// and moving less the rest of the day. How much depends on where the number
// came from, and the user can change both percentages in the Profile:
//  • measured  — smartwatch kcal or average heart rate (default 100%);
//  • estimated — everything else: AI/MET tables, steps, Treinos IA (default 50%).
export type ExerciseSource = 'measured' | 'estimated';

export interface ExerciseCreditSettings {
  estimatedPct: number;
  measuredPct: number;
}

export const DEFAULT_EXERCISE_CREDIT: ExerciseCreditSettings = { estimatedPct: 50, measuredPct: 100 };
export const EXERCISE_CREDIT_OPTIONS = [0, 25, 50, 75, 100] as const;

/** Burn split by source. A plain number counts as estimated. */
export interface ExerciseBurn {
  estimated: number;
  measured: number;
}

export function normalizeCreditPct(value: unknown, fallback: number): number {
  if (value == null || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(Math.max(Math.round(n), 0), 100) : fallback;
}

/** The user's credit settings from the users row (NULL columns = defaults). */
export function exerciseCreditSettings(row?: {
  exercise_credit_estimated?: unknown;
  exercise_credit_measured?: unknown;
} | null): ExerciseCreditSettings {
  return {
    estimatedPct: normalizeCreditPct(row?.exercise_credit_estimated, DEFAULT_EXERCISE_CREDIT.estimatedPct),
    measuredPct: normalizeCreditPct(row?.exercise_credit_measured, DEFAULT_EXERCISE_CREDIT.measuredPct),
  };
}

export function normalizeExerciseSource(value: unknown): ExerciseSource | null {
  return value === 'measured' || value === 'estimated' ? value : null;
}

function toBurn(burn: number | ExerciseBurn): ExerciseBurn {
  return typeof burn === 'number'
    ? { estimated: Math.max(burn, 0), measured: 0 }
    : { estimated: Math.max(burn.estimated, 0), measured: Math.max(burn.measured, 0) };
}

/** Splits the day's workout entries (negative calories) by source. */
export function exerciseBurnFromLogs(
  logs: ReadonlyArray<{ calories: number; exercise_source?: string | null }>,
): ExerciseBurn {
  const burn: ExerciseBurn = { estimated: 0, measured: 0 };
  for (const l of logs) {
    if (l.calories >= 0) continue;
    if (l.exercise_source === 'measured') burn.measured += -l.calories;
    else burn.estimated += -l.calories;
  }
  return burn;
}

export function exerciseCredit(
  burn: number | ExerciseBurn,
  settings: ExerciseCreditSettings = DEFAULT_EXERCISE_CREDIT,
): number {
  const b = toBurn(burn);
  return Math.round((b.estimated * settings.estimatedPct + b.measured * settings.measuredPct) / 100);
}

/** The day's calorie balance, the same on every screen. */
export function calorieBalance(
  consumed: number,
  burn: number | ExerciseBurn,
  target: number | null,
  settings: ExerciseCreditSettings = DEFAULT_EXERCISE_CREDIT,
) {
  const b = toBurn(burn);
  const burned = b.estimated + b.measured;
  const credited = exerciseCredit(b, settings);
  const net = consumed - credited;
  return {
    consumed,
    burned,
    credited,                       // exercise kcal added back to the budget
    creditPct: burned > 0 ? Math.round((credited / burned) * 100) : 0,
    net,                            // consumed − credited
    budget: target != null ? target + credited : null,
    remaining: target != null ? target - net : null,
  };
}

// ── Steps ───────────────────────────────────────────────────────────────────
// The activity multiplier already covers an ordinary day's walking, so only the
// steps above this baseline add to the day.
export const STEPS_BASELINE = 4000;

// Net energy cost of a day's steps above the baseline (above resting, which the
// TMB already covers). Stride length is estimated from height (≈ 41.5% men /
// 41.3% women) and the ACSM walking equation gives a net cost of ~0.5 kcal per
// kg per km.
export function calculateStepsCalories(
  steps: number,
  weight: number,
  height: number | null,
  sex: Sex | null
): { calories: number; distanceKm: number; strideCm: number; countedSteps: number; baselineSteps: number } {
  const strideCm = height ? height * (sex === 'female' ? 0.413 : 0.415) : 70;
  const distanceKm = (steps * strideCm) / 100_000;
  const countedSteps = Math.max(steps - STEPS_BASELINE, 0);
  const countedKm = (countedSteps * strideCm) / 100_000;
  return {
    calories: Math.round(0.5 * weight * countedKm),
    distanceKm: Math.round(distanceKm * 100) / 100,
    strideCm: Math.round(strideCm),
    countedSteps,
    baselineSteps: STEPS_BASELINE,
  };
}

// ── Workouts ────────────────────────────────────────────────────────────────
/**
 * Net exercise burn: MET tables give the gross cost (MET × kg × h), which
 * includes the 1 MET of resting metabolism the TMB already counts.
 */
export function netExerciseKcal(grossKcal: number, weightKg: number, minutes: number): number {
  const resting = weightKg * (minutes / 60);
  return Math.max(Math.round(grossKcal - resting), 0);
}
