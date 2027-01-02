import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { sql } from '@/lib/db';
import { brazilNDaysAgo, brazilToday } from '@/lib/timezone';
import { isDate, isMealType, isMissingSchema, logMeal, normalizeItems } from '@/lib/food-log';
import { recentMeals, type LoggedFood, type RepeatableMeal } from '@/lib/recent-meals';

const PERIOD_DAYS = 30;

// GET ?meal=lunch&date=YYYY-MM-DD — meals that can be logged again in one tap.
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.user.id;

  const params = new URL(req.url).searchParams;
  const meal = params.get('meal');
  const date = params.get('date') ?? brazilToday();
  if (!isMealType(meal) || !isDate(date)) return NextResponse.json({ error: 'Parâmetros inválidos.' }, { status: 400 });

  const [rows, favorites] = await Promise.all([
    sql`
      SELECT * FROM food_logs
      WHERE user_id = ${userId} AND calories >= 0
        AND log_date >= ${brazilNDaysAgo(PERIOD_DAYS, date)} AND log_date < ${date}
      ORDER BY log_date DESC, created_at
    `,
    sql`
      SELECT id, name, meal_type, items FROM favorite_meals
      WHERE user_id = ${userId}
      ORDER BY (meal_type = ${meal}) DESC, created_at DESC LIMIT 20
    `.catch((err) => {
      if (isMissingSchema(err)) return [];
      throw err;
    }),
  ]);

  return NextResponse.json({
    ...recentMeals(rows as LoggedFood[], meal, brazilNDaysAgo(1, date)),
    favorites: (favorites as RepeatableMeal[]).map((f) => ({
      ...f,
      calories: f.items.reduce((s, i) => s + i.calories, 0),
    })),
  });
}

// POST { meal_type, log_date, items } — logs every food of the meal at once.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const items = normalizeItems(body?.items);
  const date = body?.log_date ?? brazilToday();
  if (!items || !isMealType(body?.meal_type) || !isDate(date)) {
    return NextResponse.json({ error: 'Refeição inválida.' }, { status: 400 });
  }
  try {
    return NextResponse.json({ logs: await logMeal(session.user.id, body.meal_type, date, items) });
  } catch (err) {
    console.error('[food-repeat]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'Não foi possível registrar. Tente novamente.' }, { status: 500 });
  }
}
