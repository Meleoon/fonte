// Appel de test de l'API Dashboard. Rien de secret dans ce fichier :
//   FONTE_URL=https://fonte-sync.<toi>.workers.dev FONTE_KEY=fnt_... node sync/scripts/test-api.mjs
const url = process.env.FONTE_URL?.replace(/\/$/, ''), key = process.env.FONTE_KEY;
if (!url || !key) { console.error('Il faut FONTE_URL et FONTE_KEY dans l’environnement.'); process.exit(1); }
const get = async p => {
  const r = await fetch(url + p, { headers: { authorization: 'Bearer ' + key } });
  const d = await r.json();
  if (!r.ok) throw new Error(`${p} → ${r.status} ${d.error}`);
  return d;
};
await get('/v1/api/ping');
const w = await get('/v1/api/workouts?limit=3');
console.log(`OK : ${w.count} séance(s) au total.`);
for (const s of w.workouts) console.log(`- ${s.start?.slice(0, 10)} ${s.title} : ${s.exercises.map(e => `${e.title} (${e.sets.length})`).join(', ')}`);
const m = await get('/v1/api/measures');
console.log(`${m.measures.length} mesure(s).`);
// La clé est en lecture seule : une écriture doit être refusée.
const r = await fetch(url + '/v1/sync', { method: 'POST', headers: { authorization: 'Bearer ' + key }, body: '{}' });
console.log(r.status === 401 ? 'Écriture refusée avec la clé : OK.' : 'ATTENTION : écriture non refusée (' + r.status + ')');
