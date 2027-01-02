import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { sql, updateWhere } from '@/lib/db';
import {
  calculateAge,
  calculateTMB,
  calculateTDEE,
  calculateTargetCalories,
  calculateWaterTarget,
  isFormulaTarget,
  minCalories,
  normalizeActivityLevel,
  normalizeCreditPct,
  DEFAULT_EXERCISE_CREDIT,
} from '@/lib/calculations';
import { parseMotivation, parseTargetWeight, targetWeightError } from '@/lib/goal-weight';
import { normalizeProjectionDays } from '@/lib/weight-projection';

export async function PUT(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const {
    fullName,
    birthDate,
    weight,
    height,
    sex,
    activityLevel,
    customTmb,
    tmbManual,
    customTargetCalories,
    targetProtein,
    projectionDays,
    exerciseCreditEstimated,
    exerciseCreditMeasured,
    targetWeight,
    motivation,
  } = await req.json();

  const w = parseFloat(weight);
  const h = parseFloat(height);
  const age = calculateAge(birthDate);
  const effectiveSex: 'male' | 'female' = sex === 'female' ? 'female' : 'male';

  const level = normalizeActivityLevel(activityLevel);
  const formulaTmb = calculateTMB(w, h, age, effectiveSex);
  const tmbValue =
    customTmb != null && Number.isFinite(Number(customTmb)) ? Math.round(Number(customTmb)) : null;
  // The screen says whether the TMB is manual. Older clients don't, so fall
  // back to comparing with the formula (same > 3 kcal threshold the screen uses).
  const manualTmb =
    tmbValue == null
      ? null
      : typeof tmbManual === 'boolean'
        ? (tmbManual ? tmbValue : null)
        : (Math.abs(tmbValue - formulaTmb) > 3 ? tmbValue : null);
  const effectiveTmb = manualTmb ?? formulaTmb;
  const tdee = calculateTDEE(effectiveTmb, level);
  const formulaTarget = calculateTargetCalories(tdee, effectiveSex);

  // The screen always sends the target it shows. When that is still the
  // automatic target saved before and wasn't edited, follow the new TDEE
  // instead of freezing the old value as a manual target.
  const [prev] = await sql`SELECT * FROM users WHERE id = ${session.user.id}`;
  const prevTdee = prev?.tdee != null ? Number(prev.tdee) : null;
  const prevTarget = prev?.target_calories != null ? Number(prev.target_calories) : null;
  const prevTargetWasFormula =
    prevTdee != null && prevTarget != null && isFormulaTarget(prevTarget, prevTdee, prev?.sex);
  // A manual target never goes below the safe minimum for the sex.
  const customTarget =
    customTargetCalories != null && Number.isFinite(Number(customTargetCalories))
      ? Math.max(Math.round(Number(customTargetCalories)), minCalories(effectiveSex))
      : null;
  const targetCal =
    customTarget == null || (prevTargetWasFormula && customTarget === prevTarget)
      ? formulaTarget
      : customTarget;
  const targetWater = calculateWaterTarget(w, h);
  // Optional: empty clears the goal; omitted (older clients) keeps it.
  const proteinNum = Number(targetProtein);
  const proteinUpdate =
    targetProtein === undefined
      ? {}
      : { target_protein_g: targetProtein === null || targetProtein === '' || !Number.isFinite(proteinNum) || proteinNum <= 0
          ? null
          : Math.min(Math.max(Math.round(proteinNum), 20), 400) };
  // Omitted (older clients) keeps it. Skipped while db/migrations/003 hasn't
  // added the column, so saving the profile never breaks because of it.
  const projectionUpdate =
    projectionDays === undefined || !prev || !('projection_days' in prev)
      ? {}
      : { projection_days: normalizeProjectionDays(projectionDays) };
  // Same rules: omitted keeps it; skipped while db/migrations/004 hasn't run.
  const creditUpdate: Record<string, number> = {};
  if (prev && exerciseCreditEstimated !== undefined && 'exercise_credit_estimated' in prev) {
    creditUpdate.exercise_credit_estimated =
      normalizeCreditPct(exerciseCreditEstimated, DEFAULT_EXERCISE_CREDIT.estimatedPct);
  }
  if (prev && exerciseCreditMeasured !== undefined && 'exercise_credit_measured' in prev) {
    creditUpdate.exercise_credit_measured =
      normalizeCreditPct(exerciseCreditMeasured, DEFAULT_EXERCISE_CREDIT.measuredPct);
  }

  // Same rules: omitted keeps it; skipped while db/migrations/006 hasn't run.
  const goalUpdate: Record<string, unknown> = {};
  if (prev && 'target_weight' in prev) {
    if (targetWeight !== undefined) {
      const goal = parseTargetWeight(targetWeight);
      const goalError = targetWeightError(goal, h);
      if (goalError) return NextResponse.json({ error: goalError }, { status: 400 });
      goalUpdate.target_weight = goal;
    }
    if (motivation !== undefined) goalUpdate.motivation = parseMotivation(motivation);
  }

  await updateWhere('users', {
      full_name: fullName,
      birth_date: birthDate,
      current_weight: w,
      height_cm: h,
      sex: effectiveSex,
      activity_level: level,
      custom_tmb: manualTmb,
      tdee,
      target_calories: targetCal,
      target_water_ml: targetWater,
      ...proteinUpdate,
      ...projectionUpdate,
      ...creditUpdate,
      ...goalUpdate,
      updated_at: new Date().toISOString(),
  }, { id: session.user.id });

  return NextResponse.json({ ok: true, tdee, targetCal, targetWater });
}
