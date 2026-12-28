import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { sql } from '@/lib/db';
import { brazilToday } from '@/lib/timezone';

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const date = searchParams.get('date') ?? brazilToday();

  // SELECT * so the diary keeps working before migration 006 adds the review columns.
  const [foodData, waterData] = await Promise.all([
    sql`
      SELECT * FROM food_logs
      WHERE user_id = ${session.user.id} AND log_date = ${date}
      ORDER BY created_at
    `,
    sql`
      SELECT id, amount_ml, created_at FROM water_logs
      WHERE user_id = ${session.user.id} AND log_date = ${date}
      ORDER BY created_at
    `,
  ]);

  const waterLogs = waterData as { id: string; amount_ml: number; created_at: string }[];
  const totalWater = waterLogs.reduce((s, r) => s + r.amount_ml, 0);

  return NextResponse.json({ foodLogs: foodData, water: totalWater, waterLogs });
}
