// Défis à paliers (E → S) et fantômes : logique pure, sans écran (testée par defis.test.js).
// Objectifs estimés, modifiables ici. Tout est « déclaré » : compté à la main, rien n'est certifié.

export const TIERS = ['E', 'D', 'C', 'B', 'A', 'S'];
export const CHALLENGES = [
  { id: 'pushups60', label: 'Pompes', unit: 'pompes', sec: 60, test: 'pushups', targets: [10, 20, 30, 40, 50, 60] },
  { id: 'pullups60', label: 'Tractions', unit: 'tractions', sec: 60, test: 'pullups', targets: [2, 5, 8, 12, 16, 20] },
  { id: 'muscleups120', label: 'Muscle-ups', unit: 'muscle-ups', sec: 120, test: 'muscleups', targets: [1, 2, 4, 6, 9, 12] }
];

// Paliers gagnés et prochain palier : on débloque dans l'ordre (gagner E ouvre D, etc.).
export function tierState(attempts, chId) {
  const won = new Set(attempts.filter(a => !a.deleted && a.ch === chId && a.won && a.tier != null).map(a => a.tier));
  let next = 0;
  while (next < TIERS.length && won.has(next)) next++;
  return { won, next: next < TIERS.length ? next : null };
}

// Fantôme d'une série = la tentative avec le plus de répétitions (la plus ancienne en cas d'égalité).
export const bestAttempt = (attempts, chId) => attempts
  .filter(a => !a.deleted && a.ch === chId && a.reps > 0 && Array.isArray(a.times))
  .sort((a, b) => b.reps - a.reps || a.date - b.date)[0] ?? null;

// Répétitions du fantôme à l'instant t (ms depuis le départ).
export const repsAt = (times, t) => { let n = 0; for (const x of times) if (x <= t) n++; return n; };

// Résultat d'une tentative : palier gagné si l'objectif est atteint, fantôme battu s'il y a strictement plus de répétitions.
export function judge(ch, tier, reps, ghost) {
  return { won: tier != null ? reps >= ch.targets[tier] : null, beatGhost: ghost ? reps > ghost.reps : null };
}

// ——— Course : on ne garde que [secondes, mètres cumulés], jamais les coordonnées GPS.
const R = 6371000, rad = x => (x * Math.PI) / 180;
export function haversine(a, b) {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Ajoute un point GPS : ignore les points imprécis (> 25 m) et les sauts impossibles (> 12 m/s).
// st = { last: {lat, lon, t} | null, dist: m, track: [[s, m]], t0: ms }. Point enregistré toutes les 5 s au plus.
export function addFix(st, fix) {
  if (!(fix.acc <= 25)) return st;
  if (!st.last) return { ...st, last: fix };
  const d = haversine(st.last, fix), dt = (fix.t - st.last.t) / 1000;
  if (dt <= 0 || d / dt > 12) return st;
  if (d < 3) return st; // bruit à l'arrêt
  const dist = st.dist + d, s = Math.round((fix.t - st.t0) / 1000);
  const lastS = st.track.at(-1)?.[0] ?? -5;
  return { ...st, last: fix, dist, track: s - lastS >= 5 ? [...st.track, [s, Math.round(dist)]] : st.track };
}

// Distance du fantôme à s secondes (interpolation linéaire ; au-delà de la fin, il est arrivé).
export function distAt(track, s) {
  if (!track.length || s <= 0) return 0;
  let prev = [0, 0];
  for (const p of track) {
    if (p[0] >= s) return Math.round(prev[1] + ((p[1] - prev[1]) * (s - prev[0])) / (p[0] - prev[0] || 1));
    prev = p;
  }
  return prev[1];
}

// Allure en min/km : « 5:12 /km »
export const pace = (sec, m) => {
  if (!(m >= 50)) return '–';
  const p = Math.round((sec / m) * 1000);
  return `${Math.floor(p / 60)}:${String(p % 60).padStart(2, '0')} /km`;
};

// Temps (s) auquel la course atteint m mètres, ou null si elle ne les atteint pas.
export function timeAt(track, m) {
  let prev = [0, 0];
  for (const p of track) {
    if (p[1] >= m) return Math.round(prev[0] + ((p[0] - prev[0]) * (m - prev[1])) / (p[1] - prev[1] || 1));
    prev = p;
  }
  return null;
}

// Lignes venues de la synchro ou d'une sauvegarde : on ne garde que ce que les écrans savent afficher.
const num = x => typeof x === 'number' && Number.isFinite(x);
export const okAttempt = a => !!a && typeof a.ch === 'string' && num(a.reps) && num(a.date) && Array.isArray(a.times) && a.times.every(num);
export const okRun = r => !!r && num(r.date) && num(r.sec) && num(r.dist) && Array.isArray(r.track) && r.track.every(p => Array.isArray(p) && p.length === 2 && p.every(num));
