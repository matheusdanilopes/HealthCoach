import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { brazilToday } from '@/lib/timezone';
import { STEPS_BASELINE } from '@/lib/calculations';
import { computeSteps, saveSteps } from '@/lib/steps';

function parseSteps(value: unknown): number | null {
  const steps = Number(value);
  return Number.isInteger(steps) && steps > 0 && steps <= 200_000 ? steps : null;
}

// Preview: calculate the kcal for a step count without saving.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const steps = parseSteps(body?.steps);
  if (!steps) return NextResponse.json({ error: 'Quantidade de passos inválida.' }, { status: 400 });

  return NextResponse.json(await computeSteps(session.user.id, steps));
}

// Save: the day's steps entry replaces any earlier one for the same date.
export async function PUT(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.user.id;

  const body = await req.json().catch(() => null);
  const steps = parseSteps(body?.steps);
  if (!steps) return NextResponse.json({ error: 'Quantidade de passos inválida.' }, { status: 400 });
  const date = typeof body?.log_date === 'string' ? body.log_date : brazilToday();

  try {
    const saved = await saveSteps(userId, steps, date);
    if (!saved) {
      return NextResponse.json({ error: `Até ${STEPS_BASELINE.toLocaleString('pt-BR')} passos a caminhada já está no seu nível de atividade.` }, { status: 400 });
    }
    return NextResponse.json(saved);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
