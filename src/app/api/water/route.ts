import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { insertInto, sql } from '@/lib/db';
import { brazilToday } from '@/lib/timezone';
import { MAX_WATER_ML } from '@/lib/water';

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const date = searchParams.get('date') ?? brazilToday();

  const data = await sql`
    SELECT id, amount_ml, created_at FROM water_logs
    WHERE user_id = ${session.user.id} AND log_date = ${date}
    ORDER BY created_at ASC
  `;

  const totalMl = data.reduce((s: number, r) => s + r.amount_ml, 0);
  return NextResponse.json({ logs: data, totalMl });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const { amount_ml, log_date, created_at } = body ?? {};
  // Same limits as the water_logs CHECK constraint and addWaterLog.
  if (!Number.isInteger(amount_ml) || amount_ml <= 0 || amount_ml > MAX_WATER_ML) {
    return NextResponse.json({ error: `Quantidade inválida: use de 1 a ${MAX_WATER_ML} ml.` }, { status: 400 });
  }
  if (log_date != null && (typeof log_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(log_date))) {
    return NextResponse.json({ error: 'Data inválida.' }, { status: 400 });
  }
  if (created_at != null && (typeof created_at !== 'string' || Number.isNaN(Date.parse(created_at)))) {
    return NextResponse.json({ error: 'Horário inválido.' }, { status: 400 });
  }
  const date = log_date ?? brazilToday();

  const insertData: Record<string, unknown> = { user_id: session.user.id, amount_ml, log_date: date };
  if (created_at) insertData.created_at = created_at;

  try {
    const [data] = await insertInto('water_logs', insertData, { returning: 'id, amount_ml, created_at' });
    return NextResponse.json({ ok: true, log: data });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

  try {
    await sql`DELETE FROM water_logs WHERE id = ${id} AND user_id = ${session.user.id}`;
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
