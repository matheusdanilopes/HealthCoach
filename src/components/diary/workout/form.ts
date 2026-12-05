import { visibleFields, type WorkoutTypeDef } from '@/lib/workout-types';

export const INTENSITIES = [
  { value: 'leve',          label: 'Leve',     emoji: '🌤️', desc: 'Baixa exigência',   selected: 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-700/60 text-sky-700 dark:text-sky-300' },
  { value: 'moderada',      label: 'Moderada', emoji: '💪', desc: 'Esforço constante', selected: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-300' },
  { value: 'intensa',       label: 'Intensa',  emoji: '🔥', desc: 'Alta exigência',    selected: 'bg-orange-50 dark:bg-orange-950/40 border-orange-300 dark:border-orange-700/60 text-orange-700 dark:text-orange-300' },
  { value: 'muito intensa', label: 'Máxima',   emoji: '⚡', desc: 'Limite total',      selected: 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700/60 text-red-700 dark:text-red-300' },
] as const;

export type Intensity = typeof INTENSITIES[number]['value'];
export type Mode = 'ai' | 'watch';
export type WatchKind = 'total' | 'active';

export interface WorkoutForm {
  mode: Mode;
  format: string | null;
  duration: string;
  intensity: Intensity | null;
  description: string;
  distance: string;
  incline: string;
  exercises: string;
  sets: string;
  rest: 'curto' | 'longo' | null;
  heartRate: string;
  rpe: number | null;
  watchKcal: string;
  watchKind: WatchKind;
}

export const EMPTY_FORM: WorkoutForm = {
  mode: 'ai',
  format: null,
  duration: '',
  intensity: null,
  description: '',
  distance: '',
  incline: '',
  exercises: '',
  sets: '',
  rest: null,
  heartRate: '',
  rpe: null,
  watchKcal: '',
  watchKind: 'total',
};

/** Ao trocar de modalidade, os campos próprios da anterior deixam de valer. */
export function resetForType(form: WorkoutForm): WorkoutForm {
  return { ...form, format: null, distance: '', incline: '', exercises: '', sets: '', rest: null };
}

export const toNumber = (v: string) => {
  const n = Number(v.replace(',', '.'));
  return v.trim() && Number.isFinite(n) && n > 0 ? n : undefined;
};

export function distanceKm(form: WorkoutForm, type: WorkoutTypeDef | undefined): number | undefined {
  const d = toNumber(form.distance);
  if (!d) return undefined;
  return type?.distanceUnit === 'm' ? d / 1000 : d;
}

/** Algum dado medido que dispensa a intensidade declarada. */
export function hasMeasurement(form: WorkoutForm): boolean {
  return !!(toNumber(form.heartRate) || form.rpe || toNumber(form.watchKcal));
}

/** Motivo para o botão de análise ficar desabilitado, ou null se pode seguir. */
export function blockingReason(form: WorkoutForm, type: WorkoutTypeDef | undefined): string | null {
  const minutes = toNumber(form.duration);
  if (!minutes || minutes > 600) return 'Informe a duração.';
  if (type?.requiresDescription && form.description.trim().length < 3) return 'Descreva o que você fez.';
  if (form.mode === 'watch') {
    return toNumber(form.watchKcal) ? null : 'Informe as kcal do relógio.';
  }
  if (!form.intensity && !hasMeasurement(form)) {
    return 'Escolha a intensidade ou informe FC, esforço ou kcal do relógio.';
  }
  return null;
}

export function analyzeBody(form: WorkoutForm, type: WorkoutTypeDef | undefined) {
  const fields = visibleFields(type, form.format);
  const watch = toNumber(form.watchKcal);
  const base = {
    workoutType: type?.value,
    format: form.format ?? undefined,
    description: form.description.trim() || undefined,
    durationMinutes: Math.round(toNumber(form.duration) ?? 0),
    smartwatchKcal: watch ? Math.round(watch) : undefined,
    smartwatchKind: form.watchKind,
  };
  if (form.mode === 'watch') return { ...base, mode: 'direct' as const };
  return {
    ...base,
    mode: 'ai' as const,
    intensity: form.intensity ?? undefined,
    distanceKm: fields.includes('distance') ? distanceKm(form, type) : undefined,
    inclinePct: fields.includes('incline') ? toNumber(form.incline) : undefined,
    exerciseCount: fields.includes('exercises') ? toNumber(form.exercises) : undefined,
    totalSets: fields.includes('sets') ? toNumber(form.sets) : undefined,
    restStyle: fields.includes('rest') ? form.rest ?? undefined : undefined,
    heartRate: toNumber(form.heartRate),
    rpe: form.rpe ?? undefined,
  };
}

// Modalidades usadas recentemente, guardadas no aparelho.
const RECENT_KEY = 'healthcoach:recent-workout-types';

export function loadRecentTypes(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function pushRecentType(value: string) {
  try {
    const next = [value, ...loadRecentTypes().filter((v) => v !== value)].slice(0, 6);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Armazenamento indisponível: só perde a lista de recentes.
  }
}
