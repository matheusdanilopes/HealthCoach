import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { aiErrorResponse } from '@/lib/ai';
import type { GroqPart } from '@/lib/groq';
import { analyzeMeal, mealParts } from '@/lib/food-analysis';

const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // decoded size

function base64ByteLength(base64: string): number {
  const len = base64.length;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((len * 3) / 4) - padding;
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: 'Não foi possível ler a requisição. A imagem pode ser grande demais ou os dados estão corrompidos.' },
        { status: 400 }
      );
    }

    let parts: GroqPart[];
    if (body.type === 'text') {
      if (!body.description?.trim()) {
        return NextResponse.json({ error: 'Missing description' }, { status: 400 });
      }
      parts = mealParts({ description: String(body.description), single: body.single === true });
    } else if (body.type === 'image') {
      if (!body.imageBase64 || typeof body.imageBase64 !== 'string') {
        return NextResponse.json({ error: 'Missing image' }, { status: 400 });
      }
      const mimeType = body.mimeType || 'image/jpeg';
      if (!ALLOWED_IMAGE_MIME_TYPES.includes(mimeType)) {
        return NextResponse.json(
          { error: 'Formato de imagem não suportado. Use JPG, PNG ou WEBP.' },
          { status: 400 }
        );
      }
      if (base64ByteLength(body.imageBase64) > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: 'Imagem muito grande. Tente uma foto com menor resolução.' },
          { status: 413 }
        );
      }
      parts = mealParts({
        description: typeof body.description === 'string' ? body.description.slice(0, 700) : '',
        image: { mimeType, data: body.imageBase64 },
      });
    } else {
      return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
    }

    const analysis = await analyzeMeal(parts);
    if (!analysis) {
      return NextResponse.json(
        { error: 'Não foi possível interpretar a resposta da IA. Tente novamente ou descreva a refeição com mais detalhes.' },
        { status: 500 }
      );
    }
    return NextResponse.json(analysis);
  } catch (err) {
    return aiErrorResponse(err, 'food-analyze', 'Erro ao analisar a refeição. Tente novamente.');
  }
}
