// @ts-nocheck: path data and string templates, checked by the screenshots.
/* Five original chess piece sets, drawn for this project.
 Every set is a function (type, colour) -> inner SVG for a 100x100 box.
 type is one of p n b r q k, colour is w or b. */
type T = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
type C2 = 'w' | 'b';
// Mirror a right-hand profile (top centre to bottom centre) into a closed outline.
const sym = (src) => {
  const t = src.trim().split(/\s+/); let p = t[0].split(',').map(Number); const start = p, seg = [];
  for (let i = 1; i < t.length;) {
    const k = t[i++], n = k === 'C' ? 3 : k === 'Q' ? 2 : 1;
    const pts = t.slice(i, i + n).map((s) => s.split(',').map(Number)); i += n;
    seg.push({ k, from: p, pts }); p = pts[n - 1];
  }
  const m = ([x, y]) => `${+(100 - x).toFixed(2)},${y}`;
  let d = 'M' + start.join(',');
  for (const s of seg) d += s.k + s.pts.map((q) => q.join(',')).join(' ');
  d += 'L' + m(p);
  for (const s of [...seg].reverse()) d += s.k + [...s.pts.slice(0, -1).reverse(), s.from].map(m).join(' ');
  return d + 'Z';
};
const P = (d, a = '') => `<path d="${d}" ${a}/>`;
const C = (x, y, r, a = '') => `<circle cx="${x}" cy="${y}" r="${r}" ${a}/>`;
const R = (x, y, w, h, a = '', rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" ${a}/>`;
let uid = 0;

/* ---------- Club: tournament Staunton, one weight of outline ---------- */
const CL = {
  p: sym('50,20 C 58.5,20 64,26 64,33 C 64,38 61.5,42 58,44.5 L 65,47 C 67.5,48 67.5,52.5 65,53 L 58.5,53.5 C 59.5,64 63,70 69,75 C 73,78 75,81 75,85 L 75,90 L 50,90'),
  r: sym('50,19 L 56,19 L 56,26 L 63,26 L 63,19 L 74,19 L 74,34 C 74,38 70,40 66,42 C 65,54 66,65 69,73 C 75,76 78,80 78,85 L 78,90 L 50,90'),
  b: sym('50,20 C 61,27 69,37 68,47 C 67.5,52 64,55.5 60,57.5 L 66,60 C 68,61 68,65 66,65.5 L 59.5,66 C 61,71 65,74 70,76.5 C 75,79 77,82 77,86 L 77,90 L 50,90'),
  q: sym('50,24 L 58,47 L 69,25 L 71,49 L 86,34 L 76,61 L 70,66 C 69,71 71,74 74,77 C 78,80 79,83 79,86 L 79,90 L 50,90'),
  k: sym('50,33 C 56,24 74,22 81,31 C 88,41 80,52 72,60 L 70,66 C 69,71 71,74 74,77 C 78,80 79,83 79,86 L 79,90 L 50,90'),
  n: 'M27,90 L27,85 C27,80 30,77 35,75 C35,64 45,59 50,49 C45,52 40,53 36,54 C33,59 28,62 23,59 C17,56 16,51 19,47 C23,41 26,37 28,31 C30,25 35,21 41,19 L40,9 C44,10 49,13 52,17 C69,20 80,34 80,54 C80,63 77,70 75,75 C79,77 80,80 80,85 L80,90 Z',
};
const club = (t, c) => {
  const w = c === 'w', f = w ? '#fff' : '#3b3936', s = w ? '#23211f' : '#141312', sh = w ? '#dcdad3' : '#2a2826', ln = w ? '#23211f' : '#cfccc4';
  const o = `fill="${f}" stroke="${s}" stroke-width="4" stroke-linejoin="round"`, l = `fill="none" stroke="${ln}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`;
  const id = 'c' + uid++;
  const shade = `<clipPath id="${id}">${P(CL[t])}</clipPath><path clip-path="url(#${id})" fill="${sh}" d="${t === 'n' ? 'M52,17 C64,30 66,56 58,74 L58,90 L90,90 L90,10 Z' : 'M61,0 C62,30 60,60 66,90 L100,90 L100,0 Z'}"/>`;
  const extra = {
    p: P('M30,81 L70,81', l), r: P('M31,41 L69,41 M31,77 L69,77', l),
    b: P('M50,33 L50,47 M43.5,40 L56.5,40', l) + P('M29,82 L71,82', l),
    q: P('M31,64 Q50,58 69,64 M27,81 Q50,76 73,81', l), k: P('M30,62 Q50,56 70,62 M50,56 L50,36 M27,81 Q50,76 73,81', l),
    n: C(37, 33, 3, `fill="${ln}"`) + P('M23,52 L25,51 M34,79 L73,79 M59,27 C68,36 70,48 68,60', l),
  }[t];
  const top = { b: C(50, 15, 5.5, o), q: C(50, 20, 5, o) + C(70, 21, 5, o) + C(30, 21, 5, o) + C(87, 30, 5, o) + C(13, 30, 5, o), k: P('M50,31 L50,9 M41.5,17 L58.5,17', `stroke="${s}" stroke-width="10.5" stroke-linecap="square"`) + P('M50,31 L50,9 M41.5,17 L58.5,17', `stroke="${f}" stroke-width="4" stroke-linecap="square"`) }[t] || '';
  return (t === 'k' ? top : '') + P(CL[t], o) + shade + P(CL[t], `fill="none" stroke="${s}" stroke-width="4" stroke-linejoin="round"`) + extra + (t === 'k' ? '' : top);
};

/* ---------- Slim: tall and fine, long necks ---------- */
const SL = {
  p: sym('50,30 C 56.5,30 60,34.5 60,39.5 C 60,44 57.5,47 55,48.5 L 60,50 L 60,53.5 L 54.5,54 C 55,66 58,74 65,80 L 67,82 L 67,90 L 50,90'),
  r: sym('50,24 L 54.5,24 L 54.5,29 L 60,29 L 60,24 L 67,24 L 67,37 L 60,41 C 59.5,58 61,70 67,79 L 70,82 L 70,90 L 50,90'),
  b: sym('50,17 C 57,25 61.5,32 61.5,39 C 61.5,45 58.5,48.5 55,51 L 62,53 L 62,56.5 L 55,57 C 55.5,68 59,75 67,80 L 69,82 L 69,90 L 50,90'),
  q: sym('50,20 L 56,24 L 62,18 L 67,24 L 73,19 L 65,46 L 58,50 L 65,52.5 L 65,56 L 56.5,57 C 57,68 61,75 69,80 L 72,82 L 72,90 L 50,90'),
  k: sym('50,24 C 58,20 69,20 72,26 L 64,46 L 58,50 L 65,52.5 L 65,56 L 56.5,57 C 57,68 61,75 69,80 L 72,82 L 72,90 L 50,90'),
  n: 'M30,90 L30,82 L36,79 C37,68 47,60 51,46 C46,50 40,51 36,51.5 L30,57 C26,58 22,55 22,51 L24,45 C28,40 31,35 33,29 C36,23 40,20 45,18 L46,8 L53,17 C66,22 72,35 71,52 C70,63 66,70 67,79 L72,82 L72,90 Z',
};
const slim = (t, c) => {
  const w = c === 'w', f = w ? '#fffdf6' : '#262422', s = w ? '#23211f' : '#e9e6dc';
  const under = w ? '' : P(SL[t], 'fill="none" stroke="#141312" stroke-width="7" stroke-linejoin="round"');
  const o = `fill="${f}" stroke="${s}" stroke-width="2.4" stroke-linejoin="round"`, l = `fill="none" stroke="${s}" stroke-width="2.4" stroke-linecap="round"`;
  const ex = { p: P('M34,82 L66,82', l), r: P('M40,41 L60,41 M31,82 L69,82', l), b: C(50, 12.5, 3.6, o) + P('M56,28 L50,37', l) + P('M32,82 L68,82', l), q: C(50, 14, 3.4, o) + P('M36,46 L64,46 M29,82 L71,82', l), k: P('M50,22 L50,7 M44,12.5 L56,12.5', w ? l + ' ' : l) + P('M36,46 L64,46 M50,46 L50,24 M29,82 L71,82', l), n: C(41, 31, 2.2, `fill="${s}"`) + P('M31,82 L71,82 M55,25 C63,33 64,44 61,54', l) }[t];
  const kc = t === 'k' && !w ? P('M50,22 L50,7 M44,12.5 L56,12.5', 'stroke="#141312" stroke-width="7" stroke-linecap="round"') : '';
  return `<g transform="translate(50 90) scale(1.04) translate(-50 -89)">${under}${kc}${P(SL[t], o)}${ex}</g>`;
};

/* ---------- Fold: folded paper, straight edges, a lit and a shaded side ---------- */
const fold = (t, c) => {
  const w = c === 'w', [a, b, d, e] = w ? ['#ffffff', '#d9d5c9', '#f0eee6', '#b9b4a5'] : ['#4d4a46', '#2a2826', '#3b3835', '#191817'];
  const pg = (pts, f) => `<polygon points="${pts}" fill="${f}" stroke="${f}" stroke-width=".6"/>`;
  const base = (x) => pg(`${100 - x},90 ${106 - x},79 50,79 50,90`, d) + pg(`${x},90 ${x - 6},79 50,79 50,90`, e);
  const G = {
    p: pg('50,22 36,34 41,48 50,51', a) + pg('50,22 64,34 59,48 50,51', b) + pg('50,48 41,48 32,79 50,79', d) + pg('50,48 59,48 68,79 50,79', e) + base(74),
    r: pg('28,20 38,20 38,28 45,28 45,20 50,20 50,42 34,42', a) + pg('72,20 62,20 62,28 55,28 55,20 50,20 50,42 66,42', b) + pg('36,42 50,42 50,79 31,79', d) + pg('64,42 50,42 50,79 69,79', e) + base(77),
    b: pg('50,10 31,42 40,58 50,58', a) + pg('50,10 57,22 49,36 53,39 61,28 69,42 60,58 50,58', b) + pg('41,58 50,58 50,79 31,79', d) + pg('59,58 50,58 50,79 69,79', e) + base(76),
    q: pg('12,28 33,44 36,62 28,62', a) + pg('30,16 50,42 50,62 34,62', d) + pg('88,28 67,44 64,62 72,62', b) + pg('70,16 50,42 50,62 66,62', e) + pg('50,12 42,34 50,62', a) + pg('50,12 58,34 50,62', b) + pg('30,62 50,62 50,79 34,79', a) + pg('70,62 50,62 50,79 66,79', b) + base(79),
    k: pg('46,8 50,8 50,30 46,30 46,21 39,21 39,14 46,14', a) + pg('54,8 50,8 50,30 54,30 54,21 61,21 61,14 54,14', b) + pg('50,28 26,28 18,42 30,62 50,62', a) + pg('50,28 74,28 82,42 70,62 50,62', b) + pg('50,28 38,45 50,62', d) + pg('50,28 62,45 50,62', e) + pg('30,62 50,62 50,79 34,79', d) + pg('70,62 50,62 50,79 66,79', e) + base(79),
    n: pg('42,10 47,24 30,30', a) + pg('47,24 30,30 16,50 22,60 34,56 50,46', a) + pg('42,10 47,24 66,26 56,17', b) + pg('47,24 66,26 80,50 62,54 50,46', b) + pg('50,46 62,54 80,50 76,79 54,79', e) + pg('50,46 34,64 32,79 54,79 62,54', d) + pg('34,35 41,33 37,40', w ? '#23211f' : '#e9e6dc') + base(80),
  };
  const edge = G[t].replace(/fill="[^"]*" stroke="[^"]*" stroke-width="\.6"/g, `fill="none" stroke="${w ? '#23211f' : '#0f0e0e'}" stroke-width="${w ? 6 : 4}" stroke-linejoin="round"`);
  return edge + G[t];
};

/* ---------- Pebble: round, heavy, friendly ---------- */
const PB = {
  p: sym('50,27 C 61,27 68,34 68,43 C 68,49 65,54 61,57 C 70,62 77,71 77,81 C 77,87 74,90 69,90 L 50,90'),
  r: sym('50,24 L 58,24 L 58,31 L 63,31 L 63,24 L 74,24 C 78,24 80,26 80,30 L 80,42 C 80,47 77,50 73,52 L 75,68 C 80,71 82,76 82,81 C 82,87 79,90 74,90 L 50,90'),
  b: sym('50,18 C 58,22 74,37 74,50 C 74,57 71,61 67,64 C 75,68 80,75 80,82 C 80,87 77,90 72,90 L 50,90'),
  q: sym('50,25 L 60,40 L 70,22 L 76,40 L 88,35 C 88,48 85,58 77,65 C 82,70 84,76 84,82 C 84,87 81,90 76,90 L 50,90'),
  k: sym('50,33 C 57,27 85,24 87,42 C 88,52 83,60 77,65 C 82,70 84,76 84,82 C 84,87 81,90 76,90 L 50,90'),
  n: 'M28,90 C21,90 19,86 20,80 C21,72 28,67 37,62 C31,65 24,66 19,61 C13,56 15,49 20,44 C25,39 25,33 30,27 C33,23 37,20 42,19 C41,13 46,10 51,14 L56,19 C73,22 84,36 83,56 C83,64 81,68 80,72 C84,77 86,90 74,90 Z',
};
const pebble = (t, c) => {
  const w = c === 'w', f = w ? '#fff' : '#45423e', s = w ? '#2b2926' : '#171614', sh = w ? '#e4e1d6' : '#312f2c', hi = w ? '#2b2926' : '#8a857c';
  const o = `fill="${f}" stroke="${s}" stroke-width="6" stroke-linejoin="round"`, id = 'p' + uid++;
  const top = { b: C(50, 16, 6.5, o), q: C(50, 20, 6.5, o) + C(70, 18, 6, o) + C(30, 18, 6, o) + C(89, 32, 6, o) + C(11, 32, 6, o), k: P('M50,32 L50,12 M42,19 L58,19', `stroke="${s}" stroke-width="15" stroke-linecap="round"`) + P('M50,32 L50,12 M42,19 L58,19', `stroke="${f}" stroke-width="5" stroke-linecap="round"`) }[t] || '';
  const l = `fill="none" stroke="${w ? s : '#b8b3a8'}" stroke-width="4.5" stroke-linecap="round"`;
  const ex = { b: P('M50,38 L50,52 M43,45 L57,45', l), n: C(37, 37, 4, `fill="${w ? s : '#d9d5c9'}"`), k: P('M36,52 Q50,46 64,52', l), q: P('M36,56 Q50,50 64,56', l), r: P('M40,46 L60,46', l), p: '' }[t];
  return `<g transform="translate(50 90) scale(.94) translate(-50 -90)">` + (t === 'k' ? top : '') + P(PB[t], o) + `<clipPath id="${id}">${P(PB[t])}</clipPath><g clip-path="url(#${id})">${R(0, 74, 100, 30, `fill="${sh}"`)}</g>` + P(PB[t], `fill="none" stroke="${s}" stroke-width="6" stroke-linejoin="round"`) + ex + (t === 'k' ? '' : top) + '</g>';
};

/* ---------- Stencil: solid silhouettes, bridged like a crate stamp ---------- */
const stencil = (t, c) => {
  const w = c === 'w', f = w ? '#ffffff' : '#1f1e1c', id = 's' + uid++;
  const g = { b: C(50, 14, 6), q: C(50, 19, 5.5) + C(70, 20, 5.5) + C(30, 20, 5.5) + C(87, 29, 5.5) + C(13, 29, 5.5), k: R(46, 6, 8, 24) + R(38.5, 12, 23, 8) }[t] || '';
  const cut = { p: 'M20,57 H80 M20,77 H80', r: 'M20,40 H80 M20,75 H80', b: 'M62,22 L50,42 M20,61 H80 M20,78 H80', q: 'M10,62 H90 M10,78 H90', k: 'M50,31 V58 M10,62 H90 M10,78 H90', n: 'M20,77 H90 M50,16 C62,32 62,46 50,60' }[t];
  const m = `<mask id="${id}"><rect width="100" height="100" fill="#fff"/>${P(cut, 'fill="none" stroke="#000" stroke-width="4.5"')}${t === 'n' ? C(36, 33, 3.6, 'fill="#000"') : ''}</mask>`;
  const back = w ? `<g fill="#23211f" stroke="#23211f" stroke-width="7" stroke-linejoin="round">${g}${P(CL[t])}</g>` : '';
  return m + back + `<g mask="url(#${id})" fill="${f}">${g}${P(CL[t])}</g>`;
};

export type PieceSetId = 'club' | 'slim' | 'fold' | 'pebble' | 'stencil';
export const PIECE_SETS: { id: PieceSetId; name: string; draw: (t: T, c: C2) => string }[] = [
  { id: 'club', name: 'Club', draw: club },
  { id: 'slim', name: 'Slim', draw: slim },
  { id: 'fold', name: 'Fold', draw: fold },
  { id: 'pebble', name: 'Pebble', draw: pebble },
  { id: 'stencil', name: 'Stencil', draw: stencil },
];
const cache = new Map<string, string>();
/** Inner SVG for a 100x100 box. */
export const pieceSvg = (set: PieceSetId, type: T, color: C2): string => {
  const key = set + color + type;
  if (!cache.has(key)) cache.set(key, PIECE_SETS.find((s) => s.id === set)!.draw(type, color));
  return cache.get(key)!;
};
