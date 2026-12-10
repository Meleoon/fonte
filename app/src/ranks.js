// Rangs E → S à partir des barèmes (baremes.json, passé en paramètre B : rien n'est figé dans le code).
// On stocke les résultats bruts ; les rangs sont recalculés à l'affichage, donc un seuil modifié change tout.

export const r2 = x => Math.round(x * 100) / 100;
// Arrondi à l'entier le plus proche, x,5 vers le haut (après arrondi au centième pour éviter 3,8499999).
export const toNote = x => Math.floor(r2(x) + 0.5);
// Estimation du 1RM (Epley), valable de 2 à 10 répétitions ; 1 répétition = 1RM réel.
export const epley = (kg, reps) => (!(kg > 0) ? null : reps === 1 ? kg : reps >= 2 && reps <= 10 ? r2(kg * (1 + reps / 30)) : null);

// birth = « AAAA-MM »
export function ageAt(birth, t) {
  const m = /^(\d{4})-(\d{2})$/.exec(birth || '');
  if (!m) return null;
  const d = new Date(t);
  return d.getFullYear() - Number(m[1]) - (d.getMonth() + 1 < Number(m[2]) ? 1 : 0);
}
export const bandOf = (B, age) => B.bands.find(([lo, hi]) => age >= lo && age <= hi)?.[2] ?? null;
export const sexOf = p => (p?.sex === 'X' ? p.bareme : p?.sex) || null;

// Valeur comparée aux seuils : rapport au poids de corps, répétitions, cm, m ou secondes (+ correction chrono main).
export function valueOf(test, e) {
  if (test.unit === 'xbw') {
    const kg = epley(e.kg, e.reps);
    return kg && e.bw > 0 ? r2(kg / e.bw) : null;
  }
  if (!(e.value >= 0)) return null;
  return test.unit === 's' ? r2(e.value + (e.hand ? test.hand || 0 : 0)) : e.value;
}

export function thresholds(test, sex, band) {
  const f = test.adj?.[sex]?.[band];
  return f == null ? null : test.t.map(x => r2(x * f));
}

const up = test => test.dir !== 'down';
// Indice du rang : 0 = E … 5 = S.
export function rankIdx(test, t, v) {
  let i = 0;
  for (let k = 1; k < t.length; k++) if (up(test) ? v >= t[k] : v < t[k]) i = k;
  return i;
}

// Note continue (graphiques) : % vers le rang suivant, ou % au-delà du seuil S.
export function progress(test, t, v, i) {
  if (i === t.length - 1) return { beyond: Math.max(0, Math.floor(r2(((up(test) ? v - t[i] : t[i] - v) / t[i]) * 100))) };
  const lo = t[i], hi = t[i + 1];
  const p = up(test) ? (v - lo) / (hi - lo) : (lo - v) / (lo - hi);
  return { pct: Math.min(99, Math.max(0, Math.floor(r2(p * 100)))) };
}

// Un résultat → rang, ou raison de l'absence de rang.
export function rate(B, profile, e) {
  const test = B.tests.find(x => x.id === e.test);
  if (!test) return null;
  const value = valueOf(test, e);
  const out = { test, entry: e, value };
  if (value == null) return { ...out, reason: 'Résultat invalide' };
  const age = ageAt(profile?.birth, e.date);
  if (age == null || !sexOf(profile)) return { ...out, reason: 'Profil incomplet' };
  if (age < 18) return { ...out, reason: 'Pas de rang avant 18 ans' };
  const band = bandOf(B, age), t = thresholds(test, sexOf(profile), band);
  if (!t) return { ...out, reason: 'Pas de barème pour ce profil' };
  const i = rankIdx(test, t, value);
  return { ...out, t, band, i, note: i + 1, rank: B.ranks[i], ...progress(test, t, value, i) };
}

const better = (test, a, b) => (up(test) ? a > b : a < b);

// Bilan complet : dernier résultat de chaque test, record, note par compétence, rang global.
export function evaluate(B, profile, entries) {
  const latest = {}, best = {};
  for (const e of entries) {
    if (e.deleted) continue;
    const test = B.tests.find(x => x.id === e.test);
    if (!test) continue;
    const l = latest[e.test];
    if (!l || e.date > l.date || (e.date === l.date && e.updatedAt > l.updatedAt)) latest[e.test] = e;
    const v = valueOf(test, e);
    if (v != null && (best[e.test] == null || better(test, v, best[e.test]))) best[e.test] = v;
  }
  const tests = {};
  for (const id in latest) tests[id] = { ...rate(B, profile, latest[id]), best: best[id] };

  const comps = {};
  for (const c of B.competences) {
    const notes = B.tests.filter(x => x.comp === c.id && tests[x.id]?.note).map(x => tests[x.id].note);
    comps[c.id] = notes.length ? { note: toNote(notes.reduce((a, b) => a + b, 0) / notes.length), n: notes.length } : null;
  }
  const present = B.competences.filter(c => comps[c.id]);
  if (!present.length) return { tests, comps, global: null };
  const w = present.reduce((a, c) => a + c.weight, 0);
  const score = r2(present.reduce((a, c) => a + comps[c.id].note * c.weight, 0) / w);
  let note = toNote(score), capped = null;
  const partial = present.length < B.competences.length;
  // Règle anti-déséquilibre : pas de S global si une compétence est sous B (note 4) ou s'il en manque.
  if (note === 6 && (partial || present.some(c => comps[c.id].note < 4))) {
    note = 5;
    capped = partial ? 'Rang S possible seulement avec les 5 compétences évaluées.' : 'Rang S bloqué : une compétence est sous B.';
  }
  for (const c of present) comps[c.id].rank = B.ranks[comps[c.id].note - 1];
  return { tests, comps, global: { score, note, rank: B.ranks[note - 1], capped, partial, n: present.length, of: B.competences.length } };
}

// Historique d'un test : valeur et note continue (rang + fraction) à chaque date.
export function series(B, profile, entries, testId) {
  return entries
    .filter(e => !e.deleted && e.test === testId)
    .sort((a, b) => a.date - b.date)
    .map(e => ({ e, r: rate(B, profile, e) }))
    .filter(({ r }) => r?.note)
    .map(({ e, r }) => ({ t: e.date, v: r.value, y: r2(r.note + (r.pct != null ? r.pct / 100 : Math.min(r.beyond, 100) / 100)), rank: r.rank }));
}

// Tests à refaire : dernier passage plus vieux que `weeks` semaines.
export const stale = (ev, weeks, now = Date.now()) =>
  Object.values(ev.tests).filter(x => now - x.entry.date > weeks * 7 * 864e5).map(x => x.test.id);

// ——— Saisie
export const parseNum = s => { const t = String(s ?? '').trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
// « 24:30 », « 1:02:30 » ou « 12,8 » → secondes
export function parseTime(s) {
  const p = String(s ?? '').trim().split(':');
  if (p.length > 3 || p.slice(0, -1).some(x => !/^\d{1,2}$/.test(x))) return null;
  const last = parseNum(p.at(-1));
  if (last == null || (p.length > 1 && last >= 60)) return null;
  return r2(p.slice(0, -1).reduce((a, x) => a * 60 + Number(x) * 60, 0) + last);
}
const two = n => String(n).padStart(2, '0');
export const fmtNum = (x, d = 2) => String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ',');
export function fmtValue(test, v) {
  if (v == null) return '–';
  if (test.unit === 'xbw') return fmtNum(v) + ' × PDC';
  if (test.unit === 'reps') return v + ' rép.';
  if (test.unit === 'cm') return fmtNum(v, 1) + ' cm';
  if (test.unit === 'm') return fmtNum(v) + ' m';
  if (v < 120) return fmtNum(v) + ' s';
  const s = Math.round(v), h = Math.floor(s / 3600);
  return (h ? h + ':' + two(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + two(s % 60);
}

// Résultat saisi → message d'erreur, ou null s'il est plausible.
export function checkEntry(test, e, now = Date.now()) {
  if (!(e.date > 0) || e.date > now + 864e5) return 'Date invalide.';
  if (test.unit === 'xbw') {
    if (!(e.bw >= 30 && e.bw <= 300)) return 'Poids de corps entre 30 et 300 kg.';
    if (!(e.kg > 0 && e.kg <= 600)) return 'Charge entre 1 et 600 kg.';
    if (!Number.isInteger(e.reps) || e.reps < 1 || e.reps > 10) return 'Répétitions : de 1 (1RM réel) à 10 (estimation impossible au-delà).';
  } else if (test.unit === 'reps' && !Number.isInteger(e.value)) return 'Nombre entier de répétitions.';
  const v = valueOf(test, e);
  if (v == null || v < test.range[0] || v > test.range[1]) return 'Résultat hors des valeurs possibles.';
  return null;
}

// Percentile force (OpenPowerlifting, opl.json) : part des compétiteurs de même sexe et tranche d'âge
// dont le meilleur rapport charge / poids de corps est inférieur ou égal au tien. null si pas de données.
export function percentile(P, sex, band, lift, v) {
  const p = P?.p?.[sex]?.[band]?.[lift];
  if (!p || !(v > 0)) return null;
  let k = 0;
  while (k < p.length && p[k] <= v) k++;
  return { pct: k, n: P.n[sex][band][lift] };
}
