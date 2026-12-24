/* Move First lab: logo marks, wordmarks and mascots. Motion lives in brand.css. */
const Brand = (() => {
  const INK = '#2B2926', CREAM = '#F5F4F0', LIME = '#BDCB4E', YEL = '#F5F38B', GRN = '#76975A';
  // A plain pawn, 40 wide and 48 tall, standing on (0,0).
  const pawn = (f, s = 'none', w = 0) => `<path d="M-15,0 C-19,0 -20,-2 -20,-5 C-20,-11 -13,-14 -8,-24 L-11,-24 C-14,-24 -14,-29 -11,-29 L-9,-29.5 A13,13 0 1 1 9,-29.5 L11,-29 C14,-29 14,-24 11,-24 L8,-24 C13,-14 20,-11 20,-5 C20,-2 19,0 15,0 Z" fill="${f}" stroke="${s}" stroke-width="${w}" stroke-linejoin="round"/>`;
  const at = (x, y, k, inner, cls = '') => `<g transform="translate(${x} ${y}) scale(${k})"><g class="${cls}">${inner}</g></g>`;
  let n = 0;

  const marks = {
    step: () => { const id = 'mk' + n++; return `<clipPath id="${id}"><rect width="64" height="64" rx="14"/></clipPath><g clip-path="url(#${id})"><rect width="64" height="32" fill="${YEL}"/><rect y="32" width="64" height="32" fill="${LIME}"/><g class="step-run">${at(32, 57, 1.02, pawn(INK))}${at(32, 121, 1.02, pawn(INK))}</g></g>`; },
    blank: () => `<rect width="64" height="64" rx="14" fill="${CREAM}"/><text x="11" y="43" font-size="34" font-weight="700" fill="${INK}">1.</text><rect class="blank-bar" x="36" y="40" width="18" height="4.5" rx="1" fill="${INK}"/>`,
    ahead: () => `<rect width="64" height="64" rx="14" fill="${GRN}"/>${at(43, 57, .64, pawn(INK), 'ahead-b')}${at(21, 45, .64, pawn('#fff'), 'ahead-w')}`,
    push: () => `<g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="8.5"><path class="push-c" d="M13,45 L32,28 L51,45" stroke="${LIME}"/><path class="push-b" d="M13,58 H51" stroke="currentColor"/></g><circle class="push-h" cx="32" cy="13" r="9.5" fill="currentColor"/>`,
    hop: () => { const q = (x, y, c, i) => `<rect class="hop-s" style="--i:${i}" x="${x}" y="${y}" width="19" height="19" rx="3" fill="${c}"/>`; return q(12, 43, LIME, 0) + q(12, 22.5, LIME, 1) + q(12, 2, LIME, 2) + q(32.5, 2, YEL, 3) + `<rect x="32.5" y="24.5" width="12" height="15" rx="3" fill="${LIME}" opacity=".5"/><circle class="hop-k" cx="42" cy="11.5" r="5" fill="${INK}"/>`; },
    crown: () => `<path d="M11,56 V24 L32,43 L53,24 V56" fill="none" stroke="currentColor" stroke-width="9.5" stroke-linejoin="round" stroke-linecap="round"/><g fill="${LIME}"><circle class="crown-d" style="--i:0" cx="11" cy="9" r="6.5"/><circle class="crown-d" style="--i:1" cx="32" cy="23" r="6.5"/><circle class="crown-d" style="--i:2" cx="53" cy="9" r="6.5"/></g>`,
  };
  const mark = (id, box = '0 0 64 64') => `<svg class="mark" viewBox="${box}" aria-hidden="true">${marks[id]()}</svg>`;
  const logos = {
    step: { name: 'Two squares', note: 'A pawn on the two highlighted squares of e2–e4, the first move of the Scotch. On hover it takes the step again.', word: '<b>move first</b>' },
    blank: { name: 'The blank', note: 'The name written as a move line, your app’s signature. On hover it empties and fills in with first moves.', word: '<i>1.</i> <u class="fill">move first</u>' },
    ahead: { name: 'One ahead', note: 'White goes, Black answers. On hover the two pawns take turns.', word: '<b>move</b> <span>first</span>' },
    push: { name: 'Push', note: 'A pawn whose body is an arrow. Works in a single colour. On hover the arrow launches.', word: '<b>move</b><span>first</span>' },
    hop: { name: 'Knight’s f', note: 'Two squares up, one across: a knight’s move that spells the f. On hover the squares light in order.', word: '<b>move</b> ', tail: '<b>irst</b>' },
    crown: { name: 'Crown M', note: 'An M that is also a queen’s crown. On hover the points bounce in turn.', word: '<b>ove First</b>' },
  };
  const lockup = (id) => { const l = logos[id]; const m = mark(id, id === 'hop' ? '11 1 42 62' : undefined);
    const inner = id === 'hop' ? l.word + m + l.tail : id === 'blank' ? l.word : m + `<span class="w">${l.word}</span>`;
    return `<span class="logo logo-${id}" role="img" aria-label="Move First">${inner}</span>`; };

  /* ---------- mascots ---------- */
  const bodies = {
    pip: { fill: '#fff', line: INK, shade: '#e4e1d6', face: [60, 43, 1], arms: [[41, 82], [79, 82]],
      d: 'M60,14 C78,14 89,27 89,43 C89,55 83,64 75,69 C86,76 95,89 95,102 C95,109 91,112 85,112 L35,112 C29,112 25,109 25,102 C25,89 34,76 45,69 C37,64 31,55 31,43 C31,27 42,14 60,14 Z', extra: '' },
    skye: { fill: '#fff', line: INK, shade: '#e4e1d6', face: [47, 45, .9], arms: [], profile: true,
      d: 'M34,112 C27,112 25,107 26,101 C28,92 36,86 45,80 C38,83 28,85 21,79 C13,72 14,62 21,55 C27,48 28,40 34,32 C38,27 43,23 50,21 L48,4 C56,6 63,12 67,20 C89,24 101,42 100,68 C100,79 97,84 96,90 C101,97 101,112 88,112 Z',
      extra: `<path d="M66,21 C88,24 100,42 98,76 C91,70 89,64 89,59 C84,57 81,51 81,46 C75,45 71,39 71,34 C66,32 64,27 66,21 Z" fill="#8a857c"/><circle cx="23" cy="60" r="2.2" fill="${INK}"/><path d="M34,86 C52,98 76,97 97,85 L98,97 C78,108 50,108 29,97 Z" fill="${GRN}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M47,93 l-3,11 M60,97 l-1,11 M74,96 l1,11 M87,91 l3,11" stroke="${YEL}" stroke-width="3"/>` },
    effie: { fill: LIME, line: INK, shade: '#a6b43c', face: [60, 58, 1], arms: [[25, 72], [95, 72]],
      d: 'M32,22 H88 C95,22 99,26 99,33 V89 C99,96 95,100 88,100 H32 C25,100 21,96 21,89 V33 C21,26 25,22 32,22 Z', extra: `<path d="M46,100 V111 M74,100 V111" stroke="#8a962f" stroke-width="8" stroke-linecap="round"/><g font-size="15" font-weight="700" fill="#5d6a14"><text x="28" y="39">4</text><text x="84" y="93">e</text></g>` },
    rory: { fill: '#fff', line: INK, shade: '#e4e1d6', face: [60, 58, 1], arms: [[33, 78], [87, 78]],
      d: 'M29,14 H43 V26 H52 V14 H68 V26 H77 V14 H91 C95,14 97,16 97,20 V36 C97,41 93,43 88,45 L90,84 C97,89 99,94 99,102 C99,109 95,112 89,112 H31 C25,112 21,109 21,102 C21,94 23,89 30,84 L32,45 C27,43 23,41 23,36 V20 C23,16 25,14 29,14 Z', extra: '' },
  };
  const mascots = {
    pip: { name: 'Pip', role: 'the pawn', note: 'Pawns make the first move, so Pip does too. Small, keen, and never above you.' },
    skye: { name: 'Skye', role: 'the knight', note: 'A Highland knight for a Scotch trainer. More of a coach than a friend.' },
    effie: { name: 'Effie', role: 'the e4 square', note: 'A square, not a piece, so she can’t be mistaken for something on the board.' },
    rory: { name: 'Rory', role: 'the rook', note: 'Solid and patient. The battlements work as hair.' },
  };
  const mascot = (id, state = 'idle', cls = '') => {
    const b = bodies[id], cid = 'ms' + n++, [fx, fy, k] = b.face, L = b.line;
    const arm = ([x, y], side, o) => `<g class="arm arm-${side}" style="transform-origin:${x}px ${y}px"><path d="M${x},${y} v26" stroke="${o ? L : b.fill}" stroke-width="${o ? 18 : 8}" stroke-linecap="round"/></g>`;
    const arms = (o) => b.arms.map((a, i) => arm(a, 'lr'[i], o)).join('');
    const eyes = b.profile ? [[0, 0]] : [[-10, 0], [10, 0]];
    const mx = b.profile ? -17 : 0, my = b.profile ? 24 : 12, mk = b.profile ? .8 : 1;
    const l = `fill="none" stroke="${L}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"`;
    const face = `<g transform="translate(${fx} ${fy}) scale(${k})"><g class="look">
      <g class="eyes">${eyes.map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3.9" ry="5" fill="${L}"/><circle cx="${x + 1.3}" cy="${y - 1.7}" r="1.3" fill="#fff"/>`).join('')}</g>
      <g class="eyes-happy" ${l}>${eyes.map(([x, y]) => `<path d="M${x - 5},${y + 2} q5,-7 10,0"/>`).join('')}</g>
      <g class="eyes-shut" ${l}>${eyes.map(([x, y]) => `<path d="M${x - 5},${y} q5,4 10,0"/>`).join('')}</g>
      <g class="brows" ${l}>${b.profile ? '<path class="br" d="M-6,-10 L5,-10"/>' : '<path class="bl" d="M-15,-10 L-6,-10"/><path class="br" d="M6,-10 L15,-10"/>'}</g>
      <g transform="translate(${mx} ${my}) scale(${mk})"><path class="m m-idle" d="M-4.5,0 q4.5,3.6 9,0" ${l}/><path class="m m-think" d="M-1,1 h6" ${l}/><g class="m m-explain"><ellipse class="talk" cx="0" cy="1.5" rx="4.6" ry="3.8" fill="${L}"/></g><path class="m m-wrong" d="M-5,2.4 q2.5,-3 5,0 t5,0" ${l}/><path class="m m-right" d="M-7,-1.5 H7 C7,4.5 4,7.5 0,7.5 C-4,7.5 -7,4.5 -7,-1.5 Z" fill="${L}"/><path class="m m-rest" d="M-2,1 h4" ${l}/></g>
    </g></g>`;
    return `<svg class="masc s-${state} ${cls}" data-m="${id}" viewBox="0 0 120 122" aria-hidden="true"><ellipse class="shadow" cx="60" cy="115" rx="36" ry="4" fill="#000" opacity=".22"/><g class="bob">${id === 'effie' ? b.extra : ''}${arms(1)}<clipPath id="${cid}"><path d="${b.d}"/></clipPath><path d="${b.d}" fill="${b.fill}"/><rect clip-path="url(#${cid})" x="0" y="${id === 'effie' ? 88 : 98}" width="120" height="30" fill="${b.shade}"/><path d="${b.d}" fill="none" stroke="${L}" stroke-width="6" stroke-linejoin="round"/>${id === 'effie' ? b.extra.replace(/<path.*?\/>/, '') : b.extra}${arms(0)}${face}</g></svg>`;
  };
  return { logos, mark, lockup, mascots, mascot };
})();
if (typeof module !== 'undefined') module.exports = Brand;
