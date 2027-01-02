import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { isValidBarcode, parseProduct } from '@/lib/food-barcode';

const FIELDS = 'product_name,product_name_pt,brands,nutriments,nova_group,serving_quantity';

// GET ?code=789... — packaged food from Open Food Facts.
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const code = (new URL(req.url).searchParams.get('code') ?? '').replace(/\D/g, '');
  if (!isValidBarcode(code)) {
    return NextResponse.json({ error: 'Código inválido. Confira os números embaixo das barras.' }, { status: 400 });
  }
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`, {
      headers: { 'User-Agent': 'NutritionDiary/1.0' },
      signal: AbortSignal.timeout(8_000),
      next: { revalidate: 86_400 },
    });
    if (res.status !== 404 && !res.ok) throw new Error(`HTTP ${res.status}`);
    const product = res.ok ? parseProduct(code, (await res.json())?.product) : null;
    if (!product) {
      return NextResponse.json(
        { error: 'Produto não encontrado ou sem tabela nutricional. Tire uma foto do rótulo ou digite em Manual.' },
        { status: 404 },
      );
    }
    return NextResponse.json(product);
  } catch (err) {
    console.error('[barcode]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'A base de produtos não respondeu. Tente de novo ou use uma foto do rótulo.' }, { status: 502 });
  }
}
