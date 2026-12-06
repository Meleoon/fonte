// Schéma original : silhouette face / dos, muscle principal en orange plein, secondaires en orange pâle.
// Chaque zone : [vue ('f' face, 'b' dos), forme, ...paramètres] ; formes symétriques dupliquées gauche/droite.
const Z = {
  pecs: [['f', 'e', 40, 50, 9, 6]],
  delt_ant: [['f', 'e', 29, 45, 4.5, 5.5]],
  delt_lat: [['f', 'e', 25.5, 48, 3, 6], ['b', 'e', 25.5, 48, 3, 6]],
  delt_post: [['b', 'e', 29.5, 46, 4.5, 5]],
  biceps: [['f', 'e', 25, 63, 3.8, 8.5]],
  triceps: [['b', 'e', 25, 63, 3.8, 8.5]],
  avant_bras: [['f', 'e', 22.5, 84, 3.2, 10], ['b', 'e', 22.5, 84, 3.2, 10]],
  abdos: [['f', 'r', 44, 58, 12, 28]],
  obliques: [['f', 'e', 38, 74, 3.5, 9]],
  trapezes: [['b', 'p', '41,34 59,34 56,52 50,58 44,52']],
  dorsaux: [['b', 'e', 41, 63, 7, 12]],
  lombaires: [['b', 'r', 45, 72, 10, 14]],
  fessiers: [['b', 'e', 43.5, 98, 6.5, 7.5]],
  quadriceps: [['f', 'e', 42.5, 122, 6, 17]],
  adducteurs: [['f', 'e', 47.3, 112, 2.2, 10]],
  ischios: [['b', 'e', 42.5, 124, 5.5, 15]],
  mollets: [['b', 'e', 42.5, 157, 4.5, 10], ['f', 'e', 42.5, 157, 3, 9]]
};

const mirror = x => 100 - x; // symétrie gauche/droite autour de x = 50

function Shape({ z, cls }) {
  const [, s, ...a] = z;
  if (s === 'p') return <polygon points={a[0]} class={cls} />;
  if (s === 'r') return <rect x={a[0]} y={a[1]} width={a[2]} height={a[3]} rx="3" class={cls} />;
  const [cx, cy, rx, ry] = a;
  return (
    <>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} class={cls} />
      {Math.abs(cx - 50) > 1 && <ellipse cx={mirror(cx)} cy={cy} rx={rx} ry={ry} class={cls} />}
    </>
  );
}

// Silhouette neutre (identique face et dos).
const Body = () => (
  <g class="mm-body">
    <circle cx="50" cy="16" r="9" />
    <rect x="46" y="24" width="8" height="8" />
    <path d="M32 36 Q50 30 68 36 L66 90 Q50 96 34 90 Z" />
    <path d="M30 38 L22 42 L18 96 L24 98 L29 62 Z" /><path d="M70 38 L78 42 L82 96 L76 98 L71 62 Z" />
    <path d="M34 88 L49 92 L48 170 L38 172 Z" /><path d="M66 88 L51 92 L52 170 L62 172 Z" />
  </g>
);

export function MuscleMap({ muscle, secondary = [] }) {
  const view = v => {
    const zones = [];
    for (const [k, list] of Object.entries(Z)) {
      const cls = k === muscle ? 'mm-on' : secondary.includes(k) ? 'mm-sec' : 'mm-off';
      for (const z of list) if (z[0] === v) zones.push({ z, cls, on: cls !== 'mm-off' });
    }
    zones.sort((a, b) => a.on - b.on); // zones actives dessinées par-dessus
    return zones.map(({ z, cls }) => <Shape z={z} cls={cls} />);
  };
  return (
    <div class="mm">
      <svg viewBox="0 0 100 180" role="img" aria-label="Face"><Body />{view('f')}</svg>
      <svg viewBox="0 0 100 180" role="img" aria-label="Dos"><Body />{view('b')}</svg>
      <div class="mm-legend"><span><i class="mm-on" /> principal</span>{secondary.length > 0 && <span><i class="mm-sec" /> secondaire</span>}</div>
    </div>
  );
}
