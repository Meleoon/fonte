import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serverUrl, chunk } from './sync.js';

test('synchro : adresse du serveur et paquets', () => {
  assert.equal(serverUrl(' https://fonte-sync.x.workers.dev/v1/ '), 'https://fonte-sync.x.workers.dev');
  assert.equal(serverUrl('http://localhost:8787'), 'http://localhost:8787');
  assert.equal(serverUrl('http://exemple.fr'), null, 'pas de http en clair hors local');
  assert.equal(serverUrl('javascript:alert(1)'), null);
  assert.equal(serverUrl('pas une adresse'), null);
  const rows = Array.from({ length: 450 }, (_, i) => ({ id: i }));
  assert.deepEqual(chunk(rows).map(c => c.length), [200, 200, 50]);
  assert.deepEqual(chunk([{ a: 'x'.repeat(600) }, { a: 'y'.repeat(600) }], 200, 1000).map(c => c.length), [1, 1]);
  assert.deepEqual(chunk([]), []);
});
