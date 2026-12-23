/* Never Let It Empty. World units: x 0..10 left to right, y up from the carpet. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const cv = $('c'), cx = cv.getContext('2d', { alpha: false });
const bg = document.createElement('canvas'), bx = bg.getContext('2d');
const lc = document.createElement('canvas'), lx = lc.getContext('2d');
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => 'rgb(' + a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',') + ')';
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

/* ---------- the night ---------- */
const POT = { x: 2.62, y: 1.72 }, SPOUT = { x: .56, y: .3 }, G = 11, POURS = 24;
const CUPS = [
  { need: 2, drain: .07, dots: 1, gx: 8.35, h: 3.75, cy: 1.75, lamp: 0, cap: ['Cup one', 'No footprints in the sand.'] },
  { need: 2, drain: .085, dots: .62, gx: 8.6, h: 3.75, cy: 1.7, lamp: 1, cap: ['Cup two', 'He casts no shadow.'] },
  { need: 3, drain: .09, dots: .62, gx: 8.6, h: 3.75, cy: 1.8, lamp: 0, tower: 1, gust: 1, cap: ['Cup three', 'Every cup on that tray had a host.'] },
  { need: 3, drain: .09, dots: .5, gx: 8.3, h: 5.7, cy: 3.35, lamp: 0, bob: 1, whisper: 1, cap: ['Cup four', 'When did he stand up?'] },
  { need: 3, drain: .1, dots: .5, gx: 6.75, h: 3.9, cy: 2.0, lamp: 0, dark: 1, gust: 2, shake: 1, cap: ['Cup five', 'The lamp is out. He is closer.'] }
];
let W, H, DPR, S, OX, Y0, TOP, mode = 'intro', T = 0, last = 0;
let g; /* run state */
function fresh() {
  return { i: 0, got: 0, level: .72, score: 0, chain: 0, perf: 0, pours: POURS, grey: 0, greyV: 0, dry: -1, globs: [], parts: [], stains: [], trail: [], tower: [], started: false,
    gx: CUPS[0].gx, h: CUPS[0].h, cy: CUPS[0].cy, lampLen: 0, lampA: 0, lampV: 0, lampOn: 1, dim: 1, dimT: 1, swap: null, wind: 0, windT: 0, gust: 0, gustDone: 0, shake: 0, shakeKind: '', askT: 0, askDone: false,
    pot: { a: 0, v: 0, ox: 0, oy: 0, vx: 0, vy: 0 }, kick: 0, dawn: 0, end: null, endT: 0, slow: 1, turned: 0, vanish: 0, breath: 1, wobble: 0, outT: 0 };
}
g = fresh();
const cup = () => { const c = CUPS[g.i]; let x = g.gx - 1.82, y = g.cy; if (c.bob && !g.swap) { y += Math.sin(T * 1.1) * .32; }
  if (g.shake > 0) { const f = g.shakeKind === 'real' ? 1 : .6; x += Math.sin(T * 34) * .055 * f; y += Math.sin(T * 41) * .02 * f; } return { x, y }; };
const lampPivot = () => ({ x: 5, y: TOP + .6 });
const lampRest = () => Math.min(6, TOP - 1.5);
const lamp = () => { const p = lampPivot(), L = p.y - lerp(lampRest(), 3.05, g.lampLen); return { x: p.x + Math.sin(g.lampA) * L, y: p.y - Math.cos(g.lampA) * L, L }; };

/* ---------- sound: every file is an ElevenLabs effect ---------- */
const SND = ['launch', 'cup', 'bell', 'splat', 'splat2', 'wind', 'breath', 'gasp', 'shake', 'knock', 'heart', 'smash', 'puff', 'clang', 'room', 'boom', 'cloak', 'who'];
const VOL = { launch: .55, cup: .9, bell: .5, splat: .5, splat2: .5, wind: .75, breath: .5, gasp: .85, shake: .8, knock: 1, heart: .9, smash: .6, puff: .7, clang: .6, room: .4, boom: .8, cloak: .8, who: 1 };
let ac, master, soundOn = store.get('fm_nle_sound', true); const buf = {}, loops = {};
function audio() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ac.createGain(); master.gain.value = soundOn ? 1 : 0; master.connect(ac.destination);
    SND.forEach(n => fetch('sfx/' + n + '.mp3').then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).then(b => { buf[n] = b; const l = loops[n]; if (l && !l.src) startLoop(n); if (n === knockWait) { knockWait = ''; play(n); } }).catch(() => {})); }
  if (ac.state === 'suspended') ac.resume();
}
let knockWait = '';
function play(n, v = 1, rate = 1) { if (!ac || !buf[n]) return; const s = ac.createBufferSource(), a = ac.createGain(); s.buffer = buf[n]; s.playbackRate.value = rate; a.gain.value = VOL[n] * v; s.connect(a); a.connect(master); s.start(); return { s, a }; }
function startLoop(n) { const l = loops[n]; l.src = ac.createBufferSource(); l.src.buffer = buf[n]; l.src.loop = true; l.src.connect(l.g); l.src.start(); }
function loop(n, v, t = .3) { if (!ac) return; let l = loops[n]; if (!l) { if (!v) return; l = loops[n] = { g: ac.createGain(), v: 0 }; l.g.gain.value = 0; l.g.connect(master); if (buf[n]) startLoop(n); } if (l.v === v) return; l.v = v; l.g.gain.cancelScheduledValues(ac.currentTime); l.g.gain.setTargetAtTime(v * VOL[n], ac.currentTime, t); }
function drawSnd() { $('snd').textContent = soundOn ? 'Sound on' : 'Sound off'; $('snd').setAttribute('aria-pressed', soundOn); }
$('snd').onclick = () => { soundOn = !soundOn; store.set('fm_nle_sound', soundOn); audio(); if (master) master.gain.value = soundOn ? 1 : 0; drawSnd(); }; drawSnd();

/* ---------- words on screen ---------- */
let capT = 0;
function cap(a, b, t = 2.6, bad) { const e = $('cap'); e.firstElementChild.textContent = a; e.lastElementChild.textContent = b || ''; e.className = 'cap on' + (bad ? ' bad' : ''); capT = t; }
const scr = (x, y) => [OX + x * S, Y0 - y * S];
function pop(x, y, t, c) { const e = document.createElement('div'), p = scr(x, y); e.className = 'pop ' + (c || ''); e.textContent = t; e.style.left = clamp(p[0], 70, W - 70) + 'px'; e.style.top = p[1] + 'px'; document.body.append(e); setTimeout(() => e.remove(), 1400); }
function hud() {
  $('cupT').textContent = 'Cup ' + (g.i + 1) + ' of 5'; [...$('cups').children].forEach((e, i) => e.className = i < g.i ? 'done' : i === g.i ? 'now' : '');
  $('sc').textContent = g.score.toLocaleString('en'); $('potT').textContent = g.pours + (g.pours === 1 ? ' pour left' : ' pours left'); $('potT').parentNode.classList.toggle('low', g.pours <= 4);
}
function add(n) { g.score += n; hud(); }

/* ---------- flow ---------- */
function start() {
  audio(); g = fresh(); mode = 'play'; $('intro').classList.remove('on'); $('end').classList.remove('on'); $('hud').classList.add('on'); hud();
  if (buf.knock) play('knock'); else knockWait = 'knock';
  loop('room', 1); loop('breath', 1); loop('heart', 0);
  cap(CUPS[0].cap[0], CUPS[0].cap[1], 3.2);
}
function nextCup() {
  g.i++; g.got = 0; const c = CUPS[g.i];
  g.swap = { t: 0, done: false, c }; g.dimT = 0; play('cloak'); hud();
}
function applyCup(c) {
  g.gx = c.gx; g.h = c.h; g.cy = c.cy; g.level = Math.max(g.level, .7); g.gustDone = 0; g.lampTo = c.lamp;
  g.tower = [];
  if (c.tower) for (let r = 0; r < 4; r++) for (let k = 0; k < 4 - r; k++) g.tower.push({ x: 4.72 + r * .2 + k * .4, y: .92 + r * .36, r, a: 0, on: true, vx: 0, vy: 0, va: 0, hue: (r * 3 + k) % 3 });
  if (c.dark) { g.lampOn = 0; play('puff'); }
  cap(c.cap[0], c.cap[1], 2.8);
}
function lose(why) { if (g.end) return; g.end = 'lose'; g.why = why; g.endT = 0; $('ask').classList.remove('on'); $('hud').classList.remove('on'); $('cap').classList.remove('on'); loop('breath', 0, .05); loop('heart', 0); loop('room', 0, 1.5); play('boom'); buzz([60, 60, 260]); drag = null; }
function win() { g.end = 'win'; g.endT = 0; g.shake = 0; $('hud').classList.remove('on'); add(g.pours * 50 + (g.grey ? 0 : 500)); play('cloak'); play('bell', .8, .75); loop('breath', 1.2); drag = null; }
function finish() {
  mode = 'end'; const w = g.end === 'win', best = store.get('fm_nle_best', 0), nb = g.score > best; if (nb) store.set('fm_nle_best', g.score);
  $('eH').textContent = w ? 'He shook the cup.' : 'Now you are the guest.';
  $('eP').textContent = w ? 'You kept it full until dawn. Far away, there are three knocks at another door.' : ({ dry: 'His cup stayed empty too long. The breathing behind the door never came back.', grey: 'Your hands turned grey. Every guest was once a host.', pot: 'The pot ran dry before the night did. Every guest was once a host.', name: 'You asked his name. He asked for yours.' })[g.why];
  $('eS').textContent = g.score.toLocaleString('en'); $('eB').textContent = nb && g.score ? 'Your best night so far' : 'Your best: ' + Math.max(best, g.score).toLocaleString('en');
  const m = [[w, 'Survived the night'], [w && !g.grey, 'Hands never turned grey'], [g.perf >= 6, g.perf >= 6 ? g.perf + ' perfect pours' : g.perf + ' of 6 perfect pours']];
  $('eM').innerHTML = m.map(([ok, t]) => `<div class="${ok ? 'got' : ''}"><svg viewBox="0 0 46 40" aria-hidden="true"><path d="M6 8h34l-4.5 20a7 7 0 0 1-7 6h-11a7 7 0 0 1-7-6z" fill="${ok ? '#c9a45c' : 'none'}" stroke="${ok ? '#ffd98a' : '#6b6253'}" stroke-width="2"/><path d="M29 8l3 5 3-5" fill="#0b0b0c" stroke="${ok ? '#ffd98a' : '#6b6253'}" stroke-width="2"/></svg>${t}</div>`).join('');
  $('eN').textContent = 'This is a test of night one.'; $('end').scrollTop = 0; $('end').classList.add('on');
}
$('go').onclick = start; $('again').onclick = start;
$('ask').onclick = () => { if (mode === 'play' && g.askT > 0) lose('name'); };

/* ---------- pull and release ---------- */
let drag = null; const maxPull = () => Math.min(W * .34, H * .3, 150);
const aim = () => { if (!drag) return null; const dx = drag.x0 - drag.x, dy = drag.y - drag.y0, l = Math.hypot(dx, dy), p = clamp(l / maxPull(), 0, 1); return l < 1 ? null : { p, ux: dx / l, uy: dy / l, v: 2 + p * 8.2 }; };
const mouth = () => { const a = g.pot.a, c = Math.cos(a), s = Math.sin(a); return { x: POT.x + g.pot.ox + SPOUT.x * c - SPOUT.y * s, y: POT.y + g.pot.oy + SPOUT.x * s + SPOUT.y * c }; };
cv.addEventListener('pointerdown', e => { audio(); if (mode !== 'play' || g.end || g.swap || g.pours <= 0 || drag) return; drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
cv.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) { drag.x = e.clientX; drag.y = e.clientY; } });
const up = (e, ok) => { if (!drag || e.pointerId !== drag.id) return; const a = aim(); drag = null; if (ok && a && a.p > .1 && mode === 'play' && !g.end && !g.swap) launch(a); };
cv.addEventListener('pointerup', e => up(e, true)); cv.addEventListener('pointercancel', e => up(e, false));
addEventListener('contextmenu', e => e.preventDefault());
function launch(a) {
  const m = mouth(); g.started = true; g.pours--; hud(); g.trail = [];
  g.globs.push({ x: m.x, y: m.y, vx: a.ux * a.v, vy: a.uy * a.v, t: 0, tail: [], main: true, during: g.shake > 0 && g.shakeKind === 'real' });
  for (let i = 0; i < 9; i++) g.parts.push({ k: 'drop', x: m.x, y: m.y, vx: a.ux * a.v * (.72 + Math.random() * .24) + (Math.random() - .5) * .5, vy: a.uy * a.v * (.72 + Math.random() * .24) + (Math.random() - .5) * .5, r: .025 + Math.random() * .045, t: 0, life: 1.4 });
  g.pot.vx += a.ux * 5; g.pot.vy += a.uy * 5; g.pot.v += -7; play('launch', .6 + a.p * .5, .92 + Math.random() * .16); buzz(12);
  if (g.shake > 0 && g.shakeKind === 'real') { g.shake = 0; g.got = Math.max(0, CUPS[g.i].need - 2); hurt(); if (!g.end) cap('You poured. He stays.', 'When the cup shakes in still air, stop.', 3.2, true); play('boom', .6); }
}
function splash(x, y, n, up = 1) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI, v = .8 + Math.random() * 2.6; g.parts.push({ k: 'drop', x, y, vx: Math.cos(a) * v * .8, vy: Math.sin(a) * v * up, r: .02 + Math.random() * .05, t: 0, life: .9 }); } }
function smoke(x, y, n, sp = .5) { for (let i = 0; i < n; i++) g.parts.push({ k: 'smoke', x: x + (Math.random() - .5) * .4, y: y + (Math.random() - .5) * .4, vx: (Math.random() - .3) * sp, vy: .2 + Math.random() * sp, r: .18 + Math.random() * .3, t: 0, life: 1 + Math.random() }); }
function hurt() { g.grey++; g.chain = 0; buzz([40, 50, 90]); if (g.grey >= 3) lose('grey'); }
function landed(b, perfect) {
  const c = cup(), q = CUPS[g.i]; if (g.end) return; if (b.during) return;
  const wasDry = g.dry >= 0; g.dry = -1; loop('heart', 0, .1); loop('breath', 1, .6); if (wasDry) { play('gasp'); $('cap').classList.remove('on'); }
  play('cup', 1, .95 + Math.random() * .1); splash(c.x, c.y + .1, perfect ? 12 : 7, .9); g.wobble = 1;
  if (perfect) { g.chain++; g.perf++; g.pours++; g.level = 1; const m = Math.min(g.chain, 4); add(200 * m); pop(c.x, c.y + 1.1, m > 1 ? 'Perfect ×' + m : 'Perfect', 'big'); play('bell', 1, 1 + (m - 1) * .122); g.kick = 1; buzz(28); for (let i = 0; i < 16; i++) g.parts.push({ k: 'spark', x: c.x, y: c.y + .1, vx: (Math.random() - .5) * 3, vy: 1 + Math.random() * 3, r: .025, t: 0, life: .7 + Math.random() * .5 }); }
  else { g.chain = 0; g.level = Math.min(1, g.level + .5); add(100); pop(c.x, c.y + 1.1, '+100'); buzz(16); }
  if (g.shake > 0 && g.shakeKind === 'real') return;
  g.got++;
  if (q.whisper && g.got === 1 && !g.askDone) { g.askDone = true; g.askT = 5.5; play('who'); cap('“Who is there?”', 'A small voice behind the door.', 3); }
  if (q.gust && g.got === q.gust && !g.gustDone) { g.gustDone = 1; g.gustWait = 1.1; }
  if (g.got >= q.need) { if (q.shake) { g.realWait = 1.2; } else setTimeout0(.55, () => { if (!g.end) nextCup(); }); }
}
const timers = []; function setTimeout0(t, f) { timers.push({ t, f, g }); }

/* ---------- step ---------- */
function step(dt) {
  T += dt; const c = CUPS[g.i], live = mode === 'play' && !g.end;
  for (let i = timers.length; i--;) { const q = timers[i]; if (q.g !== g) { timers.splice(i, 1); continue; } if ((q.t -= dt) <= 0) { timers.splice(i, 1); q.f(); } }
  if (capT > 0 && (capT -= dt) <= 0) $('cap').classList.remove('on');
  /* he only ever moves while the light is down */
  if (g.swap) { g.swap.t += dt; if (!g.swap.done && g.swap.t > .55) { g.swap.done = true; applyCup(g.swap.c); } if (g.swap.t > .95) { g.dimT = 1; } if (g.swap.t > 1.25) g.swap = null; }
  g.dim = lerp(g.dim, g.dimT, 1 - Math.exp(-dt * (g.dimT ? 7 : 14)));
  g.lampLen += clamp((g.lampTo || 0) - g.lampLen, -dt * .9, dt * .9);
  /* wind */
  if (g.gustWait > 0 && (g.gustWait -= dt) <= 0 && live) { g.gust = 4.2; g.shake = 3.2; g.shakeKind = 'wind'; play('wind'); play('shake', .7); cap('Was that a shake?', 'The whole house is rattling.', 2.8); }
  if (g.gust > 0) g.gust -= dt; g.wind = lerp(g.wind, g.gust > .6 ? -2.3 : 0, 1 - Math.exp(-dt * 2.4));
  if (g.realWait > 0 && (g.realWait -= dt) <= 0 && live) { g.shake = 3.4; g.shakeKind = 'real'; play('shake', 1.1); setTimeout0(1.7, () => { if (g.shake > 0 && g.shakeKind === 'real') play('shake', .8); }); loop('room', 0, .1); }
  if (g.shake > 0) { g.shake -= dt; if (g.shake <= 0) { if (g.shakeKind === 'real' && live) win(); g.shakeKind = ''; } }
  if (g.shakeKind !== 'real' && live) loop('room', g.dry >= 0 ? 0 : 1, .1);
  /* lamp is a pendulum */
  const L = lamp().L; g.lampV += (-9.8 / L * Math.sin(g.lampA) + g.wind * .16 * (1 + .6 * Math.sin(T * 2.6))) * dt; g.lampV *= Math.exp(-dt * .55); g.lampA += g.lampV * dt; if (Math.abs(g.lampA) > .7) { g.lampA = clamp(g.lampA, -.7, .7); g.lampV *= -.3; }
  if (c.lamp && !g.swap && g.lampLen > .95 && Math.abs(g.lampA) + Math.abs(g.lampV) < .06) g.lampV += .17;
  /* the pot */
  const p = g.pot, a = live ? aim() : null; if (a) { const k = a.p * .5; p.ox = lerp(p.ox, -a.ux * k, 1 - Math.exp(-dt * 26)); p.oy = lerp(p.oy, -a.uy * k * .8, 1 - Math.exp(-dt * 26)); p.a = lerp(p.a, Math.atan2(a.uy, Math.abs(a.ux) + .3) * .42 * a.p + .1 * a.p, 1 - Math.exp(-dt * 20)); p.vx = p.vy = p.v = 0; }
  else { p.vx += (-p.ox * 210 - p.vx * 15) * dt; p.vy += (-p.oy * 210 - p.vy * 15) * dt; p.v += (-p.a * 150 - p.v * 13) * dt; p.ox = clamp(p.ox + p.vx * dt, -.6, .45); p.oy = clamp(p.oy + p.vy * dt, -.6, .45); p.a += p.v * dt; }
  /* coffee in the air */
  for (const b of g.globs) fly(b, dt); g.globs = g.globs.filter(b => !b.dead);
  for (const q of g.tower) if (!q.on) { q.vy -= G * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.va * dt; if (q.y < -.35 + q.r * .05 && q.vy < 0) { q.y = -.35 + q.r * .05; q.vy *= -.28; q.vx *= .5; q.va *= .4; if (Math.abs(q.vy) < .4) { q.vy = q.vx = q.va = 0; } } }
  for (const q of g.parts) { q.t += dt; if (q.k === 'smoke') { q.x += (q.vx + g.wind * .3) * dt; q.y += q.vy * dt; } else { q.vy -= G * (q.k === 'spark' ? .5 : 1) * dt; q.vx += g.wind * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.y < -.4) q.t = 9; } }
  g.parts = g.parts.filter(q => q.t < q.life); if (g.parts.length > 260) g.parts.splice(0, g.parts.length - 260);
  g.kick = Math.max(0, g.kick - dt * 2.6); g.wobble = Math.max(0, g.wobble - dt * 2.5); g.greyV = lerp(g.greyV, g.end === 'lose' ? 1 : g.grey / 3, 1 - Math.exp(-dt * 2));
  g.breath = lerp(g.breath, g.dry >= 0 || g.end === 'lose' ? 0 : 1, 1 - Math.exp(-dt * 5));
  if (c.dark) g.dawn = Math.min(g.dawn + dt * .012, .45); if (g.end === 'win') g.dawn = Math.min(1, g.dawn + dt * .28);
  /* the cup drains */
  if (live && g.started && !g.swap && !(g.shake > 0 && g.shakeKind === 'real') && !(g.realWait > 0) && g.got < c.need) {
    if (g.dry < 0) { g.level -= c.drain * (g.shake > 0 ? 1.7 : 1) * dt; if (g.level <= 0) { g.level = 0; g.dry = 5; loop('breath', 0, .03); loop('heart', 1, .1); cap('The breathing has stopped.', 'Fill his cup.', 5, true); hurt(); } }
    else if ((g.dry -= dt) <= 0) lose('dry');
    if (g.pours <= 0 && !g.globs.length) { if ((g.outT += dt) > .8) lose('pot'); } else g.outT = 0;
  }
  if (g.askT > 0) { g.askT -= dt; if (!g.end) $('ask').classList.toggle('on', g.askT > 0 && g.askT < 4.6); if (g.askT <= 0 && live) { add(150); const q = cup(); pop(q.x - .6, q.y + 1.5, 'You said nothing +150'); } }
  if (g.end) { g.endT += dt; if (g.end === 'win') { g.vanish = smooth((g.endT - .5) / 2.2); if (g.vanish > 0 && g.vanish < 1 && Math.random() < dt * 40) smoke(g.gx + (Math.random() - .5), Math.random() * g.h * .8, 1, .9); } else g.turned = smooth((g.endT - .7) / 2.6); if (mode === 'play' && g.endT > (g.end === 'win' ? 3.6 : 4)) finish(); }
}
function fly(b, dt) {
  const n = 3; dt /= n;
  for (let k = 0; k < n && !b.dead; k++) {
    const py = b.y, px = b.x; b.vy -= G * dt; b.vx += g.wind * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.t += dt;
    const c = cup(), rim = c.y + .24, l = lamp();
    if (py > rim && b.y <= rim) { const f = (py - rim) / (py - b.y || 1), dx = Math.abs(lerp(px, b.x, f) - c.x); if (dx < .4) { landed(b, dx < .15); b.dead = true; break; } if (dx < .58) { play('cup', .4, 1.2); splash(lerp(px, b.x, f), rim, 10); pop(c.x, c.y + 1, 'Off the rim', 'bad'); g.chain = 0; b.dead = true; break; } }
    if (Math.abs(b.x - c.x) < .34 && b.y < rim && b.y > c.y - .26) { splash(b.x, b.y, 10); play('splat', .6); g.chain = 0; b.dead = true; break; }
    if (Math.hypot(b.x - l.x, (b.y - l.y) * .8) < .46) { g.lampV += clamp(b.vx * .11 + (b.x < l.x ? .25 : -.25), -.9, .9); play('clang', 1, .95 + Math.random() * .1); splash(b.x, b.y, 14); pop(l.x, l.y + .9, 'The lamp!', 'bad'); g.chain = 0; b.dead = true; break; }
    const t = g.tower.find(q => q.on && Math.abs(q.x - b.x) < .27 && Math.abs(q.y - b.y) < .27);
    if (t) { let m = 0; for (const q of g.tower) if (q.on && (q === t || (q.y > t.y - .05 && Math.abs(q.x - t.x) < .24 + (q.r - t.r) * .24) || (q.r > t.r))) { q.on = false; m++; q.vx = b.vx * (.35 + Math.random() * .4); q.vy = Math.max(0, b.vy) * .3 + .6 + Math.random() * 2; q.va = (Math.random() - .5) * 14; } play('smash', .6 + m * .05, .95 + Math.random() * .12); splash(b.x, b.y, 12); add(m * 25); pop(b.x, b.y + .8, '+' + m * 25); buzz(22); b.dead = true; break; }
    if (!b.through && b.x > g.gx - .75 && b.x < g.gx + .8 && b.y < g.h * .82) { b.through = true; smoke(b.x, b.y, 7, .7); play('cloak', .35, 1.3); }
    if (b.y < -.3 || b.x < -1 || b.x > 11.4) { b.dead = true; if (b.y < 0) { play(Math.random() < .5 ? 'splat' : 'splat2', .8); splash(b.x, -.28, 9); g.stains.push({ x: b.x, y: -.32 - Math.random() * .3, r: .25 + Math.random() * .2 }); if (g.stains.length > 14) g.stains.shift(); } g.chain = 0; }
  }
  b.tail.push([b.x, b.y]); if (b.tail.length > 9) b.tail.shift(); if (b.main && Math.floor(b.t / .045) > (b.m | 0)) { b.m = Math.floor(b.t / .045); g.trail.push([b.x, b.y]); }
}

/* ---------- picture ---------- */
function resize() {
  W = innerWidth; H = innerHeight; if (!W || !H) return; DPR = Math.min(devicePixelRatio || 1, 2); cv.width = W * DPR; cv.height = H * DPR; bg.width = cv.width; bg.height = cv.height;
  const tall = H > W * 1.05; S = tall ? Math.min(W / 9.9, H / 13) : Math.min(W / 11, H / 7.4); OX = (W - S * 9.9) / 2; Y0 = H * (tall ? .735 : .83); TOP = tall ? Math.min(Y0 / S - 1.2, 11.5) : Y0 / S;
  lc.width = Math.ceil(W / 5); lc.height = Math.ceil(H / 5); paintRoom();
}
const world = c => c.setTransform(DPR * S, 0, 0, -DPR * S, DPR * OX, DPR * Y0);
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function paintRoom() {
  const c = bx; seed = 7; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#6d5239'; c.fillRect(0, 0, bg.width, bg.height); world(c);
  const X0 = -OX / S - .2, X1 = (W - OX) / S + .2, YB = -(H - Y0) / S - .2, YT = Y0 / S + .2, base = 1.02;
  /* clay wall */
  let q = c.createLinearGradient(0, base, 0, TOP); q.addColorStop(0, '#a88460'); q.addColorStop(.5, '#b8926a'); q.addColorStop(1, '#8d6c4c'); c.fillStyle = q; c.fillRect(X0, base, X1 - X0, YT - base);
  for (let i = 0; i < 420; i++) { const x = lerp(X0, X1, rnd()), y = lerp(base, YT, rnd()), r = .2 + rnd() * 1.1; q = c.createRadialGradient(x, y, 0, x, y, r); const d = rnd() < .5; q.addColorStop(0, d ? 'rgba(70,45,25,.10)' : 'rgba(240,205,160,.08)'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(x - r, y - r, r * 2, r * 2); }
  c.lineCap = 'round'; for (let i = 0; i < 34; i++) { let x = lerp(X0, X1, rnd()), y = lerp(base, YT, rnd()); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) c.lineTo(x += (rnd() - .5) * .3, y -= rnd() * .3); c.strokeStyle = 'rgba(50,30,18,.28)'; c.lineWidth = .018; c.stroke(); }
  /* carved gypsum band */
  const by = Math.min(7.6, TOP - .9); if (by > 6.4) { c.fillStyle = 'rgba(60,38,22,.35)'; c.fillRect(X0, by - .06, X1 - X0, .95); c.fillStyle = '#c2a078'; c.fillRect(X0, by, X1 - X0, .85); for (let x = Math.floor(X0); x < X1; x += .9) { c.fillStyle = 'rgba(70,45,26,.6)'; c.beginPath(); c.moveTo(x + .45, by + .75); c.lineTo(x + .82, by + .42); c.lineTo(x + .45, by + .1); c.lineTo(x + .08, by + .42); c.fill(); c.fillStyle = '#c2a078'; c.beginPath(); c.moveTo(x + .45, by + .58); c.lineTo(x + .63, by + .42); c.lineTo(x + .45, by + .26); c.lineTo(x + .27, by + .42); c.fill(); } }
  /* ceiling poles */
  if (TOP > 7.5) { c.fillStyle = '#3a291b'; c.fillRect(X0, TOP - .05, X1 - X0, YT - TOP + 1); for (let x = Math.floor(X0) - .2; x < X1; x += .74) { q = c.createRadialGradient(x + .22, TOP + .06, .02, x + .25, TOP, .3); q.addColorStop(0, '#94683f'); q.addColorStop(.7, '#5e3f25'); q.addColorStop(1, '#2b1b10'); c.fillStyle = q; c.beginPath(); c.arc(x + .25, TOP, .27, 0, TAU); c.fill(); c.strokeStyle = 'rgba(30,18,10,.6)'; c.lineWidth = .02; for (const r of [.1, .18]) { c.beginPath(); c.arc(x + .25, TOP, r, 0, TAU); c.stroke(); } } }
  /* family door */
  const dx = 3.95, dw = 2.1, dh = 4.15; c.fillStyle = '#3b2513'; rr(c, dx - .2, base, dw + .4, dh + .2, .05); c.fill();
  for (let k = 0; k < 5; k++) { q = c.createLinearGradient(dx + k * dw / 5, 0, dx + (k + 1) * dw / 5, 0); q.addColorStop(0, '#6a4526'); q.addColorStop(.12, '#8a5c34'); q.addColorStop(.9, '#75492a'); q.addColorStop(1, '#3f2714'); c.fillStyle = q; c.fillRect(dx + k * dw / 5, base + .1, dw / 5, dh - .1); }
  c.strokeStyle = 'rgba(40,22,10,.35)'; c.lineWidth = .014; for (let i = 0; i < 46; i++) { const x = dx + rnd() * dw, y = base + .2 + rnd() * (dh - 1); c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + .02, y + .2, x - .02, y + .4, x, y + .3 + rnd() * .5); c.stroke(); }
  for (const y of [base + .75, base + 2.1, base + 3.45]) { c.fillStyle = '#54351b'; c.fillRect(dx, y, dw, .26); c.fillStyle = 'rgba(255,210,150,.14)'; c.fillRect(dx, y + .22, dw, .03); for (let k = 0; k < 6; k++) { q = c.createRadialGradient(dx + .15 + k * .36 - .02, y + .15, 0, dx + .15 + k * .36, y + .13, .07); q.addColorStop(0, '#ffdf9a'); q.addColorStop(1, '#7b5520'); c.fillStyle = q; c.beginPath(); c.arc(dx + .15 + k * .36, y + .13, .062, 0, TAU); c.fill(); } }
  c.strokeStyle = '#c99a4c'; c.lineWidth = .05; c.beginPath(); c.arc(dx + dw - .3, base + 1.7, .13, 0, TAU); c.stroke();
  /* niche with coffee pots */
  const nx = .55, ny = 4.6; c.fillStyle = '#4d3522'; rr(c, nx, ny, 2.5, 1.55, .12); c.fill(); q = c.createLinearGradient(0, ny + 1.55, 0, ny); q.addColorStop(0, 'rgba(10,5,2,.6)'); q.addColorStop(1, 'rgba(10,5,2,.05)'); c.fillStyle = q; rr(c, nx, ny, 2.5, 1.55, .12); c.fill(); c.fillStyle = '#c9a57c'; c.fillRect(nx - .1, ny - .1, 2.7, .13);
  c.save(); c.translate(nx + .62, ny + .47); c.scale(.72, .72); dallah(c); c.restore(); c.save(); c.translate(nx + 1.5, ny + .38); c.scale(.56, .56); dallah(c); c.restore(); for (let k = 0; k < 2; k++) { c.save(); c.translate(nx + 2.15, ny + .15 + k * .2); c.scale(.6, .6); finjan(c, k); c.restore(); }
  /* window hole is painted live, frame here */
  WIN = { x: 6.9, y: Math.min(4.5, TOP - 2.6), w: 1.9, h: 1.9 }; c.fillStyle = '#4a3019'; rr(c, WIN.x - .16, WIN.y - .16, WIN.w + .32, WIN.h + .32, .05); c.fill(); c.fillStyle = '#d0ab80'; c.fillRect(WIN.x - .28, WIN.y - .28, WIN.w + .56, .15);
  /* floor and carpet */
  q = c.createLinearGradient(0, base, 0, YB); q.addColorStop(0, '#5d4330'); q.addColorStop(.3, '#866246'); q.addColorStop(1, '#5a3f2b'); c.fillStyle = q; c.fillRect(X0, YB, X1 - X0, base - YB); c.fillStyle = 'rgba(20,10,5,.45)'; c.fillRect(X0, base - .07, X1 - X0, .09);
  const depth = Math.max(YB + .7, -3.4), P = (u, v) => { const y = lerp(.78, depth, v), s = lerp(.86, 1.16, v); return [5 + (u - .5) * 10.6 * s, y]; };
  const quad = (u0, v0, u1, v1, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(...P(u0, v0)); c.lineTo(...P(u1, v0)); c.lineTo(...P(u1, v1)); c.lineTo(...P(u0, v1)); c.fill(); };
  quad(0, 0, 1, 1, '#7d2219'); quad(.03, .04, .97, .95, '#2b1714'); quad(.045, .07, .955, .92, '#a5714a'); quad(.055, .09, .945, .9, '#8e281d');
  for (let r = 0; r < 5; r++) for (let k = 0; k < 13; k++) { const v = .15 + r * .165, u = .1 + k * .0665, m = (x, y) => P(u + x * .03, v + y * .07); c.fillStyle = (r + k) % 2 ? '#c08a52' : '#30201b'; c.beginPath(); c.moveTo(...m(0, -1)); c.lineTo(...m(1, 0)); c.lineTo(...m(0, 1)); c.lineTo(...m(-1, 0)); c.fill(); c.fillStyle = (r + k) % 2 ? '#7d2219' : '#b3743f'; c.beginPath(); c.moveTo(...m(0, -.45)); c.lineTo(...m(.45, 0)); c.lineTo(...m(0, .45)); c.lineTo(...m(-.45, 0)); c.fill(); }
  c.lineWidth = .03; for (let k = 0; k < 74; k++) { const a = P(k / 73, 1); c.strokeStyle = k % 2 ? '#c9a57c' : '#a5825c'; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(a[0] + (rnd() - .5) * .06, a[1] - .2); c.stroke(); }
  for (let i = 0; i < 900; i++) { const a = P(rnd(), rnd()); c.fillStyle = rnd() < .5 ? 'rgba(0,0,0,.10)' : 'rgba(255,215,170,.06)'; c.fillRect(a[0], a[1], .05 + rnd() * .09, .018); }
  /* seat cushions along the wall */
  for (const [x, w] of [[.05, 3.0], [6.75, 3.0]]) { q = c.createLinearGradient(0, 1.5, 0, .55); q.addColorStop(0, '#a4452c'); q.addColorStop(1, '#4f1a12'); c.fillStyle = q; rr(c, x, .55, w, .95, .16); c.fill(); c.strokeStyle = 'rgba(230,180,110,.55)'; c.lineWidth = .03; rr(c, x + .1, .66, w - .2, .73, .1); c.stroke(); }
}
let WIN = { x: 6.9, y: 4.5, w: 1.9, h: 1.9 };

function dallah(c) { /* brass coffee pot, centre at 0,0 */
  let q = c.createLinearGradient(-.4, 0, .45, 0); q.addColorStop(0, '#6e4516'); q.addColorStop(.3, '#c98f38'); q.addColorStop(.55, '#ffe09a'); q.addColorStop(.72, '#c4862f'); q.addColorStop(1, '#69400f');
  c.strokeStyle = '#a8702a'; c.lineWidth = .085; c.lineCap = 'round'; c.beginPath(); c.moveTo(-.16, .34); c.bezierCurveTo(-.62, .5, -.66, -.12, -.3, -.24); c.stroke(); c.strokeStyle = 'rgba(255,226,160,.5)'; c.lineWidth = .025; c.stroke();
  c.fillStyle = q; c.beginPath(); c.moveTo(.1, .12); c.bezierCurveTo(.3, .1, .36, .3, .62, .36); c.bezierCurveTo(.5, .2, .5, -.02, .2, -.14); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(-.3, -.52); c.lineTo(.3, -.52); c.bezierCurveTo(.3, -.42, .4, -.38, .4, -.2); c.bezierCurveTo(.4, .06, .13, .06, .13, .22); c.lineTo(.21, .36); c.lineTo(-.21, .36); c.lineTo(-.13, .22); c.bezierCurveTo(-.13, .06, -.4, .06, -.4, -.2); c.bezierCurveTo(-.4, -.38, -.3, -.42, -.3, -.52); c.fill();
  c.beginPath(); c.moveTo(-.22, .36); c.bezierCurveTo(-.17, .56, -.06, .58, -.035, .7); c.lineTo(.035, .7); c.bezierCurveTo(.06, .58, .17, .56, .22, .36); c.fill(); c.beginPath(); c.arc(0, .76, .062, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(70,40,10,.6)'; c.lineWidth = .022; for (const y of [.36, .2, -.02, -.4]) { const w = y === .36 ? .21 : y === .2 ? .13 : y === -.02 ? .3 : .33; c.beginPath(); c.moveTo(-w, y); c.quadraticCurveTo(0, y - .05, w, y); c.stroke(); }
}
const GLAZE = [['#fff1d6', '#c9b08a', '#8f2f22'], ['#f2e0c0', '#b89c74', '#2f5a57'], ['#fbe8c8', '#c4a47a', '#9a6a22']];
function finjan(c, k) { const z = GLAZE[k % 3], q = c.createLinearGradient(-.3, 0, .3, 0); q.addColorStop(0, z[0]); q.addColorStop(1, z[1]); c.fillStyle = q; c.beginPath(); c.moveTo(-.28, .2); c.bezierCurveTo(-.27, -.05, -.18, -.2, -.12, -.22); c.lineTo(.12, -.22); c.bezierCurveTo(.18, -.2, .27, -.05, .28, .2); c.fill(); c.strokeStyle = z[2]; c.lineWidth = .05; c.beginPath(); c.moveTo(-.255, .07); c.quadraticCurveTo(0, .02, .255, .07); c.stroke(); c.fillStyle = '#5a4128'; c.beginPath(); c.ellipse(0, .2, .28, .05, 0, 0, TAU); c.fill(); c.strokeStyle = '#fff3da'; c.lineWidth = .025; c.stroke(); }

function rim(c, path, x0, x1, col, w) { c.save(); c.clip(path); const q = c.createLinearGradient(x0, 0, x1, 0); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); c.strokeStyle = q; c.lineWidth = w; c.stroke(path); c.restore(); }
function limb(c, a, b, l1, l2, dir) { const dx = b.x - a.x, dy = b.y - a.y, d = clamp(Math.hypot(dx, dy), .01, l1 + l2 - .001), k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), ux = dx / d, uy = dy / d; return { x: a.x + ux * k - uy * h * dir, y: a.y + uy * k + ux * h * dir }; }
function hand(c, x, y, a, col, dark, flip) { c.save(); c.translate(x, y); c.rotate(a); c.scale(1, flip || 1); c.fillStyle = col; c.beginPath(); c.ellipse(0, 0, .2, .145, 0, 0, TAU); c.fill(); c.lineCap = 'round'; for (let i = 0; i < 4; i++) { c.strokeStyle = dark; c.lineWidth = .1; c.beginPath(); c.moveTo(.08, .09 - i * .062); c.quadraticCurveTo(.25, .13 - i * .062, .32, .02 - i * .05); c.stroke(); c.strokeStyle = col; c.lineWidth = .078; c.stroke(); } c.restore(); }

const HOSTSHADE = new Path2D('M.45 0C.25 1.2.45 2 .98 2.3C.85 2.7.95 3.2 1.35 3.3C1.75 3.36 1.95 3 1.85 2.6L1.78 2.25C2.1 1.8 2.1 1 2 0Z');
function host(c) {
  const t = g.greyV, br = Math.sin(T * 1.5) * .02, skin = mix([176, 118, 78], [120, 122, 124], t), skinD = mix([110, 66, 40], [70, 72, 76], t), hd = drag ? .05 : 0;
  /* legs */
  let q = c.createLinearGradient(0, .9, 0, -.2); q.addColorStop(0, '#7c6a55'); q.addColorStop(1, '#3b3027'); c.fillStyle = q; const legs = new Path2D(); legs.moveTo(.25, .02); legs.bezierCurveTo(.1, .55, .7, .95, 1.4, .85); legs.bezierCurveTo(2.2, .95, 2.95, .6, 3.0, .22); legs.bezierCurveTo(3.02, -.06, 2.7, -.1, 2.2, -.1); legs.lineTo(.6, -.1); legs.bezierCurveTo(.35, -.1, .25, -.05, .25, .02); c.fill(legs); rim(c, legs, 3, 1.2, 'rgba(255,205,140,.75)', .13);
  c.strokeStyle = 'rgba(25,18,12,.55)'; c.lineWidth = .035; c.beginPath(); c.moveTo(.7, .28); c.bezierCurveTo(1.2, .5, 1.9, .3, 2.75, .34); c.moveTo(1.1, .62); c.bezierCurveTo(1.5, .5, 2, .62, 2.4, .62); c.stroke();
  c.fillStyle = skinD; c.beginPath(); c.ellipse(2.72, .0, .3, .12, .08, 0, TAU); c.fill();
  /* body */
  const b = new Path2D(); b.moveTo(.62, .45); b.bezierCurveTo(.3, 1.2, .5, 2.05 + br, 1.08, 2.36 + br); b.bezierCurveTo(1.3, 2.46 + br, 1.6, 2.42 + br, 1.78, 2.2 + br); b.bezierCurveTo(2.08, 1.8, 2.1, 1.1, 1.98, .5); b.closePath(); q = c.createLinearGradient(.4, 0, 2.1, 0); q.addColorStop(0, '#4a3e33'); q.addColorStop(.6, '#8b7861'); q.addColorStop(1, '#b09a7c'); c.fillStyle = q; c.fill(b); rim(c, b, 2.15, 1.2, 'rgba(255,214,150,.9)', .12);
  c.strokeStyle = 'rgba(30,22,15,.5)'; c.lineWidth = .03; c.beginPath(); c.moveTo(1.0, 2.0); c.bezierCurveTo(.85, 1.4, .95, .9, .85, .6); c.moveTo(1.5, 1.3); c.bezierCurveTo(1.45, 1, 1.5, .8, 1.42, .6); c.moveTo(1.8, 1.2); c.bezierCurveTo(1.7, .95, 1.75, .8, 1.7, .6); c.stroke();
  /* neck and head in profile */
  c.save(); c.translate(1.45 + hd * .4, 2.75 + br); c.rotate(-.05 + g.pot.a * .12); c.fillStyle = skinD; c.fillRect(-.16, -.5, .3, .35);
  const f = new Path2D(); f.moveTo(.1, .36); f.bezierCurveTo(.3, .32, .34, .2, .335, .1); f.lineTo(.43, -.03); f.lineTo(.35, -.065); f.lineTo(.36, -.13); f.lineTo(.335, -.17); f.bezierCurveTo(.35, -.3, .24, -.42, .08, -.41); f.bezierCurveTo(-.12, -.4, -.25, -.2, -.25, 0); f.lineTo(-.2, .34); f.closePath(); c.fillStyle = skin; c.fill(f); rim(c, f, .45, .05, 'rgba(255,220,165,.9)', .07);
  c.fillStyle = '#1d1510'; c.beginPath(); c.moveTo(.345, -.16); c.bezierCurveTo(.36, -.34, .24, -.47, .06, -.45); c.bezierCurveTo(-.12, -.42, -.2, -.2, -.14, .02); c.bezierCurveTo(-.03, -.1, .08, -.2, .2, -.17); c.closePath(); c.fill(); c.lineWidth = .035; c.strokeStyle = '#1d1510'; c.lineCap = 'round'; c.beginPath(); c.moveTo(.19, .15); c.lineTo(.33, .13); c.stroke(); c.fillStyle = '#120c08'; c.beginPath(); c.ellipse(.27, .06, .032, .022, 0, 0, TAU); c.fill();
  const w = new Path2D(); w.moveTo(.3, .16); w.bezierCurveTo(.42, .42, .16, .62, -.08, .56); w.bezierCurveTo(-.42, .52, -.48, .1, -.34, -.12); w.bezierCurveTo(-.45, -.35, -.52, -.55, -.42, -.72); w.bezierCurveTo(-.25, -.66, -.17, -.4, -.15, -.1); w.bezierCurveTo(-.12, .1, .1, .24, .3, .16); q = c.createLinearGradient(-.45, 0, .4, 0); q.addColorStop(0, '#5b4a38'); q.addColorStop(1, '#d9c19a'); c.fillStyle = q; c.fill(w); c.strokeStyle = 'rgba(60,40,24,.5)'; c.lineWidth = .025; for (const k of [.08, .18, .28]) { c.beginPath(); c.moveTo(.28 - k * .25, .19 + k); c.bezierCurveTo(.05, .12 + k * .9, -.2, .05 + k * .6, -.33, -.05 + k * .4); c.stroke(); } rim(c, w, .42, -.1, 'rgba(255,226,175,.8)', .06); c.restore();
  /* arm to the handle */
  const sh = { x: 1.3, y: 2.02 + br }, p = g.pot, co = Math.cos(p.a), si = Math.sin(p.a), hx = -.5, hy = .1, ha = { x: POT.x + p.ox + hx * co - hy * si, y: POT.y + p.oy + hx * si + hy * co }, el = limb(c, sh, ha, .78, .74, -1);
  c.save(); c.translate(POT.x + p.ox, POT.y + p.oy); c.rotate(p.a); dallah(c); c.restore();
  c.lineCap = c.lineJoin = 'round'; c.strokeStyle = skin; c.lineWidth = .2; c.beginPath(); c.moveTo(lerp(el.x, ha.x, .45), lerp(el.y, ha.y, .45)); c.lineTo(ha.x, ha.y); c.stroke(); hand(c, ha.x, ha.y, p.a - .1, skin, skinD);
  const slv = [lerp(el.x, ha.x, .62), lerp(el.y, ha.y, .62)]; c.strokeStyle = '#3d3228'; c.lineWidth = .47; c.beginPath(); c.moveTo(sh.x, sh.y); c.lineTo(el.x, el.y); c.lineTo(...slv); c.stroke(); c.strokeStyle = '#85735c'; c.lineWidth = .39; c.stroke(); c.strokeStyle = 'rgba(255,214,150,.35)'; c.lineWidth = .06; c.beginPath(); c.moveTo(sh.x + .1, sh.y + .13); c.lineTo(el.x + .08, el.y + .13); c.lineTo(slv[0], slv[1] + .13); c.stroke();
}
function shroud(c, gx, h, k, arm, C, own) { /* hooded figure; faces left, k mirrors */
  const sit = h < 4.6, sway = Math.sin(T * .7) * .015, wd = sit ? 1.45 : 1.15; c.save(); c.translate(gx, 0); c.scale(k, 1);
  const b = new Path2D(), sy = h - 1.12; b.moveTo(-wd, -.12); b.bezierCurveTo(-wd - .02, h * .18, -.78, h * .42, -.66, sy - .1); b.bezierCurveTo(-.6, sy + .2, -.3, sy + .3, 0, sy + .3); b.bezierCurveTo(.45, sy + .28, .72, sy + .02, .8, sy - .35); b.bezierCurveTo(.98, h * .4, wd - .05, h * .2, wd + .08, -.12); b.bezierCurveTo(.6, -.24, .2, -.08, -.2, -.2); b.bezierCurveTo(-.6, -.1, -1, -.22, -wd, -.12);
  let q = c.createLinearGradient(-wd, 0, wd, 0); q.addColorStop(0, '#5c4d43'); q.addColorStop(.25, '#352b27'); q.addColorStop(1, '#15110f'); c.fillStyle = q; c.fill(b);
  c.save(); c.clip(b); for (const [x, w, a] of [[-.95, .16, .5], [-.55, .2, .55], [-.12, .16, .5], [.35, .2, .45], [.8, .16, .4]]) { c.strokeStyle = `rgba(8,5,4,${a})`; c.lineWidth = w; c.beginPath(); c.moveTo(x * .55, sy); c.bezierCurveTo(x * .7, h * .45, x * .95, h * .2, x * 1.12, -.3); c.stroke(); c.strokeStyle = `rgba(200,165,125,${a * .22})`; c.lineWidth = .035; c.beginPath(); c.moveTo(x * .55 - w * .6, sy); c.bezierCurveTo(x * .7 - w * .6, h * .45, x * .95 - w * .6, h * .2, x * 1.12 - w * .6, -.3); c.stroke(); } c.restore();
  rim(c, b, -wd - .1, -.1, 'rgba(255,205,145,.75)', .1);
  /* hood */
  c.save(); c.translate(-.08 + sway, h - .82); const hd = new Path2D(); hd.moveTo(-.5, -.42); hd.bezierCurveTo(-.72, .05, -.55, .62, -.12, .82); hd.bezierCurveTo(.28, .9, .66, .5, .68, .02); hd.bezierCurveTo(.7, -.3, .72, -.5, .8, -.66); hd.lineTo(-.42, -.62); hd.closePath(); q = c.createLinearGradient(-.6, 0, .7, 0); q.addColorStop(0, '#776354'); q.addColorStop(.35, '#3f342e'); q.addColorStop(1, '#171210'); c.fillStyle = q; c.fill(hd); rim(c, hd, -.7, .2, 'rgba(255,212,155,.95)', .09);
  c.fillStyle = '#020202'; c.beginPath(); c.moveTo(-.46, -.42); c.bezierCurveTo(-.64, .02, -.46, .46, -.2, .5); c.bezierCurveTo(.1, .46, .16, .02, .02, -.4); c.closePath(); c.fill(); c.strokeStyle = 'rgba(190,150,110,.35)'; c.lineWidth = .03; c.stroke(); c.restore();
  if (arm) { const X = x => (x - gx) * k, sh = { x: -.35, y: sy - .28 }, ha = { x: X(C.x) + .2, y: C.y - .2 }, el = limb(c, sh, ha, Math.max(.95, Math.hypot(ha.x - sh.x, ha.y - sh.y) * .52), Math.max(.95, Math.hypot(ha.x - sh.x, ha.y - sh.y) * .52), 1); c.lineCap = c.lineJoin = 'round';
    const pale = '#aeb0aa', dk = '#5f625f'; c.strokeStyle = pale; c.lineWidth = .17; c.beginPath(); c.moveTo(lerp(el.x, ha.x, .5), lerp(el.y, ha.y, .5)); c.lineTo(ha.x, ha.y); c.stroke();
    const s = [lerp(el.x, ha.x, .55), lerp(el.y, ha.y, .55)]; c.strokeStyle = '#0f0c0a'; c.lineWidth = .56; c.beginPath(); c.moveTo(sh.x, sh.y); c.lineTo(el.x, el.y); c.lineTo(...s); c.stroke(); c.strokeStyle = '#3a302a'; c.lineWidth = .47; c.stroke(); c.strokeStyle = 'rgba(255,205,145,.4)'; c.lineWidth = .05; c.beginPath(); c.moveTo(sh.x - .05, sh.y + .19); c.lineTo(el.x, el.y + .21); c.lineTo(s[0], s[1] + .2); c.stroke(); c.fillStyle = '#080605'; c.beginPath(); c.ellipse(s[0] - .03, s[1], .09, .235, Math.atan2(ha.y - el.y, ha.x - el.x), 0, TAU); c.fill();
    hand(c, ha.x + .06, ha.y - .06, Math.PI, pale, dk, -1); }
  c.restore();
}
function guestCup(c, C) {
  c.save(); c.translate(C.x, C.y); c.rotate(Math.sin(T * 30) * .05 * g.wobble); c.scale(1.18, 1.18);
  const p = new Path2D('M-.3 .2C-.29-.05-.2-.22-.13-.24L.13-.24C.2-.22.29-.05.3 .2Z'); let q = c.createLinearGradient(-.3, 0, .3, 0); q.addColorStop(0, '#fff4dc'); q.addColorStop(.6, '#dcc6a2'); q.addColorStop(1, '#a08662'); c.fillStyle = q; c.fill(p);
  c.save(); c.clip(p); const y = -.2 + g.level * .37; c.fillStyle = 'rgba(94,48,16,.85)'; c.fillRect(-.3, -.3, .6, y + .3); c.fillStyle = '#d08a3a'; c.fillRect(-.3, y - .02, .6, .03); c.restore();
  c.strokeStyle = '#8f2f22'; c.lineWidth = .025; c.stroke(p); c.strokeStyle = '#fff3da'; c.lineWidth = .03; c.beginPath(); c.moveTo(-.3, .2); c.lineTo(.12, .2); c.lineTo(.17, .13); c.lineTo(.22, .2); c.lineTo(.3, .2); c.stroke(); c.restore();
}
function lampPic(c, l) {
  const p = lampPivot(); c.strokeStyle = '#4a3820'; c.lineWidth = .045; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(l.x - Math.sin(g.lampA) * .7, l.y + Math.cos(g.lampA) * .7); c.stroke();
  c.save(); c.translate(l.x, l.y); c.rotate(g.lampA); c.strokeStyle = '#b98235'; c.lineWidth = .045; c.beginPath(); c.arc(0, .6, .11, 0, TAU); c.stroke();
  const on = g.lampOn * clamp(g.dim * 1.2, .08, 1); c.fillStyle = `rgba(${on > .1 ? '255,205,120' : '60,50,42'},${on > .1 ? .35 + on * .6 : .8})`; c.beginPath(); c.moveTo(-.26, .24); c.lineTo(.26, .24); c.lineTo(.32, -.3); c.lineTo(-.32, -.3); c.fill();
  c.fillStyle = '#7d5320'; c.beginPath(); c.moveTo(-.36, .22); c.lineTo(-.1, .52); c.lineTo(.1, .52); c.lineTo(.36, .22); c.fill(); c.fillRect(-.38, -.4, .76, .12); c.strokeStyle = '#6b4519'; c.lineWidth = .04; for (const x of [-.28, -.1, .1, .28]) { c.beginPath(); c.moveTo(x * .9, .24); c.lineTo(x * 1.1, -.3); c.stroke(); } c.strokeStyle = 'rgba(255,220,150,.6)'; c.lineWidth = .025; c.beginPath(); c.moveTo(-.36, .22); c.lineTo(-.1, .52); c.stroke(); c.restore();
}
function sky(c) {
  const w = WIN, d = g.dawn, q = c.createLinearGradient(0, w.y + w.h, 0, w.y); q.addColorStop(0, mix([15, 15, 20], [120, 110, 112], d)); q.addColorStop(1, mix([44, 38, 38], [240, 176, 112], d)); c.save(); c.beginPath(); c.rect(w.x, w.y, w.w, w.h); c.clip(); c.fillStyle = q; c.fillRect(w.x, w.y, w.w, w.h);
  c.fillStyle = `rgba(250,238,210,${1 - d * .8})`; for (const [x, y] of [[.2, 1.7], [.55, 1.3], [.4, 1.55], [1.75, 1.1], [1.7, 1.75], [.15, 1.1]]) c.fillRect(w.x + x, w.y + y, .025, .025); c.beginPath(); c.arc(w.x + 1.25, w.y + 1.35, .27, 0, TAU); c.fill();
  c.fillStyle = mix([72, 58, 48], [170, 118, 76], d); c.beginPath(); c.moveTo(w.x, w.y); c.lineTo(w.x, w.y + .5); c.bezierCurveTo(w.x + .5, w.y + .85, w.x + .8, w.y + .4, w.x + 1.2, w.y + .45); c.bezierCurveTo(w.x + 1.5, w.y + .5, w.x + 1.7, w.y + .7, w.x + 2, w.y + .6); c.lineTo(w.x + 2, w.y); c.fill();
  const v = Math.abs(g.wind) / 2.3; if (v > .03) { c.strokeStyle = `rgba(225,190,140,${v * .5})`; c.lineWidth = .02; for (let i = 0; i < 16; i++) { const x = w.x + w.w - ((T * (3 + i % 4) + i * .61) % 3), y = w.y + .15 + (i * .37 % 1.6); c.beginPath(); c.moveTo(x, y); c.lineTo(x + .5, y + .04); c.stroke(); } } c.restore();
  c.fillStyle = '#4d321a'; for (let k = 1; k < 5; k++) c.fillRect(w.x + k * w.w / 5 - .04, w.y, .08, w.h); c.fillRect(w.x, w.y + w.h / 2 - .05, w.w, .1);
}
const wash = (c, x, y, r, col, a) => { const p = scr(x, y), px = p[0] / 5, py = p[1] / 5, R = r * S / 5, q = c.createRadialGradient(px, py, 0, px, py, R); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(.35, `rgba(${col},${a * .52})`); q.addColorStop(.7, `rgba(${col},${a * .14})`); q.addColorStop(1, `rgba(${col},0)`); c.fillStyle = q; c.fillRect(px - R, py - R, R * 2, R * 2); };
const HEARTH = { x: 3.75, y: -.5 };
function light(l) {
  const c = lx, on = g.lampOn * g.dim, fl = 1 + .035 * Math.sin(T * 11) + .025 * Math.sin(T * 17.3), d = g.dawn, dry = 1 - g.breath; c.globalCompositeOperation = 'source-over'; const am = .17 + .03 * g.dim * g.lampOn + d * .55; c.fillStyle = `rgb(${am * 235 | 0},${am * 205 | 0},${am * 195 | 0})`; c.fillRect(0, 0, lc.width, lc.height); c.globalCompositeOperation = 'lighter';
  wash(c, l.x, l.y - .5, 11.5, '255,184,112', .9 * on * fl * (1 - dry * .35)); wash(c, l.x, l.y - .2, 3.2, '255,160,90', .26 * on * fl);
  const m = (1 - .4 * g.dim * g.lampOn) * (.2 + .8 * clamp(g.dim + .2, 0, 1)); wash(c, 6.2, 2.4, 5.2, d > .3 ? '255,205,160' : '176,170,176', .42 * m + d * .4); wash(c, WIN.x + .9, WIN.y + .9, 2.4, '215,205,200', .5 * m);
  wash(c, HEARTH.x, HEARTH.y + .5, 3.3, '255,120,50', .5 * (.85 + .1 * Math.sin(T * 2.3)));
  wash(c, 5, 1.05, 2.3, '255,180,95', (.34 + .16 * Math.sin(T * 1.25)) * g.breath);
  if (g.end === 'lose') { c.globalCompositeOperation = 'source-over'; c.fillStyle = `rgba(6,7,9,${.35 * g.turned})`; c.fillRect(0, 0, lc.width, lc.height); }
}
function glow(c, x, y, r, col, a) { const q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); c.fillStyle = q; c.fillRect(x - r, y - r, r * 2, r * 2); }
function shadow(c, x, y, rx, ry, a) { c.save(); c.translate(x, y); c.scale(rx, ry); const q = c.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(.55, `rgba(0,0,0,${a * .75})`); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(-1, -1, 2, 2); c.restore(); }

function draw() {
  const c = cx, l = lamp(), C = cup(), q5 = CUPS[g.i];
  const z = 1 + .035 * smooth(g.kick) + (g.slow < 1 ? .03 * (1 - g.slow) : 0), f = scr(C.x, C.y); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  const cam = () => c.transform(z, 0, 0, z, f[0] * DPR * (1 - z), f[1] * DPR * (1 - z)); const wv = () => { c.setTransform(1, 0, 0, 1, 0, 0); cam(); c.transform(DPR * S, 0, 0, -DPR * S, DPR * OX, DPR * Y0); };
  cam(); c.drawImage(bg, 0, 0); wv(); sky(c);
  for (const s of g.stains) { c.fillStyle = 'rgba(28,12,5,.6)'; c.beginPath(); c.ellipse(s.x, s.y, s.r, s.r * .32, 0, 0, TAU); c.fill(); c.beginPath(); c.ellipse(s.x + s.r * 1.2, s.y - .05, s.r * .2, s.r * .08, 0, 0, TAU); c.fill(); }
  /* only the host has a shadow, and it swings with the lamp */
  const sd = clamp((1.6 - l.x) * .3, -1.8, 1), sa = .75 * g.lampOn * g.dim * (1 - g.turned); if (sa > .02) { shadow(c, 1.4 + sd * 1.1, -.3, 1.6 + Math.abs(sd) * .8, .42, sa); const k = (1.5 - l.x) * .16, up = .22 - (l.y - 5) * .1; c.save(); c.beginPath(); c.rect(-3, 1.02, 9, 9); c.clip(); c.fillStyle = `rgba(20,9,3,${sa * .2})`; for (const e of [.98, 1.03, 1.08, 1.13]) { c.save(); c.translate(1.2 + k, 1.4 + up); c.scale(e, e); c.translate(-1.2, -1.4); c.fill(HOSTSHADE); c.restore(); } c.restore(); }
  shadow(c, HEARTH.x + (HEARTH.x - l.x) * .12, HEARTH.y - .1, .8, .16, .6);
  lampPic(c, l);
  /* guest */
  if (g.vanish < 1) { c.globalAlpha = 1 - g.vanish; shroud(c, g.gx, g.h, 1, true, C); c.globalAlpha = 1; }
  const fallen = g.end === 'win' ? smooth((g.endT - 1.2) / .6) : 0; if (fallen > 0) { const y = lerp(C.y, -.25, fallen * fallen); shadow(c, C.x, -.42, .4, .1, .5 * fallen); guestCup(c, { x: C.x, y }); } else guestCup(c, C);
  /* tray of old cups */
  if (q5.tower && !(g.swap && !g.swap.done)) { shadow(c, 5.35 + (5.35 - l.x) * .15, -.1, 1.25, .2, .65); let q = c.createLinearGradient(0, .75, 0, 0); q.addColorStop(0, '#8b5a30'); q.addColorStop(1, '#3b2412'); c.fillStyle = q; for (const x of [4.6, 6.0]) c.fillRect(x - .07, -.1, .14, .7); c.fillRect(4.35, .5, 2, .14); q = c.createLinearGradient(4.4, 0, 6.3, 0); q.addColorStop(0, '#8a5b1f'); q.addColorStop(.5, '#f2c877'); q.addColorStop(1, '#7a4d18'); c.fillStyle = q; rr(c, 4.32, .64, 2.06, .09, .04); c.fill(); }
  for (const p of g.tower) { c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.scale(.72, .78); finjan(c, p.hue); c.restore(); }
  /* host, or what he becomes */
  if (g.turned < 1) { host(c); } if (g.turned > 0) { c.globalAlpha = g.turned; shroud(c, 1.65, 3.6, -1, false); c.globalAlpha = 1; }
  /* charcoal brazier */
  { const x = HEARTH.x, y = HEARTH.y; let q = c.createLinearGradient(x - .6, 0, x + .6, 0); q.addColorStop(0, '#6d4517'); q.addColorStop(.5, '#e0b060'); q.addColorStop(1, '#5c3a12'); c.fillStyle = q; c.beginPath(); c.moveTo(x - .62, y + .3); c.lineTo(x + .62, y + .3); c.lineTo(x + .42, y); c.lineTo(x - .42, y); c.fill(); for (const k of [-.34, .28]) c.fillRect(x + k, y - .14, .08, .16); c.fillStyle = '#1a100c'; c.beginPath(); c.ellipse(x, y + .3, .62, .13, 0, 0, TAU); c.fill(); }
  /* light */
  light(l); c.setTransform(1, 0, 0, 1, 0, 0); cam(); c.globalCompositeOperation = 'multiply'; c.imageSmoothingEnabled = true; c.drawImage(lc, 0, 0, lc.width * 5 * DPR, lc.height * 5 * DPR); c.globalCompositeOperation = 'lighter'; wv();
  const on = g.lampOn * g.dim; if (on > .02) { const fl = 1 + .06 * Math.sin(T * 13); glow(c, l.x, l.y, 1.9, '255,160,70', .42 * on * fl); glow(c, l.x, l.y - .04, .42, '255,226,160', .9 * on * fl); }
  for (let i = 0; i < 7; i++) glow(c, HEARTH.x - .4 + i * .135, HEARTH.y + .3 + (i % 2) * .05, .15, '255,110,40', .5 + .35 * Math.sin(T * 1.7 + i * 1.9)); glow(c, HEARTH.x, HEARTH.y + .4, .95, '255,100,40', .22);
  { const a = (.72 + .22 * Math.sin(T * 1.25)) * g.breath, q = c.createLinearGradient(3.95, 0, 6.05, 0); q.addColorStop(0, 'rgba(255,180,90,0)'); q.addColorStop(.15, `rgba(255,190,100,${a})`); q.addColorStop(.85, `rgba(255,190,100,${a})`); q.addColorStop(1, 'rgba(255,180,90,0)'); if (g.breath > .02) { c.fillStyle = q; c.fillRect(3.95, 1.03, 2.1, .08); } }
  c.globalCompositeOperation = 'source-over';
  for (const p of g.parts) if (p.k === 'smoke') { const a = 1 - p.t / p.life; glow(c, p.x, p.y, p.r * (1 + p.t), '24,20,20', .55 * a); }
  /* steam from the cup and pot */
  c.globalCompositeOperation = 'lighter'; if (g.level > .05 && !g.end) for (let i = 0; i < 4; i++) { const k = (T * .35 + i / 4) % 1; glow(c, C.x + Math.sin(T * 1.3 + i * 2 + k * 4) * .1 + g.wind * k * .25, C.y + .3 + k * .85, .1 + k * .16, '235,215,185', .13 * (1 - k) * g.level); }
  c.globalCompositeOperation = 'source-over';
  /* what is left in his cup */
  if (mode === 'play' && !g.end && !g.swap) { const real = g.shake > 0 && g.shakeKind === 'real', r = .66, v = g.dry >= 0 ? g.dry / 5 : g.level, hot = g.dry >= 0 || g.level < .25, y = C.y; c.lineCap = 'round'; if (!real) { c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = .1; c.beginPath(); c.arc(C.x, y, r, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); c.strokeStyle = hot ? (g.dry >= 0 && Math.sin(T * 9) > 0 ? '#ffb090' : '#ff7a50') : '#f0c878'; c.lineWidth = .075; c.beginPath(); c.arc(C.x, y, r, Math.PI * 1.15, Math.PI * (1.15 + .7 * clamp(v, .001, 1))); c.stroke(); } }
  /* coffee */
  for (const p of g.parts) { if (p.k === 'drop') { c.fillStyle = '#b06a26'; c.beginPath(); c.arc(p.x, p.y, p.r * (1 - p.t / p.life * .5), 0, TAU); c.fill(); } else if (p.k === 'spark') { c.fillStyle = `rgba(255,220,140,${1 - p.t / p.life})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill(); } }
  for (const b of g.globs) { const n = b.tail.length; c.lineCap = 'round'; for (let i = 1; i < n; i++) { const w = .27 * Math.pow(i / n, 1.4); c.strokeStyle = '#8c4c17'; c.lineWidth = w; c.beginPath(); c.moveTo(...b.tail[i - 1]); c.lineTo(...b.tail[i]); c.stroke(); } const sp = Math.min(.09, Math.hypot(b.vx, b.vy) * .008); c.save(); c.translate(b.x, b.y); c.rotate(Math.atan2(b.vy, b.vx)); c.fillStyle = '#a5601f'; c.beginPath(); c.ellipse(0, 0, .17 + sp, .165 - sp * .4, 0, 0, TAU); c.fill(); c.restore(); c.fillStyle = '#ffcf86'; c.beginPath(); c.ellipse(b.x + .03, b.y + .07, .07, .035, -.4, 0, TAU); c.fill(); }
  /* last pour, then this aim */
  if (mode === 'play' && !g.end) {
    if (!g.globs.length) { c.fillStyle = 'rgba(240,214,165,.3)'; for (const p of g.trail) { c.beginPath(); c.arc(p[0], p[1], .035, 0, TAU); c.fill(); } }
    const a = aim(); if (a && a.p > .1) aimDots(c, a, q5.dots); else if (!g.started && !drag) coach(c);
  }
  /* edges of the screen */
  c.setTransform(DPR, 0, 0, DPR, 0, 0); const vg = c.createRadialGradient(W / 2, H * .55, Math.min(W, H) * .35, W / 2, H * .55, Math.max(W, H) * .72); const dr = 1 - g.breath; vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(${dr * 40 | 0},0,0,${.6 + dr * .25})`); c.fillStyle = vg; c.fillRect(0, 0, W, H);
}
function aimDots(c, a, frac) { const m = mouth(), C = cup(); let x = m.x, y = m.y, vx = a.ux * a.v, vy = a.uy * a.v; const n = Math.round(24 * frac), dt = .045; for (let i = 0; i < n; i++) { vy -= G * dt; x += vx * dt; y += vy * dt; if (y < -.3 || (vy < 0 && Math.abs(x - C.x) < .5 && y < C.y + .24)) break; c.fillStyle = `rgba(255,228,170,${.95 * (1 - i / n * .75)})`; c.beginPath(); c.arc(x, y, .07 - i / n * .035, 0, TAU); c.fill(); }
  if (drag) { c.setTransform(DPR, 0, 0, DPR, 0, 0); const mp = maxPull(), k = Math.min(1, mp / (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) || 1)), ex = drag.x0 + (drag.x - drag.x0) * k, ey = drag.y0 + (drag.y - drag.y0) * k; c.strokeStyle = 'rgba(255,217,138,.55)'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(drag.x0, drag.y0); c.lineTo(ex, ey); c.stroke(); c.fillStyle = 'rgba(255,217,138,.9)'; c.beginPath(); c.arc(drag.x0, drag.y0, 4, 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,217,138,.9)'; c.lineWidth = 2; c.beginPath(); c.arc(ex, ey, 15 + a.p * 8, 0, TAU); c.stroke(); } }
function coach(c) { const k = (T * .42) % 1, p = smooth(clamp(k / .5, 0, 1)), a = k < .08 ? k / .08 : k > .85 ? (1 - k) / .15 : 1, ux = .72, uy = .694, L = 1.7 * p; if (k < .72) aimDots0(c, ux, uy, p, a); const x = 3.1 - ux * L, y = -1.35 - uy * L; c.globalAlpha = a; c.strokeStyle = 'rgba(255,217,138,.7)'; c.lineWidth = .07; c.lineCap = 'round'; c.beginPath(); c.moveTo(3.1, -1.35); c.lineTo(x, y); c.stroke(); c.fillStyle = 'rgba(255,238,205,.95)'; c.beginPath(); c.arc(x, y, .26, 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,238,205,.5)'; c.beginPath(); c.arc(x, y, .4, 0, TAU); c.stroke(); c.globalAlpha = 1; }
function aimDots0(c, ux, uy, p, al) { const v = 2 + p * 4.55, m = mouth(); let x = m.x, y = m.y, vx = ux * v, vy = uy * v; for (let i = 0; i < 17 * p; i++) { vy -= G * .045; x += vx * .045; y += vy * .045; c.fillStyle = `rgba(255,228,170,${.8 * al * (1 - i / 22)})`; c.beginPath(); c.arc(x, y, .055, 0, TAU); c.fill(); } }

/* ---------- clock ---------- */
function frame(now) {
  requestAnimationFrame(frame); if (innerWidth !== W || innerHeight !== H) resize(); if (window.__hold) return;
  const dt = Math.min(.034, (now - last) / 1000 || .016); last = now; tick(dt);
}
function tick(dt) {
  /* time stretches just before a pour lands */
  let near = false; const C = cup(); for (const b of g.globs) if (b.vy < 0 && !b.through && Math.abs(b.x - C.x) < .75 && b.y > C.y && b.y < C.y + 1.1) near = true;
  g.slow = lerp(g.slow, near ? .4 : 1, 1 - Math.exp(-dt * 22)); step(dt * g.slow); if (!window.__nodraw) draw();
}
addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else { last = performance.now(); ac.resume(); } });
addEventListener('resize', resize); resize(); requestAnimationFrame(frame);
if (new URLSearchParams(location.search).has('test')) window.__t = { get g() { return g; }, get mode() { return mode; }, tick, cup, mouth, launch, CUPS, G, goto(i) { g.i = i - 1; g.started = true; nextCup(); } };
})();
