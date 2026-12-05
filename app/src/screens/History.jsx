import { useState } from 'preact/hooks';
import { useLive, finishedWorkouts, remove } from '../db.js';
import { workoutStats, fmtDur, fmtKg, fmtSec } from '../calc.js';
import { Icon, Menu, Sheet, dateFr } from '../ui.jsx';
import { routineFromWorkout } from './Routines.jsx';

const TYPE_LABEL = { w: 'É', d: 'D', f: 'X' };
const month = ts => new Date(ts).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

export function History() {
  const ws = useLive(finishedWorkouts, [], []);
  const [open, setOpen] = useState(null);
  let last = '';
  return (
    <div class="page">
      <h2>Historique</h2>
      {!ws.length && <p class="muted">Tes séances terminées apparaîtront ici.</p>}
      {ws.map(w => {
        const st = workoutStats(w), m = month(w.start), head = m !== last && (last = m);
        const prs = w.exercises.reduce((n, e) => n + e.sets.filter(s => s.pr?.length).length, 0);
        return (
          <>
            {head && <h3 class="month">{m}</h3>}
            <button class="card hist" onClick={() => setOpen(w)}>
              <div class="routine-top"><b>{w.name}</b><span class="muted small">{dateFr(w.start)}</span></div>
              <div class="muted small">{fmtDur(st.duration)} · {fmtKg(st.volume)} kg · {st.sets} séries{prs ? ` · ${prs} record${prs > 1 ? 's' : ''}` : ''}</div>
              <div class="small">{w.exercises.map(e => `${e.sets.length}× ${e.name}`).join(' · ')}</div>
            </button>
          </>
        );
      })}
      {open && <WorkoutDetail w={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

export function WorkoutDetail({ w, onClose, title }) {
  const [menu, setMenu] = useState(false);
  const st = workoutStats(w);
  return (
    <Sheet title={title || w.name} onClose={onClose} full>
      <p class="muted">{new Date(w.start).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' })}</p>
      <div class="stats">
        <div><b>{fmtDur(st.duration)}</b><small>durée</small></div>
        <div><b>{fmtKg(st.volume)}</b><small>kg soulevés</small></div>
        <div><b>{st.sets}</b><small>séries</small></div>
      </div>
      {w.note && <p class="note-txt">{w.note}</p>}
      {w.exercises.map(e => {
        let n = 0;
        return (
          <section class="card">
            <h3>{e.name}</h3>
            {e.note && <p class="muted small">{e.note}</p>}
            {e.sets.map(s => (
              <div class="hist-line">
                <span class={'set-type t-' + s.type}>{TYPE_LABEL[s.type] || ++n}</span>
                <span>{s.sec ? fmtSec(s.sec) : `${fmtKg(s.kg) || 0} kg × ${s.reps}`}{s.m ? ` · ${fmtKg(s.m / 1000)} km` : ''}{s.rpe ? ` · RPE ${fmtKg(s.rpe)}` : ''}</span>
                {s.pr?.length ? <span class="pr-badge"><Icon n="trophy" size={14} /> record</span> : <span />}
              </div>
            ))}
          </section>
        );
      })}
      <button class="btn ghost wide" onClick={() => setMenu(true)}>Plus d’actions</button>
      {menu && <Menu title={w.name} onClose={() => setMenu(false)} items={[
        { label: 'Enregistrer comme routine', fn: () => routineFromWorkout(w) },
        { label: 'Supprimer la séance', danger: true, fn: () => { if (confirm('Supprimer définitivement cette séance de l’historique ?')) { remove('workouts', w); onClose(); } } }
      ]} />}
    </Sheet>
  );
}
