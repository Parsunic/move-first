/**
 * Tap and drag in WebKit, through WebKitGTK's own driver. The driver reports its finger as a
 * mouse, so the lifted touch drag is checked a second time with touch-type pointer events.
 * For Linux machines without Playwright's WebKit build:
 *   sudo apt-get install webkit2gtk-driver xvfb
 *   npm run build && npm run e2e:webkit
 */
import { spawn, execSync } from 'node:child_process';
import assert from 'node:assert/strict';

const BASE = process.env.BASE ?? 'http://localhost:4173', PORT = 4455, D = `http://127.0.0.1:${PORT}`;
const browser = execSync('ls /usr/lib/*/webkit2gtk-4.*/MiniBrowser /usr/libexec/webkit2gtk-4.*/MiniBrowser 2>/dev/null || true').toString().trim().split('\n')[0];
assert(browser, 'WebKitGTK MiniBrowser not found');
const driver = spawn('xvfb-run', ['-a', '-s', '-screen 0 1400x1000x24', 'WebKitWebDriver', `--port=${PORT}`], { stdio: 'ignore', detached: true, env: { ...process.env, WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: '1', WEBKIT_DISABLE_COMPOSITING_MODE: '1' } });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (method, path, body) => { const r = await fetch(D + path, { method, body: body && JSON.stringify(body) }); const j = await r.json(); if (j.value?.error) throw new Error(`${path}: ${j.value.error} ${j.value.message}`); return j.value; };
let s;
try {
  for (let i = 0; i < 40; i++) { try { await call('GET', '/status'); break; } catch { await wait(250); } }
  s = await call('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: browser, args: ['--automation'] } } } });
  const P = `/session/${s.sessionId}`, js = (script, ...args) => call('POST', `${P}/execute/sync`, { script, args });
  const until = async (what, script, ...args) => { for (let i = 0; i < 80; i++) { if (await js(script, ...args)) return; await wait(100); } throw new Error(`Timed out: ${what}`); };
  const centre = (q) => js('const b=document.querySelector(`[data-sq=${arguments[0]}]`).getBoundingClientRect();return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)}', q);
  const touch = (actions) => call('POST', `${P}/actions`, { actions: [{ type: 'pointer', id: 'finger', parameters: { pointerType: 'touch' }, actions }] });
  const at = (p, duration = 0) => ({ type: 'pointerMove', duration, x: p.x, y: p.y, origin: 'viewport' });
  const tap = async (q) => touch([at(await centre(q)), { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 40 }, { type: 'pointerUp', button: 0 }]);
  const line = () => js('return document.querySelector(".line").innerText.replace(/\\s+/g," ")');
  await call('POST', `${P}/window/rect`, { width: 390, height: 900 });
  await call('POST', `${P}/url`, { url: `${BASE}/#/scotch/line/scotch-beginner-main-01` });
  console.log('engine:', await js('return navigator.userAgent'));
  await until('the introduction', 'return !!document.querySelector(".panel .main")');
  await js('document.querySelector(".panel .main").click()');
  await until('the board', 'return !!document.querySelector(".board.live")');
  await js('window.seen=[];addEventListener("pointerdown",e=>seen.push(e.pointerType),true)');

  await tap('e2'); await until('dots', 'return document.querySelectorAll(".dot").length===2'); await tap('e4');
  await until('Black to reply', 'return document.querySelector(".line").innerText.includes("e5")&&!!document.querySelector(".board.live")');
  console.log('ok  tap, tap:', await line());

  const a = await centre('g1'), b = await centre('f3');
  await touch([at(a), { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 60 }, at({ x: (a.x + b.x) >> 1, y: (a.y + b.y) >> 1 }, 120), at(b, 120), { type: 'pause', duration: 60 }]);
  const held = await js('const m=[...document.querySelectorAll(".man")].find(e=>e.dataset.man==="wng1").getBoundingClientRect();return {y:m.y+m.height/2,scroll:scrollY}');
  assert(Math.abs(held.y - b.y) < 6, 'the piece follows the pointer'); assert.equal(held.scroll, 0);
  await touch([{ type: 'pointerUp', button: 0 }]);
  await until('the drop', 'return document.querySelector(".line").innerText.includes("Nc6")');
  console.log('ok  drag:', await line());

  const lifted = await js(`const c=q=>{const b=document.querySelector('[data-sq='+q+']').getBoundingClientRect();return {clientX:b.x+b.width/2,clientY:b.y+b.height/2}};
    const from=c('d2'),to=c('d4'),el=document.querySelector('[data-sq=d2]'),send=(t,p)=>el.dispatchEvent(new PointerEvent(t,{...p,bubbles:true,cancelable:true,pointerId:7,pointerType:'touch',isPrimary:true,button:0}));
    window.drop=()=>send('pointerup',to);send('pointerdown',from);send('pointermove',{clientX:from.clientX,clientY:from.clientY-30});send('pointermove',to);
    return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const m=[...document.querySelectorAll('.man')].find(e=>e.dataset.man==='wpd2').getBoundingClientRect();r(to.clientY-(m.y+m.height/2))})))`);
  assert(lifted > 20, 'a touched piece is lifted above the finger');
  await js('window.drop()');
  await until('the touch drop', 'return document.querySelector(".line").innerText.includes("exd4")');
  console.log('ok  touch drag, lifted', Math.round(lifted), 'px:', await line());
  console.log('pointer types seen:', (await js('return seen')).join(', '));
} finally {
  if (s) await call('DELETE', `/session/${s.sessionId}`).catch(() => {});
  process.kill(-driver.pid);
}
