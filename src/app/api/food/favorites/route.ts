import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { insertInto, sql } from '@/lib/db';
import { isUuid } from '@/lib/chat/recovery';
import { isMealType, normalizeItems } from '@/lib/food-log';
import { mealName } from '@/lib/recent-meals';

const MAX_FAVORITES = 50;

// POST { meal_type, items, name? } — saves a meal to repeat later.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.user.id;

  const body = await req.json().catch(() => null);
  const items = normalizeItems(body?.items);
  if (!items || !isMealType(body?.meal_type)) {
    return NextResponse.json({ error: 'Refeição inválida.' }, { status: 400 });
  }
  const name = (typeof body.name === 'string' && body.name.trim() ? body.name.trim() : mealName(items)).slice(0, 80);
  try {
    const [{ count }] = await sql`SELECT count(*) AS count FROM favorite_meals WHERE user_id = ${userId}`;
    if (Number(count) >= MAX_FAVORITES) {
      return NextResponse.json({ error: `Limite de ${MAX_FAVORITES} favoritas. Remova uma para salvar outra.` }, { status: 409 });
    }
    const [row] = await insertInto('favorite_meals', {
      user_id: userId, name, meal_type: body.meal_type, items: JSON.stringify(items),
    }, { returning: 'id, name, meal_type' });
    return NextResponse.json(row);
  } catch (err) {
    console.error('[favorites]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'Não foi possível salvar a favorita.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const id = new URL(req.url).searchParams.get('id');
  if (!isUuid(id)) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
  await sql`DELETE FROM favorite_meals WHERE id = ${id} AND user_id = ${session.user.id}`;
  return NextResponse.json({ ok: true });
}
