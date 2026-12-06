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

import { weekStart, streaks, globalStats } from './calc.js';
test('semaines et régularité', () => {
  const day = (y, m, d, h = 18) => new Date(y, m - 1, d, h).getTime();
  assert.equal(weekStart(day(2026, 12, 6)), new Date(2026, 10, 30).getTime()); // dimanche 6 déc → lundi 30 nov
  assert.equal(weekStart(day(2026, 11, 30, 0)), new Date(2026, 10, 30).getTime());
  const w = ts => ({ start: ts, exercises: [] });
  // 3 semaines tenues (2 séances), une semaine ratée, puis 2 tenues, et semaine en cours à 1 séance
  const ws = [
    day(2026, 10, 5), day(2026, 10, 7), day(2026, 10, 12), day(2026, 10, 14), day(2026, 10, 19), day(2026, 10, 21),
    day(2026, 10, 27),
    day(2026, 11, 2), day(2026, 11, 4), day(2026, 11, 9), day(2026, 11, 11),
    day(2026, 11, 16)
  ].map(w);
  const now = day(2026, 11, 18);
  assert.deepEqual([streaks(ws, 2, now).current, streaks(ws, 2, now).best, streaks(ws, 2, now).thisWeek], [2, 3, 1]);
  assert.equal(streaks(ws, 1, now).current, 7); // la semaine du 26 oct compte avec n = 1
  assert.equal(streaks(ws, 2, day(2026, 11, 30)).current, 0); // semaine du 16 nov ratée → série cassée
});

test('stats globales et séries par muscle', () => {
  const w = { start: 0, end: 3600e3, pausedMs: 0, exercises: [{ exId: 'a', sets: [{ type: 'n', kg: 10, reps: 10, done: true }, { type: 'w', kg: 5, reps: 10, done: true }] }] };
  const s = globalStats([w, w], () => ({ muscle: 'pecs', secondary: ['triceps'] }), 14);
  assert.deepEqual([s.count, s.volume, s.sets, s.perWeek, s.byMuscle.pecs, s.byMuscle.triceps, s.avgDuration], [2, 200, 2, 1, 2, 1, 3600e3]);
});

import { safeUrl } from './calc.js';
test('liens vidéo : seuls http(s) passent', () => {
  assert.equal(safeUrl(' https://youtu.be/abc '), 'https://youtu.be/abc');
  for (const bad of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,x', 'youtube.com/x', '', null]) assert.equal(safeUrl(bad), null, String(bad));
});

test('suivi physique : saisie, courbes, réduction des photos', async () => {
  const { cleanMeasures, measureSeries, fitSize } = await import('./calc.js');
  assert.deepEqual(cleanMeasures({ poids: '81,35', taille: '', bras: '-3', gras: '200', cou: 'abc' }), { values: { poids: 81.4 }, bad: ['Masse grasse', 'Cou', 'Bras'] });
  const es = [{ date: 3, values: { poids: 80 } }, { date: 1, values: { poids: 82, taille: 90 } }, { date: 2, values: { poids: 81 }, deleted: true }];
  assert.deepEqual(measureSeries(es, 'poids'), [{ t: 1, v: 82 }, { t: 3, v: 80 }]);
  assert.deepEqual(measureSeries(es, 'taille'), [{ t: 1, v: 90 }]);
  assert.deepEqual(fitSize(4032, 3024, 1600), { w: 1600, h: 1200 });
  assert.deepEqual(fitSize(3024, 4032, 1600), { w: 1200, h: 1600 });
  assert.deepEqual(fitSize(800, 600, 1600), { w: 800, h: 600 });
});
