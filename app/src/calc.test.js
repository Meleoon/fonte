import { test } from 'node:test';
import assert from 'node:assert/strict';
import { e1rm, plates, warmup, bests, newRecords, workoutStats } from './calc.js';

test('1RM Epley', () => {
  assert.equal(e1rm(100, 1), 100);
  assert.equal(Math.round(e1rm(100, 10)), 133);
  assert.equal(e1rm(100, 20), 0);
});

test('disques', () => {
  assert.deepEqual(plates(100, 20, [25, 20, 15, 10, 5, 2.5, 1.25]), { plates: [25, 15], rest: 0 });
  assert.deepEqual(plates(61.5, 20, [20, 10, 5, 2.5, 1.25]), { plates: [20], rest: 1.5 });
  assert.equal(plates(15, 20, [20]).rest, -5);
});

test('échauffement', () => {
  assert.deepEqual(warmup(100, 20), [{ kg: 20, reps: 10 }, { kg: 40, reps: 8 }, { kg: 60, reps: 5 }, { kg: 80, reps: 3 }]);
  assert.deepEqual(warmup(30, 20), [{ kg: 20, reps: 10 }, { kg: 25, reps: 3 }]);
});

test('records et stats', () => {
  const w = { start: 0, end: 60000, exercises: [{ exId: 'a', sets: [{ type: 'w', kg: 200, reps: 1, done: true }, { type: 'n', kg: 100, reps: 5, done: true }] }] };
  const b = bests([w], 'a');
  assert.equal(b.kg, 100);
  assert.deepEqual(newRecords({ type: 'n', kg: 105, reps: 3, done: true }, b, 'kg'), ['kg']);
  assert.deepEqual(newRecords({ type: 'n', kg: 90, reps: 12, done: true }, b, 'kg'), ['1rm', 'vol']);
  assert.deepEqual(workoutStats(w), { volume: 500, sets: 1, duration: 60000 });
});

import { exerciseSeries, recordsOf, compareWorkouts } from './calc.js';
test('séries, records datés, comparaison', () => {
  const w = (t, sets) => ({ id: 'w' + t, start: t, exercises: [{ exId: 'a', name: 'A', sets: sets.map(([kg, reps]) => ({ type: 'n', kg, reps, done: true })) }] });
  const ws = [w(3, [[100, 5]]), w(1, [[90, 5], [90, 6]]), w(2, [[100, 3]])];
  const s = exerciseSeries(ws, 'a');
  assert.deepEqual(s.map(p => p.t), [1, 2, 3]);
  assert.equal(s[0].vol, 990);
  const r = recordsOf(s, ['kg', 'vol']);
  assert.deepEqual([r.kg.t, r.kg.v], [2, 100]); // 100 kg atteint d'abord le jour 2
  assert.deepEqual([r.vol.t, r.vol.v], [1, 990]);
  const c = compareWorkouts(ws[0], ws[1]);
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].a.kg, c[0].b.kg], [100, 90]);
});
