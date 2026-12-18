import test from 'node:test';
import assert from 'node:assert/strict';
import { matchTitle, matchArtist, autoGrade, computePoints } from './scoring.js';

test('titres tolérants', () => {
  assert.ok(matchTitle('bohemian rapsody', 'Bohemian Rhapsody - Remastered 2011'));
  assert.ok(matchTitle('Get lucky', 'Get Lucky (feat. Pharrell Williams & Nile Rodgers)'));
  assert.ok(matchTitle("Ne me quitte pas", 'Ne me quitte pas'));
  assert.ok(matchTitle('alors on danse', 'Alors on danse - Radio Edit'));
  assert.ok(matchTitle('beatles', 'The Beatles') );
  assert.ok(!matchTitle('Get', 'Get Lucky'));
  assert.ok(!matchTitle('', 'Get Lucky'));
  assert.ok(!matchTitle('Hello', 'Help'));
});

test('artistes', () => {
  assert.ok(matchArtist('daft punk, pharrell', 'Daft Punk'));
  assert.ok(matchArtist('daft punk, pharrell', 'Pharrell Williams') === false);
  assert.ok(matchArtist('daft punk, pharrell williams', 'Pharrell Williams'));
  assert.ok(matchArtist('Simon and Garfunkel', 'Simon & Garfunkel'));
  assert.ok(matchArtist('stromae', 'Stromae'));
  assert.ok(matchArtist('Beyonce feat Jay Z', 'JAY-Z'));
  assert.ok(matchArtist('Beyonce feat Jay Z', 'Beyoncé'));
  assert.ok(matchArtist('angele', 'Angèle'));
  assert.ok(!matchArtist('drake', 'Dua Lipa'));
});

test('barème complet', () => {
  const track = { title: 'Get Lucky', artists: ['Daft Punk', 'Pharrell Williams', 'Nile Rodgers'], year: 2013 };
  const g = autoGrade({ title: 'get lucky', artists: 'daft punk & pharrell williams', year: '2012', t: 0 }, track);
  assert.deepEqual([g.title, g.main, g.feats, g.year], [true, true, 1, 'close']);
  const p = computePoints(g, 30000);
  assert.equal(p.total, 10 + 5 + 2 + 2 + 10);
  const late = computePoints(autoGrade({ title: 'x', artists: 'y', year: '2013', t: 15000 }, track), 30000);
  assert.equal(late.total, 5); // année seule, pas de bonus rapidité
});
