import { sql } from '@/lib/db';
import { calorieBalance, defaultProteinTarget, exerciseBurnFromLogs, exerciseCreditSettings, waterTargetForDay } from '@/lib/calculations';
import { brazilToday, brazilNDaysAgo, brazilHour, brazilMinute } from '@/lib/timezone';
import { getHabitPatterns } from '@/lib/checkins-data';
import { HISTORY_TOOL_NAME, pastConversationsContext, recentDaysContext, weekday } from '@/lib/chat/history';

export type ChatIntent =
  | 'food_logging'
  | 'hydration_analysis'
  | 'nutrition_analysis'
  | 'weight_analysis'
  | 'training_analysis'
  | 'correlation_analysis'
  | 'general_coaching';

function norm(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function detectIntent(message: string): ChatIntent {
  const t = norm(message);

  // Food logging: past tense eating verbs + food mention
  const atePast = /\b(comi|tomei|almocei|jantei|lancei|bebi|registr[ao]|adicion[ao]|acabei de comer|botei|boti|coloquei|comi um|comi uma|tive)\b/.test(t);
  const hasFood = /\b(ovo|ovos|frango|arroz|feijao|pao|fruta|carne|peixe|salada|suco|cafe|leite|iogurte|banana|batata|macarrao|queijo|requeijao|proteina em po|shake|atum|maca|laranja|uva|manga|brocolis|alface|tomate|cenoura|azeite|manteiga|chocolate|biscoito|bolacha|tapioca|crepioca|sanduiche|pizza|hamburguer|whey|caseina|presunto|salame|milho|pamonha|abacate|morcela|linguica|calabresa|mortadela|peito de peru|omelete|vitamina|smoothie|granola|aveia|grao de bico|lentilha|ervilha|beterraba|abbobora)\b/.test(t);
  const hasMacro = /\bkcal\b|\bgramas\b/.test(t);
  if (atePast && (hasFood || hasMacro)) return 'food_logging';

  // Correlation: "por que" + negative progress pattern
  if (/\bpor que\b|\bporque\b/.test(t)) {
    if (/\bnao (estou|to|ta|consigo|emagrec|perdendo|baixando|caindo|progredindo|funciona)\b|\bparei de emagrecer\b|\bnao funciona\b|\bnao ta (dando resultado|funcionando)\b/.test(t)) {
      return 'correlation_analysis';
    }
  }
  if (/\b(analise completa|tudo sobre mim|visao geral|resumao|diagnostico completo|relatorio)\b/.test(t)) {
    return 'correlation_analysis';
  }

  // Weight analysis
  if (/\b(emagrecer|perder peso|emagrecimento|engordei|engordando|perdi peso|ganhei peso)\b/.test(t)) return 'weight_analysis';
  if (/\bpeso\b/.test(t) && /\b(nao cai|nao ta|como (esta|ta)|evoluindo|tendencia|historico|perdi|ganhei|variou|mudou|atual|estou)\b/.test(t)) return 'weight_analysis';
  if (/\b(gordura corporal|% de gordura|massa gorda|composicao corporal|imc|percentual de gordura|massa muscular|gordura|muscular)\b/.test(t) && /\b(como (esta|ta)|analise|historico|minha|meu)\b/.test(t)) return 'weight_analysis';

  // Hydration analysis
  if (/\bhidrat\w+\b/.test(t)) return 'hydration_analysis';
  if (/\b(ingestao de agua|consumo de agua|como (esta|ta) (minha |a )?agua|quanta agua)\b/.test(t)) return 'hydration_analysis';
  if (/\bagua\b/.test(t) && /\b(como (esta|ta)|suficiente|analise|media|historico|tendencia|bastante|pouca|consumindo|bebendo|suficiente)\b/.test(t)) return 'hydration_analysis';

  // Training analysis
  if (/\b(treinos?|exercicios?|academia|musculacao|cardio|atividade fisica|ginastica)\b/.test(t) && /\b(como (estao|ta|esta)|analise|historico|frequencia|consistencia|evolucao|quanto|estou|meus)\b/.test(t)) return 'training_analysis';

  // Nutrition analysis
  if (/\b(proteina|macros?|nutricao|deficit|superavit)\b/.test(t) && /\b(como (estou|esta|ta)|suficiente|analise|historico|media|consumindo|ingestao|meu|minha)\b/.test(t)) return 'nutrition_analysis';
  if (/\bdieta\b/.test(t) && /\b(como (esta|ta)|analise|historico|minha)\b/.test(t)) return 'nutrition_analysis';
  if (/\bcalorias?\b/.test(t) && /\b(media|historico|nos ultimos|tendencia|analise|consumindo)\b/.test(t)) return 'nutrition_analysis';

  return 'general_coaching';
}

interface FoodLogRow {
  food_name: string;
  meal_type: string | null;
  calories: number;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  hydration_ml: number | null;
  fiber?: number | null;
  exercise_source?: string | null;
}

interface WaterLogRow {
  amount_ml: number;
  log_date: string;
}

interface BodyMetricRow {
  date: string;
  weight: number | null;
  muscle_mass: number | null;
  body_fat: number | null;
}

interface WorkoutLogRow {
  calories: number;
  log_date: string;
}

interface NutritionLogRow {
  calories: number;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  log_date: string;
}

const MEAL_LABEL: Record<string, string> = {
  breakfast: 'Café', morning_snack: 'Lanche manhã', lunch: 'Almoço',
  afternoon_snack: 'Lanche tarde', dinner: 'Jantar', supper: 'Ceia',
  pre_workout: 'Pré-treino', post_workout: 'Pós-treino', other: 'Outro',
};

/**
 * Contexto da Nina: perfil, hoje, os últimos 7 dias e, com `conversationId`,
 * o resumo das conversas anteriores. Outros períodos ela busca com a
 * ferramenta consultar_historico.
 */
export async function buildDynamicContext(userId: string, intent: ChatIntent, conversationId?: string): Promise<string> {
  const today = brazilToday();
  const sevenDaysAgo  = brazilNDaysAgo(7, today);
  const thirtyDaysAgo = brazilNDaysAgo(30, today);

  const needsHydration = intent === 'hydration_analysis' || intent === 'correlation_analysis';
  const needsNutrition = intent === 'nutrition_analysis' || intent === 'correlation_analysis';
  const needsWeight    = intent === 'weight_analysis'    || intent === 'correlation_analysis';
  const needsTraining  = intent === 'training_analysis'  || intent === 'correlation_analysis';
  const needsMeals     = intent === 'food_logging'       || intent === 'general_coaching';

  // Phase 1: always fetch profile, today, the last 7 days and the memory
  const [[profileData], todayLogsData, todayWaterData, recentDays, memory, patterns] = await Promise.all([
    sql`
      SELECT * FROM users WHERE id = ${userId}
    `,
    sql`
      SELECT * FROM food_logs WHERE user_id = ${userId} AND log_date = ${today}
    `,
    sql`SELECT amount_ml FROM water_logs WHERE user_id = ${userId} AND log_date = ${today}`,
    recentDaysContext(userId, today).catch((err) => {
      console.error('[chat-context] recent days', err instanceof Error ? err.message : err);
      return null;
    }),
    conversationId ? pastConversationsContext(userId, conversationId) : Promise.resolve(''),
    getHabitPatterns(userId).catch((err) => {
      console.error('[chat-context] patterns', err instanceof Error ? err.message : err);
      return [];
    }),
  ]);

  const targetCal   = profileData?.target_calories ?? 0;
  const targetProt  = Number(profileData?.target_protein_g ?? 0) ||
                      (defaultProteinTarget({
                        weight: profileData?.current_weight,
                        heightCm: profileData?.height_cm,
                        targetCalories: targetCal,
                      }) ?? 0);
  const baseWater   = profileData?.target_water_ml ?? 2500;
  const tdee        = profileData?.tdee ?? 0;
  const firstName   = profileData?.full_name?.split(' ')[0] ?? 'Usuário';

  let goal = 'manutenção';
  if (tdee > 0 && targetCal > 0) {
    if (targetCal < tdee * 0.93)      goal = 'emagrecimento';
    else if (targetCal > tdee * 1.03) goal = 'ganho de massa';
  }

  const allLogs    = todayLogsData as FoodLogRow[];
  const todayFood  = allLogs.filter(l => l.calories > 0);
  const todayCal   = todayFood.reduce((s, l) => s + l.calories, 0);
  const todayProt  = Math.round(todayFood.reduce((s, l) => s + (l.protein ?? 0), 0));
  const todayCarbs = Math.round(todayFood.reduce((s, l) => s + (l.carbs ?? 0), 0));
  const todayFat   = Math.round(todayFood.reduce((s, l) => s + (l.fat ?? 0), 0));
  const fiberKnown = todayFood.some((l) => l.fiber != null);
  const todayFiber = Math.round(todayFood.reduce((s, l) => s + (l.fiber ?? 0), 0));
  const manualWater = (todayWaterData as WaterLogRow[]).reduce((s, l) => s + l.amount_ml, 0);
  // Include zero-calorie beverages (diet sodas etc.) in hydration
  const foodWater   = allLogs.filter(l => l.calories >= 0).reduce((s, l) => s + (l.hydration_ml ?? 0), 0);
  const todayWater  = manualWater + foodWater;

  // Same balance as the diary: the credited part of the workout burn (Profile
  // settings, by source) goes back into the budget, and the water target gets
  // ~500 ml per hour of workout.
  const {
    burned: workoutKcal,
    credited: workoutCredit,
    creditPct: workoutCreditPct,
    remaining,
  } = calorieBalance(todayCal, exerciseBurnFromLogs(allLogs), targetCal, exerciseCreditSettings(profileData));
  const remainCal  = remaining ?? 0;
  const targetWater = waterTargetForDay(baseWater, allLogs);
  const remainProt = Math.max(0, targetProt - todayProt);
  const waterPct   = targetWater > 0 ? Math.round((todayWater / targetWater) * 100) : 0;

  const hour = brazilHour();
  const period = hour < 5 ? 'madrugada' : hour < 12 ? 'manhã' : hour < 18 ? 'tarde' : 'noite';
  let ctx = `DATA DE HOJE: ${today} (${weekday(today)}) | AGORA: ${String(hour).padStart(2, '0')}:${String(brazilMinute()).padStart(2, '0')} (${period})
PERFIL: ${firstName} | Peso: ${profileData?.current_weight ?? '?'}kg | Objetivo: ${goal}${profileData?.target_weight ? ` | Meta de peso: ${Number(profileData.target_weight)}kg` : ''}${profileData?.motivation ? `\nMOTIVO PESSOAL (palavras do usuário; lembre dele com carinho só quando ajudar, sem repetir): "${profileData.motivation}"` : ''}
META DIÁRIA: ${targetCal}kcal | Proteína: ${targetProt}g | Água: ${targetWater}ml
HOJE: ${todayCal}kcal | ${todayProt}g prot | ${todayCarbs}g carbs | ${todayFat}g gord${fiberKnown ? ` | ${todayFiber}g fibras` : ''}${workoutKcal > 0 ? ` | ${workoutKcal}kcal queimadas em treino (${workoutCredit}kcal, ${workoutCreditPct}%, voltam para a meta)` : ''}
RESTANTE: ${remainCal}kcal | ${remainProt}g prot
ÁGUA HOJE: ${todayWater}ml/${targetWater}ml (${waterPct}%)${targetWater > baseWater ? ` — meta inclui +${targetWater - baseWater}ml pelo treino` : ''}`;

  // Phase 2: domain-specific fetches in parallel
  const [hydData, nutData, wgtData, trnData] = await Promise.all([
    needsHydration ? fetchHydration(userId, today, sevenDaysAgo, thirtyDaysAgo, targetWater) : null,
    needsNutrition ? fetchNutrition(userId, today, thirtyDaysAgo) : null,
    needsWeight    ? fetchWeight(userId, profileData?.current_weight, thirtyDaysAgo) : null,
    needsTraining  ? fetchTraining(userId, today, thirtyDaysAgo) : null,
  ]);

  if (recentDays) ctx += `\n\nÚLTIMOS 7 DIAS (antes de hoje):\n${recentDays}`;
  ctx += `\n\nACESSO AO HISTÓRICO: você tem acesso a todos os registros do usuário. Para qualquer dia ou período fora do que está acima (ou para ver as refeições de um dia), chame a ferramenta ${HISTORY_TOOL_NAME} antes de responder. Nunca diga que só vê os dados de hoje.`;
  if (hydData) ctx += `\n\nHIDRATAÇÃO (histórico):\n${hydData}`;
  if (nutData) ctx += `\n\nNUTRIÇÃO (30d):\n${nutData}`;
  if (wgtData) ctx += `\n\nPESO E COMPOSIÇÃO:\n${wgtData}`;
  if (trnData) ctx += `\n\nTREINOS (30d):\n${trnData}`;

  if (needsMeals && todayFood.length > 0) {
    const lines = todayFood
      .map(l => `  • ${MEAL_LABEL[l.meal_type ?? ''] ?? 'Refeição'}: ${l.food_name} — ${l.calories}kcal${l.protein ? ` ${Math.round(l.protein)}g prot` : ''}`)
      .join('\n');
    ctx += `\n\nREFEIÇÕES HOJE:\n${lines}`;
  }

  if (patterns.length > 0) {
    ctx += `\n\nPADRÕES OBSERVADOS (coincidências nos registros, não causas; use com delicadeza e sem diagnosticar):\n${patterns.map((p) => `→ ${p.title}. ${p.text}`).join('\n')}`;
  }

  if (memory) {
    ctx += `\n\nCONVERSAS ANTERIORES (memória; use para dar continuidade e retomar o que ficou combinado. Não reaproveite as mesmas frases nem as mesmas dicas das suas respostas antigas):\n${memory}`;
  }

  return ctx;
}

async function fetchHydration(
  userId: string,
  today: string,
  sevenDaysAgo: string,
  thirtyDaysAgo: string,
  targetWater: number,
): Promise<string> {
  const [w7, w30] = await Promise.all([
    sql`
      SELECT amount_ml, log_date FROM water_logs
      WHERE user_id = ${userId} AND log_date >= ${sevenDaysAgo} AND log_date < ${today}
    `,
    sql`
      SELECT amount_ml, log_date FROM water_logs
      WHERE user_id = ${userId} AND log_date >= ${thirtyDaysAgo} AND log_date < ${today}
    `,
  ]);

  const avg7   = avgWaterByDay(w7 as WaterLogRow[]);
  const avg30  = avgWaterByDay(w30 as WaterLogRow[]);
  const grp30  = groupWaterByDate(w30 as WaterLogRow[]);
  const dates30 = Object.keys(grp30);
  const metGoal = dates30.filter(d => grp30[d] >= targetWater).length;

  return `→ Média 7d: ${avg7}ml | Média 30d: ${avg30}ml | Meta: ${targetWater}ml
→ Meta atingida (30d): ${metGoal}/${dates30.length} dias (${dates30.length > 0 ? Math.round(metGoal / dates30.length * 100) : 0}%)`;
}

async function fetchNutrition(userId: string, today: string, thirtyDaysAgo: string): Promise<string> {
  const hist = await sql`
    SELECT calories, protein, carbs, fat, log_date FROM food_logs
    WHERE user_id = ${userId} AND log_date >= ${thirtyDaysAgo} AND log_date < ${today}
  `;

  const food = (hist as NutritionLogRow[]).filter(l => l.calories > 0);
  const byDate: Record<string, { cal: number; prot: number; carbs: number; fat: number }> = {};
  for (const l of food) {
    if (!byDate[l.log_date]) byDate[l.log_date] = { cal: 0, prot: 0, carbs: 0, fat: 0 };
    byDate[l.log_date].cal   += l.calories;
    byDate[l.log_date].prot  += l.protein ?? 0;
    byDate[l.log_date].carbs += l.carbs ?? 0;
    byDate[l.log_date].fat   += l.fat ?? 0;
  }
  const dates = Object.keys(byDate);
  const vals  = Object.values(byDate);
  const n     = dates.length;

  let streak = 0;
  const cur = new Date(today + 'T12:00:00');
  cur.setDate(cur.getDate() - 1);
  while (byDate[cur.toISOString().split('T')[0]]) {
    streak++;
    cur.setDate(cur.getDate() - 1);
  }

  const avgCal   = n > 0 ? Math.round(vals.reduce((s, v) => s + v.cal,   0) / n) : 0;
  const avgProt  = n > 0 ? Math.round(vals.reduce((s, v) => s + v.prot,  0) / n) : 0;
  const avgCarbs = n > 0 ? Math.round(vals.reduce((s, v) => s + v.carbs, 0) / n) : 0;
  const avgFat   = n > 0 ? Math.round(vals.reduce((s, v) => s + v.fat,   0) / n) : 0;

  return `→ Média: ${avgCal}kcal | Proteína: ${avgProt}g | Carbs: ${avgCarbs}g | Gordura: ${avgFat}g
→ Dias registrados: ${n}/30 (${Math.round(n / 30 * 100)}%) | Streak: ${streak} dias`;
}

async function fetchWeight(
  userId: string,
  currentWeight: number | null | undefined,
  thirtyDaysAgo: string,
): Promise<string> {
  const [wLogs, bm] = await Promise.all([
    sql`
      SELECT date, weight FROM body_metrics
      WHERE user_id = ${userId} AND date >= ${thirtyDaysAgo}
      ORDER BY date ASC
    `,
    sql`
      SELECT date, weight, muscle_mass, body_fat FROM body_metrics
      WHERE user_id = ${userId} ORDER BY date DESC LIMIT 2
    `,
  ]);

  const logs   = wLogs as { date: string; weight: number }[];
  const latest = logs[logs.length - 1]?.weight ?? currentWeight;
  const oldest = logs[0]?.weight;
  const diff   = latest && oldest && String(latest) !== String(oldest)
    ? (Number(latest) - Number(oldest)).toFixed(1) : null;
  const latestBM = (bm as BodyMetricRow[])[0];

  return `→ Peso: ${latest ?? '?'}kg${diff ? ` (${Number(diff) > 0 ? '+' : ''}${diff}kg em 30d)` : ''}
→ Gordura corporal: ${latestBM?.body_fat != null ? `${Number(latestBM.body_fat).toFixed(1)}%` : 'não medida'}
→ Massa muscular: ${latestBM?.muscle_mass != null ? `${Number(latestBM.muscle_mass).toFixed(1)}kg` : 'não medida'}`;
}

async function fetchTraining(userId: string, today: string, thirtyDaysAgo: string): Promise<string> {
  const wkLogs = await sql`
    SELECT calories, log_date FROM food_logs
    WHERE user_id = ${userId} AND calories < 0 AND log_date >= ${thirtyDaysAgo} AND log_date < ${today}
  `;

  const logs       = wkLogs as WorkoutLogRow[];
  const wkDays     = new Set(logs.map(w => w.log_date)).size;
  const totalBurned = Math.abs(logs.reduce((s, w) => s + w.calories, 0));
  const avgBurned  = wkDays > 0 ? Math.round(totalBurned / wkDays) : 0;
  const lastLog    = [...logs].sort((a, b) => b.log_date.localeCompare(a.log_date))[0];
  const daysAgo    = lastLog
    ? Math.floor((Date.parse(today + 'T12:00:00') - Date.parse(lastLog.log_date + 'T12:00:00')) / 86400000)
    : null;

  return `→ Frequência: ${wkDays} dias/30 (${Math.round(wkDays / 30 * 100)}% consistência)
→ Média queimada/treino: ${avgBurned > 0 ? `${avgBurned}kcal` : 'não registrado'}
→ Último treino: ${daysAgo !== null ? (daysAgo === 0 ? 'hoje' : `${daysAgo}d atrás`) : 'não registrado'}`;
}

function avgWaterByDay(logs: WaterLogRow[]): number {
  const m: Record<string, number> = {};
  for (const l of logs) m[l.log_date] = (m[l.log_date] ?? 0) + l.amount_ml;
  const dates = Object.keys(m);
  return dates.length > 0
    ? Math.round(dates.reduce((s, d) => s + m[d], 0) / dates.length)
    : 0;
}

function groupWaterByDate(logs: WaterLogRow[]): Record<string, number> {
  const m: Record<string, number> = {};
  for (const l of logs) m[l.log_date] = (m[l.log_date] ?? 0) + l.amount_ml;
  return m;
}
