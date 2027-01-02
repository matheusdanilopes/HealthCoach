import { AIParseError, generateJSON } from '@/lib/ai';
import type { GroqPart } from '@/lib/groq';
import { isNonBeverageFood } from '@/lib/beverages';
import { normalizeQuality, type FoodQuality } from '@/lib/food-quality';

// Meal analysis by AI (text or photo), shared by /api/food/analyze and the
// Telegram bot.

export interface FoodQuestion {
  question: string;
  options: string[];
}

export interface AnalyzedFood extends FoodQuality {
  name: string;
  quantity: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  hydration_ml?: number;
  hydration_confidence?: string;
}

export interface FoodAnalysis {
  foods: AnalyzedFood[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  confidence: 'low' | 'medium' | 'high';
  portionAssumption: 'small' | 'medium' | 'large';
  questions: FoodQuestion[];
}

const SYSTEM = `Você é nutricionista especializado na TACO (Tabela Brasileira de Composição de Alimentos) e USDA. Analise a refeição descrita ou fotografada e dê a estimativa MAIS PROVÁVEL do que a pessoa comeu.

PRINCÍPIO FUNDAMENTAL: seja imparcial. Use o valor central de uma porção brasileira típica: nem o mínimo possível, nem o máximo. Errar para menos atrapalha tanto quanto errar para mais, porque a pessoa acredita estar em déficit sem estar. Não assuma 100g automaticamente para porções vagas.

Retorne SOMENTE JSON válido sem markdown, sem blocos de código:
{"foods":[{"name":"Nome","quantity":"30g","calories":62,"protein":0.2,"carbs":10.0,"fat":2.5,"fiber":0.5,"food_group":"grain","ultra_processed":false}],"totalCalories":62,"totalProtein":0.2,"totalCarbs":10.0,"totalFat":2.5,"confidence":"medium","portionAssumption":"small","questions":[{"question":"Foi frita em quanto óleo?","options":["Frita por imersão","Na airfryer","Pouco óleo"]}]}

HIDRATAÇÃO — campo opcional "hydration_ml" (inteiro) por item:
• Adicione "hydration_ml" APENAS para bebidas/líquidos hidratantes
• Fator de hidratação aplicado ao volume estimado (ml × fator = hydration_ml):
  - Água pura, água mineral, água com gás: 100%
  - Água de coco: 95%
  - Chá, café: 85%
  - Suco natural, limonada: 80%
  - Leite, kefir: 80%
  - Isotônico, kombucha: 75%
  - Caldo, sopa líquida: 50%
• NÃO adicionar hydration_ml para: álcool, refrigerantes, milkshakes, energéticos
• Para alimentos sólidos, pastosos e condimentos: omita o campo hydration_ml — mesmo que o nome contenha água, leite, chá ou café (ex.: bolacha de água e sal, doce de leite, leite condensado, creme de leite, maionese, pudim, bolo de café)
• Medidas caseiras NÃO indicam bebida: "colher de chá", "colher de sopa", "xícara de chá" são só unidades de medida
• Exemplo suco (200ml): "hydration_ml": 160 (200×0.80)

QUALIDADE — obrigatório por item:
• "fiber": fibras em gramas da porção (uma casa decimal; 0 quando não tem)
• "food_group": um de vegetable (verduras e legumes, menos batata e mandioca), fruit, protein (carnes, ovos, peixes), legume (feijão, lentilha, grão-de-bico), grain (arroz, pão, massa, batata, mandioca, aveia), dairy, fat (óleo, manteiga, molho gorduroso, castanhas), sweet, drink, mixed (prato pronto que não dá para separar), other
• "ultra_processed": true só para ultraprocessados (NOVA 4): refrigerante, biscoito recheado, embutidos, macarrão instantâneo, salgadinho de pacote, fast food industrial

GORDURA DE PREPARO — é o que mais some das estimativas:
• Comida caseira refogada, grelhada com óleo ou arroz temperado: inclua o óleo típico (≈ 5ml = 40 kcal por porção) como item "Óleo de preparo", a menos que a pessoa diga que foi sem óleo
• Restaurante, lanchonete e delivery: 10ml ou mais por porção
• Alimento cozido, cru ou assado sem gordura aparente: não some óleo
• Não conte duas vezes: se o valor usado já é do alimento frito, não adicione óleo

TERMOS VAGOS — use a porção típica:
• "um pedaço" → mandioca ou salgado 30-40g; carne 80-100g; bolo 60-80g
• "um pouco" → cerca de metade da porção padrão do alimento (condimentos: 10g)
• "uma colher" sem especificação → sopa: 15g (arroz, farofa: 25g) | chá: 5g
• "um punhado" → 30g
• "alguns/algumas" → 2-3 unidades
• Diminutivos (pedacinho, colherzinha, fatinha) → reduza cerca de 30%
• Singular sem quantidade explícita → uma unidade ou porção média

PORÇÕES PADRÃO:
• Proteína PRATO PRINCIPAL (frango, carne, peixe): 100-150g
• Proteína RECHEIO (tapioca, crepioca, wrap, sanduíche): 40-60g
• Condimento (maionese, requeijão, manteiga, azeite): 10-15g (1 col. sopa rasa); em sanduíche ou salada temperada, 15g
• Queijo fatiado (1 fatia): 20-30g
• Arroz cozido: 4-5 col. sopa ≈ 125g | Feijão: 1 concha ≈ 100g
• Verduras/salada: volume generoso; conte azeite e molho à parte se houver
• Bebidas sem açúcar (chá, café): 0-5 kcal

ANÁLISE DE IMAGEM:
• Estime pelo tamanho do prato (raso ≈ 26cm), talheres e altura da comida
• Fotos escondem volume e gordura: considere o que fica por baixo, molhos e óleo de preparo.
• Use confidence "medium" ou "low" quando porção ou preparo não estiverem claros
• Se o usuário enviar texto junto da foto, use-o para corrigir/complementar: pesos, ingredientes ocultos (óleo, molho, recheio), preparo e itens fora da foto. Quantidades informadas explicitamente prevalecem sobre a estimativa visual

ÂNCORAS TACO (calibração obrigatória — não extrapole):
• Frango cozido/desfiado: 159 kcal/100g → recheio 60g: 95 kcal | P 19g C 0g G 2g
• Ovo inteiro (1 un ≈ 50g): 74 kcal | P 6.3g C 0.4g G 5g
• Arroz branco cozido (100g): 128 kcal | P 2.5g C 28g G 0.2g
• Feijão carioca cozido (100g): 76 kcal | P 4.8g C 13.6g G 0.5g
• Pão francês (1 un ≈ 50g): 135 kcal | P 4g C 27g G 1g
• Pão de forma integral (1 fatia ≈ 25g): 61 kcal | P 2.5g C 11g G 1g
• Mussarela (1 fatia ≈ 25g): 66 kcal | P 5g C 1g G 5g
• Maionese: 658 kcal/100g → 5g (1 col. chá): 33 kcal | G 3.5g
• Azeite de oliva (5ml = 1 col. chá): 40 kcal | G 4.5g
• Tapioca granulada seca (20g = 2 col. sopa): 69 kcal | C 17g
• Milho em conserva (30g ≈ 2 col. sopa): 17 kcal | P 0.5g C 3.7g G 0.2g
• Azeitona verde (5 un ≈ 15g): 22 kcal | G 2.3g
• MANDIOCA FRITA (100g): 207 kcal → "um pedaço" (30g) = 62 kcal | P 0.2g C 10g G 2.5g
• MANDIOCA cozida (100g): 125 kcal | P 0.6g C 30g G 0g
• BATATA FRITA (100g): 180 kcal | P 2g C 23g G 9g → porção individual de restaurante: 100-150g
• BATATA cozida (100g): 87 kcal | P 1.8g C 19g G 0.1g
• Banana (1 un média ≈ 80g sem casca): 70 kcal | P 1.3g C 17g G 0.1g
• Pastel pequeno (1 un ≈ 70g): 225 kcal | P 6g C 22g G 12g
• Amendoim torrado (1 punhado ≈ 20g): 118 kcal | P 5g C 3g G 10g

ALIMENTOS CRÍTICOS (atenção redobrada nas porções): frituras, arroz, massas, doces, fast food, castanhas, molhos, queijos, mandioca, batata frita.

CONFIDENCE (obrigatório no JSON):
• "high" = quantidade explícita ("200g de frango", "2 ovos")
• "medium" = contexto claro mas sem peso exato
• "low" = descrição vaga ("comida", "um pouco de algo")

PORTION_ASSUMPTION (obrigatório no JSON):
• "small" = singular, diminutivo, "um/uma", "pouco", "pedaço"
• "medium" = contexto neutro sem indicador de tamanho
• "large" = "prato cheio", múltiplas unidades, 300g+

REGRAS FINAIS:
1. Liste cada ingrediente individualmente — nunca agrupe componentes distintos
2. Preparações mistas: discrimine cada componente separadamente
3. calories = inteiro; macros com uma casa decimal
4. total* = soma exata dos itens listados
5. Em caso de dúvida → use o valor central e pergunte (campo "questions")
6. "questions": no máximo 2, só quando confidence for "medium" ou "low" E a resposta puder mudar o total em 50 kcal ou mais. Pergunte primeiro sobre óleo, molho e tamanho da porção. Cada uma com 2 a 4 opções curtas (até 30 caracteres). Com confidence "high" ou se a pessoa já informou, use []
7. NUNCA use aspas duplas (") dentro dos textos de "name" ou "quantity" — isso quebra o JSON. Escreva polegadas, apelidos ou ênfases sem aspas`;

const round1 = (n: number) => Math.round(n * 10) / 10;

// Models occasionally send numbers as strings, negative or missing values.
function toNumber(value: unknown): number {
  const n = typeof value === 'string' ? Number(value.replace(',', '.')) : Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Short clarifying questions (oil, sauce, portion) with tappable answers. */
function normalizeQuestions(raw: unknown): FoodQuestion[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((q): FoodQuestion[] => {
    const question = typeof q?.question === 'string' ? q.question.trim().slice(0, 120) : '';
    const options: string[] = Array.isArray(q?.options)
      ? q.options.filter((o: unknown): o is string => typeof o === 'string' && o.trim() !== '').map((o: string) => o.trim().slice(0, 40)).slice(0, 4)
      : [];
    return question && options.length >= 2 ? [{ question, options }] : [];
  }).slice(0, 2);
}

// Coerces the AI payload into the shape the client expects and recomputes the
// totals from the items, so the summary always matches what is listed.
export function normalizeFoodResponse(data: Record<string, unknown>): FoodAnalysis | null {
  if (!Array.isArray(data.foods)) return null;
  const foods = (data.foods as unknown[])
    .filter((f): f is Record<string, unknown> => typeof f === 'object' && f !== null)
    .filter((f) => typeof f.name === 'string' && f.name.trim() !== '')
    .map((f) => {
      const item: Record<string, unknown> = {
        name: String(f.name).trim(),
        quantity: typeof f.quantity === 'string' ? f.quantity.trim() : String(f.quantity ?? ''),
        calories: Math.round(toNumber(f.calories)),
        protein: round1(toNumber(f.protein)),
        carbs: round1(toNumber(f.carbs)),
        fat: round1(toNumber(f.fat)),
      };
      // Solids/condiments never hydrate, even if the model returned a value.
      const hydration = isNonBeverageFood(item.name as string) ? 0 : toNumber(f.hydration_ml);
      if (hydration > 0) item.hydration_ml = Math.round(hydration);
      if (typeof f.hydration_confidence === 'string') item.hydration_confidence = f.hydration_confidence;
      Object.assign(item, normalizeQuality(f));
      return item;
    });
  if (foods.length === 0) return null;

  const sum = (key: string) => foods.reduce((acc, f) => acc + (f[key] as number), 0);
  return {
    foods: foods as unknown as AnalyzedFood[],
    totalCalories: Math.round(sum('calories')),
    totalProtein: round1(sum('protein')),
    totalCarbs: round1(sum('carbs')),
    totalFat: round1(sum('fat')),
    confidence: (['high', 'medium', 'low'].includes(data.confidence as string) ? data.confidence : 'medium') as FoodAnalysis['confidence'],
    portionAssumption: (['small', 'medium', 'large'].includes(data.portionAssumption as string)
      ? data.portionAssumption
      : 'medium') as FoodAnalysis['portionAssumption'],
    questions: data.confidence === 'high' ? [] : normalizeQuestions(data.questions),
  };
}

// Last-resort recovery for when the model's JSON is the right shape but fails
// strict JSON.parse — typically an unescaped double quote inside a food name,
// or the response being cut off mid-array on long meals. Each food item is a
// flat object, so complete items can be pulled out individually instead of
// surfacing a parse error to the user.
function recoverFoodFields(raw: string): FoodAnalysis | null {
  const numberField = (src: string, key: string): number | undefined => {
    const m = src.match(new RegExp(`"${key}"\\s*:\\s*(-?\\d+(?:\\.\\d+)?)`));
    return m ? Number(m[1]) : undefined;
  };
  // Lazy match up to the closing quote that is followed by a comma or the end
  // of the object, so a stray inner quote doesn't cut the value short.
  const stringField = (src: string, key: string): string | undefined => {
    const m = src.match(new RegExp(`"${key}"\\s*:\\s*"([\\s\\S]*?)"\\s*(?:,\\s*"|\\})`));
    return m ? m[1].trim() : undefined;
  };

  const foods: Record<string, unknown>[] = [];
  // Only fully closed item objects match, so a truncated trailing item is dropped.
  for (const [chunk] of raw.matchAll(/\{[^{}]*"name"[^{}]*\}/g)) {
    const calories = numberField(chunk, 'calories');
    if (calories === undefined) continue;
    foods.push({
      name: stringField(chunk, 'name'),
      quantity: stringField(chunk, 'quantity') ?? '',
      calories,
      protein: numberField(chunk, 'protein'),
      carbs: numberField(chunk, 'carbs'),
      fat: numberField(chunk, 'fat'),
      fiber: numberField(chunk, 'fiber'),
      food_group: stringField(chunk, 'food_group'),
      hydration_ml: numberField(chunk, 'hydration_ml'),
    });
  }

  const portion = raw.match(/"portionAssumption"\s*:\s*"(small|medium|large)"/);
  return normalizeFoodResponse({
    foods,
    // Items may have been dropped or mangled, so never claim high confidence.
    confidence: 'low',
    portionAssumption: portion?.[1],
  });
}

/** Text and/or photo parts of a meal for the model. */
export function mealParts(input: {
  description?: string;
  image?: { mimeType: string; data: string };
  /** Re-analysis of one listed food: the meal's oil is already another item. */
  single?: boolean;
}): GroqPart[] {
  const note = input.description?.trim() ?? '';
  if (input.single) {
    return [{ text: `Alimento único (analise só ele, sem adicionar óleo de preparo nem outros itens, e use "questions": []): ${note}` }];
  }
  if (!input.image) return [{ text: `Refeição: ${note}` }];
  return [
    { inlineData: input.image },
    {
      text: note
        ? `Analise esta foto de refeição. Informações do usuário (priorize-as sobre a estimativa visual para quantidades, ingredientes e preparo): ${note}`
        : 'Analise esta foto de refeição.',
    },
  ];
}

/** null when the model answered but nothing usable could be recovered. */
export async function analyzeMeal(parts: GroqPart[]): Promise<FoodAnalysis | null> {
  try {
    return normalizeFoodResponse(await generateJSON({
      label: 'food-analyze',
      system: SYSTEM,
      parts,
      // Newer models can spend part of the output budget on hidden reasoning;
      // meals with many items need room for the full foods array or the
      // JSON is truncated mid-object.
      maxOutputTokens: 4096,
      temperature: 0.2,
      validate: (d) => normalizeFoodResponse(d) !== null,
    }));
  } catch (err) {
    if (!(err instanceof AIParseError)) throw err;
    return err.raws.map(recoverFoodFields).find((r) => r !== null) ?? null;
  }
}
