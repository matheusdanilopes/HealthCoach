import {
  calorieBalance,
  defaultProteinTarget,
  exerciseCreditSettings,
  exerciseWaterMl,
  workoutMinutesFromName,
  DEFAULT_EXERCISE_CREDIT,
  type ExerciseCreditSettings,
} from '@/lib/calculations';

// Rewards: daily missions, XP and levels, a streak with shields and badges.
//
// Everything is derived from the logs the app already keeps (food, water,
// workouts and weigh-ins), so there is no extra table: the server folds the
// history up to yesterday into a RewardsState and the dashboard applies
// today's live logs on top of it with the same functions.
//
// The point is to reward consistency, not perfection: logging anything keeps
// the streak, missions give credit one by one and a missed day can be covered
// by a shield earned on every 7 days in a row.

// ─── Day record ──────────────────────────────────────────────────────────────

export interface DayRecord {
  date: string;               // YYYY-MM-DD
  consumedKcal: number;       // food entries (calories > 0)
  protein: number;
  burnedKcal: number;         // workouts (stored as negative calories)
  burnedMeasuredKcal: number; // part of burnedKcal measured by watch / heart rate
  waterMl: number;            // water logs + beverages in meals
  mealTypes: string[];        // distinct meal_type with food
  foodEntries: number;
  workoutMinutes: number;
  hasWorkout: boolean;
  weighed: boolean;
  weight: number | null;
}

export function emptyDay(date: string): DayRecord {
  return {
    date, consumedKcal: 0, protein: 0, burnedKcal: 0, burnedMeasuredKcal: 0, waterMl: 0,
    mealTypes: [], foodEntries: 0, workoutMinutes: 0, hasWorkout: false, weighed: false, weight: null,
  };
}

type FoodLike = {
  food_name?: string | null;
  meal_type?: string | null;
  calories: number;
  protein?: number | null;
  hydration_ml?: number | null;
  exercise_source?: string | null;
};

/** A day's record from the dashboard's own state (food logs, water logs). */
export function dayRecordFromLogs(
  date: string,
  foodLogs: ReadonlyArray<FoodLike>,
  waterLogs: ReadonlyArray<{ amount_ml: number }>,
  weight: number | null = null,
): DayRecord {
  const r = emptyDay(date);
  const meals = new Set<string>();
  r.waterMl = waterLogs.reduce((s, w) => s + (Number(w.amount_ml) || 0), 0);
  for (const f of foodLogs) {
    const kcal = Number(f.calories) || 0;
    if (kcal < 0) {
      r.burnedKcal += -kcal;
      if (f.exercise_source === 'measured') r.burnedMeasuredKcal += -kcal;
      r.workoutMinutes += workoutMinutesFromName(f.food_name);
      r.hasWorkout = true;
      continue;
    }
    r.waterMl += Number(f.hydration_ml) || 0;
    if (kcal === 0) continue;
    r.consumedKcal += kcal;
    r.protein += Number(f.protein) || 0;
    r.foodEntries += 1;
    if (f.meal_type) meals.add(f.meal_type);
  }
  r.mealTypes = [...meals];
  r.weighed = weight != null && weight > 0;
  r.weight = r.weighed ? weight : null;
  return r;
}

/** Any log at all counts: this is what keeps the streak alive. */
export function isActiveDay(r: DayRecord): boolean {
  return r.foodEntries > 0 || r.waterMl > 0 || r.hasWorkout || r.weighed;
}

// ─── Targets ─────────────────────────────────────────────────────────────────

export interface RewardTargets {
  calories: number;
  protein: number | null;
  waterMl: number;       // base target, without the workout extra
  credit: ExerciseCreditSettings;
}

export function rewardTargets(profile: {
  target_calories?: number | string | null;
  target_protein_g?: number | string | null;
  target_water_ml?: number | string | null;
  current_weight?: number | string | null;
  height_cm?: number | string | null;
  exercise_credit_estimated?: unknown;
  exercise_credit_measured?: unknown;
} | null | undefined): RewardTargets {
  const calories = Number(profile?.target_calories) || 2000;
  const protein = Number(profile?.target_protein_g) || defaultProteinTarget({
    weight: profile?.current_weight, heightCm: profile?.height_cm, targetCalories: calories,
  });
  return {
    calories,
    protein: protein && protein > 0 ? protein : null,
    waterMl: Number(profile?.target_water_ml) || 2500,
    credit: profile ? exerciseCreditSettings(profile) : DEFAULT_EXERCISE_CREDIT,
  };
}

export function dayWaterGoal(r: Pick<DayRecord, 'workoutMinutes'>, t: RewardTargets): number {
  return t.waterMl + exerciseWaterMl(r.workoutMinutes);
}

export function dayNet(r: DayRecord, t: RewardTargets): number {
  const burn = { estimated: r.burnedKcal - r.burnedMeasuredKcal, measured: r.burnedMeasuredKcal };
  return calorieBalance(r.consumedKcal, burn, t.calories, t.credit).net;
}

// ─── Missions ────────────────────────────────────────────────────────────────

export type MissionKey = 'meals' | 'water' | 'protein' | 'calories' | 'workout';

export interface Mission {
  key: MissionKey;
  title: string;
  detail: string;
  progress: number;   // 0–1
  done: boolean;
  /** Calories only: the day went past the top of the range. */
  over?: boolean;
  xp: number;
  /** Bonus missions add XP but are not needed for a perfect day. */
  bonus: boolean;
}

export const XP = {
  active: 10,
  meals: 20,
  water: 20,
  protein: 20,
  calories: 25,
  workout: 15,
  perfect: 25,
  weighIn: 5,
} as const;

export const MEALS_GOAL = 3;
/** Calories count as "on target" between 80% and 110% of the goal. */
export const CALORIES_LOW = 0.8;
export const CALORIES_HIGH = 1.1;
export const PROTEIN_OK = 0.9;

const int = (n: number) => Math.round(n).toLocaleString('pt-BR');
const liters = (ml: number) => `${(ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L`;
const clamp01 = (n: number) => Math.min(Math.max(n, 0), 1);

export function dayMissions(r: DayRecord, t: RewardTargets): Mission[] {
  const missions: Mission[] = [];

  const meals = r.mealTypes.length;
  missions.push({
    key: 'meals',
    title: `Registrar ${MEALS_GOAL} refeições`,
    detail: meals >= MEALS_GOAL ? `${meals} refeições registradas` : `${meals} de ${MEALS_GOAL}`,
    progress: clamp01(meals / MEALS_GOAL),
    done: meals >= MEALS_GOAL,
    xp: XP.meals,
    bonus: false,
  });

  const waterGoal = dayWaterGoal(r, t);
  missions.push({
    key: 'water',
    title: 'Bater a meta de água',
    detail: r.waterMl >= waterGoal
      ? `${liters(r.waterMl)} — meta batida`
      : `${liters(r.waterMl)} de ${liters(waterGoal)}`,
    progress: clamp01(r.waterMl / waterGoal),
    done: r.waterMl >= waterGoal,
    xp: XP.water,
    bonus: false,
  });

  if (t.protein) {
    const goal = t.protein * PROTEIN_OK;
    missions.push({
      key: 'protein',
      title: 'Atingir a proteína',
      detail: r.protein >= goal
        ? `${int(r.protein)} g — meta batida`
        : `${int(r.protein)} de ${int(t.protein)} g`,
      progress: clamp01(r.protein / goal),
      done: r.protein >= goal,
      xp: XP.protein,
      bonus: false,
    });
  }

  const net = dayNet(r, t);
  const ratio = net / t.calories;
  const done = ratio >= CALORIES_LOW && ratio <= CALORIES_HIGH;
  const over = ratio > CALORIES_HIGH;
  missions.push({
    key: 'calories',
    title: 'Fechar no alvo de calorias',
    detail: done
      ? `${int(net)} de ${int(t.calories)} kcal — no alvo`
      : over
        ? `${int(net - t.calories)} kcal acima — amanhã tem mais`
        : `${int(net)} de ${int(t.calories)} kcal`,
    progress: clamp01(ratio / CALORIES_LOW),
    done,
    over,
    xp: XP.calories,
    bonus: false,
  });

  missions.push({
    key: 'workout',
    title: 'Se movimentar',
    detail: r.hasWorkout
      ? (r.workoutMinutes > 0 ? `${r.workoutMinutes} min de treino` : 'Treino registrado')
      : 'Uma caminhada já vale',
    progress: r.hasWorkout ? 1 : 0,
    done: r.hasWorkout,
    xp: XP.workout,
    bonus: true,
  });

  return missions;
}

export function isPerfectDay(missions: Mission[]): boolean {
  const core = missions.filter((m) => !m.bonus);
  return core.length > 0 && core.every((m) => m.done);
}

export type XpKey = 'active' | MissionKey | 'perfect' | 'weighIn';
export interface XpPart { key: XpKey; label: string; xp: number }

/** XP earned on a day, item by item. */
export function dayXp(r: DayRecord, t: RewardTargets, missions = dayMissions(r, t)): { total: number; parts: XpPart[] } {
  const parts: XpPart[] = [];
  if (!isActiveDay(r)) return { total: 0, parts };
  parts.push({ key: 'active', label: 'Dia registrado', xp: XP.active });
  for (const m of missions) if (m.done) parts.push({ key: m.key, label: m.title, xp: m.xp });
  if (isPerfectDay(missions)) parts.push({ key: 'perfect', label: 'Dia perfeito', xp: XP.perfect });
  if (r.weighed) parts.push({ key: 'weighIn', label: 'Pesagem', xp: XP.weighIn });
  return { total: parts.reduce((s, p) => s + p.xp, 0), parts };
}

// ─── Levels ──────────────────────────────────────────────────────────────────

// 50 levels on a quadratic curve: the first ones come in days, the last ones
// take years. A regular day is worth ~60–100 XP and a perfect one 140, so a
// year of logging lands around level 18 of 50.
export const MAX_LEVEL = 50;
/** Bump when the curve changes, so the dashboard doesn't celebrate (or skip) level-ups computed on the old one. */
export const LEVEL_CURVE_VERSION = 2;

/** Total XP needed to reach a level: 0, 100, 400, 900, 1.600… (100·(n−1)²). */
export function xpForLevel(level: number): number {
  return 100 * (level - 1) ** 2;
}

/** One title per 5 levels; the last level has its own. */
const LEVEL_TITLES = [
  'Iniciante', 'Aprendiz', 'Em ritmo', 'Constante', 'Dedicado',
  'Focado', 'Disciplinado', 'Determinado', 'Inspirador', 'Mestre dos hábitos',
];

export function levelTitle(level: number): string {
  if (level >= MAX_LEVEL) return 'Lenda';
  return LEVEL_TITLES[Math.min(Math.floor(Math.max(level, 1) / 5), LEVEL_TITLES.length - 1)];
}

export interface LevelInfo {
  level: number;
  title: string;
  xp: number;
  /** XP inside the current level and the size of the level. */
  into: number;
  span: number;
  progress: number;
  toNext: number;
  maxed: boolean;
}

export function levelFromXp(xp: number): LevelInfo {
  let level = 1;
  while (level < MAX_LEVEL && xpForLevel(level + 1) <= xp) level++;
  const start = xpForLevel(level);
  if (level >= MAX_LEVEL) {
    return { level, title: levelTitle(level), xp, into: xp - start, span: 0, progress: 1, toNext: 0, maxed: true };
  }
  const span = xpForLevel(level + 1) - start;
  const into = xp - start;
  return { level, title: levelTitle(level), xp, into, span, progress: clamp01(into / span), toNext: span - into, maxed: false };
}

// ─── Badges ──────────────────────────────────────────────────────────────────

export type CounterKey =
  | 'activeDays' | 'bestStreak' | 'mealsDays' | 'waterDays' | 'proteinDays' | 'caloriesDays'
  | 'perfectDays' | 'workoutDays' | 'breakfastDays' | 'weighIns' | 'weightLost' | 'level';

export interface BadgeDef {
  id: string;
  emoji: string;
  title: string;
  description: string;
  counter: CounterKey;
  goal: number;
}

export const BADGES: BadgeDef[] = [
  { id: 'first_step',   emoji: '👣', title: 'Primeiro passo',     description: 'Registre seu primeiro dia',                counter: 'activeDays',    goal: 1 },
  { id: 'streak_3',     emoji: '🔥', title: 'Aquecendo',          description: '3 dias seguidos registrando',               counter: 'bestStreak',    goal: 3 },
  { id: 'streak_7',     emoji: '🔥', title: 'Semana em chamas',   description: '7 dias seguidos registrando',               counter: 'bestStreak',    goal: 7 },
  { id: 'streak_30',    emoji: '☄️', title: 'Imparável',          description: '30 dias seguidos registrando',              counter: 'bestStreak',    goal: 30 },
  { id: 'perfect_1',    emoji: '⭐', title: 'Dia perfeito',       description: 'Cumpra todas as missões em um dia',         counter: 'perfectDays',   goal: 1 },
  { id: 'perfect_10',   emoji: '🌟', title: 'Constelação',        description: '10 dias perfeitos',                         counter: 'perfectDays',   goal: 10 },
  { id: 'water_7',      emoji: '💧', title: 'Hidratado',          description: 'Bata a meta de água em 7 dias',             counter: 'waterDays',     goal: 7 },
  { id: 'water_30',     emoji: '🌊', title: 'Fonte de vida',      description: 'Bata a meta de água em 30 dias',            counter: 'waterDays',     goal: 30 },
  { id: 'protein_10',   emoji: '🥩', title: 'Proteína em dia',    description: 'Atinja a proteína em 10 dias',              counter: 'proteinDays',   goal: 10 },
  { id: 'protein_50',   emoji: '🧱', title: 'Construtor',         description: 'Atinja a proteína em 50 dias',              counter: 'proteinDays',   goal: 50 },
  { id: 'calories_10',  emoji: '🎯', title: 'Na mosca',           description: 'Feche 10 dias no alvo de calorias',         counter: 'caloriesDays',  goal: 10 },
  { id: 'meals_30',     emoji: '📒', title: 'Diário em dia',      description: 'Registre 3 refeições em 30 dias',           counter: 'mealsDays',     goal: 30 },
  { id: 'breakfast_10', emoji: '☀️', title: 'Bom dia!',           description: 'Registre o café da manhã em 10 dias',       counter: 'breakfastDays', goal: 10 },
  { id: 'workout_10',   emoji: '💪', title: 'Em movimento',       description: 'Treine em 10 dias',                         counter: 'workoutDays',   goal: 10 },
  { id: 'workout_50',   emoji: '🏅', title: 'Atleta',             description: 'Treine em 50 dias',                         counter: 'workoutDays',   goal: 50 },
  { id: 'weigh_10',     emoji: '⚖️', title: 'Na balança',         description: 'Registre o peso 10 vezes',                  counter: 'weighIns',      goal: 10 },
  { id: 'loss_2',       emoji: '📉', title: 'Primeiros 2 kg',     description: 'Perca 2 kg desde a primeira pesagem',       counter: 'weightLost',    goal: 2 },
  { id: 'loss_5',       emoji: '🏆', title: '5 kg a menos',       description: 'Perca 5 kg desde a primeira pesagem',       counter: 'weightLost',    goal: 5 },
  { id: 'active_30',    emoji: '📅', title: 'Mês de hábitos',     description: 'Registre 30 dias',                          counter: 'activeDays',    goal: 30 },
  { id: 'active_100',   emoji: '🏛️', title: 'Centenário',         description: 'Registre 100 dias',                         counter: 'activeDays',    goal: 100 },
  { id: 'level_10',     emoji: '🚀', title: 'Nível 10',           description: 'Alcance o nível 10',                        counter: 'level',         goal: 10 },
  { id: 'level_25',     emoji: '👑', title: 'Nível 25',           description: 'Alcance o nível 25',                        counter: 'level',         goal: 25 },
  { id: 'level_50',     emoji: '🐉', title: 'Lenda',              description: 'Alcance o nível 50, o máximo',              counter: 'level',         goal: 50 },
];

// ─── State (fold over the days) ─────────────────────────────────────────────

/** Shields earned on every 7th day of a streak, and how many can be kept. */
export const SHIELD_EVERY = 7;
export const MAX_SHIELDS = 2;

export interface RewardsState {
  xp: number;
  streak: number;
  bestStreak: number;
  shields: number;
  lastActive: string | null;
  firstWeight: number | null;
  counters: Record<CounterKey, number>;
  /** Badge id → date it was unlocked. */
  unlocked: Record<string, string>;
}

export function emptyState(): RewardsState {
  return {
    xp: 0,
    streak: 0,
    bestStreak: 0,
    shields: 0,
    lastActive: null,
    firstWeight: null,
    counters: {
      activeDays: 0, bestStreak: 0, mealsDays: 0, waterDays: 0, proteinDays: 0, caloriesDays: 0,
      perfectDays: 0, workoutDays: 0, breakfastDays: 0, weighIns: 0, weightLost: 0, level: 1,
    },
    unlocked: {},
  };
}

/** Whole days from a to b (YYYY-MM-DD). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86_400_000);
}

/** Applies one day (in date order, each day once) to the state. */
export function applyDay(prev: RewardsState, r: DayRecord, t: RewardTargets): RewardsState {
  if (!isActiveDay(r)) return prev;
  const s: RewardsState = { ...prev, counters: { ...prev.counters }, unlocked: { ...prev.unlocked } };

  // Streak, with shields covering missed days.
  if (!s.lastActive) {
    s.streak = 1;
  } else {
    const gap = daysBetween(s.lastActive, r.date);
    if (gap <= 0) return prev;
    const missed = gap - 1;
    if (missed === 0) {
      s.streak += 1;
    } else if (missed <= s.shields) {
      s.shields -= missed;
      s.streak += 1;
    } else {
      s.streak = 1;
    }
  }
  if (s.streak % SHIELD_EVERY === 0) s.shields = Math.min(s.shields + 1, MAX_SHIELDS);
  s.bestStreak = Math.max(s.bestStreak, s.streak);
  s.lastActive = r.date;

  const missions = dayMissions(r, t);
  const done = (k: MissionKey) => missions.some((m) => m.key === k && m.done);
  const c = s.counters;
  c.activeDays += 1;
  c.bestStreak = s.bestStreak;
  if (done('meals')) c.mealsDays += 1;
  if (done('water')) c.waterDays += 1;
  if (done('protein')) c.proteinDays += 1;
  if (done('calories')) c.caloriesDays += 1;
  if (done('workout')) c.workoutDays += 1;
  if (isPerfectDay(missions)) c.perfectDays += 1;
  if (r.mealTypes.includes('breakfast')) c.breakfastDays += 1;
  if (r.weighed && r.weight) {
    c.weighIns += 1;
    if (s.firstWeight == null) s.firstWeight = r.weight;
    c.weightLost = Math.max(c.weightLost, Math.round((s.firstWeight - r.weight) * 10) / 10);
  }

  s.xp += dayXp(r, t, missions).total;
  c.level = levelFromXp(s.xp).level;

  for (const b of BADGES) {
    if (!s.unlocked[b.id] && c[b.counter] >= b.goal) s.unlocked[b.id] = r.date;
  }
  return s;
}

/** Folds the days (any order) into a state. */
export function foldDays(records: DayRecord[], t: RewardTargets, from: RewardsState = emptyState()): RewardsState {
  return [...records]
    .sort((a, b) => a.date.localeCompare(b.date))
    .reduce((s, r) => applyDay(s, r, t), from);
}

// ─── Summary for the screens ─────────────────────────────────────────────────

export interface BadgeStatus extends BadgeDef {
  unlockedOn: string | null;
  current: number;
}

export interface StreakInfo {
  current: number;
  best: number;
  shields: number;
  activeToday: boolean;
  /** Nothing logged yet today: logging anything keeps the streak. */
  atRisk: boolean;
  /** Missed days that a shield is covering (they are used when today is logged). */
  shieldDays: number;
}

export interface RewardsSummary {
  level: LevelInfo;
  streak: StreakInfo;
  missions: Mission[];
  perfectToday: boolean;
  todayXp: number;
  todayParts: XpPart[];
  badges: BadgeStatus[];
  unlockedCount: number;
}

/**
 * The rewards as of today: `base` is the state up to yesterday and `today`
 * the live record, so the numbers move as soon as something is logged.
 */
export function summarize(base: RewardsState, today: DayRecord, t: RewardTargets): RewardsSummary {
  const activeToday = isActiveDay(today);
  const s = activeToday ? applyDay(base, today, t) : base;

  let current = s.streak;
  let atRisk = false;
  let shieldDays = 0;
  if (!activeToday) {
    if (!base.lastActive) {
      current = 0;
    } else {
      const missed = daysBetween(base.lastActive, today.date) - 1;
      if (missed <= 0) {
        atRisk = base.streak > 0;
      } else if (missed <= base.shields) {
        atRisk = true;
        shieldDays = missed;
      } else {
        current = 0;
      }
    }
  }

  const missions = dayMissions(today, t);
  const { total, parts } = dayXp(today, t, missions);
  const badges: BadgeStatus[] = BADGES.map((b) => ({
    ...b,
    unlockedOn: s.unlocked[b.id] ?? null,
    current: Math.min(s.counters[b.counter], b.goal),
  }));

  return {
    level: levelFromXp(s.xp),
    streak: { current, best: s.bestStreak, shields: s.shields, activeToday, atRisk, shieldDays },
    missions,
    perfectToday: isPerfectDay(missions),
    todayXp: total,
    todayParts: parts,
    badges,
    unlockedCount: badges.filter((b) => b.unlockedOn).length,
  };
}
