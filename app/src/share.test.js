import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildShare, encodeShare, decodeShare, parseShare, validateShare, codeFrom, MAX_CODE } from './share.js';
import { LIBRARY } from './exercises.js';

const CUSTOM = { id: '3f2a9c1e-0000-4000-8000-000000000001', name: 'Mon curl maison', alias: '', muscle: 'biceps', secondary: ['avant_bras'], equipment: 'autre', type: 'kg', desc: 'Un exercice à moi.', video: 'https://exemple.fr/v', custom: true };
const ROUTINE = {
  id: 'x', name: 'Haut A', note: 'Ligne 1\nLigne 2', folderId: 'dossier-perso', order: 3,
  exercises: [
    { key: 'k1', exId: LIBRARY[0].id, rest: 120, ss: 'g1', sets: [{ type: 'w', kg: 40, reps: 10, sec: null }, { type: 'n', kg: 62.5, reps: 8, sec: null }] },
    { key: 'k2', exId: CUSTOM.id, rest: 60, ss: 'g1', sets: [{ type: 'n', kg: 12, reps: 12, sec: null }] }
  ]
};
const payload = () => buildShare(ROUTINE, [...LIBRARY, CUSTOM]);
const rejects = (d, msg) => assert.throws(() => validateShare(d), Error, msg);

test('aller-retour lien : la routine revient identique, sans données privées', async () => {
  const code = await encodeShare(payload());
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  const r = await decodeShare(codeFrom(`https://meleoon.github.io/fonte/#r=${code}`));
  assert.equal(r.name, 'Haut A');
  assert.equal(r.note, 'Ligne 1\nLigne 2');
  assert.deepEqual(r.exercises.map(x => x.exId), [LIBRARY[0].id, CUSTOM.id]);
  assert.deepEqual(r.exercises[0].sets[1], { type: 'n', kg: 62.5, reps: 8, sec: null });
  assert.equal(r.customs.length, 1);
  assert.equal(r.customs[0].name, 'Mon curl maison');
  const raw = JSON.stringify(payload());
  assert.ok(!raw.includes('dossier-perso') && !raw.includes('"key"'), 'ni dossier ni clés internes');
});

test('fichier : même validation', () => {
  assert.equal(parseShare(JSON.stringify(payload())).name, 'Haut A');
  assert.throws(() => parseShare('{pas du json'), /illisible/);
  assert.throws(() => parseShare(JSON.stringify({ app: 'fonte', workouts: [] })), /partage de routine/);
});

test('imports piégés refusés', () => {
  const p = payload;
  rejects(null); rejects([]); rejects('texte');
  rejects({ ...p(), app: 'autre' });
  rejects({ ...p(), routine: { ...p().routine, exercises: [] } });
  rejects({ ...p(), routine: { ...p().routine, name: '   ' } }, /sans nom/);
  rejects({ ...p(), routine: { ...p().routine, exercises: [{ exId: 'inconnu', sets: [] }] } }, /inconnu/);
  rejects({ ...p(), routine: { ...p().routine, exercises: [{ exId: '__proto__', sets: [] }] } }, /inconnu/);
  const set = s => ({ ...p(), routine: { ...p().routine, exercises: [{ exId: LIBRARY[0].id, sets: [s] }] } });
  rejects(set({ type: 'x' }));
  rejects(set({ type: 'n', kg: -5 }));
  rejects(set({ type: 'n', kg: 1e9 }));
  rejects(set({ type: 'n', reps: '8' }));
  rejects(set({ type: 'n', kg: Infinity }));
  rejects({ ...p(), routine: { ...p().routine, exercises: Array(41).fill(p().routine.exercises[0]) } });
  rejects({ ...p(), routine: { ...p().routine, exercises: [{ exId: LIBRARY[0].id, sets: Array(31).fill({ type: 'n' }) }] } });
  rejects({ ...p(), exercises: [{ ...CUSTOM, muscle: 'constructor' }] });
  rejects({ ...p(), exercises: [{ ...CUSTOM, id: '../../etc' }] });
  rejects({ ...p(), exercises: [{ ...CUSTOM, type: 'toString' }] });
});

test('contenu nettoyé : liens dangereux, caractères invisibles, champs en trop, prototype', () => {
  const d = JSON.parse(JSON.stringify(payload()));
  d.exercises[0].video = 'javascript:alert(1)';
  d.exercises[0].name = 'Curl‮ evil\u0000';
  d.exercises[0].secondary = ['avant_bras', 'biceps', 'hasOwnProperty', 'nope'];
  d.routine.name = 'A'.repeat(500);
  d.routine.extra = '<img src=x onerror=alert(1)>';
  const evil = JSON.parse('{"__proto__": {"pollue": true}, "type": "n", "kg": 10}');
  d.routine.exercises[0].sets.push(evil);
  const r = validateShare(d);
  const c = r.customs[0];
  assert.equal(c.video, '');
  assert.equal(c.name, 'Curl  evil');
  assert.deepEqual(c.secondary, ['avant_bras']);
  assert.equal(r.name.length, 80);
  assert.ok(!('extra' in r));
  assert.deepEqual(r.exercises[0].sets.at(-1), { type: 'n', kg: 10, reps: null, sec: null });
  assert.equal({}.pollue, undefined);
});

test('un exercice perso ne peut pas remplacer un exercice de la bibliothèque', () => {
  const d = payload();
  d.exercises.push({ ...CUSTOM, id: LIBRARY[0].id, name: 'Faux' });
  assert.ok(!validateShare(d).customs.some(c => c.id === LIBRARY[0].id));
});

test('liens abîmés ou trop gros refusés', async () => {
  await assert.rejects(decodeShare(''), /invalide/);
  await assert.rejects(decodeShare('abc$%'), /invalide/);
  await assert.rejects(decodeShare('A'.repeat(MAX_CODE + 1)), /invalide/);
  await assert.rejects(decodeShare('bm90LWRlZmxhdGU'), /illisible/);
  // Bombe : 5 Mo de zéros compressés en quelques Ko.
  const bomb = await encodeShare({ app: 'fonte', pad: '0'.repeat(5e6) });
  assert.ok(bomb.length < MAX_CODE);
  await assert.rejects(decodeShare(bomb), /trop volumineux/);
  assert.equal(codeFrom('n’importe quoi avec espaces'), '');
});
