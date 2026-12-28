import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { aiErrorResponse } from '@/lib/ai';
import { isUuid } from '@/lib/chat/recovery';
import { MAX_REVIEW_ITEMS } from '@/lib/food-review';
import { reviewFoodLogs } from '@/lib/food-review-data';

// Nina's review of foods just logged. The app asks for it once per saved meal,
// after the logs are stored, so saving never waits for the AI.

export const maxDuration = 45;

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const ids: unknown[] = Array.isArray(body?.ids) ? body.ids : [];
  if (ids.length === 0 || ids.length > MAX_REVIEW_ITEMS || !ids.every(isUuid)) {
    return NextResponse.json({ error: 'Invalid ids' }, { status: 400 });
  }

  try {
    return NextResponse.json({ reviews: await reviewFoodLogs(session.user.id, ids as string[]) });
  } catch (err) {
    return aiErrorResponse(err, 'food-review', 'Não foi possível avaliar agora.');
  }
}
