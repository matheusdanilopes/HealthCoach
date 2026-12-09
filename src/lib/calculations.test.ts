import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateStepsCalories,
  calculateTDEE,
  calculateTMB,
  calculateTargetCalories,
  calculateProteinTarget,
  calculateWaterTarget,
  calorieBalance,
  defaultProteinTarget,
  exerciseBurnFromLogs,
  exerciseCredit,
  exerciseCreditSettings,
  exerciseWaterMl,
  isFormulaTarget,
  netExerciseKcal,
  referenceWeight,
  waterTargetForDay,
  workoutMinutesFromName,
} from '@/lib/calculations';

test('activity multipliers describe the day without exercise', () => {
  const tmb = calculateTMB(90, 178, 35, 'male');
  assert.equal(tmb, 1843);
  assert.equal(calculateTDEE(tmb, 'sedentary'), 2212);
  assert.equal(calculateTDEE(tmb, 'moderate'), 2534);
  assert.equal(calculateTDEE(tmb, 'active'), 2857);
  assert.equal(calculateTDEE(tmb, 'light'), 2212); // legacy value → sedentary
});

test('calorie target: 20% deficit, at most 750 kcal, minimum by sex', () => {
  assert.equal(calculateTargetCalories(2500, 'male'), 2000);    // 20%
  assert.equal(calculateTargetCalories(4000, 'male'), 3250);    // capped at 750
  assert.equal(calculateTargetCalories(1700, 'male'), 1500);    // male floor
  assert.equal(calculateTargetCalories(1700, 'female'), 1360);
  assert.equal(calculateTargetCalories(1400, 'female'), 1200);  // female floor
});

test('isFormulaTarget accepts the current and the legacy automatic target', () => {
  assert.equal(isFormulaTarget(2000, 2500, 'male'), true);   // current
  assert.equal(isFormulaTarget(2000, 2500, 'female'), true);
  assert.equal(isFormulaTarget(2357, 2857, 'male'), true);   // legacy TDEE − 500
  assert.equal(isFormulaTarget(1800, 2500, 'male'), false);  // manual
  assert.equal(isFormulaTarget(null, 2500, 'male'), true);
  assert.equal(isFormulaTarget(1800, null, 'male'), false);
});

test('reference weight caps at BMI 25 for the height', () => {
  assert.equal(referenceWeight(70, 178), 70);
  assert.equal(referenceWeight(130, 178), 79.2);
  assert.equal(referenceWeight(130, null), 130);
});

test('protein uses the reference weight', () => {
  assert.equal(calculateProteinTarget(70, 178), 126);
  assert.equal(calculateProteinTarget(130, 178), 143); // was 234 g
  assert.equal(defaultProteinTarget({ weight: 130, heightCm: 178 }), 143);
  assert.equal(defaultProteinTarget({ targetCalories: 2000 }), 150); // 30% fallback
  assert.equal(defaultProteinTarget({}), null);
});

test('water: 35 ml/kg of reference weight, between 1.5 L and 4 L', () => {
  assert.equal(calculateWaterTarget(70, 178), 2450);
  assert.equal(calculateWaterTarget(130, 178), 2750);  // was 4.550 ml
  assert.equal(calculateWaterTarget(40, 150), 1500);   // floor
  assert.equal(calculateWaterTarget(130, null), 4000); // cap
});

test('workout water extra: ~500 ml per hour, read from the entry name', () => {
  assert.equal(workoutMinutesFromName('🏋️ Musculação · 60min'), 60);
  assert.equal(workoutMinutesFromName('👣 Passos · 8.000'), 0);
  assert.equal(exerciseWaterMl(60), 500);
  assert.equal(exerciseWaterMl(45), 400);
  assert.equal(
    waterTargetForDay(2450, [
      { food_name: '🏃 Corrida · 30min', calories: -250 },
      { food_name: '🏋️ Musculação · 60min', calories: -300 },
      { food_name: 'Arroz · 10min', calories: 200 }, // food, ignored
    ]),
    2450 + 750,
  );
});

test('day balance credits half of the exercise burn', () => {
  const b = calorieBalance(2000, 600, 2300);
  assert.equal(b.credited, 300);
  assert.equal(b.net, 1700);
  assert.equal(b.budget, 2600);
  assert.equal(b.remaining, 600);
  assert.equal(calorieBalance(1000, 0, null).remaining, null);
});

test('measured burn (watch / heart rate) is credited in full by default', () => {
  const b = calorieBalance(2354, { estimated: 0, measured: 545 }, 1963);
  assert.equal(b.burned, 545);
  assert.equal(b.credited, 545);
  assert.equal(b.creditPct, 100);
  assert.equal(b.remaining, 154);
  // mixed day: 400 estimated (50%) + 200 measured (100%)
  const mixed = calorieBalance(2000, { estimated: 400, measured: 200 }, 2000);
  assert.equal(mixed.credited, 400);
  assert.equal(mixed.creditPct, 67);
});

test('credit percentages follow the profile settings', () => {
  const settings = exerciseCreditSettings({ exercise_credit_estimated: 25, exercise_credit_measured: 75 });
  assert.deepEqual(settings, { estimatedPct: 25, measuredPct: 75 });
  assert.equal(exerciseCredit({ estimated: 400, measured: 400 }, settings), 400);
  assert.equal(exerciseCredit(400, { estimatedPct: 0, measuredPct: 100 }), 0);
  // NULL / invalid columns fall back to the defaults; values are clamped
  assert.deepEqual(exerciseCreditSettings(null), { estimatedPct: 50, measuredPct: 100 });
  assert.deepEqual(
    exerciseCreditSettings({ exercise_credit_estimated: '150', exercise_credit_measured: 'x' }),
    { estimatedPct: 100, measuredPct: 100 },
  );
});

test('workout entries are split by the source of the burn', () => {
  const burn = exerciseBurnFromLogs([
    { calories: -300, exercise_source: 'measured' },
    { calories: -200, exercise_source: 'estimated' },
    { calories: -100, exercise_source: null },          // older entries count as estimated
    { calories: -50 },
    { calories: 500, exercise_source: 'measured' },     // food, ignored
  ]);
  assert.deepEqual(burn, { estimated: 350, measured: 300 });
});

test('steps count only above the 4.000 daily baseline', () => {
  const r = calculateStepsCalories(8000, 90, 178, 'male');
  assert.equal(r.countedSteps, 4000);
  assert.equal(r.distanceKm, 5.91);     // distance still shows all steps
  assert.equal(r.calories, 133);        // 0,5 × 90 kg × 2,95 km
  assert.equal(calculateStepsCalories(3500, 90, 178, 'male').calories, 0);
});

test('net exercise burn drops the resting 1 MET', () => {
  // musculação MET 5, 90 kg, 60 min: 450 gross → 360 net
  assert.equal(netExerciseKcal(450, 90, 60), 360);
  assert.equal(netExerciseKcal(50, 90, 60), 0);
});
