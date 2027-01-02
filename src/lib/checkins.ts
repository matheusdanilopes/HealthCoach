import type { MealType } from '@/types';
import { getMealLabel } from '@/lib/utils';

// Hunger, satiety and mood around meals (optional check-in after logging) and
// the patterns they reveal. Patterns describe what happened together; they
// are never presented as cause or diagnosis.

export const MOODS = [
  { value: 'calm',     label: 'Tranquilo', emoji: '😌' },
  { value: 'happy',    label: 'Feliz',     emoji: '😊' },
  { value: 'tired',    label: 'Cansaço',   emoji: '🥱' },
  { value: 'bored',    label: 'Tédio',     emoji: '😐' },
  { value: 'anxious',  label: 'Ansiedade', emoji: '😰' },
  { value: 'stressed', label: 'Estresse',  emoji: '😤' },
  { value: 'sad',      label: 'Tristeza',  emoji: '😔' },
] as const;
export type Mood = (typeof MOODS)[number]['value'];

export const HUNGER = ['Pouca', 'Média', 'Muita'] as const;
export const SATIETY = ['Ainda com fome', 'Satisfeito', 'Cheio demais'] as const;

export interface Checkin {
  log_date: string;
  meal_type: string;
  hunger: number | null;
  satiety: number | null;
  mood: Mood | null;
}

export function normalizeCheckin(raw: Record<string, unknown>): Pick<Checkin, 'hunger' | 'satiety' | 'mood'> | null {
  const level = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 3 ? (v as number) : null);
  const mood = MOODS.find((m) => m.value === raw.mood)?.value ?? null;
  const c = { hunger: level(raw.hunger), satiety: level(raw.satiety), mood };
  return c.hunger == null && c.satiety == null && c.mood == null ? null : c;
}

export interface MealTotal {
  date: string;
  meal: string;
  kcal: number;
}

export interface HabitPattern {
  id: string;
  emoji: string;
  title: string;
  text: string;
}

/** Days on each side of a comparison before it is worth mentioning. */
const MIN_DAYS = 4;
const MIN_CHECKINS = 5;
const UNPLEASANT: Mood[] = ['tired', 'bored', 'anxious', 'stressed', 'sad'];
const avg = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;

export function findPatterns(meals: MealTotal[], checkins: Checkin[]): HabitPattern[] {
  const out: HabitPattern[] = [];

  // ── Evening calories with and without the afternoon snack ──
  // Only days with lunch and dinner logged, so a forgotten entry isn't read
  // as a skipped snack or a light evening.
  const byDay = new Map<string, Map<string, number>>();
  for (const m of meals) {
    if (m.kcal <= 0) continue;
    const day = byDay.get(m.date) ?? new Map<string, number>();
    day.set(m.meal, (day.get(m.meal) ?? 0) + m.kcal);
    byDay.set(m.date, day);
  }
  const withSnack: number[] = [];
  const without: number[] = [];
  for (const day of byDay.values()) {
    if (!day.has('lunch') || !day.has('dinner')) continue;
    const evening = (day.get('dinner') ?? 0) + (day.get('supper') ?? 0);
    (day.has('afternoon_snack') || day.has('snack') ? withSnack : without).push(evening);
  }
  if (withSnack.length >= MIN_DAYS && without.length >= MIN_DAYS) {
    const diff = avg(without) - avg(withSnack);
    if (diff >= 100 && diff / avg(withSnack) >= 0.15) {
      out.push({
        id: 'snack-evening',
        emoji: '🌙',
        title: 'Sem lanche da tarde, a noite pesa mais',
        text: `Nos dias sem lanche, o jantar e a ceia somaram em média ${Math.round(diff)} kcal a mais. Vale testar um lanche com proteína à tarde.`,
      });
    }
  }

  // ── Eating with little hunger, and the mood it comes with ──
  const withHunger = checkins.filter((c) => c.hunger != null);
  const lowHunger = withHunger.filter((c) => c.hunger === 1);
  if (withHunger.length >= MIN_CHECKINS && lowHunger.length >= 3 && lowHunger.length / withHunger.length >= 0.3) {
    const moods = new Map<Mood, number>();
    for (const c of lowHunger) if (c.mood && UNPLEASANT.includes(c.mood)) moods.set(c.mood, (moods.get(c.mood) ?? 0) + 1);
    const top = [...moods.entries()].sort((a, b) => b[1] - a[1])[0];
    const mood = top && top[1] >= 2 ? MOODS.find((m) => m.value === top[0]) : null;
    out.push({
      id: 'low-hunger',
      emoji: mood?.emoji ?? '🍽️',
      title: mood ? `Pouca fome e ${mood.label.toLowerCase()} costumam aparecer juntos` : 'Você às vezes come com pouca fome',
      text: `Em ${lowHunger.length} de ${withHunger.length} check-ins a fome era pouca${mood ? `, e em ${top[1]} deles você marcou ${mood.label.toLowerCase()}` : ''}. Uma pausa de 5 minutos antes de comer ajuda a perceber do que você precisa.`,
    });
  }

  // ── Meal that most often ends too full ──
  const full = new Map<string, { full: number; total: number }>();
  for (const c of checkins) {
    if (c.satiety == null) continue;
    const f = full.get(c.meal_type) ?? { full: 0, total: 0 };
    f.total++;
    if (c.satiety === 3) f.full++;
    full.set(c.meal_type, f);
  }
  const heavy = [...full.entries()]
    .filter(([, f]) => f.total >= MIN_DAYS && f.full / f.total >= 0.5)
    .sort((a, b) => b[1].full / b[1].total - a[1].full / a[1].total)[0];
  if (heavy) {
    const label = getMealLabel(heavy[0] as MealType);
    out.push({
      id: 'too-full',
      emoji: '🥣',
      title: `${label}: muitas vezes cheio demais`,
      text: `Aconteceu em ${heavy[1].full} de ${heavy[1].total} check-ins. Tente servir um pouco menos e esperar 10 minutos antes de repetir.`,
    });
  }
  return out;
}
