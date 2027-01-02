import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { sql } from '@/lib/db';
import { createHealthToken } from '@/lib/health-sync-token';
import { isMissingSchema } from '@/lib/food-log';

// Personal key of the Apple Health shortcut: status, (re)create and revoke.

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const [row] = await sql`SELECT last_used_at FROM health_sync_tokens WHERE user_id = ${session.user.id}`;
    return NextResponse.json({ active: !!row, lastUsedAt: row?.last_used_at ?? null });
  } catch (err) {
    if (isMissingSchema(err)) return NextResponse.json({ error: 'Indisponível.' }, { status: 503 });
    throw err;
  }
}

export async function POST() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    return NextResponse.json({ token: await createHealthToken(session.user.id) });
  } catch (err) {
    console.error('[health-sync] token', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'Não foi possível criar a chave.' }, { status: 500 });
  }
}

export async function DELETE() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  await sql`DELETE FROM health_sync_tokens WHERE user_id = ${session.user.id}`;
  return NextResponse.json({ ok: true });
}
