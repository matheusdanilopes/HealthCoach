import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { updateWhere } from '@/lib/db';
import { getUserRow } from '@/lib/session';
import { rankingAvailable } from '@/lib/ranking-data';

/** Joins or leaves the ranking: { optIn: boolean }. */
export async function PUT(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (typeof body?.optIn !== 'boolean') {
    return NextResponse.json({ error: 'optIn deve ser true ou false.' }, { status: 400 });
  }

  // Skipped while db/migrations/005 hasn't added the column.
  if (!rankingAvailable(await getUserRow(session.user.id))) {
    return NextResponse.json({ error: 'Ranking ainda não disponível.' }, { status: 503 });
  }

  await updateWhere('users', { ranking_opt_in: body.optIn, updated_at: new Date().toISOString() }, { id: session.user.id });
  return NextResponse.json({ ok: true, optIn: body.optIn });
}
