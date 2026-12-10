import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankEntries, rankingDisplayName, rankingStanding, type RankingEntry } from '@/lib/ranking';

const e = (userId: string, name: string, xp: number): RankingEntry => ({
  userId, name, xp, level: 1, title: 'Iniciante', streak: 0,
});

test('display name: first name and last initial', () => {
  assert.equal(rankingDisplayName('Ana Souza Lima'), 'Ana L.');
  assert.equal(rankingDisplayName('  joão   pedro '), 'joão P.');
  assert.equal(rankingDisplayName('Maria'), 'Maria');
  assert.equal(rankingDisplayName(''), 'Usuário');
  assert.equal(rankingDisplayName(null), 'Usuário');
});

test('rank: by XP, equal XP shares the position', () => {
  const ranked = rankEntries([e('a', 'Ana', 100), e('b', 'Bia', 300), e('c', 'Caio', 100), e('d', 'Davi', 50)]);
  assert.deepEqual(ranked.map((r) => [r.userId, r.position]), [['b', 1], ['a', 2], ['c', 2], ['d', 4]]);
});

test('standing: in the middle, XP to pass the next one', () => {
  const list = [e('a', 'Ana', 500), e('b', 'Bia', 300), e('c', 'Caio', 100)];
  const s = rankingStanding(list, 'b')!;
  assert.equal(s.position, 2);
  assert.equal(s.total, 3);
  assert.deepEqual(s.ahead, { name: 'Ana', toPass: 201 });
  assert.equal(s.behind, null);
});

test('standing: leading shows the lead over the second', () => {
  const s = rankingStanding([e('a', 'Ana', 500), e('b', 'Bia', 300)], 'a')!;
  assert.equal(s.position, 1);
  assert.equal(s.ahead, null);
  assert.deepEqual(s.behind, { name: 'Bia', lead: 200 });
});

test('standing: tied at the top has no one ahead', () => {
  const s = rankingStanding([e('a', 'Ana', 500), e('b', 'Bia', 500), e('c', 'Caio', 10)], 'b')!;
  assert.equal(s.position, 1);
  assert.equal(s.ahead, null);
  assert.deepEqual(s.behind, { name: 'Caio', lead: 490 });
});

test('standing: alone in the ranking', () => {
  const s = rankingStanding([e('a', 'Ana', 0)], 'a')!;
  assert.equal(s.position, 1);
  assert.equal(s.total, 1);
  assert.equal(s.ahead, null);
  assert.equal(s.behind, null);
});

test('standing: live XP moves the user up', () => {
  const list = [e('a', 'Ana', 500), e('b', 'Bia', 300)];
  const s = rankingStanding(list, 'b', 520)!;
  assert.equal(s.position, 1);
  assert.deepEqual(s.behind, { name: 'Ana', lead: 20 });
});

test('standing: null when the user is not in the ranking', () => {
  assert.equal(rankingStanding([e('a', 'Ana', 1)], 'z'), null);
});
