import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { insertInto } from '@/lib/db';
import { normalizeCheckin } from '@/lib/checkins';
import { isDate, isMealType } from '@/lib/food-log';
import { brazilToday } from '@/lib/timezone';

// POST { meal_type, log_date, hunger?, satiety?, mood? } — one per meal of the day.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const checkin = body && normalizeCheckin(body);
  const date = body?.log_date ?? brazilToday();
  if (!checkin || !isMealType(body.meal_type) || !isDate(date)) {
    return NextResponse.json({ error: 'Check-in inválido.' }, { status: 400 });
  }
  try {
    await insertInto('meal_checkins', {
      user_id: session.user.id, log_date: date, meal_type: body.meal_type, ...checkin,
    }, { onConflict: 'user_id,log_date,meal_type' });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[checkins]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'Não foi possível salvar o check-in.' }, { status: 500 });
  }
}
