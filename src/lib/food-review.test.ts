import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_NOTE_CHARS, REVIEW_SYSTEM, buildReviewPrompt, parseReview, type ReviewFood } from './food-review';
import { rewardTargets } from './rewards';

const food = (id: string, food_name: string, calories: number, protein = 0): ReviewFood =>
  ({ id, food_name, meal_type: 'lunch', calories, protein, carbs: 10, fat: 5 });
const targets = rewardTargets({ target_calories: 1800, target_protein_g: 120 });

test('prompt: totais do dia, saldo com crédito do treino e véspera', () => {
  const items = [food('a', 'Frango', 200, 40)];
  const prompt = buildReviewPrompt({
    items,
    day: [food('b', 'Pão', 300, 8), ...items, food('w', 'Corrida', -200)],
    previousDay: [food('c', 'Pizza', 2100, 60)],
    targets, mealLabel: 'Almoço', time: '12:30',
  });
  assert.match(prompt, /Meta: 1800 kcal, P120/);
  assert.match(prompt, /1\. Frango: 200, P40 C10 G5/);
  assert.match(prompt, /400 kcal líquidas, P48 C20 G10; restam 1400 kcal/);
  assert.match(prompt, /Outros do dia: Pão 300$/m);
  assert.match(prompt, /Véspera: 2100 kcal líquidas.*Pizza 2100/);
});

test('prompt: meta estourada, véspera vazia e dia passado', () => {
  const items = [food('a', 'Rodízio', 2000)];
  const prompt = buildReviewPrompt({ items, day: items, previousDay: [], targets, mealLabel: 'Jantar', time: null });
  assert.match(prompt, /passou 200 kcal/);
  assert.match(prompt, /Véspera: sem registro/);
  assert.match(prompt, /dia passado/);
  assert.doesNotMatch(prompt, /Outros do dia/);
});

test('prompt continua curto mesmo em dias cheios', () => {
  const many = (p: string) => Array.from({ length: 40 }, (_, i) => food(`${p}${i}`, `Alimento ${'x'.repeat(200)}`, 50 + i));
  const items = many('i').slice(0, 3);
  const prompt = buildReviewPrompt({ items, day: [...items, ...many('d')], previousDay: many('v'), targets, mealLabel: 'Almoço', time: '12:30' });
  assert.ok(prompt.length < 1300, `${prompt.length}`);
  assert.ok(REVIEW_SYSTEM.length < 1100, `${REVIEW_SYSTEM.length}`);
});

test('parseReview exige um selo válido por item e uma frase', () => {
  assert.deepEqual(parseReview({ ratings: ['good', 'ok'], note: ' Boa \n escolha ' }, 2), { ratings: ['good', 'ok'], note: 'Boa escolha' });
  assert.equal(parseReview({ ratings: ['good'], note: 'x' }, 2), null);
  assert.equal(parseReview({ ratings: ['ruim'], note: 'x' }, 1), null);
  assert.equal(parseReview({ ratings: ['ok'], note: ' ' }, 1), null);
  assert.equal(parseReview(null, 1), null);
  const long = parseReview({ ratings: ['ok'], note: 'palavra '.repeat(60) }, 1)!;
  assert.ok(long.note.length <= MAX_NOTE_CHARS && long.note.endsWith('palavra…'));
});
