// Synchro avec le serveur Fonte (Cloudflare). Réglage stocké dans kv 'sync' (jamais exporté) :
// { url, token, deviceId, cursor (dernier n° reçu du serveur), pushed (updatedAt le plus récent déjà envoyé), at, error }.
// Les photos ne sont jamais envoyées : seules les tables de SYNCED partent.
import { db, SYNCED, kvGet, kvSet } from './db.js';

export const getSync = () => kvGet('sync', null);

// Adresse du serveur : https obligatoire (http seulement pour un serveur local de test).
export function serverUrl(s) {
  try {
    const u = new URL(String(s).trim());
    if (u.protocol === 'https:' || (u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname))) return u.origin;
  } catch {}
  return null;
}

export async function api(url, path, { token, method = 'GET', body } = {}) {
  let r;
  try {
    r = await fetch(url + path, { method, headers: { ...(token && { authorization: 'Bearer ' + token }), ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
  } catch { throw new Error('Serveur injoignable (réseau ou adresse).'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Erreur du serveur (' + r.status + ').');
  return d;
}

// Rangement des lignes à envoyer en paquets (≤ 200 lignes et ≤ ~800 Ko).
export function chunk(rows, maxRows = 200, maxSize = 800000) {
  const out = [];
  let cur = [], size = 0;
  for (const r of rows) {
    const s = JSON.stringify(r).length;
    if (cur.length && (cur.length >= maxRows || size + s > maxSize)) { out.push(cur); cur = []; size = 0; }
    cur.push(r); size += s;
  }
  if (cur.length) out.push(cur);
  return out;
}

async function applyPulled(rows) {
  await db.transaction('rw', SYNCED.map(t => db[t]), async () => {
    for (const { t, row } of rows) {
      if (!SYNCED.includes(t) || typeof row?.id !== 'string' || typeof row.updatedAt !== 'number') continue;
      const cur = await db[t].get(row.id);
      if (!cur || cur.updatedAt < row.updatedAt) await db[t].put(row);
    }
  });
}

let running = null;
// Envoie les changements locaux puis récupère ceux des autres appareils. Une seule synchro à la fois.
export function syncNow() {
  return (running ||= (async () => {
    const s = await getSync();
    if (!s?.token) return null;
    try {
      const local = [];
      for (const t of SYNCED) for (const r of await db[t].where('updatedAt').above(s.pushed || 0).toArray()) local.push({ t, id: r.id, updatedAt: r.updatedAt, data: r });
      const parts = chunk(local);
      let cursor = s.cursor || 0, pushed = s.pushed || 0, more = true, i = 0;
      while (more || i < parts.length) {
        const part = parts[i++] || [];
        const d = await api(s.url, '/v1/sync', { token: s.token, method: 'POST', body: { cursor, rows: part } });
        for (const r of part) pushed = Math.max(pushed, r.updatedAt);
        await applyPulled(d.rows);
        cursor = d.cursor; more = d.more;
        await kvSet('sync', { ...s, cursor, pushed });
      }
      const done = { ...(await getSync()), at: Date.now(), error: null };
      await kvSet('sync', done);
      return done;
    } catch (e) {
      await kvSet('sync', { ...(await getSync()), error: e.message });
      throw e;
    }
  })().finally(() => { running = null; }));
}

// Synchro discrète (démarrage, retour dans l'appli, fin de séance) : les erreurs restent visibles dans Réglages.
export const autoSync = () => { if (navigator.onLine !== false) syncNow().catch(() => {}); };

// Après un import de sauvegarde : tout renvoyer (le serveur garde la version la plus récente).
export async function resendAll() {
  const s = await getSync();
  if (s?.token) await kvSet('sync', { ...s, pushed: 0 });
}
