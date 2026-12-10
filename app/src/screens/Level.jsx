import { useState } from 'preact/hooks';
import B from '../baremes.json';
import OPL from '../opl.json';
import { db, save, remove, uid, alive, useLive, finishedWorkouts, useExercises } from '../db.js';
import { evaluate, rate, series, stale, ageAt, bandOf, sexOf, epley, percentile, parseNum, parseTime, fmtValue, fmtNum, checkEntry, thresholds } from '../ranks.js';
import { LineChart, Chips } from '../chart.jsx';
import { Icon, Sheet, toast, dateFr } from '../ui.jsx';
import { ImageSheet, themeOf } from './Review.jsx';
import { toDay, fromDay } from './Body.jsx';

// Évaluation du niveau : résultats de tests → rang par test, par compétence et global (barèmes de baremes.json).
const TEST = Object.fromEntries(B.tests.map(t => [t.id, t]));
const COMP = Object.fromEntries(B.competences.map(c => [c.id, c]));
const SEX = { M: 'homme', F: 'femme' };
const RankTag = ({ x }) => x?.rank ? <span class={'rank r' + x.note}>{x.rank}</span> : null;
const pctText = x => (x?.pct != null && x.i < 5 ? `${x.pct} % vers ${B.ranks[x.i + 1]}` : x?.beyond != null ? `+${x.beyond} % au-delà de S` : '');
// Force : position parmi les compétiteurs OpenPowerlifting de même sexe et tranche d'âge (données réelles, pas un barème).
const oplText = (t, x, profile) => {
  const q = t.unit === 'xbw' && x?.band ? percentile(OPL, sexOf(profile), x.band, t.id, x.value) : null;
  return q ? `Mieux que ${q.pct} % des compétiteurs` : '';
};
const globalText = g => `${g.rank} · ${fmtNum(g.score)} / 6`;
const MONTH = /^(\d{4})-(\d{2})$/;

function badgeOf(profile) {
  const age = ageAt(profile.birth, Date.now()), band = bandOf(B, age), sex = sexOf(profile);
  if (age < 18) return 'Moins de 18 ans : résultats sans rang';
  return `Barème estimé · ${SEX[sex]} ${band.replace('-', '–')} ans${sex === 'M' && band === '18-29' ? ' (fourni par toi)' : ''}`;
}

export function Level() {
  const profile = useLive(async () => alive(await db.profile.toArray()).sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null, [], undefined);
  const entries = useLive(async () => alive(await db.tests.toArray()), [], []);
  const exs = useExercises();
  const [form, setForm] = useState(null), [hist, setHist] = useState(null), [sheet, setSheet] = useState(null);
  if (profile === undefined) return null;
  if (!profile?.birth) return <ProfileForm profile={profile} first />;

  const ev = evaluate(B, profile, entries), g = ev.global;
  const weeks = profile.retestWeeks || 12, todo = stale(ev, weeks);
  const present = B.competences.filter(c => ev.comps[c.id]);
  const strong = g && present.length > 1 ? present.filter(c => ev.comps[c.id].note >= g.note + 1) : [];
  const weak = g && present.length > 1 ? present.filter(c => ev.comps[c.id].note <= g.note - 1) : [];
  const exName = id => exs.find(e => e.id === id)?.name;

  return (
    <>
      <section class="card">
        <div class="lv-global">
          <span class={'rank big r' + (g?.note || 0)}>{g ? g.rank : '?'}</span>
          <div>
            <b>{g ? globalText(g) : 'Pas encore de rang'}</b>
            {g?.partial && <small>Niveau partiel : {g.n}/{g.of} compétences</small>}
            {g?.capped && <small class="warn">{g.capped}</small>}
          </div>
        </div>
        <button class="lv-badge" onClick={() => setSheet('src')}>{badgeOf(profile)} · d’où viennent les rangs ›</button>
        {!entries.length && <p class="muted small">Le plus rapide pour un premier rang : les pompes (2 minutes). Pour la force, ton 1RM peut être estimé à partir de tes séances.</p>}
        {todo.length > 0 && <p class="small warn">À refaire (plus de {weeks} semaines) : {todo.map(id => TEST[id].label).join(', ')}.</p>}
        <div class="row2">
          {g && <button class="btn ghost" onClick={() => setSheet('card')}>Image du rang</button>}
          {entries.length > 0 && <button class="btn ghost" onClick={() => setSheet('cmp')}>Avant / après</button>}
        </div>
        <button class="btn ghost wide" onClick={() => setSheet('profile')}>Mon profil</button>
      </section>

      {(strong.length > 0 || weak.length > 0) && (
        <section class="card">
          <h3>Forces et faiblesses</h3>
          {strong.map(c => <p class="small"><b>Point fort : {c.label}</b> ({ev.comps[c.id].rank})</p>)}
          {weak.map(c => (
            <p class="small"><b>À travailler : {c.label}</b> ({ev.comps[c.id].rank})<br />
              <span class="muted">Exercices utiles : {c.ex.map(exName).filter(Boolean).join(', ')}.</span></p>
          ))}
        </section>
      )}

      {B.competences.map(c => (
        <section class="card">
          <div class="routine-top"><h3>{c.label} <small class="muted">{c.weight} %</small></h3><RankTag x={ev.comps[c.id]} /></div>
          {B.tests.filter(t => t.comp === c.id).map(t => {
            const x = ev.tests[t.id];
            return (
              <div class="lv-test">
                <button class="lv-main" onClick={() => (x ? setHist(t) : setForm({ test: t }))}>
                  <span>{t.label}
                    <small class="muted">{x ? `${fmtValue(t, x.value)} · ${dateFr(x.entry.date)}` : 'Pas encore testé'}</small>
                    {x && <small>{x.reason || pctText(x)}</small>}
                    {x && oplText(t, x, profile) && <small class="muted">{oplText(t, x, profile)}</small>}
                  </span>
                  <RankTag x={x} />
                </button>
                <button class="icon-btn" aria-label={'Nouveau résultat : ' + t.label} onClick={() => setForm({ test: t })}><Icon n="plus" /></button>
              </div>
            );
          })}
        </section>
      ))}

      {form && <TestForm {...form} profile={profile} onClose={() => setForm(null)} />}
      {hist && <History test={hist} entries={entries} profile={profile} best={ev.tests[hist.id]?.best} onEdit={e => setForm({ test: hist, entry: e })} onClose={() => setHist(null)} />}
      {sheet === 'profile' && <ProfileForm profile={profile} onClose={() => setSheet(null)} />}
      {sheet === 'src' && <Sources profile={profile} onClose={() => setSheet(null)} />}
      {sheet === 'cmp' && <Compare entries={entries} profile={profile} onClose={() => setSheet(null)} />}
      {sheet === 'card' && <ImageSheet make={() => drawCard(ev, badgeOf(profile))} name={`fonte-niveau-${toDay(Date.now())}.png`} alt={`Rang global ${g.rank}`} onClose={() => setSheet(null)} />}
    </>
  );
}

// ——— Profil : sexe, mois de naissance, rappel de retest. Synchronisé avec ton serveur, jamais lu par le Dashboard.
function ProfileForm({ profile, first, onClose }) {
  const [p, setP] = useState({ sex: 'M', bareme: 'M', birth: '', retestWeeks: 12, ...profile });
  const ok = async () => {
    const m = MONTH.exec(p.birth), y = new Date().getFullYear();
    if (!m || +m[1] < y - 100 || +m[1] > y || +m[2] < 1 || +m[2] > 12) return toast('Mois de naissance invalide.');
    await save('profile', { ...p, id: p.id || uid() });
    onClose?.();
  };
  const body = (
    <>
      <p class="muted small">Sert à choisir le barème (sexe et tranche d’âge). Reste sur ton téléphone et ton serveur de synchro ; jamais envoyé au Dashboard.</p>
      <label>Sexe</label>
      <Chips items={[['M', 'Homme'], ['F', 'Femme'], ['X', 'Non précisé']]} value={p.sex} onChange={sex => setP({ ...p, sex })} />
      {p.sex === 'X' && <><label>Barème à utiliser</label><Chips items={[['M', 'Homme'], ['F', 'Femme']]} value={p.bareme} onChange={bareme => setP({ ...p, bareme })} /></>}
      <label>Mois de naissance<input type="month" value={p.birth} max={toDay(Date.now()).slice(0, 7)} onChange={e => setP({ ...p, birth: e.target.value })} /></label>
      <label class="inline">Rappel de retest
        <select value={p.retestWeeks} onChange={e => setP({ ...p, retestWeeks: Number(e.target.value) })}>
          {[4, 8, 12, 16, 24].map(w => <option value={w}>{w} semaines</option>)}
        </select>
      </label>
      <button class="btn wide" onClick={ok}>Enregistrer</button>
    </>
  );
  return first
    ? <section class="card"><h3>Évaluer mon niveau</h3><p class="small">Des tests simples (force, maîtrise du corps, explosivité, vitesse, endurance) te donnent un rang de E à S par test, par compétence et global.</p>{body}</section>
    : <Sheet title="Mon profil" onClose={onClose}>{body}</Sheet>;
}

// Meilleure série des 90 derniers jours (1 à 10 répétitions) pour proposer un 1RM estimé.
async function bestRecent(exId) {
  let best = null;
  for (const w of await finishedWorkouts()) {
    if (w.start < Date.now() - 90 * 864e5) break;
    for (const ex of w.exercises) if (ex.exId === exId) for (const s of ex.sets) {
      if (!s.done || s.type === 'w') continue;
      const v = epley(s.kg, s.reps);
      if (v && (!best || v > best.v)) best = { v, kg: s.kg, reps: s.reps, t: w.start };
    }
  }
  return best;
}
const lastWeight = async () => alive(await db.measures.orderBy('date').reverse().toArray()).find(m => m.values?.poids)?.values.poids;

function TestForm({ test, entry = {}, profile, onClose }) {
  const xbw = test.unit === 'xbw', time = test.unit === 's';
  const [day, setDay] = useState(toDay(entry.date || Date.now()));
  const [raw, setRaw] = useState({
    kg: entry.kg != null ? fmtNum(entry.kg) : '', reps: String(entry.reps ?? 1), bw: entry.bw != null ? fmtNum(entry.bw) : '',
    value: entry.value == null ? '' : time && entry.value >= 120 ? fmtValue(test, entry.value) : fmtNum(entry.value)
  });
  const [hand, setHand] = useState(!!entry.hand), [mill, setMill] = useState(!!entry.treadmill), [note, setNote] = useState(entry.note || '');
  const sugg = useLive(() => (xbw ? bestRecent(test.exId) : null), [], null);
  const bw0 = useLive(lastWeight, [], null);
  const bw = raw.bw || (entry.id || !bw0 ? '' : fmtNum(bw0));
  const set = (k, v) => setRaw({ ...raw, [k]: v });

  const draft = { ...entry, id: entry.id || uid(), test: test.id, date: fromDay(day), note: note.trim().slice(0, 200) };
  if (xbw) Object.assign(draft, { kg: parseNum(raw.kg), reps: parseNum(raw.reps), bw: parseNum(bw) });
  else draft.value = time ? parseTime(raw.value) : parseNum(raw.value);
  if (test.hand) draft.hand = hand;
  if (test.comp === 'endurance') draft.treadmill = mill;
  const err = checkEntry(test, draft), r = err ? null : rate(B, profile, draft);

  const ok = async () => {
    if (err) return toast(err);
    await save('tests', draft);
    toast(r?.rank ? `${test.label} : rang ${r.rank}` : 'Résultat enregistré');
    onClose();
  };
  return (
    <Sheet title={test.label} onClose={onClose} full>
      <p class="small"><b>Conditions.</b> {test.conditions}</p>
      <p class="small lv-safety"><b>Sécurité.</b> {test.safety}</p>
      <label>Date<input type="date" value={day} max={toDay(Date.now())} onChange={e => e.target.value && setDay(e.target.value)} /></label>
      {xbw ? (
        <>
          {sugg && !entry.id && (
            <button class="btn ghost wide" onClick={() => setRaw({ ...raw, kg: fmtNum(sugg.kg), reps: String(sugg.reps) })}>
              Reprendre ma séance du {dateFr(sugg.t)} : {fmtNum(sugg.kg)} kg × {sugg.reps}
            </button>
          )}
          <div class="row2">
            <label>Charge (kg)<input inputmode="decimal" value={raw.kg} onInput={e => set('kg', e.target.value)} /></label>
            <label>Répétitions<input inputmode="numeric" value={raw.reps} onInput={e => set('reps', e.target.value)} /></label>
          </div>
          <label>Poids de corps ce jour-là (kg)<input inputmode="decimal" value={bw} onInput={e => set('bw', e.target.value)} /></label>
          {!err && <p class="small">{draft.reps === 1 ? '1RM réel' : `1RM estimé : ${fmtNum(epley(draft.kg, draft.reps), 1)} kg`} · {fmtValue(test, r.value)}</p>}
        </>
      ) : (
        <label>{{ reps: 'Répétitions', cm: 'Hauteur (cm)', m: 'Distance (m)', s: test.range[1] > 300 ? 'Temps (min:s)' : 'Temps (secondes)' }[test.unit]}
          <input inputmode={time && test.range[1] > 300 ? 'text' : 'decimal'} placeholder={time ? (test.range[1] > 300 ? '24:30' : '12,85') : ''} value={raw.value} onInput={e => set('value', e.target.value)} />
        </label>
      )}
      {test.hand && <label class="inline">Chrono à la main (+{fmtNum(test.hand)} s)<input type="checkbox" checked={hand} onChange={e => setHand(e.target.checked)} /></label>}
      {test.comp === 'endurance' && <label class="inline">Sur tapis (1 % de pente)<input type="checkbox" checked={mill} onChange={e => setMill(e.target.checked)} /></label>}
      <label>Note (facultatif)<input value={note} maxlength="200" onInput={e => setNote(e.target.value)} /></label>
      {r && <p class="center"><RankTag x={r} /> {r.reason || pctText(r)}</p>}
      {r && oplText(test, r, profile) && <p class="center small muted">{oplText(test, r, profile)} ({SEX[sexOf(profile)]}s {r.band.replace('-', '–')} ans, OpenPowerlifting)</p>}
      <button class="btn wide" onClick={ok}>Enregistrer</button>
      {entry.id && <button class="btn ghost danger wide" onClick={async () => { if (confirm('Supprimer ce résultat ?')) { await remove('tests', entry); onClose(); } }}>Supprimer</button>}
    </Sheet>
  );
}

// ——— Historique d'un test : courbe (rang continu ou résultat) et liste.
function History({ test, entries, profile, best, onEdit, onClose }) {
  const [mode, setMode] = useState('rang');
  const pts = series(B, profile, entries, test.id);
  const list = entries.filter(e => e.test === test.id).sort((a, b) => b.date - a.date);
  const rankFmt = y => { const i = Math.min(5, Math.max(0, Math.floor(y) - 1)); return B.ranks[i] + (y >= 6 ? '' : ` ${Math.round((y - i - 1) * 100)} %`); };
  return (
    <Sheet title={test.label} onClose={onClose} full>
      {best != null && <p class="small">Record : <b>{fmtValue(test, best)}</b></p>}
      <Chips items={[['rang', 'Rang'], ['val', 'Résultat']]} value={mode} onChange={setMode} />
      {mode === 'rang'
        ? <LineChart points={pts.map(p => ({ t: p.t, v: p.y }))} fmt={rankFmt} />
        : <LineChart points={pts.map(p => ({ t: p.t, v: p.v }))} fmt={v => fmtValue(test, v)} />}
      {list.map(e => {
        const r = rate(B, profile, e);
        return (
          <button class="hist-line meas-line" onClick={() => { onClose(); onEdit(e); }}>
            <span class="muted">{dateFr(e.date)}</span>
            <span>{fmtValue(test, r.value)}{test.unit === 'xbw' && ` (${fmtNum(e.kg)} kg × ${e.reps}, ${e.reps === 1 ? 'réel' : 'estimé'})`}{e.hand ? ' · chrono main' : ''}{e.treadmill ? ' · tapis' : ''}</span>
            <RankTag x={r} />
          </button>
        );
      })}
      <p class="muted small">{test.conditions}</p>
    </Sheet>
  );
}

// ——— Avant / après : bilan recalculé à deux dates (les barèmes actuels s'appliquent aux deux).
function Compare({ entries, profile, onClose }) {
  const first = Math.min(...entries.map(e => e.date));
  const [a, setA] = useState(toDay(first)), [b, setB] = useState(toDay(Date.now()));
  const at = d => evaluate(B, profile, entries.filter(e => e.date <= fromDay(d) + 12 * 36e5));
  const ea = at(a), eb = at(b);
  const row = (label, x, y) => (
    <div class="hist-line"><span>{label}</span><span><RankTag x={x} /> → <RankTag x={y} /></span>
      <small class={y?.note > x?.note ? 'delta up' : y?.note < x?.note ? 'delta down' : 'muted'}>{x && y ? (y.note > x.note ? 'progrès' : y.note < x.note ? 'recul' : 'stable') : ''}</small></div>
  );
  return (
    <Sheet title="Avant / après" onClose={onClose} full>
      <div class="row2">
        <label>Avant<input type="date" value={a} onChange={e => e.target.value && setA(e.target.value)} /></label>
        <label>Après<input type="date" value={b} onChange={e => e.target.value && setB(e.target.value)} /></label>
      </div>
      <p class="small">Global : <b>{ea.global ? globalText(ea.global) : '–'}</b> → <b>{eb.global ? globalText(eb.global) : '–'}</b></p>
      {B.competences.map(c => row(c.label, ea.comps[c.id], eb.comps[c.id]))}
      {B.tests.filter(t => ea.tests[t.id] || eb.tests[t.id]).map(t => row(t.label, ea.tests[t.id], eb.tests[t.id]))}
      <p class="muted small">À chaque date : le dernier résultat connu de chaque test.</p>
    </Sheet>
  );
}

// ——— D'où viennent les rangs
function Sources({ profile, onClose }) {
  const age = ageAt(profile.birth, Date.now()), band = bandOf(B, age), sex = sexOf(profile);
  return (
    <Sheet title="D’où viennent les rangs" onClose={onClose} full>
      <p class="small"><b>Ce sont des barèmes estimés</b>, pas des normes officielles. Ton profil : {badgeOf(profile)}.</p>
      <p class="small">Chaque test donne un rang de E (1) à S (6). Une compétence prend la moyenne de ses tests (arrondie). Le rang global est la moyenne pondérée des compétences ({B.competences.map(c => `${c.label.toLowerCase()} ${c.weight} %`).join(', ')}), arrondie à l’entier le plus proche (x,5 vers le haut). Une compétence non testée est ignorée et les autres pondérations sont réparties. Pas de S global s’il manque une compétence ou si l’une d’elles est sous B.</p>
      <p class="small">Force : 1RM (réel, ou estimé par la formule d’Epley de 2 à 10 répétitions) divisé par ton poids de corps du jour du test.</p>
      {band && B.tests.map(t => {
        const th = thresholds(t, sex, band);
        return (
          <div class="lv-src">
            <b>{t.label}</b>
            {th ? <div class="lv-th">{B.ranks.slice(1).map((k, i) => <span><small>{k}</small>{t.dir === 'down' ? '< ' : '≥ '}{fmtValue(t, th[i + 1]).replace(' × PDC', '×').replace(' rép.', '')}</span>)}</div>
              : <small class="muted">Pas de barème pour ce profil : résultat affiché sans rang.</small>}
            {t.adjNote && <small class="muted">{t.adjNote}</small>}
          </div>
        );
      })}
      {band && OPL.n[sex]?.[band] && <p class="small"><b>Force, en plus du rang :</b> ta position parmi {OPL.n[sex][band].squat.toLocaleString('fr-FR')} compétiteurs réels ({SEX[sex]}s {band.replace('-', '–')} ans, compétitions sans équipement). Ce sont des compétiteurs entraînés, plus forts que la moyenne des gens : « mieux que 30 % » est déjà un bon niveau.</p>}
      <h3>Sources</h3>
      {Object.values(B.sources).map(s => <p class="muted small">{s}</p>)}
      <p class="muted small">Percentiles force : meilleur rapport charge / poids de corps de chaque athlète, compétitions SBD sans équipement, données OpenPowerlifting (domaine public) du {OPL.date.split('-').reverse().join('/')}.</p>
      <p class="muted small">Les seuils sont dans le fichier baremes.json de l’appli : modifier un seuil recalcule tous les rangs.</p>
    </Sheet>
  );
}

// ——— Carte de rang 1080 × 1350 : pentagone des 5 compétences.
function drawCard(ev, badge) {
  const { C, fh, fb } = themeOf();
  const W = 1080, H = 1350, P = 80, cx = W / 2, cy = 760, R = 290;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const text = (s, x, y, size, color, { font = fb, weight = 400, align = 'left' } = {}) => {
    g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = align; g.fillText(String(s), x, y);
  };
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  text('F O N T E', P, 120, 30, C.muted, { weight: 600 });
  text('MON NIVEAU', P, 190, 34, C.accent, { weight: 700 });
  text(ev.global.rank, W - P, 300, 220, C.accent, { font: fh, weight: 800, align: 'right' });
  text(`${fmtNum(ev.global.score)} / 6`, P, 290, 72, C.text, { font: fh, weight: 800 });
  if (ev.global.partial) text(`Niveau partiel : ${ev.global.n}/${ev.global.of} compétences`, P, 345, 28, C.muted);

  const n = B.competences.length, pt = (i, r) => [cx + r * Math.sin((2 * Math.PI * i) / n), cy - r * Math.cos((2 * Math.PI * i) / n)];
  const poly = (rs, fill, stroke) => {
    g.beginPath();
    rs.forEach((r, i) => { const [x, y] = pt(i, r); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 3; g.stroke(); }
  };
  for (let k = 1; k <= 6; k++) poly(Array(n).fill((R * k) / 6), null, C.surface);
  g.globalAlpha = 0.35;
  poly(B.competences.map(cp => (R * (ev.comps[cp.id]?.note || 0)) / 6), C.accent);
  g.globalAlpha = 1;
  poly(B.competences.map(cp => (R * (ev.comps[cp.id]?.note || 0)) / 6), null, C.accent);
  B.competences.forEach((cp, i) => {
    const [x, y] = pt(i, R + 80), al = Math.abs(x - cx) < 10 ? 'center' : x > cx ? 'left' : 'right';
    const dx = al === 'left' ? -40 : al === 'right' ? 40 : 0;
    text(ev.comps[cp.id]?.rank || '–', x + dx, y, 56, ev.comps[cp.id] ? C.text : C.muted, { font: fh, weight: 800, align: al });
    text(cp.label, x + dx, y + 38, 28, C.muted, { align: al });
  });
  text(badge, P, H - 110, 26, C.muted);
  text(new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }), P, H - 66, 26, C.muted);
  return c;
}
