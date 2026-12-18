import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGame, leaderboard, mergeProfiles, profileKey } from './profiles.js';

test('profil retrouvé par prénom, accents et majuscules ignorés', () => {
  assert.equal(profileKey('Léa'), profileKey('lea '));
  assert.equal(profileKey('Jean Marc'), profileKey('jean-marc'));
});

test('stats cumulées sur plusieurs parties', () => {
  let p = applyGame({}, [
    { name: 'Julie', score: 50, titles: 3, artists: 2, rounds: 5 },
    { name: 'Max', score: 30, titles: 1, artists: 1, rounds: 5 },
  ]);
  p = applyGame(p, [
    { name: 'julie', score: 20, titles: 1, artists: 0, rounds: 5 },
    { name: 'Max', score: 40, titles: 2, artists: 2, rounds: 5 },
  ]);
  const julie = p[profileKey('Julie')];
  assert.deepEqual([julie.games, julie.wins, julie.points, julie.best, julie.titles], [2, 1, 70, 50, 4]);
  assert.equal(p.max.wins, 1);
  assert.deepEqual(leaderboard(p).map((x) => x.name), ['julie', 'Max']);
});

test('ex æquo : deux vainqueurs', () => {
  const p = applyGame({}, [
    { name: 'A', score: 10 },
    { name: 'B', score: 10 },
  ]);
  assert.equal(p.a.wins + p.b.wins, 2);
});

test('fusion de profils', () => {
  let p = applyGame({}, [{ name: 'Max', score: 10 }, { name: 'Maxime', score: 30 }]);
  p = mergeProfiles(p, 'max', 'maxime');
  assert.equal(p.max, undefined);
  assert.deepEqual([p.maxime.games, p.maxime.points, p.maxime.best], [2, 40, 30]);
});
