import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { sql } from '@/lib/db';
import { aiErrorResponse, generateJSON } from '@/lib/ai';
import { COACH_NAME } from '@/lib/coach-persona';
import { getUserRow } from '@/lib/session';
import { brazilHour, brazilMinute, brazilTime, brazilToday } from '@/lib/timezone';
import { getMealLabel } from '@/lib/utils';
import { getDayRecords } from '@/lib/rewards-data';
import { dayMissions, dayNet, dayWaterGoal, emptyDay, rewardTargets } from '@/lib/rewards';

// Nina's tip for the next hours of today, written from the day's entries.
// The dashboard asks for it once per period of the day (morning, afternoon,
// night) and caches it; the rule-based guide covers the rest of the time.

export const maxDuration = 30;

const MAX_TIP_CHARS = 260;
const MAX_FOOD_LINES = 30;

const SYSTEM = `Você é a ${COACH_NAME}, a coach de saúde do HealthCoach: próxima, animada, acolhedora e sem julgamento. Você escreve UMA dica curta que aparece no painel do app durante o dia, em português do Brasil.

Objetivo: ajudar o usuário a fazer o PRÓXIMO passo certo nas próximas horas e se sentir recompensado pelo que já fez.

Você recebe o horário atual, as metas, o progresso das missões do dia e os registros detalhados (alimentos, água e treinos com horário).

Escreva:
- "tip": 1 ou 2 frases (máx. 220 caracteres). Se houver algo bom no dia, reconheça em poucas palavras. Depois proponha UMA ação concreta para as próximas horas, com número, horário ou alimento (ex.: "No lanche das 16h, um iogurte com aveia (~15 g de proteína) te deixa a 20 g da meta.").
- "emoji": um único emoji que combine com a dica.

Regras:
- Cite pelo menos um dado real dos registros ou do progresso (um alimento, um horário, uma quantidade).
- A ação precisa caber no horário atual (não sugira café da manhã à noite).
- Se o dia ainda não tem registros, incentive o primeiro registro de forma leve.
- Se o usuário passou das calorias, acolha sem culpa e sugira algo leve para o resto do dia.
- Proibido: dicas genéricas ("beba mais água", "coma de forma equilibrada"), markdown, diagnóstico médico, suplementos, dietas extremas, inventar registros.

Responda SOMENTE com JSON válido: {"tip": "texto", "emoji": "🙂"}`;

const int = (n: number) => Math.round(n).toLocaleString('pt-BR');

type FoodRow = { food_name: string; meal_type: string | null; calories: number; protein: number | null; created_at: string };
type WaterRow = { amount_ml: number; created_at: string };

export async function POST() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.user.id;

  const today = brazilToday();
  const [profile, records, food, water] = await Promise.all([
    getUserRow(userId),
    getDayRecords(userId, today, today),
    sql`
      SELECT food_name, meal_type, calories, protein, created_at FROM food_logs
      WHERE user_id = ${userId} AND log_date = ${today} ORDER BY created_at
    `,
    sql`
      SELECT amount_ml, created_at FROM water_logs
      WHERE user_id = ${userId} AND log_date = ${today} ORDER BY created_at
    `,
  ]);

  const t = rewardTargets(profile);
  const r = records[0] ?? emptyDay(today);
  const hour = brazilHour();
  const firstName = (profile?.full_name ?? '').trim().split(' ')[0] || 'você';

  const lines = [
    `Nome: ${firstName}`,
    `Agora: ${String(hour).padStart(2, '0')}:${String(brazilMinute()).padStart(2, '0')}`,
    '',
    'MISSÕES DO DIA',
    ...dayMissions(r, t).map((m) => `${m.done ? '[feita]' : '[pendente]'} ${m.title}: ${m.detail}${m.bonus ? ' (bônus)' : ''}`),
    '',
    'TOTAIS',
    `Calorias líquidas: ${int(dayNet(r, t))} de ${int(t.calories)} kcal (alvo: 80% a 110%)`,
    t.protein ? `Proteína: ${int(r.protein)} de ${int(t.protein)} g` : 'Proteína: sem meta',
    `Água: ${int(r.waterMl)} de ${int(dayWaterGoal(r, t))} ml`,
    '',
    'ALIMENTOS (horário do registro)',
  ];
  const foods = (food as FoodRow[]).filter((f) => f.calories >= 0);
  if (foods.length === 0) lines.push('nenhum');
  for (const f of foods.slice(0, MAX_FOOD_LINES)) {
    const prot = f.protein ? ` (${int(Number(f.protein))} g prot)` : '';
    lines.push(`${brazilTime(f.created_at)} · ${getMealLabel(f.meal_type ?? 'other')} · ${f.food_name} · ${int(f.calories)} kcal${prot}`);
  }
  const workouts = (food as FoodRow[]).filter((f) => f.calories < 0);
  lines.push('', 'ÁGUA');
  lines.push((water as WaterRow[]).length
    ? (water as WaterRow[]).map((w) => `${brazilTime(w.created_at)} ${int(w.amount_ml)} ml`).join(' · ')
    : 'nenhum registro');
  lines.push('', 'TREINOS');
  lines.push(workouts.length
    ? workouts.map((w) => `${brazilTime(w.created_at)} ${w.food_name} (${int(-w.calories)} kcal)`).join(' · ')
    : 'nenhum');

  try {
    const data = await generateJSON<{ tip?: unknown; emoji?: unknown }>({
      label: 'coach-tip',
      system: SYSTEM,
      parts: [{ text: lines.join('\n') }],
      maxOutputTokens: 400,
      temperature: 0.8,
      timeoutMs: 20_000,
      thinking: 'minimal',
      validate: (d) => typeof d.tip === 'string' && d.tip.trim().length > 0,
    });
    const tip = String(data.tip).replace(/\s+/g, ' ').trim().slice(0, MAX_TIP_CHARS);
    const emoji = typeof data.emoji === 'string' && data.emoji.trim().length <= 8 ? data.emoji.trim() : '🌿';
    return NextResponse.json({ tip, emoji, date: today });
  } catch (err) {
    return aiErrorResponse(err, 'coach-tip', 'Não foi possível gerar a dica agora.');
  }
}
