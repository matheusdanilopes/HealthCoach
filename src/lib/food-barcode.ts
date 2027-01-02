import { normalizeQuality, type FoodQuality } from '@/lib/food-quality';

// Packaged food from Open Food Facts (open database), by barcode.

export interface BarcodeProduct extends Pick<FoodQuality, 'fiber' | 'ultra_processed'> {
  code: string;
  name: string;
  /** Per 100 g (or 100 ml). */
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servingG: number | null;
}

/** EAN-8, UPC-A or EAN-13 with a valid check digit. */
export function isValidBarcode(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

const num = (v: unknown) => {
  const n = Number(v);
  return v != null && v !== '' && Number.isFinite(n) && n >= 0 ? n : null;
};
const r1 = (n: number) => Math.round(n * 10) / 10;

/** null when the product has no name or no energy value (it can't be logged). */
export function parseProduct(code: string, raw: unknown): BarcodeProduct | null {
  const p = raw as Record<string, unknown> | null;
  if (!p) return null;
  const n = (p.nutriments ?? {}) as Record<string, unknown>;
  const kj = num(n['energy-kj_100g']) ?? num(n.energy_100g);
  const kcal = num(n['energy-kcal_100g']) ?? (kj != null ? kj / 4.184 : null);
  const title = [p.product_name_pt, p.product_name].find((s) => typeof s === 'string' && s.trim()) as string | undefined;
  // Above 900 kcal/100 g (pure fat) the crowd-sourced entry is wrong.
  if (!title || kcal == null || kcal > 905) return null;
  const brand = typeof p.brands === 'string' ? p.brands.split(',')[0].trim() : '';
  const name = title.trim();
  const nova = num(p.nova_group);
  const serving = num(p.serving_quantity);
  return {
    code,
    name: (brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${name} ${brand}` : name).slice(0, 120),
    calories: Math.round(kcal),
    protein: r1(num(n.proteins_100g) ?? 0),
    carbs: r1(num(n.carbohydrates_100g) ?? 0),
    fat: r1(num(n.fat_100g) ?? 0),
    fiber: normalizeQuality({ fiber: n.fiber_100g }).fiber,
    ultra_processed: nova == null ? null : nova === 4,
    servingG: serving != null && serving > 0 && serving <= 2000 ? r1(serving) : null,
  };
}

/** Nutrition for the amount eaten, in grams (or ml). */
export function portionOf(p: BarcodeProduct, grams: number) {
  const k = grams / 100;
  return {
    calories: Math.round(p.calories * k),
    protein: r1(p.protein * k),
    carbs: r1(p.carbs * k),
    fat: r1(p.fat * k),
    fiber: p.fiber == null ? null : r1(p.fiber * k),
  };
}
