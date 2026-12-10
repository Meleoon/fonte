import { useEffect, useRef, useState } from 'preact/hooks';
import B from '../baremes.json';
import { db, save, remove, uid, alive, useLive } from '../db.js';
import { evaluate, checkEntry } from '../ranks.js';
import { TIERS, CHALLENGES, tierState, bestAttempt, repsAt, judge, addFix, distAt, timeAt, pace, okAttempt, okRun } from '../defis.js';
import { fmtSec } from '../calc.js';
import { Sheet, toast, dateFr, useNow, useWakeLock, beep, chime, unlockAudio } from '../ui.jsx';

// Défis à paliers (E → S), fantôme d'une série et fantôme de course. Tout est « déclaré » (compté à la main).
const n = (ch, k) => `${k} ${k > 1 ? ch.unit : ch.unit.replace(/s$/, '')}`; // « 1 muscle-up », « 2 muscle-ups »
const km = m => (m / 1000).toFixed(2).replace('.', ',') + ' km';
const dur = s => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : fmtSec(s));

export function Challenges() {
  const attempts = useLive(async () => alive(await db.attempts.toArray()).filter(okAttempt).sort((a, b) => b.date - a.date), [], []);
  const runs = useLive(async () => alive(await db.runs.toArray()).filter(okRun).sort((a, b) => b.date - a.date), [], []);
  const profile = useLive(async () => alive(await db.profile.toArray()).sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null, [], null);
  const tests = useLive(async () => alive(await db.tests.toArray()), [], []);
  const [go, setGo] = useState(null), [run, setRun] = useState(false);
  const ev = profile?.birth ? evaluate(B, profile, tests) : null;

  return (
    <>
      <p class="muted small">Un palier par rang, de E à S : gagne-le pour débloquer le suivant. Compte tes répétitions en touchant l’écran ; les résultats sont marqués « déclaré ».</p>
      {CHALLENGES.map(ch => {
        const st = tierState(attempts, ch.id), best = bestAttempt(attempts, ch.id);
        const mine = attempts.filter(a => a.ch === ch.id), rank = ev?.tests[ch.test]?.rank;
        return (
          <section class="card">
            <div class="routine-top"><h3>{ch.label} <small class="muted">en {ch.sec} s</small></h3>{rank && <small class="muted">Rang au test : {rank}</small>}</div>
            <div class="tiers">{TIERS.map((t, i) => <span class={'rank' + (st.won.has(i) ? ' r6' : ' off')} title={n(ch, ch.targets[i])}>{t}</span>)}</div>
            <p class="small">{st.next == null ? 'Tous les paliers sont gagnés.' : <>Palier {TIERS[st.next]} : <b>{n(ch, ch.targets[st.next])} en {ch.sec} s</b></>}</p>
            <div class="row2">
              {st.next != null && <button class="btn" onClick={() => setGo({ ch, tier: st.next })}>Palier {TIERS[st.next]}</button>}
              <button class="btn ghost" disabled={!best} onClick={() => setGo({ ch, tier: null, ghost: best })}>{best ? `Mon fantôme (${best.reps})` : 'Pas de fantôme'}</button>
            </div>
            {mine.slice(0, 3).map(a => (
              <div class="hist-line">
                <span class="muted">{dateFr(a.date)}</span>
                <span>{n(ch, a.reps)}{a.tier != null && ` · palier ${TIERS[a.tier]} ${a.won ? 'gagné' : 'raté'}`}{a.beatGhost != null && ` · fantôme ${a.beatGhost ? 'battu' : 'pas battu'}`}</span>
                <button class="icon-btn" aria-label="Supprimer cette tentative" onClick={() => confirm('Supprimer cette tentative ?') && remove('attempts', a)}>×</button>
              </div>
            ))}
          </section>
        );
      })}

      <section class="card">
        <h3>Course contre mon fantôme</h3>
        <p class="muted small">GPS, écran allumé pendant toute la course (l’iPhone coupe le GPS des applis web en arrière-plan). Seuls le temps et la distance sont gardés, jamais ton parcours.</p>
        <button class="btn wide" onClick={() => setRun(true)}>Nouvelle course</button>
        {runs.slice(0, 5).map(r => (
          <div class="hist-line">
            <span class="muted">{dateFr(r.date)}</span>
            <span>{km(r.dist)} · {dur(r.sec)} · {pace(r.sec, r.dist)}</span>
            <button class="icon-btn" aria-label="Supprimer cette course" onClick={() => confirm('Supprimer cette course ?') && remove('runs', r)}>×</button>
          </div>
        ))}
      </section>

      {go && <Counter {...go} onClose={() => setGo(null)} />}
      {run && <Run runs={runs} onClose={() => setRun(false)} />}
    </>
  );
}

// ——— Compteur : départ dans 3 s, une touche = une répétition, fin au bout du temps.
function Counter({ ch, tier, ghost, onClose }) {
  const [t0, setT0] = useState(null), [times, setTimes] = useState([]), [end, setEnd] = useState(null);
  const now = useNow(100);
  useWakeLock();
  const el = t0 ? Math.max(0, now - t0) : 0, left = t0 ? Math.max(0, ch.sec * 1000 - el) : ch.sec * 1000;
  const live = t0 && now >= t0 && !end;
  const target = tier != null ? ch.targets[tier] : null, gReps = ghost ? repsAt(ghost.times, end ? ch.sec * 1000 : el) : null;
  const beeped = useRef(false);

  useEffect(() => { if (t0 && now >= t0 && !beeped.current) { beeped.current = true; beep(); } }, [now]);
  useEffect(() => { if (live && left <= 0) { setEnd(Date.now()); chime(); } }, [now]);

  const start = () => { unlockAudio(); beeped.current = false; setTimes([]); setEnd(null); setT0(Date.now() + 3000); };
  const tap = () => { if (live) setTimes(ts => [...ts, Date.now() - t0]); };
  const res = end ? judge(ch, tier, times.length, ghost) : null;
  const saveIt = async () => {
    await save('attempts', { id: uid(), ch: ch.id, tier, target, ghostId: ghost?.id ?? null, reps: times.length, times, sec: ch.sec, won: res.won, beatGhost: res.beatGhost, date: t0, trust: 'declared' });
    toast(res.won ? `Palier ${TIERS[tier]} gagné !` : res.beatGhost ? 'Fantôme battu !' : 'Tentative enregistrée');
    onClose();
  };
  const goal = tier != null ? `Palier ${TIERS[tier]} : ${n(ch, target)} en ${ch.sec} s` : `Fantôme : ${n(ch, ghost.reps)} en ${ch.sec} s (${dateFr(ghost.date)})`;

  return (
    <Sheet title={ch.label} onClose={onClose} full>
      <p class="small center"><b>{goal}</b></p>
      {!t0 && <>
        <p class="muted small">Pose le téléphone à portée de main. Après le décompte, touche la grande zone à chaque répétition valide (amplitude complète). « −1 » corrige une erreur.</p>
        <button class="btn big wide" onClick={start}>Départ</button>
      </>}
      {t0 && !end && now < t0 && <p class="countdown">{Math.ceil((t0 - now) / 1000)}</p>}
      {live && <>
        <p class="center chrono">{fmtSec(Math.ceil(left / 1000))}</p>
        <button class="tap-zone" onClick={tap} aria-label="Ajouter une répétition"><b>{times.length}</b><small>{target != null ? `objectif ${target}` : 'touche à chaque répétition'}</small></button>
        {ghost && <Duel me={times.length} gh={gReps} max={Math.max(ghost.reps, times.length, 1)} />}
        <div class="row2">
          <button class="btn ghost" disabled={!times.length} onClick={() => setTimes(ts => ts.slice(0, -1))}>−1</button>
          <button class="btn ghost" onClick={() => { setEnd(Date.now()); chime(); }}>Arrêter</button>
        </div>
      </>}
      {end && <>
        <p class="countdown">{times.length}</p>
        <p class="center">{res.won != null && <b>{res.won ? `Palier ${TIERS[tier]} gagné !` : `Raté : il fallait ${target}.`}</b>}
          {res.beatGhost != null && <b>{res.beatGhost ? 'Fantôme battu !' : `Fantôme pas battu (${ghost.reps}).`}</b>}</p>
        <p class="muted small center">Résultat déclaré (compté à la main).</p>
        <div class="row2">
          <button class="btn ghost" onClick={start}>Recommencer</button>
          <button class="btn" onClick={saveIt}>Enregistrer</button>
        </div>
      </>}
    </Sheet>
  );
}

const Duel = ({ me, gh, max, unit = '' }) => (
  <div class="duel">
    <div><small>Toi</small><span class="mbar-track"><i style={{ width: Math.min(100, (me / max) * 100) + '%' }} /></span><b>{me}{unit}</b></div>
    <div class="ghost"><small>Fantôme</small><span class="mbar-track"><i style={{ width: Math.min(100, (gh / max) * 100) + '%' }} /></span><b>{gh}{unit}</b></div>
  </div>
);

// ——— Course : GPS écran allumé, comparaison à une course précédente à temps égal.
function Run({ runs, onClose }) {
  const [ghostId, setGhostId] = useState(runs[0]?.id ?? '');
  const [added, setAdded] = useState({}), [st, setSt] = useState(null), [err, setErr] = useState(''), [acc, setAcc] = useState(null), [stop, setStop] = useState(null);
  const now = useNow(1000), watch = useRef(null);
  useWakeLock(!!st && !stop);
  useEffect(() => () => watch.current != null && navigator.geolocation.clearWatch(watch.current), []);
  const ghost = runs.find(r => r.id === ghostId) || null;

  const start = () => {
    if (!navigator.geolocation) return setErr('GPS indisponible sur cet appareil.');
    unlockAudio();
    setSt({ last: null, dist: 0, track: [], t0: Date.now() });
    watch.current = navigator.geolocation.watchPosition(
      p => { setAcc(Math.round(p.coords.accuracy)); setErr(''); setSt(s => s && addFix(s, { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, t: p.timestamp })); },
      e => setErr(e.code === 1 ? 'Autorise la localisation pour Stratos (Réglages de l’iPhone › Confidentialité › Service de localisation).' : 'Signal GPS perdu…'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
  };
  const finish = () => { navigator.geolocation.clearWatch(watch.current); watch.current = null; setStop(Date.now()); };
  const sec = st ? Math.round(((stop || now) - st.t0) / 1000) : 0, dist = Math.round(st?.dist || 0);
  const gd = ghost && st ? distAt(ghost.track, sec) : null, diff = gd != null ? dist - gd : null;
  const track = st ? [...st.track, [sec, dist]] : [];

  const saveIt = async () => {
    await save('runs', { id: uid(), date: st.t0, sec, dist, track, ghostId: ghost?.id ?? null, trust: 'declared' });
    toast('Course enregistrée'); onClose();
  };
  const addTest = async (test, m) => {
    const e = { id: uid(), test, date: st.t0, value: timeAt(track, m), note: 'Course GPS (fantôme)' };
    const msg = checkEntry(B.tests.find(t => t.id === test), e);
    if (msg) return toast(msg);
    await save('tests', e);
    setAdded({ ...added, [test]: true });
    toast(`Ajouté au Niveau : ${km(m)} en ${dur(timeAt(track, m))}`);
  };

  return (
    <Sheet title="Course" onClose={() => (!st || stop || confirm('Abandonner la course en cours ?')) && (finish(), onClose())} full>
      {!st && <>
        <label>Fantôme
          <select value={ghostId} onChange={e => setGhostId(e.target.value)}>
            <option value="">Sans fantôme</option>
            {runs.map(r => <option value={r.id}>{dateFr(r.date)} · {km(r.dist)} · {dur(r.sec)}</option>)}
          </select>
        </label>
        <p class="muted small">Garde l’appli ouverte et l’écran allumé. Le fantôme court au rythme de ta course choisie : tu vois ton avance ou ton retard en mètres.</p>
        <button class="btn big wide" onClick={start}>Départ</button>
      </>}
      {st && <>
        <p class="countdown">{km(dist)}</p>
        <div class="stats">
          <div><b>{dur(sec)}</b><small>temps</small></div>
          <div><b>{pace(sec, dist)}</b><small>allure</small></div>
          <div><b>{acc != null ? `±${acc} m` : '…'}</b><small>précision GPS</small></div>
        </div>
        {diff != null && <p class={'center duel-diff ' + (diff >= 0 ? 'ahead' : 'behind')}>{diff >= 0 ? `+${diff} m devant` : `${-diff} m derrière`} le fantôme</p>}
        {err && <p class="small warn center">{err}</p>}
        {!stop ? <button class="btn big wide" onClick={() => confirm('Terminer la course ?') && finish()}>Terminer</button> : <>
          {dist < 50 ? <p class="muted small center">Moins de 50 m : rien à enregistrer.</p> : <button class="btn wide" onClick={saveIt}>Enregistrer la course</button>}
          {[['run5k', 5000], ['run10k', 10000]].filter(([, m]) => dist >= m).map(([t, m]) => <button class="btn ghost wide" disabled={added[t]} onClick={() => addTest(t, m)}>Ajouter mon {km(m).replace(',00', '')} au Niveau ({dur(timeAt(track, m))})</button>)}
        </>}
      </>}
    </Sheet>
  );
}
