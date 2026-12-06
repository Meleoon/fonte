import { useEffect, useRef, useState } from 'preact/hooks';
import { MUSCLES } from '../exercises.js';
import { review, fmtDur, fmtKg } from '../calc.js';
import { Chips } from '../chart.jsx';
import { Sheet } from '../ui.jsx';

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const tonnage = v => (v >= 10000 ? fmtKg(Math.round(v / 100) / 10) + ' t' : fmtKg(Math.round(v)) + ' kg');
const titleOf = (kind, t) => kind === 'annee' ? String(new Date(t).getFullYear())
  : new Date(t).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase());
const labelsOf = (kind, r) => kind === 'annee' ? MONTHS : r.buckets.map((_, i) => 'S' + (i + 1));

// Bilan mensuel ou annuel, comparé à la période précédente.
export function Review({ ws, byId }) {
  const [kind, setKind] = useState('mois'), [t, setT] = useState(Date.now()), [img, setImg] = useState(false);
  const muscleOf = id => byId[id];
  const r = review(ws, kind, t, muscleOf), prev = review(ws, kind, r.from - 1, muscleOf);
  const shift = d => { const x = new Date(r.from); kind === 'annee' ? x.setFullYear(x.getFullYear() + d) : x.setMonth(x.getMonth() + d); setT(x.getTime()); };
  // Pas d'écart affiché pour la période en cours : elle n'est pas finie, la comparaison serait trompeuse.
  const delta = (a, b, fmt = String) => r.to <= Date.now() && b && a !== b ? <small class={'delta ' + (a > b ? 'up' : 'down')}>{a > b ? '+' : '−'}{fmt(Math.abs(a - b))}</small> : null;
  const maxB = Math.max(1, ...r.buckets), labels = labelsOf(kind, r);

  return (
    <section class="card">
      <h3>Bilan</h3>
      <Chips items={[['mois', 'Mois'], ['annee', 'Année']]} value={kind} onChange={setKind} />
      <div class="cal-head">
        <button class="icon-btn" onClick={() => shift(-1)} aria-label="Période précédente">‹</button>
        <h3>{titleOf(kind, r.from)}</h3>
        <button class="icon-btn" onClick={() => shift(1)} disabled={r.to > Date.now()} aria-label="Période suivante">›</button>
      </div>
      {!r.count && <p class="muted small center">Aucune séance sur cette période.</p>}
      {r.count > 0 && (
        <>
          <div class="stats">
            <div><b>{r.count}</b><small>séances {delta(r.count, prev.count)}</small></div>
            <div><b>{fmtDur(r.duration)}</b><small>au total</small></div>
            <div><b>{tonnage(r.volume)}</b><small>soulevés</small></div>
            <div><b>{r.prs}</b><small>records {delta(r.prs, prev.prs)}</small></div>
            <div><b>{r.activeDays}</b><small>jours actifs</small></div>
            <div><b>{r.sets}</b><small>séries {delta(r.sets, prev.sets)}</small></div>
          </div>
          <div class="rv-bars" aria-label={kind === 'annee' ? 'Séances par mois' : 'Séances par semaine'}>
            {r.buckets.map((n, i) => <div><i style={{ height: (n / maxB) * 100 + '%' }} /><small>{labels[i]}</small></div>)}
          </div>
          {r.topEx.length > 0 && <p class="small"><span class="muted">Le plus travaillé : </span>{r.topEx.map(e => `${e.name} (${e.sets})`).join(' · ')}</p>}
          <button class="btn wide" onClick={() => setImg(true)}>Créer l’image à partager</button>
        </>
      )}
      {img && <ImageSheet make={() => draw(r, kind)} name={`fonte-bilan-${kind === 'annee' ? new Date(r.from).getFullYear() : new Date(r.from).toISOString().slice(0, 7)}.png`}
        alt={`Bilan ${titleOf(kind, r.from)}`} onClose={() => setImg(false)} />}
    </section>
  );
}

// Image 1080 × 1350 aux couleurs du style choisi.
function draw(r, kind) {
  const { C, fh, fb } = themeOf();
  const W = 1080, H = 1350, P = 80;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const text = (s, x, y, size, color, { font = fb, weight = 400, align = 'left', max } = {}) => {
    g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = align;
    let t = String(s);
    if (max) while (t.length > 1 && g.measureText(t).width > max) t = t.slice(0, -2) + '…';
    g.fillText(t, x, y);
  };
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W, 0, 0, W, 0, 700);
  glow.addColorStop(0, C.accent); glow.addColorStop(1, 'transparent');
  g.globalAlpha = 0.16; g.fillStyle = glow; g.fillRect(0, 0, W, H); g.globalAlpha = 1;

  text('F O N T E', P, 120, 30, C.muted, { weight: 600 });
  text(kind === 'annee' ? 'BILAN DE L’ANNÉE' : 'BILAN DU MOIS', P, 190, 34, C.accent, { weight: 700 });
  text(titleOf(kind, r.from), P, 290, 92, C.text, { font: fh, weight: 800, max: W - 2 * P });

  const tiles = [[r.count, 'séances'], [fmtDur(r.duration), 'à l’entraînement'], [tonnage(r.volume), 'soulevés'], [r.prs, r.prs > 1 ? 'records battus' : 'record battu']];
  const tw = (W - 2 * P - 30) / 2;
  tiles.forEach(([val, label], i) => {
    const x = P + (i % 2) * (tw + 30), y = 350 + Math.floor(i / 2) * 230;
    g.fillStyle = C.surface; g.beginPath(); g.roundRect(x, y, tw, 200, 28); g.fill();
    text(val, x + 36, y + 112, 76, C.text, { font: fh, weight: 800, max: tw - 72 });
    text(label, x + 36, y + 162, 30, C.muted);
  });

  text(kind === 'annee' ? 'SÉANCES PAR MOIS' : 'SÉANCES PAR SEMAINE', P, 880, 26, C.muted, { weight: 600 });
  const n = r.buckets.length, gap = 14, bw = (W - 2 * P - gap * (n - 1)) / n, maxB = Math.max(1, ...r.buckets), labels = labelsOf(kind, r);
  r.buckets.forEach((b, i) => {
    const x = P + i * (bw + gap), h = Math.max(6, (b / maxB) * 120);
    g.fillStyle = b ? C.accent : C.surface; g.beginPath(); g.roundRect(x, 1030 - h, bw, h, 8); g.fill();
    text(labels[i], x + bw / 2, 1068, 24, C.muted, { align: 'center' });
  });

  if (r.topEx.length) {
    text('LE PLUS TRAVAILLÉ', P, 1130, 26, C.muted, { weight: 600 });
    r.topEx.forEach((e, i) => {
      text(e.name, P, 1180 + i * 46, 34, C.text, { weight: 600, max: W - 2 * P - 200 });
      text(`${e.sets} séries`, W - P, 1180 + i * 46, 30, C.accent, { weight: 700, align: 'right' });
    });
  } else if (r.muscles[0]) {
    text('MUSCLE N° 1 : ' + (MUSCLES[r.muscles[0][0]]?.label || '').toUpperCase(), P, 1130, 26, C.muted, { weight: 600 });
  }
  text(`${r.activeDays} jour${r.activeDays > 1 ? 's' : ''} actif${r.activeDays > 1 ? 's' : ''} · ${r.sets} séries`, P, 1305, 26, C.muted);
  return c;
}

// Couleurs et polices du style choisi, pour dessiner une image.
export function themeOf() {
  const cs = getComputedStyle(document.documentElement), v = k => cs.getPropertyValue(k).trim();
  return {
    C: { bg: v('--bg'), surface: v('--surface2'), text: v('--text'), muted: v('--muted'), accent: v('--accent') },
    fh: getComputedStyle(document.querySelector('h2') || document.body).fontFamily, fb: getComputedStyle(document.body).fontFamily
  };
}

export function ImageSheet({ make, name, alt, onClose }) {
  const [url, setUrl] = useState(null), file = useRef(null);
  useEffect(() => {
    let u;
    make().toBlob(b => {
      file.current = new File([b], name, { type: 'image/png' });
      setUrl(u = URL.createObjectURL(b));
    }, 'image/png');
    return () => u && URL.revokeObjectURL(u);
  }, []);
  const share = async () => {
    const f = file.current;
    if (navigator.canShare?.({ files: [f] })) { try { return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = url; a.download = f.name; a.click();
  };
  return (
    <Sheet title="Image à partager" onClose={onClose} full>
      {url ? <img src={url} class="photo-big" alt={alt} /> : <p class="muted">Création…</p>}
      <button class="btn wide" disabled={!url} onClick={share}>Partager ou enregistrer</button>
      <p class="muted small">L’image reprend les couleurs du style choisi (Réglages › Apparence). Rien d’autre que ces chiffres n’est partagé.</p>
    </Sheet>
  );
}
