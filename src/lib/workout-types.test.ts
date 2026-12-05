import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workoutMinutesFromName } from '@/lib/calculations';
import {
  WORKOUT_TYPES,
  getWorkoutType,
  paceLabel,
  searchWorkoutTypes,
  visibleFields,
  workoutLogName,
} from '@/lib/workout-types';

test('ids antigos continuam existindo', () => {
  for (const v of ['musculação', 'corrida', 'caminhada', 'passos', 'ciclismo', 'hiit', 'funcional', 'cardio', 'esportes', 'tênis', 'pilates', 'outro']) {
    assert.ok(getWorkoutType(v), v);
  }
  assert.equal(new Set(WORKOUT_TYPES.map((t) => t.value)).size, WORKOUT_TYPES.length);
});

test('busca ignora acentos e acha por palavra-chave', () => {
  assert.ok(searchWorkoutTypes('natacao').some((t) => t.value === 'natação'));
  assert.ok(searchWorkoutTypes('jiu').some((t) => t.value === 'lutas'));
  assert.ok(searchWorkoutTypes('zumba').some((t) => t.value === 'dança'));
  assert.equal(searchWorkoutTypes('').length, WORKOUT_TYPES.length);
});

test('inclinação só aparece na esteira', () => {
  const corrida = getWorkoutType('corrida');
  assert.deepEqual(visibleFields(corrida, 'rua'), ['distance']);
  assert.deepEqual(visibleFields(corrida, 'esteira'), ['distance', 'incline']);
  assert.deepEqual(visibleFields(getWorkoutType('tênis'), 'dupla'), []);
});

test('ritmo por modalidade', () => {
  assert.equal(paceLabel('corrida', 5, 25), '5:00 /km · 12,0 km/h');
  assert.equal(paceLabel('natação', 1.5, 30), '2:00 /100m');
  assert.equal(paceLabel('remo', 2, 8), '2:00 /500m');
  assert.equal(paceLabel('ciclismo', 30, 60), '30,0 km/h');
  assert.equal(paceLabel('corrida', 0, 25), null);
});

test('nome do registro mantém o "· Nmin" lido pela hidratação', () => {
  const tenis = workoutLogName({ type: getWorkoutType('tênis'), format: 'dupla', minutes: 60 });
  assert.equal(tenis, '🎾 Tênis (dupla) · 60min');
  assert.equal(workoutMinutesFromName(tenis), 60);

  const outro = workoutLogName({ type: getWorkoutType('outro'), description: '20 min de escalada indoor', minutes: 45 });
  assert.equal(outro, '🔄 de escalada indoor · 45min');
  assert.equal(workoutMinutesFromName(outro), 45);
});
