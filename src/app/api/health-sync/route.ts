import { NextResponse } from 'next/server';
import { insertInto, sql } from '@/lib/db';
import { saveWeightAndRecalculateTargets } from '@/lib/energy-targets';
import { isDate } from '@/lib/food-log';
import { parseHealthSteps, parseHealthWeight } from '@/lib/health-sync';
import { userIdForHealthToken } from '@/lib/health-sync-token';
import { saveSteps } from '@/lib/steps';
import { brazilNDaysAgo, brazilToday } from '@/lib/timezone';

// POST /api/health-sync — called by the iPhone Shortcut (Apple Health) with
// "Authorization: Bearer <personal key>" and { steps?, weight?, date? }.
// Safe to run many times a day: each value replaces the day's previous one.
export async function POST(req: Request) {
  try {
    const userId = await userIdForHealthToken(req);
    if (!userId) return NextResponse.json({ error: 'Chave inválida. Gere outra no Perfil.' }, { status: 401 });

    const body = await req.json().catch(() => null);
    const today = brazilToday();
    const date = body?.date || today;
    if (!isDate(date) || date > today || date < brazilNDaysAgo(30, today)) {
      return NextResponse.json({ error: 'Data inválida (use AAAA-MM-DD, até 30 dias atrás).' }, { status: 400 });
    }
    const steps = parseHealthSteps(body?.steps);
    const weight = parseHealthWeight(body?.weight);
    if (steps == null && weight == null) {
      return NextResponse.json({ error: 'Envie "steps" e/ou "weight".' }, { status: 400 });
    }

    const saved: string[] = [];
    if (weight != null) {
      // Only the weight column: body composition of the day is kept.
      await insertInto('body_metrics', {
        user_id: userId, date, weight, updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,date' });
      const [latest] = await sql`SELECT date FROM body_metrics WHERE user_id = ${userId} ORDER BY date DESC LIMIT 1`;
      if (latest?.date === date) await saveWeightAndRecalculateTargets(userId, weight);
      saved.push(`${weight.toLocaleString('pt-BR')} kg`);
    }
    if (steps != null) {
      const count = `${steps.toLocaleString('pt-BR')} passos`;
      // Below the baseline there is nothing to add: it isn't an error.
      saved.push(await saveSteps(userId, steps, date) ? count : `${count} (já incluídos no seu nível de atividade)`);
    }
    return NextResponse.json({ ok: true, message: `Sincronizado: ${saved.join(' e ')}.` });
  } catch (err) {
    console.error('[health-sync]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'Não foi possível sincronizar agora.' }, { status: 500 });
  }
}
