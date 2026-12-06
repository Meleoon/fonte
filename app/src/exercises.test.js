import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, MUSCLES, EQUIPMENT, TYPES, search } from './exercises.js';

test('bibliothèque : intégrité', () => {
  assert.ok(LIBRARY.length >= 280 && LIBRARY.length <= 320, `taille ${LIBRARY.length}`);
  const ids = new Set(), names = new Set();
  for (const e of LIBRARY) {
    assert.ok(/^[a-z0-9-]+$/.test(e.id), `id ${e.id}`);
    assert.ok(!ids.has(e.id), `id en double ${e.id}`); ids.add(e.id);
    assert.ok(!names.has(e.name), `nom en double ${e.name}`); names.add(e.name);
    assert.ok(MUSCLES[e.muscle], `muscle ${e.id}`);
    for (const m of e.secondary) assert.ok(MUSCLES[m] && m !== e.muscle, `secondaire ${e.id} ${m}`);
    assert.ok(EQUIPMENT[e.equipment], `équipement ${e.id}`);
    assert.ok(TYPES[e.type], `type ${e.id}`);
    assert.ok(e.desc.length > 30 && !e.desc.includes("'"), `consigne ${e.id}`);
  }
  // Les identifiants de la première bibliothèque ne doivent jamais disparaître (historique, synchro, API).
  for (const id of ['bench-bb', 'squat', 'deadlift', 'pullup', 'plank', 'treadmill', 'bike', 'hip-thrust', 'calf-seated']) assert.ok(ids.has(id), id);
  for (const k of Object.keys(MUSCLES)) assert.ok(LIBRARY.some(e => e.muscle === k), `aucun exercice pour ${k}`);
});

test('recherche par nom, alias anglais et muscle', () => {
  assert.ok(search(LIBRARY, 'romanian').some(e => e.id === 'rdl'));
  assert.ok(search(LIBRARY, 'developpe incline').some(e => e.id === 'incline-bb'));
  assert.ok(search(LIBRARY, 'ischio').length >= 10);
  assert.ok(search(LIBRARY, '', 'g:Épaules').length >= 30);
});
