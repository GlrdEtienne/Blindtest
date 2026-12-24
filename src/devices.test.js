import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultDevice, deviceKind, findDevice } from './devices.js';

const phone = { id: 'p', name: 'iPhone', type: 'Smartphone', is_active: false };
const speaker = { id: 's', name: 'Salon', type: 'Speaker', is_active: true };

test('le téléphone passe avant une enceinte active', () => {
  assert.equal(defaultDevice([speaker, phone]), phone);
});

test("une enceinte n'est jamais prise toute seule", () => {
  assert.equal(defaultDevice([speaker]), null);
  assert.equal(defaultDevice([]), null);
});

test('plusieurs téléphones : seulement celui qui est actif', () => {
  const other = { ...phone, id: 'p2', name: 'Pixel' };
  assert.equal(defaultDevice([phone, other]), null);
  const active = { ...other, is_active: true };
  assert.equal(defaultDevice([phone, active]), active);
});

test('un appareil non pilotable est ignoré', () => {
  assert.equal(defaultDevice([{ ...phone, is_restricted: true }]), null);
  assert.equal(defaultDevice([{ ...phone, id: null }]), null);
});

test("on retrouve l'appareil choisi même si son identifiant a changé", () => {
  const chosen = { id: 'ancien', name: 'iPhone', type: 'Smartphone' };
  assert.equal(findDevice([speaker, phone], chosen), phone);
  assert.equal(findDevice([speaker], chosen), null);
  assert.equal(findDevice([speaker], { id: null, name: null }), null);
});

test('type inconnu', () => {
  assert.equal(deviceKind('Truc').label, 'Appareil');
  assert.equal(deviceKind('Speaker').label, 'Enceinte');
});
