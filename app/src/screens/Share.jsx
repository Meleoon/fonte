import { useEffect, useState } from 'preact/hooks';
import { useExercises, importRoutine } from '../db.js';
import { buildShare, encodeShare, decodeShare, parseShare, codeFrom, MAX_JSON } from '../share.js';
import { fmtKg, fmtSec } from '../calc.js';
import { Sheet, toast } from '../ui.jsx';

const linkOf = code => `${location.href.split('#')[0]}#r=${code}`;
const standalone = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Lien copié'); } catch { prompt('Copie ce lien :', text); }
}

export function ShareSheet({ routine, onClose }) {
  const exs = useExercises();
  const [code, setCode] = useState(null);
  const data = buildShare(routine, exs);
  useEffect(() => { encodeShare(data).then(setCode); }, []);

  const sendLink = async () => {
    const url = linkOf(code);
    if (navigator.share) { try { return await navigator.share({ title: routine.name, text: `Ma routine « ${routine.name} » sur Stratos`, url }); } catch (e) { if (e.name === 'AbortError') return; } }
    copy(url);
  };
  const sendFile = async () => {
    const name = `${routine.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'routine'}.fonte.json`;
    const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  return (
    <Sheet title={`Partager « ${routine.name} »`} onClose={onClose}>
      <p class="muted small">Seule cette routine part : exercices, séries et charges cibles{data.exercises.length ? `, plus ${data.exercises.length} exercice(s) perso` : ''}. Ni historique, ni dossiers, ni notes de séance.</p>
      <button class="btn wide" disabled={!code} onClick={sendLink}>Envoyer le lien</button>
      <button class="btn ghost wide" disabled={!code} onClick={() => copy(linkOf(code))}>Copier le lien</button>
      <button class="btn ghost wide" onClick={sendFile}>Envoyer en fichier</button>
      <p class="muted small">Le lien contient la routine elle-même : rien n’est envoyé sur un serveur.</p>
    </Sheet>
  );
}

// Import : depuis un lien collé, un fichier, ou l'adresse ouverte (#r=…). Toujours un aperçu avant d'ajouter.
export function ImportSheet({ code: initial, onClose }) {
  const exs = useExercises();
  const [text, setText] = useState(''), [sh, setSh] = useState(null), [err, setErr] = useState('');
  const show = async p => { setErr(''); try { setSh(await p); } catch (e) { setSh(null); setErr(e.message); } };
  useEffect(() => { if (initial) show(decodeShare(initial)); }, []);

  const fromFile = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) show(f.size > MAX_JSON ? Promise.reject(new Error('Fichier trop volumineux.')) : f.text().then(parseShare));
  };
  const add = async () => { await importRoutine(sh); toast(`Routine « ${sh.name} » ajoutée`); onClose(); };

  const names = Object.fromEntries([...exs, ...(sh?.customs || [])].map(e => [e.id, e.name]));
  const setTxt = s => s.sec != null ? fmtSec(s.sec) : [s.kg != null && fmtKg(s.kg) + ' kg', s.reps != null && s.reps + ' reps'].filter(Boolean).join(' × ') || '–';

  return (
    <Sheet title={sh ? 'Aperçu avant import' : 'Importer une routine'} onClose={onClose} full>
      {!sh && (
        <>
          <label>Lien reçu<input value={text} onInput={e => setText(e.target.value)} placeholder="https://…#r=…" autocomplete="off" /></label>
          <button class="btn wide" disabled={!codeFrom(text)} onClick={() => show(decodeShare(codeFrom(text)))}>Voir la routine</button>
          <label class="btn ghost wide file-btn">Choisir un fichier .json<input type="file" accept="application/json,.json" onChange={fromFile} /></label>
        </>
      )}
      {err && <p class="warn">{err}</p>}
      {sh && (
        <>
          <section class="card">
            <h3>{sh.name}</h3>
            {sh.note && <p class="note-txt small">{sh.note}</p>}
            {sh.exercises.map(x => (
              <div class="hist-line">
                <span>{names[x.exId]}{x.ss && <span class="tag">superset</span>}</span>
                <span />
                <small class="muted">{x.sets.length} × {setTxt(x.sets.find(s => s.type !== 'w') || x.sets[0] || {})}</small>
              </div>
            ))}
          </section>
          {sh.customs.length > 0 && <p class="muted small">Exercices perso ajoutés à ta bibliothèque : {sh.customs.map(c => c.name).join(', ')}.</p>}
          {initial && !standalone() && (
            <p class="muted small">Tu as installé Stratos sur l’écran d’accueil ? Ses données sont séparées de Safari : copie ce lien, puis dans Stratos, Séance › Importer une routine.
              <button class="btn ghost small wide" onClick={() => copy(linkOf(initial))}>Copier le lien</button></p>
          )}
          <button class="btn wide" onClick={add}>Ajouter à mes routines</button>
          <button class="btn ghost wide" onClick={onClose}>Annuler</button>
        </>
      )}
    </Sheet>
  );
}
