import test from 'node:test';
import assert from 'node:assert/strict';
import * as e from './engine.js';
import { computeStats, makeCard, mergeCards, mergeGames, activeCards, cardId } from './library.js';
import { THEMES } from './words.js';

const CARDS = ['Un', 'Deux', 'Trois', 'Quatre'].map((t) => ({ id: cardId(t), text: t }));

function game(n = 4) {
  const g = e.newGame('ABCD', 'Léa');
  for (let i = 1; i < n; i++) e.addPlayer(g, `p${i}`, `J${i}`);
  return g;
}

function playAll(g) {
  e.startTurn(g, 0);
  while (g.phase === 'turn') e.markFound(g, g.pile[0]);
  e.validateTurn(g);
}

test('paquet de base : pas de doublon, cartes assez courtes', () => {
  const all = Object.values(THEMES).flatMap((t) => t.words);
  const ids = all.map(cardId);
  assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), []);
  assert.ok(all.length > 600, String(all.length));
  assert.ok(all.every((w) => w.length <= 60));
});

test('les joueurs sont répartis dans les équipes', () => {
  assert.deepEqual(game(5).teams.map((t) => t.members.length), [3, 2]);
});

test('il faut 2 joueurs par équipe et assez de cartes', () => {
  const g = game(3);
  g.settings.words = 5;
  assert.match(e.startProblem(g, 100), /2 joueurs/);
  e.addPlayer(g, 'p3', 'J3');
  assert.match(e.startProblem(g, 4), /que 4 cartes/);
  assert.equal(e.startProblem(g, 100), null);
});

test('manche 1 : interdit de passer, manche 2 : autorisé', () => {
  const g = game();
  e.startGame(g, CARDS, { id: 'x' });
  e.startTurn(g, 0);
  const first = g.pile[0];
  e.passCard(g, first);
  assert.equal(g.pile[0], first);
  g.round = 2;
  e.passCard(g, first);
  assert.notEqual(g.pile[0], first);
  assert.equal(g.pile.length, 4);
});

test('toucher deux fois ne valide qu’une carte', () => {
  const g = game();
  e.startGame(g, CARDS, { id: 'x' });
  e.startTurn(g, 0);
  const id = g.pile[0];
  e.markFound(g, id);
  e.markFound(g, id);
  assert.equal(g.turn.found.length, 1);
});

test('mêmes cartes à chaque manche, mime optionnel', () => {
  for (const mime of [true, false]) {
    const g = game();
    g.settings.mime = mime;
    e.startGame(g, CARDS, { id: 'x' });
    const seen = [];
    for (;;) {
      seen.push([...g.pile].sort().join());
      playAll(g);
      if (g.phase === 'end') break;
      assert.equal(g.phase, 'roundEnd');
      e.nextRound(g);
    }
    assert.equal(seen.length, mime ? 3 : 2);
    assert.equal(new Set(seen).size, 1);
    assert.equal(g.teams.reduce((n, t) => n + e.total(t), 0), 4 * seen.length);
  }
});

test('chacun son tour dans son équipe, les équipes alternent', () => {
  const g = game(5);
  e.startGame(g, CARDS, { id: 'x', rng: () => 0 });
  const order = [];
  for (let i = 0; i < 6; i++) {
    order.push(e.currentPid(g));
    e.startTurn(g, 0);
    e.endTurn(g);
    e.validateTurn(g);
  }
  assert.deepEqual(order, ['host', 'p1', 'p2', 'p3', 'p4', 'p1']);
});

test('vérification : une carte décochée retourne dans la pile et rouvre la manche', () => {
  const g = game();
  e.startGame(g, CARDS, { id: 'x' });
  e.startTurn(g, 0);
  while (g.phase === 'turn') e.markFound(g, g.pile[0]);
  const id = g.turn.review[0].id;
  e.toggleReview(g, id);
  e.validateTurn(g);
  assert.equal(g.phase, 'ready');
  assert.deepEqual(g.pile, [id]);
});

test('vérification : la carte en cours peut être comptée', () => {
  const g = game();
  e.startGame(g, CARDS, { id: 'x' });
  e.startTurn(g, 0);
  const id = g.pile[0];
  e.endTurn(g);
  e.toggleReview(g, id);
  e.validateTurn(g);
  assert.equal(g.pile.length, 3);
  assert.ok(!g.pile.includes(id));
});

test('seul celui qui fait deviner voit la carte', () => {
  const g = game();
  e.startGame(g, CARDS, { id: 'x' });
  e.startTurn(g, 0);
  const cur = e.currentPid(g);
  for (const pid of Object.keys(g.players)) assert.equal(!!e.viewFor(g, pid).card, pid === cur);
  assert.ok(!JSON.stringify(e.viewFor(g, Object.keys(g.players).find((p) => p !== cur))).includes(g.cards[g.pile[0]]));
});

test('joueur sans téléphone : l’hôte tient les boutons', () => {
  const g = game(1);
  for (const n of ['a', 'b', 'c']) e.addPlayer(g, n, n, true);
  e.startGame(g, CARDS, { id: 'x' });
  for (let i = 0; i < 4; i++) {
    assert.ok(e.controls(g, 'host'));
    e.skipPlayer(g);
    g.turnTeam = i % 2;
  }
});

test('tirage : cartes perso d’abord, puis cartes jamais vues', () => {
  const customCards = [makeCard('Tonton Marcel', 'Léa', 1), makeCard('Le chat de Max', 'Max', 1)];
  const opts = { themes: ['animaux'], custom: 'first', customCards };
  const first = e.pickCards(opts, 10);
  assert.equal(first.length, 10);
  assert.deepEqual(first.slice(0, 2).map((c) => c.id).sort(), customCards.map((c) => c.id).sort());
  const seen = Object.fromEntries(first.map((c) => [c.id, 1]));
  assert.ok(e.pickCards(opts, 10, seen).every((c) => !seen[c.id]));
  assert.equal(e.pickCards({ ...opts, custom: 'only' }, 10).length, 2);
  assert.ok(!e.pickCards({ ...opts, custom: 'none' }, 200).some((c) => c.id === customCards[0].id));
});

test('cartes perso : fusion identique dans les deux sens, suppression gardée', () => {
  const a = mergeCards({}, [makeCard('Tonton', 'A', 1), makeCard('Mamie', 'A', 5)]);
  const b = mergeCards({}, [{ ...makeCard('tonton', 'B', 3), deleted: true }, makeCard('Papi', 'B', 2)]);
  const ab = mergeCards(a, Object.values(b));
  const ba = mergeCards(b, Object.values(a));
  assert.deepEqual(activeCards(ab), activeCards(ba));
  assert.deepEqual(activeCards(ab).map((c) => c.text), ['Mamie', 'Papi']);
  assert.deepEqual(mergeCards({}, [null, { text: '  ' }, 'x']), {});
});

test('stats : une partie reçue deux fois ne compte qu’une fois', () => {
  const g = game();
  g.settings.mime = false;
  e.startGame(g, CARDS, { id: 'partie1' });
  playAll(g);
  e.nextRound(g);
  playAll(g);
  const rec = e.gameRecord(g, 1);
  const stats = computeStats(mergeGames(mergeGames({}, [rec]), [rec]));
  assert.equal(stats.lea.games, 1);
  assert.equal(Object.values(stats).reduce((n, s) => n + s.found, 0), 8);
  assert.ok(Object.values(stats).some((s) => s.wins === 1 && s.best === 4));
});

test('1v1 : exactement 2 joueurs, chacun fait deviner l’autre et marque ses points', () => {
  const g = game(3);
  g.settings.words = 4;
  e.setDuel(g, true);
  assert.match(e.startProblem(g, 100), /2 joueurs exactement/);
  e.removePlayer(g, 'p1');
  assert.deepEqual(g.teams.map((t) => t.members), [['host'], ['p2']]);
  assert.equal(e.startProblem(g, 100), null);
  e.startGame(g, CARDS, { id: 'x', rng: () => 0 });
  assert.deepEqual([e.currentPid(g), e.guessers(g)], ['host', ['p2']]);
  e.startTurn(g, 0);
  e.markFound(g, g.pile[0]);
  e.endTurn(g);
  e.validateTurn(g);
  assert.deepEqual([e.currentPid(g), e.guessers(g)], ['p2', ['host']]);
  assert.deepEqual(g.teams.map(e.total), [1, 0]);
});

test('1v1 : un nouveau venu regarde, puis rejoint à la partie suivante', () => {
  const g = game(2);
  e.setDuel(g, true);
  e.startGame(g, CARDS, { id: 'x' });
  e.addPlayer(g, 'p9', 'Zoé');
  assert.ok(g.teams.every((t) => t.members.length === 1));
  assert.equal(e.viewFor(g, 'p9').card, null);
  assert.equal(e.gameRecord(g).players.length, 2);
  e.backToLobby(g);
  assert.equal(g.teams.flatMap((t) => t.members).length, 3);
});

test('entraînement : même manche à chaque tour, cartes trouvées écartées jusqu’à la fin du paquet', () => {
  const g = e.newTraining('Léa');
  g.trainingRound = 2;
  const turn = (n) => {
    e.readyTraining(g, CARDS);
    assert.equal(g.round, 2);
    e.startTurn(g, 0);
    const got = [];
    for (let i = 0; i < n; i++) {
      got.push(g.pile[0]);
      e.markFound(g, g.pile[0]);
    }
    e.endTurn(g);
    e.validateTurn(g);
    return got;
  };
  const seen = [...turn(3), ...turn(1)];
  assert.equal(new Set(seen).size, 4);
  assert.equal(turn(4).length, 4);
});

test('durée d’un tour : 45 s par défaut, réglable, 45 s pour une ancienne sauvegarde', () => {
  for (const [value, expected] of [[45, 45], [90, 90], [undefined, 45]]) {
    const g = game();
    assert.equal(g.settings.turnSec, 45);
    g.settings.turnSec = value;
    e.startGame(g, CARDS, { id: 'x' });
    e.startTurn(g, 1000);
    assert.equal(g.turn.endsAt, 1000 + expected * 1000);
    assert.equal(e.viewFor(g, 'host').turnSec, expected);
  }
});
