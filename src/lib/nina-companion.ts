import { dayMissions, isActiveDay, isPerfectDay, type DayRecord, type RewardTargets } from '@/lib/rewards';

// Nina as a companion: her mood follows the day and her plant grows with the
// user's level. She never gets sad, hungry or ill when a day goes badly or
// without entries — guilt makes people quit logging.

export type NinaMood = 'sleepy' | 'calm' | 'happy' | 'proud' | 'party';

export interface NinaStage {
  index: number;
  name: string;
  /** First level of the stage. */
  from: number;
}

export const NINA_STAGES: NinaStage[] = [
  { index: 0, name: 'Broto',        from: 1 },
  { index: 1, name: 'Folhagem',     from: 4 },
  { index: 2, name: 'Botão',        from: 8 },
  { index: 3, name: 'Flor',         from: 14 },
  { index: 4, name: 'Jardim',       from: 22 },
];

export function ninaStage(level: number): { stage: NinaStage; next: NinaStage | null } {
  let stage = NINA_STAGES[0];
  for (const s of NINA_STAGES) if (level >= s.from) stage = s;
  return { stage, next: NINA_STAGES[stage.index + 1] ?? null };
}

export interface NinaState {
  mood: NinaMood;
  line: string;
}

export function ninaState(r: DayRecord, t: RewardTargets, hour: number): NinaState {
  const missions = dayMissions(r, t).filter((m) => !m.bonus);
  const done = missions.filter((m) => m.done).length;
  const late = hour >= 22 || hour < 5;

  if (isPerfectDay(dayMissions(r, t))) {
    return { mood: 'party', line: 'Dia perfeito! Estou comemorando aqui com você.' };
  }
  if (late) {
    return {
      mood: 'sleepy',
      line: isActiveDay(r)
        ? 'Hora de descansar. Você cuidou de você hoje.'
        : 'Hora de descansar. Amanhã a gente recomeça juntos.',
    };
  }
  if (!isActiveDay(r)) {
    return {
      mood: 'calm',
      line: hour < 12 ? 'Bom te ver! Vamos no seu ritmo hoje.' : 'Que bom que você veio. Qualquer registro já vale.',
    };
  }
  if (done >= Math.max(missions.length - 1, 2)) {
    return { mood: 'proud', line: 'Falta só um passo para o dia perfeito. Estou torcendo!' };
  }
  if (done > 0) {
    return { mood: 'happy', line: done === 1 ? 'Primeira missão cumprida. Gostei de ver!' : `${done} missões cumpridas. Seguimos bem!` };
  }
  return { mood: 'happy', line: 'Começamos o dia. Um registro de cada vez.' };
}
