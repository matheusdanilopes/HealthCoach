import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDay,
  dayMissions,
  dayRecordFromLogs,
  dayXp,
  emptyDay,
  emptyState,
  foldDays,
  isPerfectDay,
  levelFromXp,
  levelTitle,
  MAX_LEVEL,
  summarize,
  xpForLevel,
  XP,
  type DayRecord,
  type RewardTargets,
} from '@/lib/rewards';
import { dailyGuide, expectedWaterByNow } from '@/lib/daily-guide';

const T: RewardTargets = { calories: 2000, protein: 120, waterMl: 2500, credit: { estimatedPct: 50, measuredPct: 100 } };

function day(date: string, patch: Partial<DayRecord> = {}): DayRecord {
  return { ...emptyDay(date), ...patch };
}

const perfect = (date: string) => day(date, {
  consumedKcal: 1900, protein: 120, waterMl: 2600, foodEntries: 5,
  mealTypes: ['breakfast', 'lunch', 'dinner'],
});

const logged = (date: string) => day(date, { consumedKcal: 400, foodEntries: 1, mealTypes: ['breakfast'] });

test('day record from the dashboard logs', () => {
  const r = dayRecordFromLogs('2026-12-10', [
    { food_name: 'Arroz', meal_type: 'lunch', calories: 300, protein: 6, hydration_ml: 0 },
    { food_name: 'Suco', meal_type: 'lunch', calories: 120, protein: 0, hydration_ml: 300 },
    { food_name: 'Água com gás', meal_type: 'other', calories: 0, protein: 0, hydration_ml: 500 },
    { food_name: '🏃 Corrida · 30min', meal_type: 'other', calories: -300, exercise_source: 'measured' },
  ], [{ amount_ml: 250 }], 80.5);
  assert.equal(r.consumedKcal, 420);
  assert.equal(r.foodEntries, 2);          // the 0 kcal drink is not a meal
  assert.deepEqual(r.mealTypes, ['lunch']);
  assert.equal(r.waterMl, 1050);           // 250 logged + 300 + 500 from drinks
  assert.equal(r.burnedMeasuredKcal, 300);
  assert.equal(r.workoutMinutes, 30);
  assert.equal(r.weighed, true);
});

test('missions: perfect day needs every core mission, workout is a bonus', () => {
  const m = dayMissions(perfect('2026-12-10'), T);
  assert.deepEqual(m.map((x) => x.key), ['meals', 'water', 'protein', 'calories', 'workout']);
  assert.ok(isPerfectDay(m));
  assert.equal(m.find((x) => x.key === 'workout')?.done, false);

  const over = dayMissions(perfect('2026-12-10'), T).find((x) => x.key === 'calories');
  assert.equal(over?.done, true);
  const tooMuch = dayMissions(day('2026-12-10', { consumedKcal: 2500 }), T).find((x) => x.key === 'calories');
  assert.equal(tooMuch?.done, false);
  assert.equal(tooMuch?.over, true);
});

test('missions: no protein target means no protein mission', () => {
  const m = dayMissions(perfect('2026-12-10'), { ...T, protein: null });
  assert.ok(!m.some((x) => x.key === 'protein'));
  assert.ok(isPerfectDay(m));
});

test('workout credit counts toward the calorie mission and its water extra', () => {
  // 2300 kcal eaten, 400 kcal measured run → net 1900 (on target).
  const r = day('2026-12-10', { consumedKcal: 2300, burnedKcal: 400, burnedMeasuredKcal: 400, hasWorkout: true, workoutMinutes: 60 });
  const m = dayMissions(r, T);
  assert.equal(m.find((x) => x.key === 'calories')?.done, true);
  assert.match(m.find((x) => x.key === 'water')?.detail ?? '', /3 L/); // 2.5 L + 0.5 L for 1h
});

test('XP of a day', () => {
  assert.equal(dayXp(emptyDay('2026-12-10'), T).total, 0);
  assert.equal(dayXp(logged('2026-12-10'), T).total, XP.active);
  const full = { ...perfect('2026-12-10'), hasWorkout: true, weighed: true, weight: 80 };
  assert.equal(
    dayXp(full, T).total,
    XP.active + XP.meals + XP.water + XP.protein + XP.calories + XP.workout + XP.perfect + XP.weighIn,
  );
});

test('levels', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(xpForLevel), [0, 100, 400, 900, 1600]);
  assert.equal(levelFromXp(0).level, 1);
  assert.equal(levelFromXp(99).level, 1);
  assert.equal(levelFromXp(100).level, 2);
  const l = levelFromXp(550);
  assert.equal(l.level, 3);
  assert.equal(l.into, 150);
  assert.equal(l.toNext, 350);
  assert.equal(l.title, 'Iniciante');
  // A year of ~80 XP/day sits in the lower-middle of the scale.
  assert.equal(levelFromXp(365 * 80).level, 18);
  assert.equal(levelFromXp(365 * 80).title, 'Constante');
  assert.equal(levelTitle(5), 'Aprendiz');
  const top = levelFromXp(10_000_000);
  assert.equal(top.level, MAX_LEVEL);
  assert.equal(top.title, 'Lenda');
  assert.equal(top.maxed, true);
});

test('streak grows day by day and resets after an uncovered gap', () => {
  let s = foldDays([logged('2026-12-01'), logged('2026-12-02'), logged('2026-12-03')], T);
  assert.equal(s.streak, 3);
  s = applyDay(s, logged('2026-12-06'), T); // 2 days missed, no shields
  assert.equal(s.streak, 1);
  assert.equal(s.bestStreak, 3);
});

test('shields: earned every 7 days and spent on a missed day', () => {
  const week = Array.from({ length: 7 }, (_, i) => logged(`2026-12-0${i + 1}`));
  let s = foldDays(week, T);
  assert.equal(s.streak, 7);
  assert.equal(s.shields, 1);
  s = applyDay(s, logged('2026-12-09'), T); // 08 missed, covered
  assert.equal(s.streak, 8);
  assert.equal(s.shields, 0);
});

test('applying the same day twice changes nothing', () => {
  const s = foldDays([logged('2026-12-01')], T);
  assert.equal(applyDay(s, logged('2026-12-01'), T), s);
});

test('badges unlock on the day the goal is reached', () => {
  const days = Array.from({ length: 7 }, (_, i) => perfect(`2026-12-0${i + 1}`));
  const s = foldDays(days, T);
  assert.equal(s.unlocked.first_step, '2026-12-01');
  assert.equal(s.unlocked.perfect_1, '2026-12-01');
  assert.equal(s.unlocked.streak_3, '2026-12-03');
  assert.equal(s.unlocked.streak_7, '2026-12-07');
  assert.equal(s.unlocked.water_7, '2026-12-07');
  assert.equal(s.unlocked.level_10, undefined);
});

test('weight loss badges count from the first weigh-in', () => {
  const s = foldDays([
    day('2026-11-01', { weighed: true, weight: 90 }),
    day('2026-11-15', { weighed: true, weight: 88.4 }),
    day('2026-11-30', { weighed: true, weight: 87.9 }),
  ], T);
  assert.equal(s.counters.weightLost, 2.1);
  assert.equal(s.unlocked.loss_2, '2026-11-30');
  assert.equal(s.counters.weighIns, 3);
});

test('summary: an empty today keeps yesterday\'s streak at risk, not lost', () => {
  const base = foldDays([logged('2026-12-08'), logged('2026-12-09')], T);
  const idle = summarize(base, emptyDay('2026-12-10'), T);
  assert.equal(idle.streak.current, 2);
  assert.equal(idle.streak.atRisk, true);
  assert.equal(idle.todayXp, 0);

  const active = summarize(base, logged('2026-12-10'), T);
  assert.equal(active.streak.current, 3);
  assert.equal(active.streak.atRisk, false);
  assert.equal(active.level.xp, 3 * XP.active);

  const lost = summarize(base, emptyDay('2026-12-13'), T);
  assert.equal(lost.streak.current, 0);
});

test('summary works with no history at all', () => {
  const s = summarize(emptyState(), emptyDay('2026-12-10'), T);
  assert.equal(s.level.level, 1);
  assert.equal(s.streak.current, 0);
  assert.equal(s.unlockedCount, 0);
});

test('guide: nothing logged in the morning asks for breakfast', () => {
  const [tip] = dailyGuide(emptyDay('2026-12-10'), T, 8);
  assert.equal(tip.id, 'start');
  assert.deepEqual(tip.action, { kind: 'meal', meal: 'breakfast', label: 'Registrar' });
});

test('guide: water behind pace offers a quick add', () => {
  assert.equal(expectedWaterByNow(2800, 14), 1400);
  const tips = dailyGuide(logged('2026-12-10'), T, 14);
  const water = tips.find((t) => t.id === 'water-pace');
  assert.equal(water?.action?.kind, 'water');
});

test('guide: missing lunch and protein in the afternoon', () => {
  const tips = dailyGuide(day('2026-12-10', { consumedKcal: 500, protein: 20, foodEntries: 2, mealTypes: ['breakfast'], waterMl: 2000 }), T, 14);
  const lunch = tips.find((t) => t.id === 'meal-lunch');
  assert.ok(lunch);
  assert.match(lunch.text, /kcal/);
  assert.ok(tips.some((t) => t.id === 'protein'));
});

test('guide: the per-meal aim is capped at night', () => {
  const tips = dailyGuide(day('2026-12-10', { consumedKcal: 500, protein: 20, foodEntries: 1, mealTypes: ['breakfast'], waterMl: 2500 }), T, 19);
  const dinner = tips.find((t) => t.id === 'meal-dinner');
  assert.match(dinner?.text ?? '', /~800 kcal e ~50 g/);
});

test('guide: over the target is framed kindly', () => {
  const tips = dailyGuide(day('2026-12-10', { consumedKcal: 2600, foodEntries: 4, mealTypes: ['breakfast', 'lunch', 'dinner'] }), T, 20);
  const over = tips.find((t) => t.id === 'calories-over');
  assert.ok(over);
  assert.match(over.title, /sem culpa/);
});

test('guide: perfect day is praised first', () => {
  const [tip] = dailyGuide(perfect('2026-12-10'), T, 21);
  assert.equal(tip.id, 'perfect');
});
