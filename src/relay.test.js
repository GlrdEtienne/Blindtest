import test from 'node:test';
import assert from 'node:assert/strict';
import { createReceiver, roomSecrets, slices } from './relay.js';

const frames = (list, start = 1) => list.map((f, i) => ({ ...f, seq: start + i }));

test('un gros message est découpé puis recollé', () => {
  const data = { texte: 'é'.repeat(250) };
  const sent = frames(slices('data', data, 100));
  assert.ok(sent.length > 1);
  const receive = createReceiver();
  const got = sent.map(receive);
  assert.deepEqual(got.at(-1), { kind: 'data', data });
  assert.ok(got.slice(0, -1).every((x) => x === null));
});

test('un doublon est ignoré, un morceau perdu ne casse pas la suite', () => {
  const receive = createReceiver();
  const [a] = frames(slices('data', 1));
  assert.deepEqual(receive(a), { kind: 'data', data: 1 });
  assert.equal(receive(a), null);
  const big = frames(slices('data', 'x'.repeat(30), 10), 2);
  receive(big[0]);
  assert.equal(receive(big[2]), null);
  const [next] = frames(slices('data', 2), 2 + big.length);
  assert.deepEqual(receive(next), { kind: 'data', data: 2 });
});

test('chiffrement : lisible dans la salle, illisible ailleurs', async () => {
  const a = await roomSecrets('timesup-ABCD');
  const b = await roomSecrets('timesup-ABCE');
  const sealed = await a.seal({ nom: 'Léa' });
  assert.deepEqual(await (await roomSecrets('timesup-ABCD')).unseal(sealed), { nom: 'Léa' });
  assert.equal(await b.unseal(sealed), null);
  assert.notEqual(a.topic, b.topic);
  assert.ok(!new TextDecoder().decode(sealed).includes('nom'));
});
