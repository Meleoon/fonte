import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toNote, epley, ageAt, bandOf, valueOf, thresholds, rankIdx, progress, rate, evaluate, series, stale } from './ranks.js';

const B = JSON.parse(readFileSync(new URL('./baremes.json', import.meta.url)));
const T = id => B.tests.find(t => t.id === id);
const man = { sex: 'M', birth: '1998-01' };
const D = new Date(2026, 5, 1).getTime();
let n = 0;
const e = (test, x, date = D) => ({ id: 'e' + n++, test, date, updatedAt: 1, ...x });
const rk = (test, v, p = man) => rate(B, p, e(test, test === 'bench' || test === 'squat' || test === 'deadlift' ? { kg: v * 80, reps: 1, bw: 80 } : { value: v })).rank;

test('barèmes : forme du JSON', () => {
  assert.equal(B.competences.reduce((a, c) => a + c.weight, 0), 100);
  for (const t of B.tests) {
    assert.equal(t.t.length, 6, t.id);
    assert.ok(B.competences.some(c => c.id === t.comp), t.id);
    for (let k = 1; k < 6; k++) assert.ok(t.dir === 'down' ? t.t[k] < t.t[k - 1] : t.t[k] > t.t[k - 1], t.id + ' seuils ordonnés');
    for (const s in t.adj) assert.deepEqual(Object.keys(t.adj[s]), B.bands.map(b => b[2]), t.id + ' ' + s);
  }
});

test('arrondi, Epley, âge, tranche', () => {
  assert.equal(toNote(3.85), 4);
  assert.equal(toNote(3.5), 4);
  assert.equal(toNote(3.49), 3);
  assert.equal(toNote(4.4999999999), 5); // 4,50 après arrondi au centième
  assert.equal(epley(100, 1), 100);
  assert.equal(epley(100, 3), 110);
  assert.equal(epley(100, 11), null);
  assert.equal(epley(0, 5), null);
  assert.equal(ageAt('1998-06', new Date(2026, 4, 31).getTime()), 27);
  assert.equal(ageAt('1998-06', new Date(2026, 5, 1).getTime()), 28);
  assert.equal(ageAt('', D), null);
  assert.equal(bandOf(B, 17), null);
  assert.equal(bandOf(B, 29), '18-29');
  assert.equal(bandOf(B, 30), '30-39');
  assert.equal(bandOf(B, 64), '50+');
});

test('valeurs exactement sur un seuil (homme 18-29)', () => {
  assert.deepEqual([0.74, 0.75, 1, 1.25, 1.5, 1.75, 2.5].map(v => rk('bench', v)), ['E', 'D', 'C', 'B', 'A', 'S', 'S']);
  assert.deepEqual([2, 3, 5, 6, 9, 10, 14, 15, 19, 20].map(v => rk('pullups', v)), ['E', 'D', 'D', 'C', 'C', 'B', 'B', 'A', 'A', 'S']);
  assert.deepEqual([9, 10, 34, 35, 69, 70].map(v => rk('pushups', v)), ['E', 'D', 'C', 'B', 'A', 'S']);
  assert.deepEqual([0, 1, 3, 4, 10, 11].map(v => rk('muscleups', v)), ['E', 'D', 'C', 'B', 'A', 'S']);
  assert.deepEqual([24.9, 25, 64, 65].map(v => rk('vjump', v)), ['E', 'D', 'A', 'S']);
  assert.deepEqual([1.49, 1.5, 2.69, 2.7].map(v => rk('bjump', v)), ['E', 'D', 'A', 'S']);
});

test('temps : sens inverse, bornes exactes, chrono main', () => {
  assert.deepEqual([16, 15.99, 14.5, 14.49, 11.5, 11.49].map(v => rk('run100', v)), ['E', 'D', 'D', 'C', 'A', 'S']);
  assert.deepEqual([80, 79.99, 52, 51.99].map(v => rk('run400', v)), ['E', 'D', 'A', 'S']);
  assert.deepEqual([1800, 1799, 1080, 1079].map(v => rk('run5k', v)), ['E', 'D', 'A', 'S']);
  assert.deepEqual([3900, 3899, 2280, 2279].map(v => rk('run10k', v)), ['E', 'D', 'A', 'S']);
  assert.equal(valueOf(T('run100'), { value: 11.3, hand: true }), 11.54);
  assert.equal(rate(B, man, e('run100', { value: 11.3, hand: true })).rank, 'A');
});

test('force : rapport au poids de corps, 1RM estimé', () => {
  assert.equal(valueOf(T('squat'), { kg: 100, reps: 5, bw: 80 }), 1.46); // 116,7 / 80
  assert.equal(valueOf(T('squat'), { kg: 100, reps: 12, bw: 80 }), null);
  assert.equal(rate(B, man, e('squat', { kg: 100, reps: 12, bw: 80 })).reason, 'Résultat invalide');
});

test('profil : âge, sexe, barème choisi', () => {
  const kid = { sex: 'M', birth: '2010-01' };
  assert.equal(rate(B, kid, e('pushups', { value: 40 })).reason, 'Pas de rang avant 18 ans');
  assert.equal(rate(B, {}, e('pushups', { value: 40 })).reason, 'Profil incomplet');
  const woman = { sex: 'F', birth: '1998-01' };
  assert.equal(rate(B, woman, e('pushups', { value: 40 })).reason, 'Pas de barème pour ce profil');
  // Femme 18-29, squat : seuils × 0,75 → B = 1,13
  assert.equal(rate(B, woman, e('squat', { kg: 90, reps: 1, bw: 80 })).rank, 'B');
  assert.equal(rate(B, { sex: 'X', bareme: 'F', birth: '1998-01' }, e('squat', { kg: 90, reps: 1, bw: 80 })).rank, 'B');
  // Homme 45 ans, 5 km : seuils × 1,1 → D < 33:00
  assert.equal(rate(B, { sex: 'M', birth: '1981-01' }, e('run5k', { value: 1900 })).rank, 'D');
});

test('progression continue', () => {
  const t = thresholds(T('bench'), 'M', '18-29');
  assert.deepEqual(progress(T('bench'), t, 1.4, rankIdx(T('bench'), t, 1.4)), { pct: 60 });
  assert.deepEqual(progress(T('bench'), t, 2.1, 5), { beyond: 20 });
  const r = thresholds(T('run100'), 'M', '18-29');
  assert.deepEqual(progress(T('run100'), r, 13, rankIdx(T('run100'), r, 13)), { pct: 50 }); // B : 13,5 → 12,5
  assert.deepEqual(progress(T('run100'), r, 20, 0), { pct: 0 });
});

// A5, B4, C3, B4, C3 → 3,85 → B
const full = [
  e('bench', { kg: 120, reps: 1, bw: 80 }), // 1,5 → A
  e('pullups', { value: 10 }),               // B
  e('vjump', { value: 35 }),                 // C
  e('run100', { value: 13 }),                // B
  e('run5k', { value: 1600 })                // C
];

test('rang global : exemple 3,85 → B', () => {
  const ev = evaluate(B, man, full);
  assert.deepEqual(Object.values(ev.comps).map(c => c.rank), ['A', 'B', 'C', 'B', 'C']);
  assert.equal(ev.global.score, 3.85);
  assert.equal(ev.global.rank, 'B');
  assert.equal(ev.global.partial, false);
});

test('S bloqué à A si une compétence est sous B, ou s’il en manque', () => {
  const s = [e('bench', { kg: 160, reps: 1, bw: 80 }), e('pullups', { value: 25 }), e('vjump', { value: 70 }), e('run100', { value: 11 }), e('run5k', { value: 1000 })];
  assert.equal(evaluate(B, man, s).global.rank, 'S');
  // vitesse C (poids 15) : (6×85 + 3×15) / 100 = 5,55 → 6, bloqué à A
  const ev = evaluate(B, man, [...s, e('run100', { value: 14 }, D + 1)]);
  assert.equal(ev.global.score, 5.55);
  assert.equal(ev.global.rank, 'A');
  assert.match(ev.global.capped, /sous B/);
  const part = evaluate(B, man, s.slice(0, 4));
  assert.equal(part.global.rank, 'A');
  assert.match(part.global.capped, /5 compétences/);
});

test('tests et compétences manquants : pondérations redistribuées', () => {
  const ev = evaluate(B, man, [full[0], full[1]]); // A (25) et B (20) → (5×25 + 4×20) / 45 = 4,56
  assert.equal(ev.global.score, 4.56);
  assert.equal(ev.global.rank, 'A');
  assert.equal(ev.global.n, 2);
  assert.equal(ev.comps.vitesse, null);
  assert.equal(evaluate(B, man, []).global, null);
  // compétence à 2 tests : moyenne arrondie (A5 + B4 → 4,5 → A)
  assert.equal(evaluate(B, man, [full[0], e('squat', { kg: 120, reps: 1, bw: 80 })]).comps.force.rank, 'A');
  // test supprimé ignoré, dernier résultat utilisé, record conservé
  const ev2 = evaluate(B, man, [e('pullups', { value: 20 }, D - 1), e('pullups', { value: 8 }), { ...e('pullups', { value: 30 }, D + 5), deleted: true }]);
  assert.equal(ev2.tests.pullups.rank, 'C');
  assert.equal(ev2.tests.pullups.best, 20);
});

test('un seuil modifié dans le JSON change le rang', () => {
  assert.equal(evaluate(B, man, full).tests.pullups.rank, 'B');
  const B2 = structuredClone(B);
  B2.tests.find(t => t.id === 'pullups').t[3] = 11;
  assert.equal(evaluate(B2, man, full).tests.pullups.rank, 'C');
});

test('historique et retest', () => {
  const s = series(B, man, [e('pullups', { value: 12 }, D + 90 * 864e5), e('pullups', { value: 8 })], 'pullups');
  assert.deepEqual(s.map(p => [p.rank, p.y]), [['C', 3.5], ['B', 4.4]]);
  const ev = evaluate(B, man, [e('pullups', { value: 8 }), e('run5k', { value: 1500 }, D + 80 * 864e5)]);
  assert.deepEqual(stale(ev, 12, D + 85 * 864e5), ['pullups']);
});

test('saisie : nombres, temps, contrôle des résultats', async () => {
  const { parseNum, parseTime, fmtValue, checkEntry } = await import('./ranks.js');
  assert.equal(parseNum('12,8'), 12.8);
  assert.equal(parseNum('-3'), null);
  assert.equal(parseNum('1e3'), null);
  assert.equal(parseTime('24:30'), 1470);
  assert.equal(parseTime('1:02:30'), 3750);
  assert.equal(parseTime('12,85'), 12.85);
  assert.equal(parseTime('24:75'), null);
  assert.equal(parseTime('abc'), null);
  assert.equal(parseTime('::5'), null);
  assert.equal(fmtValue(T('run5k'), 1470), '24:30');
  assert.equal(fmtValue(T('run10k'), 3750), '1:02:30');
  assert.equal(fmtValue(T('run100'), 12.8), '12,8 s');
  assert.equal(fmtValue(T('bench'), 1.5), '1,5 × PDC');
  assert.equal(checkEntry(T('bench'), { date: D, kg: 100, reps: 3, bw: 80 }, D), null);
  assert.match(checkEntry(T('bench'), { date: D, kg: 100, reps: 12, bw: 80 }, D), /10/);
  assert.match(checkEntry(T('bench'), { date: D, kg: 100, reps: 1, bw: 20 }, D), /Poids/);
  assert.match(checkEntry(T('pullups'), { date: D, value: 2.5 }, D), /entier/);
  assert.match(checkEntry(T('run100'), { date: D, value: 3 }, D), /hors/);
  assert.match(checkEntry(T('run100'), { date: D + 9e9, value: 13 }, D), /Date/);
});

test('exercices conseillés : présents dans la bibliothèque', async () => {
  const { LIBRARY } = await import('./exercises.js');
  const ids = new Set(LIBRARY.map(x => x.id));
  for (const c of B.competences) for (const id of c.ex) assert.ok(ids.has(id), id);
  for (const t of B.tests) if (t.exId) assert.ok(ids.has(t.exId), t.exId);
});

test('percentile OpenPowerlifting', async () => {
  const { percentile } = await import('./ranks.js');
  const P = JSON.parse(readFileSync(new URL('./opl.json', import.meta.url)));
  for (const s in P.p) for (const b in P.p[s]) for (const l in P.p[s][b]) {
    const p = P.p[s][b][l];
    assert.equal(p.length, 99);
    for (let k = 1; k < 99; k++) assert.ok(p[k] >= p[k - 1], `${s} ${b} ${l} trié`);
    assert.ok(P.n[s][b][l] > 1000);
  }
  const p = P.p.M['18-29'].squat;
  assert.equal(percentile(P, 'M', '18-29', 'squat', p[49]).pct >= 50, true);
  assert.equal(percentile(P, 'M', '18-29', 'squat', 0.1).pct, 0);
  assert.equal(percentile(P, 'M', '18-29', 'squat', 9).pct, 99);
  assert.equal(percentile(P, 'M', '18-29', 'pullups', 1), null);
  assert.equal(percentile(P, 'M', '18-29', 'squat', null), null);
});
