import { useEffect, useMemo, useRef } from 'react';
import type { Side } from '../core/types';

const INK = '#2B2926', LIME = '#BDCB4E', GRN = '#76975A', YEL = '#F5F38B';
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The name written as a move line. On hover the blank empties and fills with first moves. */
export function Logo({ size = 28 }: { size?: number }) {
  const ref = useRef<HTMLSpanElement>(null), busy = useRef(false);
  const play = async () => {
    const u = ref.current;
    if (!u || busy.current || still()) return;
    busy.current = true;
    u.style.width = u.offsetWidth + 'px';
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), put = (t: string) => { u.textContent = t || '\u00a0'; };
    for (const word of ['e4', 'd4', 'move first']) {
      put(''); await wait(140);
      for (let i = 1; i <= word.length; i++) { put(word.slice(0, i)); await wait(word.length > 3 ? 42 : 90); }
      if (word !== 'move first') await wait(320);
    }
    u.style.width = ''; busy.current = false;
  };
  return <span className="logo" role="img" aria-label="Move First" style={{ fontSize: size }} onPointerEnter={play} onClick={play}><i>1.</i> <u ref={ref}>move first</u></span>;
}

export type MascotId = 'square' | 'pip' | 'skye';
export type Mood = 'idle' | 'think' | 'explain' | 'wrong' | 'right' | 'rest';
export const MASCOTS: { id: MascotId; name: string }[] = [{ id: 'square', name: 'The square' }, { id: 'pip', name: 'Pip the pawn' }, { id: 'skye', name: 'Skye the knight' }];

interface Body { fill: string; shade: string; face: [number, number, number]; arms: [number, number][]; d: string; extra: string; over?: string; profile?: boolean; floor: number }
const body = (id: MascotId, side: Side): Body => ({
  pip: { fill: '#fff', shade: '#e4e1d6', face: [60, 43, 1], arms: [[41, 82], [79, 82]], floor: 98, extra: '',
    d: 'M60,14 C78,14 89,27 89,43 C89,55 83,64 75,69 C86,76 95,89 95,102 C95,109 91,112 85,112 L35,112 C29,112 25,109 25,102 C25,89 34,76 45,69 C37,64 31,55 31,43 C31,27 42,14 60,14 Z' },
  skye: { fill: '#fff', shade: '#e4e1d6', face: [47, 45, 0.9], arms: [], profile: true, floor: 98, extra: '',
    d: 'M34,112 C27,112 25,107 26,101 C28,92 36,86 45,80 C38,83 28,85 21,79 C13,72 14,62 21,55 C27,48 28,40 34,32 C38,27 43,23 50,21 L48,4 C56,6 63,12 67,20 C89,24 101,42 100,68 C100,79 97,84 96,90 C101,97 101,112 88,112 Z',
    over: `<path d="M66,21 C88,24 100,42 98,76 C91,70 89,64 89,59 C84,57 81,51 81,46 C75,45 71,39 71,34 C66,32 64,27 66,21 Z" fill="#8a857c"/><circle cx="23" cy="60" r="2.2" fill="${INK}"/><path d="M34,86 C52,98 76,97 97,85 L98,97 C78,108 50,108 29,97 Z" fill="${GRN}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M47,93 l-3,11 M60,97 l-1,11 M74,96 l1,11 M87,91 l3,11" stroke="${YEL}" stroke-width="3"/>` },
  // e4 when you play White, e5 when you play Black.
  square: { fill: LIME, shade: '#a6b43c', face: [60, 58, 1] as [number, number, number], arms: [[25, 72], [95, 72]] as [number, number][], floor: 88,
    extra: '<path d="M46,100 V111 M74,100 V111" stroke="#8a962f" stroke-width="8" stroke-linecap="round"/>',
    d: 'M32,22 H88 C95,22 99,26 99,33 V89 C99,96 95,100 88,100 H32 C25,100 21,96 21,89 V33 C21,26 25,22 32,22 Z',
    over: `<g font-size="15" font-weight="700" fill="#5d6a14"><text x="28" y="39">${side === 'black' ? 5 : 4}</text><text x="84" y="93">e</text></g>` },
} as Record<MascotId, Body>)[id];

function draw(id: MascotId, side: Side) {
  const b = body(id, side), cid = `ms-${id}`, [fx, fy, k] = b.face, L = INK;
  const arm = ([x, y]: [number, number], s: string, o: boolean) => `<g class="arm arm-${s}" style="transform-origin:${x}px ${y}px"><path d="M${x},${y} v26" stroke="${o ? L : b.fill}" stroke-width="${o ? 18 : 8}" stroke-linecap="round"/></g>`;
  const arms = (o: boolean) => b.arms.map((a, i) => arm(a, 'lr'[i], o)).join('');
  const eyes = b.profile ? [[0, 0]] : [[-10, 0], [10, 0]], mx = b.profile ? -17 : 0, my = b.profile ? 24 : 12, mk = b.profile ? 0.8 : 1;
  const l = `fill="none" stroke="${L}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"`;
  const face = `<g transform="translate(${fx} ${fy}) scale(${k})"><g class="look"><g class="eyes">${eyes.map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3.9" ry="5" fill="${L}"/><circle cx="${x + 1.3}" cy="${y - 1.7}" r="1.3" fill="#fff"/>`).join('')}</g><g class="eyes-happy" ${l}>${eyes.map(([x, y]) => `<path d="M${x - 5},${y + 2} q5,-7 10,0"/>`).join('')}</g><g class="eyes-shut" ${l}>${eyes.map(([x, y]) => `<path d="M${x - 5},${y} q5,4 10,0"/>`).join('')}</g><g class="brows" ${l}>${b.profile ? '<path class="br" d="M-6,-10 L5,-10"/>' : '<path class="bl" d="M-15,-10 L-6,-10"/><path class="br" d="M6,-10 L15,-10"/>'}</g><g transform="translate(${mx} ${my}) scale(${mk})"><path class="m m-idle" d="M-4.5,0 q4.5,3.6 9,0" ${l}/><path class="m m-think" d="M-1,1 h6" ${l}/><g class="m m-explain"><ellipse class="talk" cx="0" cy="1.5" rx="4.6" ry="3.8" fill="${L}"/></g><path class="m m-wrong" d="M-5,2.4 q2.5,-3 5,0 t5,0" ${l}/><path class="m m-right" d="M-7,-1.5 H7 C7,4.5 4,7.5 0,7.5 C-4,7.5 -7,4.5 -7,-1.5 Z" fill="${L}"/><path class="m m-rest" d="M-2,1 h4" ${l}/></g></g></g>`;
  return `<ellipse cx="60" cy="115" rx="36" ry="4" fill="#000" opacity=".22"/><g class="bob">${b.extra}${arms(true)}<clipPath id="${cid}"><path d="${b.d}"/></clipPath><path d="${b.d}" fill="${b.fill}"/><rect clip-path="url(#${cid})" x="0" y="${b.floor}" width="120" height="30" fill="${b.shade}"/><path d="${b.d}" fill="none" stroke="${L}" stroke-width="6" stroke-linejoin="round"/>${b.over ?? ''}${arms(false)}${face}</g>`;
}

export function Mascot({ id, mood, side = 'white', size = 46, look = [0, 3] }: { id: MascotId; mood: Mood; side?: Side; size?: number; look?: [number, number] }) {
  const html = useMemo(() => ({ __html: draw(id, side) }), [id, side]);
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => { ref.current?.style.setProperty('--lx', String(look[0])); ref.current?.style.setProperty('--ly', String(look[1])); }, [look[0], look[1]]);
  return <svg ref={ref} className={`masc s-${mood}`} data-m={id} viewBox="0 0 120 122" width={size} height={size} aria-hidden="true" dangerouslySetInnerHTML={html} />;
}
