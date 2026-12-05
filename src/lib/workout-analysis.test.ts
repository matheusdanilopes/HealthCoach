import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  acsmMet,
  buildWorkoutFacts,
  confidenceFromRange,
  cyclingMet,
  estimateMaxHR,
  keytelKcal,
  normalizeRange,
  paceMet,
  rowingMet,
  rpeLevel,
  swimMet,
} from '@/lib/workout-analysis';

test('RPE e FC máxima', () => {
  assert.equal(rpeLevel(7), 2);
  assert.equal(rpeLevel(5), 1);
  assert.equal(rpeLevel(11), null);
  assert.equal(estimateMaxHR(30), 187);
});

test('Keytel: homem 30 anos, 75 kg, FC 140, 60 min', () => {
  const kcal = keytelKcal({ heartRate: 140, weightKg: 75, age: 30, sex: 'male', minutes: 60 });
  assert.ok(kcal && kcal > 770 && kcal < 785, String(kcal));
  assert.equal(keytelKcal({ heartRate: 70, weightKg: 75, age: 30, sex: 'male', minutes: 60 }), null);
});

test('ACSM: corrida a 10 km/h ≈ 10,5 MET; caminhada a 5 km/h ≈ 3,4 MET', () => {
  assert.equal(acsmMet('corrida', 10), 10.5);
  assert.equal(acsmMet('caminhada', 5), 3.4);
  assert.equal(acsmMet('tênis', 10), null);
});

test('RPE a 1 nível da intensidade declarada é coerente', () => {
  const facts = buildWorkoutFacts({
    workoutType: 'tênis', intensity: 'moderada', minutes: 60, rpe: 7, weightKg: 80,
  });
  assert.deepEqual(facts.contradictions, []);
  assert.ok(facts.lines.some((l) => l.includes('coerentes')));
  assert.ok(facts.lines.some((l) => l.includes('kcal = MET × 80')));
});

test('RPE a 2 níveis e velocidade impossível são contradições', () => {
  const facts = buildWorkoutFacts({
    workoutType: 'caminhada', intensity: 'leve', minutes: 30, rpe: 9, distanceKm: 10, weightKg: 70,
  });
  assert.equal(facts.contradictions.length, 2);
});

test('confiança pela faixa: ±10% alta, ±20% média, acima baixa', () => {
  assert.equal(confidenceFromRange(500, { min: 450, max: 550 }), 'alta');
  assert.equal(confidenceFromRange(500, { min: 440, max: 560 }), 'média');
  assert.equal(confidenceFromRange(500, { min: 400, max: 600 }), 'média');
  assert.equal(confidenceFromRange(500, { min: 390, max: 610 }), 'baixa');
  assert.equal(confidenceFromRange(500, { min: 450, max: 550 }, ['x']), 'média');
  assert.equal(confidenceFromRange(500, null), 'média');
});

test('faixa inválida ou que não contém a estimativa é descartada', () => {
  assert.deepEqual(normalizeRange(500, 560, 440), { min: 440, max: 560 });
  assert.equal(normalizeRange(500, 520, 600), null);
  assert.equal(normalizeRange(500, undefined, 600), null);
});

test('ACSM com inclinação: caminhada a 5 km/h e 10% ≈ 7,7 MET', () => {
  assert.equal(acsmMet('caminhada', 5, 10), 7.7);
  assert.equal(acsmMet('caminhada', 5, 0), 3.4);
});

test('MET pelo ritmo: ciclismo, natação e remo', () => {
  assert.equal(cyclingMet(15), 4.0);
  assert.equal(cyclingMet(20), 8.0);
  // 1500 m em 30 min = 2:00/100 m
  assert.equal(swimMet('crawl', 3), 8.3);
  assert.equal(swimMet('costas', 3), 7.0);
  assert.equal(swimMet('peito', 1.5), 5.3);
  // 2000 m em 8 min = 2:00/500 m → 15 km/h
  assert.equal(rowingMet(15), 8.5);
  assert.equal(paceMet('ciclismo', 'mtb', 20), null);
  assert.equal(paceMet('caminhada', 'trilha', 5), null);
  assert.equal(paceMet('remo', 'barco', 10), null);
});

test('natação: velocidade e ritmo entram nos fatos', () => {
  const facts = buildWorkoutFacts({
    workoutType: 'natação', format: 'crawl', minutes: 30, distanceKm: 1.5, weightKg: 70,
  });
  assert.deepEqual(facts.contradictions, []);
  assert.ok(facts.lines.some((l) => l.includes('ritmo de natação (crawl)') && l.includes('8.3')));
});

test('musculação: densidade de séries e séries impossíveis', () => {
  const ok = buildWorkoutFacts({ workoutType: 'musculação', minutes: 60, totalSets: 20, restStyle: 'longo', weightKg: 80 });
  assert.deepEqual(ok.contradictions, []);
  assert.ok(ok.lines.some((l) => l.includes('20 séries') && l.includes('3.0 min por série')));
  assert.ok(ok.lines.some((l) => l.includes('Descanso longo')));
  const bad = buildWorkoutFacts({ workoutType: 'musculação', minutes: 10, totalSets: 30, weightKg: 80 });
  assert.equal(bad.contradictions.length, 1);
});
