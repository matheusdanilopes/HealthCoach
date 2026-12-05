// Modalidades do "Registrar treino". Fonte única para a tela (o que perguntar
// em cada modalidade) e para o servidor (validar o que chega e descrever o
// treino para a IA). Os ids antigos (musculação, tênis, ...) são mantidos.

export type WorkoutCategory = 'cardio' | 'forca' | 'raquete' | 'coletivos' | 'mente_corpo' | 'outros';

export const CATEGORY_LABEL: Record<WorkoutCategory, string> = {
  cardio: 'Cardio',
  forca: 'Força e combate',
  raquete: 'Raquete',
  coletivos: 'Coletivos',
  mente_corpo: 'Mente e corpo',
  outros: 'Outros',
};

export const CATEGORY_ORDER: WorkoutCategory[] = ['cardio', 'forca', 'raquete', 'coletivos', 'mente_corpo', 'outros'];

/** Campos próprios da modalidade, além de duração, intensidade e medições. */
export type DetailField = 'distance' | 'incline' | 'exercises' | 'sets' | 'rest';

export interface WorkoutFormat {
  value: string;
  label: string;
}

export interface WorkoutTypeDef {
  value: string;
  label: string;
  emoji: string;
  category: WorkoutCategory;
  /** Termos extras para a busca. */
  keywords?: string;
  formats?: WorkoutFormat[];
  fields?: DetailField[];
  /** Unidade em que a distância é digitada. */
  distanceUnit?: 'km' | 'm';
  /** Formatos em que a inclinação faz sentido (ex.: só na esteira). */
  inclineFormats?: string[];
  /** Descrição obrigatória — a IA não tem outra pista do que foi feito. */
  requiresDescription?: boolean;
  descriptionPlaceholder?: string;
}

export const WORKOUT_TYPES: WorkoutTypeDef[] = [
  // ── Cardio ──
  {
    value: 'corrida', label: 'Corrida', emoji: '🏃', category: 'cardio', keywords: 'run esteira trilha',
    formats: [{ value: 'rua', label: 'Rua' }, { value: 'esteira', label: 'Esteira' }, { value: 'trilha', label: 'Trilha' }],
    fields: ['distance', 'incline'], distanceUnit: 'km', inclineFormats: ['esteira'],
  },
  {
    value: 'caminhada', label: 'Caminhada', emoji: '🚶', category: 'cardio', keywords: 'andar esteira trilha hiking',
    formats: [{ value: 'rua', label: 'Rua' }, { value: 'esteira', label: 'Esteira' }, { value: 'trilha', label: 'Trilha' }],
    fields: ['distance', 'incline'], distanceUnit: 'km', inclineFormats: ['esteira'],
  },
  { value: 'passos', label: 'Passos', emoji: '👣', category: 'cardio', keywords: 'smartwatch contador' },
  {
    value: 'ciclismo', label: 'Ciclismo', emoji: '🚴', category: 'cardio', keywords: 'bike bicicleta pedal mtb',
    formats: [{ value: 'estrada', label: 'Rua / estrada' }, { value: 'mtb', label: 'Mountain bike' }],
    fields: ['distance'], distanceUnit: 'km',
  },
  { value: 'spinning', label: 'Bike indoor', emoji: '🚲', category: 'cardio', keywords: 'spinning bike ergometrica bicicleta ergométrica' },
  {
    value: 'natação', label: 'Natação', emoji: '🏊', category: 'cardio', keywords: 'natacao piscina nadar',
    formats: [
      { value: 'crawl', label: 'Crawl' }, { value: 'peito', label: 'Peito' },
      { value: 'costas', label: 'Costas' }, { value: 'misto', label: 'Misto' },
    ],
    fields: ['distance'], distanceUnit: 'm',
  },
  { value: 'hidroginástica', label: 'Hidroginástica', emoji: '💦', category: 'cardio', keywords: 'hidroginastica piscina agua' },
  { value: 'elíptico', label: 'Elíptico', emoji: '🔁', category: 'cardio', keywords: 'eliptico transport' },
  {
    value: 'remo', label: 'Remo', emoji: '🚣', category: 'cardio', keywords: 'remoergometro caiaque canoa',
    formats: [{ value: 'ergômetro', label: 'Remo ergômetro' }, { value: 'barco', label: 'Barco / caiaque' }],
    fields: ['distance'], distanceUnit: 'm',
  },
  { value: 'escada', label: 'Escada', emoji: '🪜', category: 'cardio', keywords: 'simulador stair escadas' },
  { value: 'pular corda', label: 'Pular corda', emoji: '🪢', category: 'cardio', keywords: 'corda jump' },
  { value: 'cardio', label: 'Cardio geral', emoji: '❤️', category: 'cardio', keywords: 'aerobico aeróbico' },

  // ── Força e combate ──
  {
    value: 'musculação', label: 'Musculação', emoji: '🏋️', category: 'forca', keywords: 'musculacao academia peso',
    fields: ['exercises', 'sets', 'rest'],
  },
  { value: 'crossfit', label: 'Crossfit', emoji: '🏋️‍♀️', category: 'forca', keywords: 'cross wod lpo' },
  { value: 'funcional', label: 'Funcional', emoji: '🤸', category: 'forca', keywords: 'circuito' },
  { value: 'hiit', label: 'HIIT', emoji: '⚡', category: 'forca', keywords: 'tabata intervalado' },
  { value: 'calistenia', label: 'Calistenia', emoji: '🤾', category: 'forca', keywords: 'peso do corpo barra fixa' },
  {
    value: 'lutas', label: 'Lutas', emoji: '🥊', category: 'forca',
    keywords: 'boxe muay thai jiu-jitsu jiu jitsu judo judô karate karatê mma kickboxing taekwondo',
    formats: [{ value: 'técnico', label: 'Treino técnico' }, { value: 'saco', label: 'Saco / manopla' }, { value: 'sparring', label: 'Sparring / rola' }],
    descriptionPlaceholder: 'Qual luta? (ex.: jiu-jitsu, muay thai)',
  },

  // ── Raquete ──
  {
    value: 'tênis', label: 'Tênis', emoji: '🎾', category: 'raquete', keywords: 'tenis',
    formats: [{ value: 'simples', label: 'Simples' }, { value: 'dupla', label: 'Dupla' }, { value: 'aula', label: 'Aula / treino' }],
  },
  {
    value: 'beach tennis', label: 'Beach tennis', emoji: '🏖️', category: 'raquete', keywords: 'praia areia',
    formats: [{ value: 'dupla', label: 'Dupla' }, { value: 'aula', label: 'Aula / treino' }],
  },
  {
    value: 'padel', label: 'Padel', emoji: '🏓', category: 'raquete',
    formats: [{ value: 'dupla', label: 'Jogo' }, { value: 'aula', label: 'Aula / treino' }],
  },
  { value: 'squash', label: 'Squash', emoji: '🟡', category: 'raquete' },

  // ── Coletivos ──
  {
    value: 'futebol', label: 'Futebol', emoji: '⚽', category: 'coletivos', keywords: 'futsal society pelada',
    formats: [{ value: 'pelada', label: 'Pelada' }, { value: 'treino', label: 'Treino' }, { value: 'jogo', label: 'Jogo competitivo' }],
  },
  {
    value: 'vôlei', label: 'Vôlei', emoji: '🏐', category: 'coletivos', keywords: 'volei voleibol praia futevolei',
    formats: [{ value: 'quadra', label: 'Quadra' }, { value: 'praia', label: 'Praia / areia' }],
  },
  {
    value: 'basquete', label: 'Basquete', emoji: '🏀', category: 'coletivos', keywords: 'basket',
    formats: [{ value: 'recreativo', label: 'Recreativo' }, { value: 'jogo', label: 'Jogo competitivo' }],
  },
  {
    value: 'esportes', label: 'Outro esporte', emoji: '🏅', category: 'coletivos', keywords: 'handebol rugby',
    descriptionPlaceholder: 'Qual esporte? (ex.: handebol, recreativo)',
  },

  // ── Mente e corpo ──
  {
    value: 'pilates', label: 'Pilates', emoji: '🧘', category: 'mente_corpo',
    formats: [{ value: 'solo', label: 'Solo' }, { value: 'aparelho', label: 'Aparelho' }],
  },
  {
    value: 'yoga', label: 'Yoga', emoji: '🧘‍♂️', category: 'mente_corpo', keywords: 'ioga',
    formats: [{ value: 'hatha', label: 'Hatha / suave' }, { value: 'vinyasa', label: 'Vinyasa / power' }],
  },
  { value: 'alongamento', label: 'Alongamento', emoji: '🙆', category: 'mente_corpo', keywords: 'mobilidade flexibilidade' },
  {
    value: 'dança', label: 'Dança', emoji: '💃', category: 'mente_corpo', keywords: 'danca zumba fitdance ballet forró',
    formats: [{ value: 'salão', label: 'Dança de salão' }, { value: 'zumba', label: 'Zumba / fitdance' }, { value: 'ballet', label: 'Ballet / jazz' }],
  },

  // ── Outros ──
  {
    value: 'outro', label: 'Outro', emoji: '🔄', category: 'outros',
    requiresDescription: true, descriptionPlaceholder: 'O que você fez? (ex.: escalada indoor, stand up paddle)',
  },
];

/** Exibidas no topo enquanto o usuário não tem modalidades recentes. */
export const DEFAULT_QUICK_TYPES = ['musculação', 'corrida', 'caminhada', 'ciclismo', 'natação', 'passos'];

export function getWorkoutType(value: string | null | undefined): WorkoutTypeDef | undefined {
  return value ? WORKOUT_TYPES.find((t) => t.value === value) : undefined;
}

export function getFormat(type: WorkoutTypeDef | undefined, format: string | null | undefined): WorkoutFormat | undefined {
  return format ? type?.formats?.find((f) => f.value === format) : undefined;
}

/** Campos visíveis para a modalidade no formato escolhido. */
export function visibleFields(type: WorkoutTypeDef | undefined, format: string | null | undefined): DetailField[] {
  return (type?.fields ?? []).filter(
    (f) => f !== 'incline' || (!!format && (type?.inclineFormats ?? []).includes(format))
  );
}

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function searchWorkoutTypes(query: string): WorkoutTypeDef[] {
  const q = normalize(query.trim());
  if (!q) return WORKOUT_TYPES;
  return WORKOUT_TYPES.filter((t) => normalize(`${t.label} ${t.value} ${t.keywords ?? ''}`).includes(q));
}

/** Ritmo legível para a modalidade, ou null se não houver dados suficientes. */
export function paceLabel(typeValue: string, distanceKm: number, minutes: number): string | null {
  if (!(distanceKm > 0) || !(minutes > 0)) return null;
  const clock = (min: number) => {
    const total = Math.round(min * 60);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  };
  const kmh = distanceKm / (minutes / 60);
  switch (typeValue) {
    case 'corrida':
    case 'caminhada':
      return `${clock(minutes / distanceKm)} /km · ${kmh.toFixed(1).replace('.', ',')} km/h`;
    case 'natação':
      return `${clock(minutes / (distanceKm * 10))} /100m`;
    case 'remo':
      return `${clock(minutes / (distanceKm * 2))} /500m`;
    default:
      return `${kmh.toFixed(1).replace('.', ',')} km/h`;
  }
}

/**
 * Nome gravado no diário: "<emoji> <rótulo> (<formato>) · <N>min". O sufixo
 * "· Nmin" é lido por workoutMinutesFromName, então nenhum outro "Nmin" pode
 * aparecer antes dele.
 */
export function workoutLogName(opts: {
  type: WorkoutTypeDef | undefined;
  format?: string | null;
  description?: string;
  minutes?: number;
}): string {
  const { type, format, description, minutes } = opts;
  const desc = (description ?? '').replace(/\d+\s*min\b/gi, '').replace(/\s+/g, ' ').trim();
  const shortDesc = desc.length > 40 ? `${desc.slice(0, 39).trimEnd()}…` : desc;
  const base = type?.requiresDescription ? shortDesc || type.label : type?.label ?? (shortDesc || 'Treino');
  const fmt = getFormat(type, format);
  const emoji = type?.emoji ?? '🏃';
  const duration = minutes && minutes > 0 ? ` · ${minutes}min` : '';
  return `${emoji} ${base}${fmt ? ` (${fmt.label.toLowerCase()})` : ''}${duration}`;
}
