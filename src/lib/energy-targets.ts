import { sql, updateWhere } from '@/lib/db';
import {
  calculateAge,
  calculateTDEE,
  calculateTMB,
  calculateTargetCalories,
  calculateWaterTarget,
  isFormulaTarget,
  normalizeActivityLevel,
} from '@/lib/calculations';

type TargetsRow = {
  birth_date?: string | Date | null;
  sex?: string | null;
  height_cm?: number | string | null;
  current_weight?: number | string | null;
  activity_level?: string | null;
  tdee?: number | string | null;
  target_calories?: number | string | null;
  target_water_ml?: number | string | null;
  custom_tmb?: number | string | null;
};

const numOrNull = (v: unknown) => (v == null || v === '' ? null : Number(v));

// Weight-based targets for a user row, using the formulas in calculations.ts:
// TDEE from the manual TMB when the user set one (otherwise from the formula),
// the calorie target follows the TDEE only while it is the automatic one (a
// manual target is kept), and the water target always follows the weight.
// Returns only the fields that differ from the row (null when nothing can be
// computed, e.g. missing height or birth date).
export function computeTargetsPatch(user: TargetsRow, weightOverride?: number): Record<string, unknown> | null {
  const weight = weightOverride ?? Number(user.current_weight);
  const height = Number(user.height_cm);
  const birth = user.birth_date instanceof Date ? user.birth_date.toISOString() : user.birth_date;
  const age = birth ? calculateAge(String(birth)) : NaN;
  if (!(weight > 0) || !(height > 0) || !(age > 0)) return null;

  const level = normalizeActivityLevel(user.activity_level);
  const sex = user.sex === 'female' ? 'female' : 'male';
  const customTmb = numOrNull(user.custom_tmb);
  const tmb = customTmb ?? calculateTMB(weight, height, age, sex);
  const tdee = calculateTDEE(tmb, level);

  const oldTdee = numOrNull(user.tdee);
  const oldTarget = numOrNull(user.target_calories);
  const target = isFormulaTarget(oldTarget, oldTdee, sex) ? calculateTargetCalories(tdee, sex) : oldTarget;
  const water = calculateWaterTarget(weight, height);

  const patch: Record<string, unknown> = {};
  if (user.activity_level !== level) patch.activity_level = level;
  if (oldTdee !== tdee) patch.tdee = tdee;
  if (oldTarget !== target) patch.target_calories = target;
  if (numOrNull(user.target_water_ml) !== water) patch.target_water_ml = water;
  return patch;
}

// Saves a new current weight and keeps the weight-based targets in step with it.
export async function saveWeightAndRecalculateTargets(userId: string, weight: number): Promise<void> {
  const [user] = await sql`
    SELECT birth_date, sex, height_cm, activity_level, tdee, target_calories, target_water_ml, custom_tmb
    FROM users WHERE id = ${userId}
  `;
  const patch = {
    ...(user ? computeTargetsPatch(user as TargetsRow, weight) : null),
    current_weight: weight,
    updated_at: new Date().toISOString(),
  };
  await updateWhere('users', patch, { id: userId });
}

// Brings a user's saved targets up to date when the formulas change (or the
// user has a birthday). Called on page loads; writes only when something changed.
export async function syncTargets(user: TargetsRow & { id: string }): Promise<void> {
  const patch = computeTargetsPatch(user);
  if (!patch || Object.keys(patch).length === 0) return;
  try {
    await updateWhere('users', { ...patch, updated_at: new Date().toISOString() }, { id: user.id });
  } catch (err) {
    console.error('[energy-targets] sync failed:', err instanceof Error ? err.message : err);
  }
}
