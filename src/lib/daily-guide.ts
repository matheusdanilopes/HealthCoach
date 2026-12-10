import type { MealType } from '@/types';
import { suggestMealType, getMealLabel } from '@/lib/utils';
import {
  dayMissions,
  dayNet,
  dayWaterGoal,
  isActiveDay,
  isPerfectDay,
  CALORIES_HIGH,
  PROTEIN_OK,
  type DayRecord,
  type RewardTargets,
} from '@/lib/rewards';

// Rule-based guidance for the dashboard: what to do next, from the time of day
// and what is still missing. Instant and free; the AI tip from Nina complements
// it at key moments (see /api/coach/tip).
//
// Tips name a number and a concrete action, and missed goals are framed as the
// next small step, never as a failure.

export type GuideAction =
  | { kind: 'meal'; meal: MealType; label: string }
  | { kind: 'water'; ml: number; label: string }
  | { kind: 'workout'; label: string };

export interface GuideTip {
  id: string;
  emoji: string;
  title: string;
  text: string;
  tone: 'nudge' | 'praise' | 'info';
  action?: GuideAction;
  /** Lower comes first. */
  priority: number;
}

const int = (n: number) => Math.round(n).toLocaleString('pt-BR');

/** Water expected by now: the target spread evenly from 7h to 21h. */
export function expectedWaterByNow(target: number, hour: number, minute = 0): number {
  const t = hour + minute / 60;
  const share = Math.min(Math.max((t - 7) / 14, 0), 1);
  return Math.round(target * share);
}

const MAIN_MEALS: MealType[] = ['breakfast', 'lunch', 'dinner'];
/** Caps for the per-meal aim: 40% of the day's calories, 50 g of protein. */
const MAX_MEAL_SHARE = 0.4;
const MAX_MEAL_PROTEIN_G = 50;

/** Main meal of the current time window, if any (breakfast, lunch, dinner). */
function mainMealNow(hour: number): MealType | null {
  if (hour >= 6 && hour < 11) return 'breakfast';
  if (hour >= 11 && hour < 15) return 'lunch';
  if (hour >= 18 && hour < 22) return 'dinner';
  return null;
}

/** Main meals still ahead in the day, counting the current one. */
function mealsLeft(hour: number, logged: string[]): number {
  const ahead = MAIN_MEALS.filter((m) => {
    if (logged.includes(m)) return false;
    if (m === 'breakfast') return hour < 11;
    if (m === 'lunch') return hour < 15;
    return hour < 22;
  });
  return Math.max(ahead.length, 1);
}

/** Plain-food examples for a protein gap (grams of protein). */
export function proteinIdea(grams: number): string {
  if (grams >= 35) return 'um filé de frango de 150 g (~45 g)';
  if (grams >= 25) return 'uma lata de atum ou 120 g de carne magra (~28 g)';
  if (grams >= 15) return '2 ovos + 1 iogurte natural (~20 g)';
  return '1 iogurte grego ou 2 fatias de queijo branco (~10 g)';
}

function roundWater(ml: number): number {
  return ml >= 450 ? 500 : ml >= 250 ? 300 : 200;
}

export function dailyGuide(r: DayRecord, t: RewardTargets, hour: number, minute = 0): GuideTip[] {
  const tips: GuideTip[] = [];
  const missions = dayMissions(r, t);
  const done = (k: string) => missions.some((m) => m.key === k && m.done);

  // ── Nothing yet ──
  if (!isActiveDay(r)) {
    const meal = suggestMealType(hour);
    tips.push({
      id: 'start',
      emoji: '🌱',
      title: hour < 11 ? 'Comece o dia com um registro' : 'Ainda dá tempo de começar',
      text: hour < 11
        ? 'Registre o café da manhã e já ganhe XP do dia. Um registro mantém sua sequência viva.'
        : `Registre a próxima refeição (${getMealLabel(meal).toLowerCase()}) para manter sua sequência e ganhar XP.`,
      tone: 'nudge',
      action: { kind: 'meal', meal, label: 'Registrar' },
      priority: 0,
    });
  }

  // ── Perfect day ──
  if (isPerfectDay(missions)) {
    tips.push({
      id: 'perfect',
      emoji: '⭐',
      title: 'Dia perfeito garantido!',
      text: r.hasWorkout
        ? 'Todas as missões cumpridas, inclusive o treino. Aproveite o descanso, você mereceu.'
        : 'Todas as missões cumpridas. Se ainda quiser, uma caminhada leve vale a missão bônus.',
      tone: 'praise',
      priority: 1,
    });
  }

  // ── Main meal of the moment not logged ──
  const meal = mainMealNow(hour);
  const net = dayNet(r, t);
  const remainingKcal = t.calories - net;
  if (meal && isActiveDay(r) && !r.mealTypes.includes(meal)) {
    const left = mealsLeft(hour, r.mealTypes);
    const proteinLeft = t.protein ? t.protein * PROTEIN_OK - r.protein : 0;
    // Per-meal aim, capped so a skipped (or unlogged) meal never turns into
    // advice to eat it all at once.
    const aims: string[] = [];
    if (remainingKcal > 150) aims.push(`~${int(Math.min(remainingKcal / left, t.calories * MAX_MEAL_SHARE))} kcal`);
    if (proteinLeft > 10) aims.push(`~${int(Math.min(proteinLeft / left, MAX_MEAL_PROTEIN_G))} g de proteína`);
    tips.push({
      id: `meal-${meal}`,
      emoji: '🍽️',
      title: `Registrou o ${getMealLabel(meal).toLowerCase()}?`,
      text: aims.length
        ? `Para fechar bem o dia, mire em ${aims.join(' e ')} nessa refeição.`
        : 'Registrar agora deixa seu dia completo e conta para a missão de refeições.',
      tone: 'nudge',
      action: { kind: 'meal', meal, label: 'Registrar' },
      priority: 2,
    });
  }

  // ── Water pace ──
  const waterGoal = dayWaterGoal(r, t);
  const behind = expectedWaterByNow(waterGoal, hour, minute) - r.waterMl;
  if (!done('water') && behind >= 250) {
    const ml = roundWater(behind);
    tips.push({
      id: 'water-pace',
      emoji: '💧',
      title: `${int(behind)} ml atrás do ritmo`,
      text: `Um copo de ${ml} ml agora te deixa ${behind - ml <= 0 ? 'em dia' : 'bem mais perto'} com a meta de ${(waterGoal / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L.`,
      tone: 'nudge',
      action: { kind: 'water', ml, label: `+${ml} ml` },
      priority: behind >= 700 ? 1.5 : 3,
    });
  } else if (done('water')) {
    tips.push({
      id: 'water-done',
      emoji: '💧',
      title: 'Água em dia',
      text: 'Meta de água batida. Seu corpo agradece — continue bebendo aos golinhos.',
      tone: 'praise',
      priority: 8,
    });
  }

  // ── Protein in the afternoon ──
  if (t.protein && !done('protein') && hour >= 14 && isActiveDay(r)) {
    const gap = t.protein * PROTEIN_OK - r.protein;
    if (gap > 10) {
      tips.push({
        id: 'protein',
        emoji: '🥩',
        title: `Faltam ${int(gap)} g de proteína`,
        text: `Uma ideia: ${proteinIdea(gap)} na próxima refeição.`,
        tone: 'nudge',
        priority: 4,
      });
    }
  }

  // ── Calories ──
  const ratio = net / t.calories;
  if (ratio > CALORIES_HIGH) {
    tips.push({
      id: 'calories-over',
      emoji: '🤗',
      title: `Passou ${int(net - t.calories)} kcal — sem culpa`,
      text: 'Um dia não define o resultado. Uma caminhada de 30 min ajuda (~120 kcal) e amanhã você recomeça com tudo.',
      tone: 'info',
      action: r.hasWorkout ? undefined : { kind: 'workout', label: 'Registrar treino' },
      priority: 5,
    });
  } else if (hour >= 16 && remainingKcal > 0 && isActiveDay(r) && r.foodEntries > 0) {
    tips.push({
      id: 'calories-left',
      emoji: '🎯',
      title: `Restam ${int(remainingKcal)} kcal hoje`,
      text: remainingKcal < 300
        ? 'Você está bem perto do alvo. Se bater fome, prefira algo leve como fruta ou iogurte.'
        : 'Espaço de sobra para um jantar completo, com proteína e legumes.',
      tone: 'info',
      priority: 6,
    });
  }

  // ── Movement ──
  if (!r.hasWorkout && hour >= 16 && hour < 21) {
    tips.push({
      id: 'workout',
      emoji: '🚶',
      title: 'Que tal 20 minutos de movimento?',
      text: `Uma caminhada já vale a missão bônus (+15 XP) e ajuda no saldo do dia.`,
      tone: 'nudge',
      action: { kind: 'workout', label: 'Registrar treino' },
      priority: 7,
    });
  }

  // ── Closing the day ──
  if (hour >= 21 && isActiveDay(r) && !done('meals')) {
    tips.push({
      id: 'close-day',
      emoji: '🌙',
      title: 'Feche o dia',
      text: 'Faltou registrar algum lanche ou bebida? Registros completos deixam a projeção de peso mais precisa.',
      tone: 'nudge',
      action: { kind: 'meal', meal: suggestMealType(hour), label: 'Registrar' },
      priority: 2.5,
    });
  }

  return tips.sort((a, b) => a.priority - b.priority);
}
