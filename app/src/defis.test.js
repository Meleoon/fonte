import test from 'node:test';
import assert from 'node:assert/strict';
import { CHALLENGES, TIERS, tierState, bestAttempt, repsAt, judge, haversine, addFix, distAt, pace } from './defis.js';

const ch = CHALLENGES[0];
const a = (x) => ({ id: Math.random().toString(), ch: ch.id, date: 1, times: [], ...x });

test('paliers : objectifs croissants, déblocage dans l’ordre', () => {
  for (const c of CHALLENGES) {
    assert.equal(c.targets.length, TIERS.length);
    for (let k = 1; k < c.targets.length; k++) assert.ok(c.targets[k] > c.targets[k - 1], c.id);
  }
  assert.equal(tierState([], ch.id).next, 0);
  const s = tierState([a({ tier: 0, won: true }), a({ tier: 1, won: false }), a({ tier: 2, won: true, deleted: true })], ch.id);
  assert.equal(s.next, 1);
  assert.equal(tierState(TIERS.map((_, i) => a({ tier: i, won: true })), ch.id).next, null);
  assert.equal(tierState([a({ tier: 0, won: true, ch: 'autre' })], ch.id).next, 0);
});

test('jugement et fantôme', () => {
  assert.deepEqual(judge(ch, 2, 30, null), { won: true, beatGhost: null });
  assert.deepEqual(judge(ch, 2, 29, { reps: 28 }), { won: false, beatGhost: true });
  assert.deepEqual(judge(ch, null, 28, { reps: 28 }), { won: null, beatGhost: false });
  const best = bestAttempt([a({ reps: 20, times: [1], date: 5 }), a({ reps: 25, times: [1], date: 9 }), a({ reps: 25, times: [1], date: 3 }), a({ reps: 40, deleted: true, times: [1] })], ch.id);
  assert.equal(best.date, 3);
  assert.equal(repsAt([1000, 2000, 3000], 2000), 2);
  assert.equal(repsAt([1000, 2000, 3000], 999), 0);
});

test('course : distance, filtres GPS, fantôme, allure', () => {
  const d = haversine({ lat: 48.8566, lon: 2.3522 }, { lat: 48.8576, lon: 2.3522 });
  assert.ok(Math.abs(d - 111.2) < 0.5, String(d));
  let st = { last: null, dist: 0, track: [], t0: 0 };
  st = addFix(st, { lat: 48.8566, lon: 2.3522, acc: 10, t: 0 });
  st = addFix(st, { lat: 48.8567, lon: 2.3522, acc: 80, t: 3000 }); // imprécis : ignoré
  assert.equal(st.dist, 0);
  st = addFix(st, { lat: 48.8576, lon: 2.3522, acc: 10, t: 30000 }); // 111 m en 30 s
  assert.equal(Math.round(st.dist), 111);
  assert.deepEqual(st.track, [[30, 111]]);
  const jump = addFix(st, { lat: 48.87, lon: 2.3522, acc: 10, t: 31000 }); // 1,4 km en 1 s : ignoré
  assert.equal(jump, st);
  assert.equal(distAt([[10, 50], [20, 120]], 15), 85);
  assert.equal(distAt([[10, 50], [20, 120]], 5), 25);
  assert.equal(distAt([[10, 50], [20, 120]], 99), 120);
  assert.equal(distAt([], 10), 0);
  assert.equal(pace(1500, 5000), '5:00 /km');
  assert.equal(pace(10, 20), '–');
});

test('course : temps à une distance, lignes piégées écartées', async () => {
  const { timeAt, okAttempt, okRun } = await import('./defis.js');
  assert.equal(timeAt([[100, 400], [200, 800]], 600), 150);
  assert.equal(timeAt([[100, 400]], 5000), null);
  assert.equal(okRun({ date: 1, sec: 10, dist: 50, track: [[5, 20]] }), true);
  assert.equal(okRun({ date: 1, sec: 10, dist: 50, track: [[5, 'x']] }), false);
  assert.equal(okRun({ date: 1, sec: 10, dist: 50, track: 'abc' }), false);
  assert.equal(okAttempt({ ch: 'pushups60', reps: 3, date: 1, times: [1, 2, 3] }), true);
  assert.equal(okAttempt({ ch: 'pushups60', reps: 3, date: 1, times: { length: 9e9 } }), false);
  assert.equal(okAttempt(null), false);
});
