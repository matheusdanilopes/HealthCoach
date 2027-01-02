import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findPatterns, normalizeCheckin, type Checkin, type MealTotal } from '@/lib/checkins';
import { mealFeedback, normalizeQuality } from '@/lib/food-quality';
import { isValidBarcode, parseProduct, portionOf } from '@/lib/food-barcode';
import { estimateGoal, parseTargetWeight, plannedWeeklyChange, targetWeightError } from '@/lib/goal-weight';
import { parseHealthSteps, parseHealthWeight } from '@/lib/health-sync';
import { LESSONS, lessonOfDay } from '@/lib/lessons';
import { ninaStage, ninaState } from '@/lib/nina-companion';
import { mealName, recentMeals, type LoggedFood } from '@/lib/recent-meals';
import { emptyDay, rewardTargets } from '@/lib/rewards';
import { normalizeItems } from '@/lib/food-log';
import { normalizeFoodResponse } from '@/lib/food-analysis';

// ── Quality ──

test('feedback: elogia proteína e sugere verdura no almoço', () => {
  const fb = mealFeedback([
    { calories: 250, protein: 40, food_group: 'protein', fiber: 0, ultra_processed: false },
    { calories: 200, protein: 4, food_group: 'grain', fiber: 2, ultra_processed: false },
  ], { mealType: 'lunch', proteinTarget: 120 });
  assert.match(fb.positives[0], /Boa proteína \(44 g\)/);
  assert.match(fb.suggestion ?? '', /salada ou legume/);
});

test('feedback: não aponta falta de verdura quando o grupo é desconhecido', () => {
  const fb = mealFeedback([{ calories: 600, protein: 45 }], { mealType: 'dinner', proteinTarget: 120 });
  assert.equal(fb.suggestion, null);
});

test('feedback: bebida sozinha não recebe sugestão e treino é ignorado', () => {
  assert.equal(mealFeedback([{ calories: 60, food_group: 'drink' }], { mealType: 'lunch' }).suggestion, null);
  assert.deepEqual(mealFeedback([{ calories: -300 }], { mealType: 'lunch' }), { positives: [], suggestion: null });
});

test('qualidade: valores inválidos viram desconhecidos', () => {
  assert.deepEqual(normalizeQuality({ fiber: '2,5', food_group: 'xis', ultra_processed: 'sim' }),
    { fiber: 2.5, food_group: null, ultra_processed: null });
  assert.equal(normalizeQuality({ fiber: '' }).fiber, null);
});

test('análise: perguntas só quando a confiança não é alta', () => {
  const base = {
    foods: [{ name: 'Frango', calories: 200, fiber: 0, food_group: 'protein', ultra_processed: false }],
    questions: [{ question: 'Quanto óleo?', options: ['Pouco', 'Muito'] }, { question: 'x', options: ['só uma'] }],
  };
  const r = normalizeFoodResponse({ ...base, confidence: 'medium' })!;
  assert.equal(r.questions.length, 1);
  assert.equal(r.foods[0].food_group, 'protein');
  assert.equal(normalizeFoodResponse({ ...base, confidence: 'high' })!.questions.length, 0);
});

// ── Repeat ──

const food = (log_date: string, food_name: string, calories = 100, meal_type: LoggedFood['meal_type'] = 'lunch'): LoggedFood => ({
  log_date, food_name, calories, meal_type, protein: 1, carbs: 1, fat: 1, hydration_ml: 0, fiber: null, food_group: null, ultra_processed: null,
});

test('repetir: separa ontem, agrupa iguais e ordena pelas mais repetidas', () => {
  const r = recentMeals([
    food('2027-01-01', 'Sopa'),
    food('2026-12-30', 'Arroz'), food('2026-12-30', 'Feijão'),
    food('2026-12-29', 'Pizza'),
    food('2026-12-28', 'feijão'), food('2026-12-28', 'Arroz'),
    food('2026-12-28', 'Café', 5, 'breakfast'),
  ], 'lunch', '2027-01-01');
  assert.equal(r.yesterday?.name, 'Sopa');
  assert.deepEqual(r.recent.map((m) => [m.name, m.times, m.calories]), [['Arroz e Feijão', 2, 200], ['Pizza', 1, 100]]);
});

test('repetir: nome sem a quantidade entre parênteses', () => {
  assert.equal(mealName([{ food_name: 'Arroz (100 g)' }, { food_name: 'Ovo' }, { food_name: 'Suco' }, { food_name: 'Pão' }]), 'Arroz, Ovo e mais 2');
});

test('itens: descarta treino, nome vazio e valores absurdos', () => {
  assert.equal(normalizeItems([{ food_name: 'x', calories: -10 }, { food_name: ' ', calories: 10 }, { food_name: 'y', calories: 9999 }]), null);
  assert.equal(normalizeItems([{ food_name: 'Ovo', calories: 74.4, user_id: 'outro' }])![0].calories, 74);
  assert.ok(!('user_id' in normalizeItems([{ food_name: 'Ovo', calories: 74, user_id: 'outro' }])![0]));
});

// ── Goal ──

test('meta: recusa IMC abaixo de 18,5 e aceita vazia', () => {
  assert.match(targetWeightError(45, 170) ?? '', /pelo menos 53,5 kg/);
  assert.equal(targetWeightError(60, 170), null);
  assert.equal(targetWeightError(parseTargetWeight(''), 170), null);
  assert.ok(targetWeightError(parseTargetWeight('abc'), 170));
});

test('meta: data pelo ritmo, limitada a 1% por semana', () => {
  const r = estimateGoal({ current: 80, target: 75, weeklyChangeKg: -0.5, today: '2027-01-01' });
  assert.deepEqual(r, { status: 'eta', remainingKg: 5, weeks: 10, date: '2027-03-12', capped: false });
  const fast = estimateGoal({ current: 80, target: 72, weeklyChangeKg: -3, today: '2027-01-01' });
  assert.ok(fast.status === 'eta' && fast.capped && fast.weeks === 10);
});

test('meta: sem data quando parado, no sentido contrário, ou já alcançada', () => {
  const at = (target: number, weeklyChangeKg: number | null) => estimateGoal({ current: 80, target, weeklyChangeKg, today: '2027-01-01' }).status;
  assert.equal(at(75, 0.4), 'off-pace');
  assert.equal(at(75, null), 'off-pace');
  assert.equal(at(80.2, -0.5), 'reached');
  assert.equal(at(84, 0.4), 'eta');
  assert.equal(plannedWeeklyChange(1700, 2250), -0.5);
});

// ── Nina ──

test('Nina: cresce com o nível e nunca fica triste', () => {
  assert.equal(ninaStage(1).stage.name, 'Broto');
  assert.equal(ninaStage(14).stage.name, 'Flor');
  assert.equal(ninaStage(50).next, null);
  const t = rewardTargets({ target_calories: 2000 } as never);
  for (let h = 0; h < 24; h++) {
    const s = ninaState(emptyDay('2027-01-01'), t, h);
    assert.ok(['calm', 'sleepy'].includes(s.mood));
    assert.doesNotMatch(s.line, /triste|fome|saudade|falhou/i);
  }
});

// ── Patterns ──

test('padrões: noite mais pesada sem lanche da tarde', () => {
  const meals: MealTotal[] = [];
  for (let d = 1; d <= 8; d++) {
    const date = `2026-12-0${d}`;
    meals.push({ date, meal: 'lunch', kcal: 600 }, { date, meal: 'dinner', kcal: d <= 4 ? 600 : 850 });
    if (d <= 4) meals.push({ date, meal: 'afternoon_snack', kcal: 200 });
  }
  const [p] = findPatterns(meals, []);
  assert.equal(p.id, 'snack-evening');
  assert.match(p.text, /250 kcal a mais/);
  // Three days on one side is too little.
  assert.equal(findPatterns(meals.filter((m) => m.date !== '2026-12-01'), []).length, 0);
});

test('padrões: pouca fome com tédio; humor bom não vira alerta', () => {
  const c = (hunger: number, mood: Checkin['mood'], i: number): Checkin => ({ log_date: `2026-12-1${i}`, meal_type: 'supper', hunger, satiety: null, mood });
  const list = [c(1, 'bored', 0), c(1, 'bored', 1), c(1, null, 2), c(3, 'calm', 3), c(2, 'calm', 4)];
  assert.match(findPatterns([], list)[0].title, /tédio/);
  assert.match(findPatterns([], list.map((x) => ({ ...x, mood: 'happy' as const })))[0].title, /às vezes come/);
  assert.equal(findPatterns([], list.slice(0, 4)).length, 0);
});

test('check-in vazio ou inválido é recusado', () => {
  assert.equal(normalizeCheckin({ hunger: 9, mood: 'x' }), null);
  assert.deepEqual(normalizeCheckin({ hunger: 2 }), { hunger: 2, satiety: null, mood: null });
});

// ── Barcode ──

test('código de barras: dígito verificador', () => {
  assert.ok(isValidBarcode('7891000100103'));
  assert.ok(!isValidBarcode('7891000100104'));
  assert.ok(isValidBarcode('96385074'));
  assert.ok(!isValidBarcode('123'));
});

test('código de barras: converte kJ, usa NOVA e calcula a porção', () => {
  const p = parseProduct('1', { product_name: 'Biscoito', brands: 'Marca, Outra', nova_group: 4, serving_quantity: '30', nutriments: { energy_100g: 2092, proteins_100g: 6 } })!;
  assert.deepEqual([p.name, p.calories, p.ultra_processed, p.servingG, p.fiber], ['Biscoito Marca', 500, true, 30, null]);
  assert.deepEqual(portionOf(p, 30), { calories: 150, protein: 1.8, carbs: 0, fat: 0, fiber: null });
  assert.equal(parseProduct('1', { product_name: 'Sem tabela', nutriments: {} }), null);
});

// ── Health sync ──

test('Atalhos: números em formatos diferentes', () => {
  assert.equal(parseHealthSteps('8.432'), 8432);
  assert.equal(parseHealthSteps('8,432 passos'), 8432);
  assert.equal(parseHealthSteps('8432,7'), 8433);
  assert.equal(parseHealthSteps(12000), 12000);
  assert.equal(parseHealthSteps(''), null);
  assert.equal(parseHealthWeight('78,45 kg'), 78.5);
  assert.equal(parseHealthWeight('0'), null);
});

test('lições: ids únicos, e nenhuma quando todas foram lidas', () => {
  assert.equal(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length);
  const read = LESSONS.slice(1).map((l) => l.id);
  assert.equal(lessonOfDay('2027-01-02', read)?.id, LESSONS[0].id);
  assert.equal(lessonOfDay('2027-01-02', LESSONS.map((l) => l.id)), null);
});
