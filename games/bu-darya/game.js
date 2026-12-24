/* Bu Darya: Black Water. Steer the dhow, pull the real men out, stay away from the false ones, burn his hands. */
(() => {
  const W = World, T = THREE, { clamp, lerp, smooth, rnd } = W, { sin, cos, min, max, abs, PI, floor, exp, hypot, round } = Math, $ = id => document.getElementById(id);
  const EDGE = 9.6, SEATS = 12, KEY = 'fablemare-bu-darya';

  /* ---------- what is remembered on this device ---------- */
  const save = { pearls: 0, saved: 0, best: 0, bestNight: 0, runs: 0, sound: true, up: { lamp: 0, rope: 0, net: 0, fire: 0 }, seen: {} };
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) { Object.assign(save, s); save.up = { lamp: 0, rope: 0, net: 0, fire: 0, ...s.up }; save.seen = s.seen || {}; } } catch (e) { /* private mode: play without saving */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* same */ } };
  const TITLES = [[0, 'Deckhand'], [15, 'Rope man'], [45, 'Pearl diver'], [100, 'Night watchman'], [220, 'Nakhuda'], [500, 'Master of the Gulf']];
  const UP = { lamp: ['Extra lantern', 'One more hit before the sea takes you', [120, 480]], rope: ['Longer rope', 'Save men from further away', [60, 200, 550]], net: ['Pearl net', 'Pearls come to the boat', [50, 180, 500]], fire: ['Oil store', 'Start every run with more fire jars', [70, 240, 600]] };

  /* ---------- sound: everything is recorded, nothing is synthesised ---------- */
  const Sound = (() => {
    const names = ['sea', 'slam', 'rise', 'roar', 'crash', 'save', 'pearl', 'fire', 'throw', 'help', 'here', 'thanks'], buf = {}; let ctx, out, sea, seaGain;
    /* Music: the file holds its loop with a quarter second extra on both sides, so the repeat is cut inside the sound. In a pause and after a loss it sounds as if heard from under water. */
    const PAD = .25, MOOD = { menu: [.75, 18000], play: [.5, 18000], boss: [.8, 18000], dawn: [.36, 5000], dying: [.3, 420], over: [.6, 1800], pause: [.45, 1200] };
    let tune = { file: 'sfx/music.mp3', loop: 44.52 }, node = null, mGain, mCut, mMood = 'menu', cache = {};
    const raw = Promise.all(names.map(async n => { try { return [n, await (await fetch(`sfx/${n}.mp3`)).arrayBuffer()]; } catch (e) { return [n, null]; } }));
    /* fold the end of the sea recording over its start, so the loop has no seam */
    function seamless(b) { const f = floor(b.sampleRate * .9), skip = floor(b.sampleRate * .08), n = b.length - 2 * skip - f, o = ctx.createBuffer(1, n, b.sampleRate), s = b.getChannelData(0), d = o.getChannelData(0); for (let i = 0; i < n; i++) { const k = i < f ? i / f : 1; d[i] = s[skip + i] * Math.sqrt(k) + (i < f ? s[skip + n + i] * Math.sqrt(1 - k) : 0); } return o; }
    async function start() { if (ctx) { ctx.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A(); out = ctx.createGain(); out.gain.value = save.sound ? 1 : 0; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 8; out.connect(lim).connect(ctx.destination); mGain = ctx.createGain(); mGain.gain.value = MOOD[mMood][0]; mCut = ctx.createBiquadFilter(); mCut.type = 'lowpass'; mCut.frequency.value = MOOD[mMood][1]; mCut.connect(mGain).connect(out); playMusic(); for (const [n, a] of await raw) if (a) try { buf[n] = await ctx.decodeAudioData(a); } catch (e) { /* a missing sound is not fatal */ } if (buf.sea) { sea = ctx.createBufferSource(); sea.buffer = seamless(buf.sea); sea.loop = true; seaGain = ctx.createGain(); seaGain.gain.value = .55; sea.connect(seaGain).connect(out); sea.start(); } }
    function play(n, vol = 1, rate = 1, x = 0) { if (!ctx || !buf[n] || ctx.state !== 'running') return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[n]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(x, -1, 1) * .8; g.connect(p).connect(out); } else g.connect(out); s.start(); if (n === 'roar' || n === 'crash') dip(n === 'roar' ? 1.3 : .7); }
    function stopMusic() { if (!node) return; const { s, g } = node, t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .2); s.stop(t + 1.4); node = null; }
    async function playMusic() {
      const q = tune; if (!ctx || !mGain || node?.q === q) return; stopMusic(); if (!q) return;
      try { const b = cache[q.file] = cache[q.file] || await ctx.decodeAudioData(await (await fetch(q.file)).arrayBuffer()); if (tune !== q || node) return; const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime; s.buffer = b; s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + q.loop; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 1.2); s.connect(g).connect(mCut); s.start(0, PAD); node = { s, g, q }; } catch (e) { /* the game plays on without music */ }
    }
    function mood(m) { if (m === mMood) return; mMood = m; if (!mGain) return; const t = ctx.currentTime, k = m === 'play' || m === 'boss' ? .25 : .5; for (const [a, v] of [[mGain.gain, MOOD[m][0]], [mCut.frequency, MOOD[m][1]]]) { a.cancelScheduledValues(t); a.setTargetAtTime(v, t, k); } if (m === 'pause' && seaGain) seaGain.gain.setTargetAtTime(.12, t, .3); }
    /* the music steps back for a moment when something big is heard */
    function dip(sec) { if (!mGain) return; const t = ctx.currentTime, v = MOOD[mMood][0]; mGain.gain.cancelScheduledValues(t); mGain.gain.setTargetAtTime(v * .4, t, .05); mGain.gain.setTargetAtTime(v, t + sec, .4); }
    return { start, play, mood, music(q) { tune = q; playMusic(); }, get now() { return { ctx: ctx && ctx.state, tune: node && node.q, mood: mMood, level: mGain && mGain.gain.value, cut: mCut && mCut.frequency.value }; }, on(v) { save.sound = v; store(); if (out) out.gain.setTargetAtTime(v ? 1 : 0, ctx.currentTime, .05); }, speed(k) { if (sea) { sea.playbackRate.setTargetAtTime(.9 + k * .25, ctx.currentTime, .4); seaGain.gain.setTargetAtTime(.35 + k * .45, ctx.currentTime, .4); } }, pause(v) { if (ctx) v ? ctx.suspend() : ctx.resume(); } };
  })();
  const buzz = ms => { if (save.sound && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* not allowed */ } };

  /* ---------- the stage ---------- */
  const el = $('view'); try { W.init(el); } catch (e) { $('loadText').textContent = 'This game needs 3D graphics (WebGL), and this browser has it switched off.'; throw e; }
  const boat = W.makeBoat(), scene = W.scene, cam = W.cam;
  const makeBoss = () => { const b = W.creature('head', W.MAT.skin.clone()); b.m.material.onBeforeCompile = W.MAT.skin.onBeforeCompile; b.o.scale.setScalar(4.6); b.eyes = []; for (const s of [-1, 1]) { const q = new T.Mesh(new T.SphereGeometry(.036, 12, 10), new T.MeshBasicMaterial({ color: new T.Color(2.4, 3.6, 2.6) })), g = W.glow([.30, 1, .62], .8, .8); q.position.set(s * .33, .645, .83); g.position.set(s * .33, .645, 1.0); b.B[1].add(q, g); b.eyes.push(q, g); } b.o.visible = false; scene.add(b.o); return b; };
  const boss = makeBoss();
  /* a soft light behind each man, so he is seen from far away. From night 2 the false ones shine just like the real ones */
  const halo = m => { m.halo = W.glow([1, .62, .30], 4.2, .5); m.halo.position.set(0, 1.5, 0); m.o.add(m.halo); return m; };
  const pools = {}, make = {
    rock: () => { const m = new T.Mesh(W.rocks[floor(rnd(W.rocks.length))], W.MAT.rock); return { o: m }; },
    man: () => halo(W.creature('man', W.MAT.swim)), fake: () => halo(W.creature('man', W.MAT.dead)), hand: () => { const h = W.creature('hand', W.MAT.skin.clone()); h.m.material.onBeforeCompile = W.MAT.skin.onBeforeCompile; h.o.rotation.order = 'YXZ'; return h; },
    jar: () => { const o = new T.Group(); o.add(new T.Mesh(W.jar, W.MAT.wood), W.glow([1, .45, .12], 5, .6)); return { o }; }, wreck: () => ({ o: new T.Mesh(W.wreck, W.MAT.wood) }),
    lamp: () => { const o = new T.Group(), l = boat.lamps[0].l.clone(); l.position.set(0, 1.5, 0); l.scale.setScalar(3.2); l.visible = true; l.children.forEach(c => c.visible = true); l.children[3].scale.setScalar(2); o.add(l); return { o }; }
  };
  const take = k => { const p = pools[k] = pools[k] || [], b = p.pop() || make[k](); if (!b.o.parent) scene.add(b.o); b.o.visible = true; return b; }, give = (k, b) => { b.o.visible = false; pools[k].push(b); };
  const missile = make.jar(); missile.o.visible = false; scene.add(missile.o);

  /* ---------- the state of a run ---------- */
  let state = 'load', t = 0, g = null, things = [], pearls = [], shake = 0, tries = 0;
  const drag = { on: false, id: 0, x: 0, from: 0 }, keys = {}, view = { x: 0, y: 11, z: 17, lx: 0, ly: 1, lz: -14 };
  const fresh = () => ({ night: 1, d: 0, start: 0, speed: 0, x: 0, vx: 0, want: 0, yaw: 0, roll: 0, rollV: 0, lamps: 4 + save.up.lamp, maxLamps: 4 + save.up.lamp, fire: save.up.fire, pearls: 0, men: 0, total: 0, score: 0, combo: 0, comboT: 0, safe: 0, phase: 'row', phaseT: 0, plan: null, stroke: 0, crew: [], toss: 9, shot: null, wake: 0, why: '', hold: 0, bestBeaten: false, flash: 3 });
  const mult = () => 1 + min(9, floor(g.combo / 2)), length = () => 780 + min(4, g.night - 1) * 110, rowSpeed = () => min(27, 13.2 + g.night * 1.7 + (g.d - g.start) * .0022);
  const nightMood = n => W.NIGHTS[(n - 1) % W.NIGHTS.length];

  function clear() { things.forEach(drop); things = []; pearls = []; if (missile) missile.o.visible = false; boss.o.visible = false; }
  function drop(q) { if (q.foam) q.foam.dead = true; if (q.glow) q.glow.dead = true; if (q.b) give(q.k, q.b); q.gone = true; }
  function put(k, x, d, o = {}) { const q = { k, x, d, r: 1, ...o }; if (make[k]) { q.b = take(k); q.b.o.position.set(x, 0, -d); q.b.o.rotation.set(0, 0, 0); q.b.o.scale.setScalar(1); } things.push(q); return q; }

  /* ---------- laying out the sea: a hidden safe way winds through the reef, and everything is placed around it ---------- */
  function newPlan() { g.plan = { at: g.d + 58, pts: [[g.d, g.x], [g.d + 58, g.x * .5]], n: 0, bag: [] }; }
  function wayAt(d) { const p = g.plan.pts; for (let i = p.length - 1; i > 0; i--) if (d >= p[i - 1][0]) return lerp(p[i - 1][1], p[i][1], smooth(p[i - 1][0], p[i][0], d)); return p[0][1]; }
  const FIRST = ['pearls', 'man', 'gate', 'man', 'jar', 'hand', 'man', 'fake', 'man', 'wreck', 'men', 'hand', 'fake', 'gate', 'men', 'hand', 'man'];
  function pick() { const p = g.plan; if (g.night === 1) return FIRST[p.n % FIRST.length]; if (!p.bag.length) { p.bag = ['man', 'men', 'man', 'men', 'fake', 'fakeman', 'hand', 'hand', 'gate', 'gate', 'jar', 'wreck', 'pearls']; if (g.night > 1) p.bag.push('sweep'); if (g.night > 2) p.bag.push('hands', 'fakeman', 'sweep'); if (g.night > 3) p.bag.push('hands', 'gate', 'sweep'); p.bag.sort(() => Math.random() - .5); } return p.bag.pop(); }
  function rock(x, d, r, solid = true) { const q = put('rock', x, d, { r, solid }), m = q.b.o; m.scale.set(r * 1.05, r * rnd(.75, 1.25) * (solid ? 1 : 1.35), r * 1.05); m.rotation.y = rnd(6.28); m.position.y = -.15; q.foam = W.addFoam(x, -d, r * 1.75, { kind: 1, a: .9 }); return q; }
  function pearlLine(a, b, n = 8, off = 0) { for (let i = 0; i < n; i++) { const d = lerp(a, b, i / (n - 1)); pearls.push({ x: clamp(wayAt(d) + off, -EDGE, EDGE), d, y: 1, z: -d, s: 1 }); } }
  function man(x, d) { const q = put('man', clamp(x, -EDGE - 1.5, EDGE + 1.5), d, { seed: rnd(9) }); q.b.halo.visible = true; q.b.halo.material.color.setRGB(.50, .31, .15); q.foam = W.addFoam(q.x, -d, 1.5, { kind: 1, a: .8 }); }
  function fake(x, d) { const q = put('fake', clamp(x, -EDGE, EDGE), d, { seed: rnd(9) }); if (g.night > 1) q.b.halo.material.color.setRGB(.50, .31, .15); else q.b.halo.material.color.setRGB(.14, .46, .34); q.foam = W.addFoam(q.x, -d, 1.15, { kind: 0, a: .35 }); }
  function hand(x, d, o = {}) { const q = put('hand', clamp(x, -EDGE, EDGE), d, { up: 0, tip: 0, far: 60, near: 27, ...o }); q.b.o.position.y = -14; q.b.m.material.emissive.setRGB(0, 0, 0); q.glow = W.addFoam(q.x, -d, .5, { kind: 2, a: 0 }); return q; }
  function lay() {
    const p = g.plan, end = g.start + length();
    while (p.at < g.d + 165 && p.at < end - 20) {
      const L = rnd(36, 44) - min(8, g.night * 1.5), a = p.at, b = a + L, last = p.pts[p.pts.length - 1][1], kind = pick(); let to = clamp(last + rnd(3, 8.5) * (rnd() < .5 ? -1 : 1), -EDGE + 1.5, EDGE - 1.5); if (abs(to - last) < 2.5) to = last > 0 ? last - 5 : last + 5; p.pts.push([b, to]); if (p.pts.length > 9) p.pts.shift(); p.at = b; p.n++;
      const mid = a + L * .55, wx = wayAt(mid), side = wx > 0 ? -1 : 1, free = [];
      if (kind === 'pearls') pearlLine(a + 3, b - 3, 10);
      if (kind === 'man') { man(wx + rnd(-1.6, 1.6), mid); pearlLine(a, mid - 6, 5); }
      if (kind === 'men') { man(wayAt(a + 9) + rnd(-1, 1), a + 9); man(wayAt(b - 7) + rnd(-1, 1), b - 7); }
      if (kind === 'gate') { const w = max(4.9, 6.6 - g.night * .35); rock(wx - w - .5, mid, 2.1); rock(wx + w + .5, mid + rnd(-3, 3), 2.1); free.push(mid); pearlLine(mid - 10, mid + 10, 7); if (rnd() < .5) man(wayAt(b - 3), b - 3); }
      if (kind === 'fake') { fake(wx + side * rnd(.4, 2.2), mid); pearlLine(a, b, 6, side * -4.4); }
      if (kind === 'fakeman') { const s = rnd() < .5 ? 1 : -1; fake(clamp(wx + s * 3.7, -EDGE, EDGE), mid); man(clamp(wx - s * 3.4, -EDGE, EDGE), mid + rnd(-2, 2)); }
      if (kind === 'hand') { hand(wx, mid); pearlLine(b - 10, b, 4); }
      if (kind === 'hands') { hand(wx, a + 10); hand(wayAt(b - 4) + side * 2, b - 4); }
      if (kind === 'sweep') { hand(side * EDGE, mid, { sweep: side }); }
      if (kind === 'jar') put('jar', wx, mid, {});
      if (p.n % 5 === 0 && g.lamps < g.maxLamps) put('lamp', wayAt(b - 1), b - 1);
      if (kind === 'wreck') { put('jar', wayAt(a + 5), a + 5, {}); const q = put('wreck', wx, b - 5, { r: 3.2 }); q.b.o.rotation.y = rnd(-.3, .3); q.foam = W.addFoam(wx, -q.d, 4.4, { kind: 1, a: .7 }); }
      /* reef on both sides, never on the safe way */
      const n = kind === 'pearls' ? 1 : 2 + (g.night > 1) + (g.night > 3); for (let i = 0; i < n; i++) { const d = rnd(a, b), r = rnd(1.1, 2.1), x = rnd(-EDGE - 3, EDGE + 3); if (abs(x - wayAt(d)) < r + 4.6 || things.some(q => abs(q.d - d) < 8 && abs(q.x - x) < q.r + r + 3.4)) continue; rock(x, d, r); }
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) rock(s * (EDGE + rnd(6, 24)), a + L * (i + rnd()) / 2, rnd(1.8, 4.2), false);
    }
  }

  /* ---------- messages ---------- */
  let sayT = 0, pops = []; const say = (s, time = 2.4) => { $('say').textContent = s; $('say').classList.add('on'); sayT = time; }, teach = (k, s, time) => { if (save.seen[k] >= 2) return; save.seen[k] = (save.seen[k] || 0) + 1; say(s, time); };
  const P3 = new T.Vector3(); function pop(s, x, y, z, cls = '') { P3.set(x, y, z).project(cam); if (P3.z > 1) return; const e = document.createElement('div'); e.className = 'pop ' + cls; e.textContent = s; $('ui').appendChild(e); const w = e.offsetWidth, now = performance.now(); let Y = clamp((-P3.y * .5 + .5) * innerHeight, 190, innerHeight - 120), X = clamp((P3.x * .5 + .5) * innerWidth - w / 2, 8, innerWidth - w - 8); pops = pops.filter(q => now - q.t < 700); for (let i = 0; i < 5 && pops.some(q => abs(q.y - Y) < 32 && X < q.x + q.w && q.x < X + w); i++) Y -= 34; pops.push({ x: X, y: Y, w, t: now }); e.style.left = X + 'px'; e.style.top = Y + 'px'; setTimeout(() => e.remove(), 960); }
  function gain(points, combo = 0) { if (combo) { g.combo += combo; g.comboT = 1; } const n = points * mult(); g.score += n; if (!g.bestBeaten && save.best > 500 && g.score > save.best) { g.bestBeaten = true; say('New best score!', 1.8); } return n; }

  /* ---------- being hit ---------- */
  function hit(why, x, silent) {
    if (g.safe > 0 || g.phase === 'dawn' || state !== 'play') return false; g.safe = 1.9; g.lamps--; g.combo = 0; g.comboT = 0; g.why = why; shake = 1; g.rollV += (x > g.x ? 1 : -1) * 3.4; g.speed *= .45; $('hurt').style.transition = 'none'; $('hurt').style.opacity = 1; requestAnimationFrame(() => { $('hurt').style.transition = 'opacity 1.1s'; $('hurt').style.opacity = 0; }); if (!silent) Sound.play('crash', 1, rnd(.92, 1.08)); buzz(120); W.splash(x, -g.d - 2, 1.5, -6);
    const l = boat.lamps[g.lamps]; if (l) for (let i = 0; i < 8; i++) { const v = l.l.getWorldPosition(P3); W.puff('spray', v.x, v.y, v.z, rnd(-.6, .6), rnd(.6, 2), rnd(-8, -4), { life: 1.1, s: .7, a: .3, c: [.2, .2, .2], grow: 1.5 }); }
    if (g.lamps <= 0) die(); else if (g.lamps === 1) say('One lantern left', 1.8); return true;
  }
  function die() {
    state = 'dying'; g.phaseT = 0; Sound.play('roar', .95); Sound.play('rise', 1); $('throw').classList.remove('on'); $('hud').classList.remove('on'); $('multi').classList.remove('on'); $('say').classList.remove('on');
    g.grab = [-1, 1].map(s => { const h = take('hand'); h.m.material.emissive.setRGB(0, 0, 0); h.o.position.set(g.x + s * 5, -14, -g.d); h.o.rotation.set(0, s * -1.45, 0); h.o.scale.setScalar(1.15); return { h, s }; });
  }
  function finish() {
    g.score = floor(g.score); const total = g.total + g.men; save.pearls += g.pearls; save.runs++; const before = save.saved; save.saved += total; const newBest = g.score > save.best; save.best = max(save.best, g.score); save.bestNight = max(save.bestNight, g.night); store(); state = 'over'; g.grab.forEach(q => give('hand', q.h)); clear(); boat.o.visible = false;
    boss.o.visible = true; boss.o.position.set(0, 3.2, -g.d - 30); boss.o.rotation.set(0, 0, 0); boss.eyes.forEach(e => e.visible = true); boss.m.material.emissive.setRGB(0, 0, 0); W.setMood(nightMood(g.night), true);
    $('oWhy').textContent = g.why; $('oMen').textContent = total; $('oMenText').textContent = `${total === 1 ? 'man' : 'men'} saved, night ${g.night}`; $('oScore').textContent = newBest ? `${g.score.toLocaleString('en')} · new best!` : `${g.score.toLocaleString('en')} · best ${save.best.toLocaleString('en')}`; $('oScore').className = newBest ? 'best' : ''; $('oPearls').innerHTML = '<i class="pearl"></i>'; $('oPearls').append(`+${g.pearls}`);
    const i = TITLES.findLastIndex(q => save.saved >= q[0]), n = TITLES[i + 1], a = TITLES[i][0], was = TITLES.findLastIndex(q => before >= q[0]); $('oGoal').textContent = (i > was ? `You are now a ${TITLES[i][1]}. ` : '') + (n ? `${n[0] - save.saved} more men until you are a ${n[1]}` : 'Master of the Gulf. No one has saved more.'); const f = q => n ? clamp((q - a) / (n[0] - a), 0, 1) : 1, bar = $('oBar'); bar.style.transition = 'none'; bar.style.transform = `scaleX(${i > was ? 0 : f(before)})`; void bar.offsetWidth; bar.style.transition = ''; bar.style.transform = `scaleX(${f(save.saved)})`;
    $('oBoat').textContent = cheapest() <= save.pearls ? 'Upgrade your boat' : 'Your boat'; $('black').style.opacity = 0; show('over'); Sound.play('thanks', .9);
  }
  const cheapest = () => min(...Object.keys(UP).map(k => UP[k][2][save.up[k]] ?? 1e9));

  /* ---------- fire ---------- */
  function target() { if (g.phase === 'boss' && boss.o.visible && g.boss.t > 2) return { boss: 1, x: boss.o.position.x, y: 9, z: boss.o.position.z + 4 }; let b = null; for (const q of things) if (['hand', 'fake', 'wreck'].includes(q.k) && !q.burnt && q.d - g.d > 9 && q.d - g.d < 64 && (q.k !== 'hand' || q.up > .25) && (!b || q.d < b.d)) b = q; return b; }
  function toss() { if (state !== 'play' || g.fire < 1 || g.shot) return; const q = target(); g.fire--; g.toss = 0; g.shot = { q, t: 0, from: [g.x, 3.2, -g.d + 4], to: q ? null : [g.x, .3, -g.d - 46] }; Sound.play('throw', .8); hud(); }
  function burn(q) { q.burnt = .001; const n = gain(q.k === 'fake' ? 150 : 100, 2); pop(`+${n}`, q.x, 4, -q.d, 'big'); if (q.k === 'wreck') { drop(q); for (let i = 0; i < 9; i++) pearls.push({ x: clamp(q.x + rnd(-3, 3), -EDGE, EDGE), d: q.d + rnd(-3, 9), y: 1.4, z: 0, s: 1 }); } if (q.k === 'fake') { drop(q); Sound.play('roar', .4, 1.7); } if (q.k === 'hand') Sound.play('roar', .6, 1.3); }
  function stepShot(dt) {
    const s = g.shot; if (!s) { missile.o.visible = false; return; } s.t += dt / .62; const q = s.q, to = q ? (q.boss ? [boss.o.position.x, 8.5, boss.o.position.z + 4.5] : [q.x, q.k === 'hand' ? 4 : 1, -q.d + .6]) : s.to, k = min(1, s.t), x = lerp(s.from[0], to[0], k), y = lerp(s.from[1], to[1], k) + sin(k * PI) * 6, z = lerp(s.from[2], to[2], k);
    missile.o.visible = true; missile.o.position.set(x, y, z); missile.o.rotation.set(t * 9, t * 5, 0); W.flame(x, y + .3, z, .8); W.flash(x, y, z, .35);
    if (k >= 1) { g.shot = null; missile.o.visible = false; W.burst(x, y, z, q && q.boss ? 1.7 : 1.15); W.flash(x, y + 1, z + 2, 1.3); shake = max(shake, .35); Sound.play('fire', 1, rnd(.95, 1.1), (x - g.x) / 12); if (q && q.boss) hurtBoss(); else if (q && !q.gone) burn(q); else if (!q) W.splash(x, z, .8); }
  }

  /* ---------- the last fight of each night ---------- */
  function startBoss() { g.phase = 'boss'; const hp = min(6, 2 + g.night); g.boss = { t: 0, hp, max: hp, hurt: 0, next: 3.4, jar: 1.2, down: 0, n: 0 }; boss.o.visible = true; boss.o.position.set(0, -14, -g.d - 52); boss.m.material.emissive.setRGB(0, 0, 0); say(g.night === 1 ? 'Bu Darya. Burn him!' : 'He is back', 2.6); Sound.play('rise', 1.1, .8); Sound.play('roar', 1, .85); shake = .8; $('road').classList.add('boss'); }
  function hurtBoss() { const b = g.boss; if (!b || b.down) return; b.hp--; b.hurt = 1; const n = gain(500, 2); pop(`+${n}`, boss.o.position.x, 12, boss.o.position.z, 'big'); Sound.play('roar', 1, rnd(1, 1.15)); buzz(60); if (b.hp <= 0) { b.down = .001; things.forEach(q => { if (q.k === 'hand') q.burnt = q.burnt || .001; }); say('He lets go', 1.8); } }
  function stepBoss(dt) {
    const b = g.boss; b.t += dt; b.hurt = max(0, b.hurt - dt * 1.1); const o = boss.o, up = smooth(0, 2.2, b.t) * (1 - smooth(.5, 3, b.down)); const dist = 46 - 4 * sin(b.t * .5);
    o.position.x = lerp(o.position.x, clamp(g.x * .45 + 4.5 * sin(b.t * .8), -7, 7), min(1, dt * 1.6)); o.position.z = -g.d - dist; o.position.y = -15 + up * 17.4 + .5 * sin(b.t * 1.5) + W.height(o.position.x, o.position.z) * .4 - b.hurt * 1.2; const dx = g.x - o.position.x;
    o.rotation.set(.06 - b.hurt * .35, clamp(dx / dist, -.4, .4), sin(b.t * .9) * .06 + b.hurt * .15 * sin(b.t * 26)); boss.B[1].rotation.set(.12 + .05 * sin(b.t * 1.2) - b.hurt * .3, clamp(dx / 30, -.3, .3), .08 * sin(b.t * .7)); boss.B[2].rotation.x = .10 + .10 * max(0, sin(b.t * 1.4)) + b.hurt * .42 + smooth(3, 2, b.t) * .4; boss.m.material.emissive.setRGB(b.hurt * .55, b.hurt * .13, .01); boss.eyes.forEach((e, i) => { e.visible = !b.down; if (i % 2) e.scale.setScalar(.85 * (1 + .12 * sin(t * 6)) * (1 + b.hurt)); });
    if (b.hurt > .1) W.flame(o.position.x + rnd(-3, 3), 7 + rnd(6), o.position.z + 4.5, 1.8); if (b.t < 2.6 && rnd() < dt * 9) W.splash(o.position.x + rnd(-9, 9), o.position.z + rnd(2, 5), 2.2, -g.speed); if (rnd() < dt * 12) W.addFoam(o.position.x + rnd(-9, 9), o.position.z + 3, 1.6, { grow: 1.6, life: 1.6 });
    if (b.down) { b.down += dt; if (b.down > 3) endNight(); return; }
    b.next -= dt; b.jar -= dt;
    if (b.next < 0) { const angry = 1 - b.hp / b.max; b.next = max(1.45, 2.9 - g.night * .17 - angry * .5); b.n++; const x = clamp(g.x + g.vx * .35, -EDGE + 1, EDGE - 1), two = g.night > 1 && b.n % 3 === 0 || g.night > 3 && b.n % 2 === 0; hand(x, g.d + 41, { far: 39, near: 25 }); if (two) hand(x > 0 ? x - 8.6 : x + 8.6, g.d + 45, { far: 41, near: 25 }); }
    if (b.jar < 0) { b.jar = 4.3; const x = clamp(g.x + rnd(4, 8) * (g.x > 0 ? -1 : 1), -EDGE + 1, EDGE - 1); put('jar', x, g.d + 47); for (let i = 0; i < 4; i++) pearls.push({ x, d: g.d + 38 + i * 2, y: 1, z: 0, s: 1 }); if (b.n < 3) teach('boss', 'Row into the oil jars, then throw', 2.6); }
  }
  function endNight() { g.phase = 'dawn'; g.phaseT = 0; boss.o.visible = false; $('road').classList.remove('boss'); const all = g.men, bonus = gain(all * 100 + (all >= SEATS ? 1000 : 0), 0), gift = 10 + 5 * g.night; g.pearls += gift; W.setMood(W.DAWN); say(all >= SEATS ? `All twelve men are home. +${bonus.toLocaleString('en')}` : `Night ${g.night} survived. ${all} ${all === 1 ? 'man' : 'men'} home`, 3.4); for (let i = 0; i < 26; i++) pearls.push({ x: 6 * sin(i * .42), d: g.d + 34 + i * 2.7, y: 1, z: 0, s: 1 }); if (g.lamps < g.maxLamps) g.lamps++; hud(); }
  function nextNight() { g.total += g.men; g.men = 0; g.crew = []; g.night++; g.phase = 'row'; g.start = g.d; g.boss = null; newPlan(); W.setMood(nightMood(g.night)); $('black').style.transition = 'opacity .5s'; $('black').style.opacity = 0; const T4 = ['', 'Night 2. The sea turns green', 'Night 3. A storm is coming', 'Night 4. The red moon']; say(T4[g.night - 1] || `Night ${g.night}. Faster`, 2.6); hud(); }

  /* ---------- everything that passes the boat ---------- */
  function rescue(q) { q.fly = 0; q.b.halo.visible = false; q.from = [q.x, -q.d]; const i = g.crew.length < SEATS ? g.crew.push(-1) - 1 : -1; q.seat = i; q.foam.dead = true; g.men++; const n = gain(100, 1); pop(g.men === SEATS ? 'All twelve!' : `+${n}`, q.x, 2.4, -q.d, 'big'); if (g.men > SEATS) { g.pearls += 3; } Sound.play('save', .9, rnd(.95, 1.08), (q.x - g.x) / 9); buzz(18); W.splash(q.x, -q.d, .8, -g.speed * .7); hud(); }
  function stepThings(dt) {
    const bx = g.x, reach = 3.5 + save.up.rope * .75;
    for (const q of things) {
      const a = q.d - g.d, dx = q.x - bx, o = q.b && q.b.o, y = W.height(q.x, -q.d);
      if (q.k === 'rock') { if (q.solid) { const near = hypot(dx, a > 5.2 ? a - 5.2 : a < -4.4 ? a + 4.4 : 0) - q.r; q.min = min(q.min ?? 99, near); if (near < 1.1 && g.safe <= 0) { hit('The reef took you', q.x); q.solid = false; } else if (a < -5 && q.solid && !q.past) { q.past = 1; if (q.min < 2.5 && g.safe <= 0) { const n = gain(50, 1); pop(`Close! +${n}`, q.x, 3, -q.d); } } } }
      else if (q.k === 'man') {
        if (q.fly !== undefined) { q.fly += dt / .62; const s = q.seat >= 0 ? W.SEATS[q.seat] : [0, 1, 2], k = min(1, q.fly), e = smooth(0, 1, k), tx = g.x + s[0], tz = -g.d + s[2]; o.position.set(lerp(q.from[0], tx, e), lerp(-.8, 1.0, e) + sin(k * PI) * 3.2, lerp(q.from[1], tz, e)); o.scale.setScalar(lerp(2, 1, e)); o.rotation.y = PI + (1 - k) * (dx > 0 ? -.6 : .6); W.POSE.fly(q.b); if (rnd() < dt * 40) W.puff('spray', o.position.x, o.position.y, o.position.z, 0, -1, 0, { life: .5, s: .15, g: 9, a: .5, c: [.5, .6, .6] }); if (k >= 1) { if (q.seat >= 0) g.crew[q.seat] = 0; drop(q); } continue; }
        o.scale.setScalar(2); o.position.set(q.x, y - 2.1 + .14 * sin(t * 5 + q.seed), -q.d); o.rotation.set(0, PI + clamp(-dx * .05, -.6, .6), 0); W.POSE.call(q.b, t, q.seed); if (rnd() < dt * 5 && a < 90) W.puff('spray', q.x + rnd(-.7, .7), y + .1, -q.d, rnd(-1.4, 1.4), rnd(2, 4.4), rnd(-1, 1), { life: .7, s: .2, g: 11, a: .6, c: [.55, .66, .66] });
        if (a < 52 && !q.cry) { q.cry = 1; Sound.play(rnd() < .5 ? 'help' : 'here', .62, rnd(1, 1.14), dx / 10); teach('man', 'He is waving. Pull close to save him', 2.6); } if (abs(dx) < reach && a < 6.5 && a > -5) rescue(q);
      }
      else if (q.k === 'fake') {
        o.scale.setScalar(2); o.position.set(q.x, y - 2.0, -q.d); o.rotation.set(-.12, PI + clamp(-dx * .06, -.8, .8), 0); W.POSE.drift(q.b, t, q.seed); if (a < 56 && !q.cry) { q.cry = 1; Sound.play('help', .66, .84, dx / 10); teach('fake', 'He is not waving. Stay away from him', 3); }
        if (!q.burnt && abs(dx) < 2.15 && a < 4.5 && a > -3.5 && g.safe <= 0) { if (hit('He was not a man', q.x, true)) { Sound.play('thanks', 1.2); Sound.play('slam', .7); pop('Not a man!', q.x, 3, -q.d, 'big bad'); W.splash(q.x, -q.d, 1.6, -6); } drop(q); continue; } if (a < -5 && !q.past) { q.past = 1; if (abs(dx) < 6.5) { const n = gain(75, 1); pop(`Not fooled +${n}`, q.x, 3, -q.d); } }
      }
      else if (q.k === 'jar') { o.position.set(q.x, y + .35, -q.d); o.rotation.set(.12 * sin(t * 1.7 + q.d), t * .4, .15 * sin(t * 1.3 + q.d)); if (a < 80 && rnd() < dt * 26) W.flame(q.x, y + 1.05, -q.d, .55); if (abs(dx) < 2.9 + save.up.net * .4 && a < 6 && a > -5) { g.fire = min(5 + save.up.fire, g.fire + 1); Sound.play('throw', .9, .75); pop('Fire jar', q.x, 2.5, -q.d, 'big'); drop(q); hud(); teach('jar', 'Tap Throw to burn what is ahead', 2.8); } }
      else if (q.k === 'lamp') { o.position.set(q.x, y + .2 * sin(t * 2), -q.d); o.rotation.set(.1 * sin(t * 1.6), t * .7, .1 * sin(t * 1.2)); if (abs(dx) < 3.2 + save.up.net * .4 && a < 6 && a > -5) { if (g.lamps < g.maxLamps) g.lamps++; Sound.play('pearl', 1, .5); pop('Lantern lit', q.x, 3, -q.d, 'big'); drop(q); hud(); } }
      else if (q.k === 'wreck') { o.position.y = y * .8 - .05; o.rotation.x = .05 * sin(t * 1.1 + q.d); o.rotation.z = .06 * sin(t * .9 + q.d); if (a < 60 && g.fire && !q.told) { q.told = 1; teach('wreck', 'Burn the wreck, or row around it', 2.6); } if (abs(dx) < 3.7 && a < 5.6 && a > -4 && g.safe <= 0) { hit('You hit a dead ship', q.x); drop(q); W.splash(q.x, -q.d, 1.4, -6); } }
      else if (q.k === 'hand') stepHand(q, a, dt);
    }
    things = things.filter(q => { if (q.gone) return false; if (q.d - g.d < -26) { drop(q); return false; } return true; });
  }
  function stepHand(q, a, dt) {
    const o = q.b.o, S = 1.32; if (q.burnt) { q.burnt += dt; const k = min(1, q.burnt / 1.1); o.position.y -= dt * 11 * k; o.rotation.z += dt * .5; q.b.m.material.emissive.setRGB(.9 * (1 - k), .2 * (1 - k), .02); if (k < .8) W.flame(q.x + rnd(-2, 2), o.position.y + rnd(4, 9), -q.d + 1, 1.5); q.glow.a = 0; if (q.burnt > 1.4) drop(q); return; }
    if (q.sweep && a < 70) { q.x = clamp(q.x - q.sweep * dt * (g.speed * .42), -EDGE - 2, EDGE + 2); }
    q.glow.x = q.x; q.glow.a = smooth(q.far + 26, q.far + 6, a) * (1 - smooth(.6, 1, q.tip)); q.glow.size = 4.6 + .5 * sin(t * 7);
    if (a > q.far + 1) { o.visible = false; if (a < q.far + 24 && rnd() < dt * 12) W.addFoam(q.x + rnd(-2.6, 2.6), -q.d + rnd(-2.6, 2.6), .6, { grow: 1.8, life: .9, a: .8 }); return; }
    o.visible = true; if (!q.risen) { q.risen = 1; Sound.play('rise', .8, rnd(1.15, 1.3), (q.x - g.x) / 10); W.splash(q.x, -q.d, 2.1); teach('hand', 'His hand! Get out from under it', 2.4); }
    q.up = smooth(q.far, q.far - 14, a); if (!q.sweep) q.tip = Math.pow(clamp((q.near - a) / (q.near - 9.5), 0, 1), 2.1); const sink = smooth(-3, -16, a);
    o.scale.setScalar(S); o.position.set(q.x, -11 + q.up * 11.2 - q.tip * .6 - sink * 9 + .25 * sin(t * 2.4), -q.d); o.rotation.set(q.tip * 1.50 - (1 - q.tip) * q.up * .16, clamp((g.x - q.x) * .02, -.2, .2) * (1 - q.tip), q.sweep ? q.sweep * -.22 : .05 * sin(t * 2)); W.curl(q.b, q.sweep ? .45 + .15 * sin(t * 5) : lerp(.38 + .10 * sin(t * 4.2), .05, smooth(0, .5, q.tip)), 1);
    if (q.up < 1 && rnd() < dt * 40) W.puff('spray', q.x + rnd(-2, 2), rnd(2, 8) * q.up, -q.d + .6, rnd(-1, 1), rnd(-3, 0), 1, { life: .8, s: .3, g: 12, a: .45, c: [.45, .56, .55] });
    if (q.sweep && rnd() < dt * 22) W.addFoam(q.x + q.sweep * 2, -q.d + rnd(-1, 1), 1.2, { grow: 2.4, life: 1 });
    if (q.tip >= .97 && !q.slam) { q.slam = 1; Sound.play('slam', 1.1, rnd(.9, 1.05), (q.x - g.x) / 10); shake = max(shake, .55); buzz(30); for (let i = 0; i < 3; i++) W.splash(q.x + rnd(-1.5, 1.5), -q.d + 2 + i * 2.6, 1.7, -4); }
    const dx = abs(q.x - g.x); if (q.sweep ? dx < 3.1 && abs(a) < 5.4 : q.tip > .82 && dx < 3.6 && a < 12 && a > -4.5) { if (g.safe <= 0) hit('His hand closed on the boat', q.x); q.touched = 1; } if (a < -6 && !q.past) { q.past = 1; if (!q.touched && dx < 7.6) { const n = gain(100, 1); pop(`Too slow! +${n}`, q.x, 3, -q.d); } }
  }
  function stepPearls(dt) {
    const reach = 2.5 + save.up.net * 1.15; pearls = pearls.filter(p => { const a = p.d - g.d; if (a < -14) return false; const base = W.height(p.x, -p.d) + 1 + .15 * sin(t * 3 + p.d); if (!p.go && abs(p.x - g.x) < reach && a < 7 && a > -5) p.go = .001; if (p.go) { p.go += dt / .2; const k = min(1, p.go), kk = k * k; p.X = p.X ?? p.x; p.D = p.D ?? p.d; p.x = lerp(p.X, g.x, kk); p.d = lerp(p.D, g.d + .5, kk); p.y = lerp(base, 2.2, k); p.s = 1 - k * .4; if (k >= 1) { g.pearls++; g.score += 10 * mult(); g.ding = (t - (g.dingT ?? -9) < .7) ? min(14, (g.ding || 0) + 1) : 0; g.dingT = t; Sound.play('pearl', .5, Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16][min(7, g.ding >> 1)] / 12)); for (let i = 0; i < 3; i++) W.puff('fire', p.x, 2.2, -p.d, rnd(-2, 2), rnd(1, 3), rnd(-2, 2) - g.speed, { life: .35, s: .3, a: .7, c: [1, .85, .5] }); return false; } } else p.y = base; p.z = -p.d; return true; }); W.drawPearls(pearls);
  }

  /* ---------- the boat ---------- */
  function stepBoat(dt) {
    const sinkK = state === 'dying' ? smooth(.5, 2.4, g.phaseT) : 0, z = -g.d; if (state === 'play') { if (keys.l || keys.r) g.want = clamp(g.want + ((keys.r ? 1 : 0) - (keys.l ? 1 : 0)) * dt * 24, -EDGE, EDGE); g.want = clamp(g.want, -EDGE, EDGE); const v = clamp((g.want - g.x) * 9, -24, 24); g.vx = lerp(g.vx, v, 1 - exp(-dt * 11)); g.x = clamp(g.x + g.vx * dt, -EDGE, EDGE); } else g.vx *= exp(-dt * 3);
    const h = (x, q) => W.height(g.x + x, z + q), bow = h(0, -5), st = h(0, 5), l = h(-1.7, 0), r = h(1.7, 0), o = boat.o; g.rollV += (-g.roll * 34 - g.rollV * 3.6) * dt; g.roll += g.rollV * dt; g.yaw = lerp(g.yaw, clamp(-g.vx / max(16, g.speed) * .55, -.55, .55), 1 - exp(-dt * 9));
    o.visible = true; o.position.set(g.x, (bow + st + l + r) / 4 * .85 + .02 - sinkK * 6.5, z); o.rotation.set((bow - st) * .085 + sinkK * .5 + (g.speed > 1 ? .02 : 0), g.yaw, (r - l) * .16 + g.roll * .16 - g.vx * .009, 'YXZ');
    /* rowing */
    const crew = g.crew.filter(c => c >= 0).length; g.stroke += dt * (state === 'play' ? 4.3 + g.speed * .06 : 1.2); const k = sin(g.stroke), lift = cos(g.stroke); W.SEATS.forEach((s, i) => { const on = g.crew[i] !== undefined && g.crew[i] >= 0, c = boat.crew[i], oar = boat.oars[i]; if (on) g.crew[i] = min(1, g.crew[i] + dt * 3); c.o.visible = oar.visible = on; if (!on) return; W.POSE.row(c, k); const e = oar.position.x > 0 ? 1 : -1, yaw = k * .42; oar.rotation.set(0, e > 0 ? yaw : PI - yaw, 0); oar.rotateZ(-.36 + (lift > 0 ? .17 * lift : .04 * lift)); if (lift < -.96 && g.speed > 6 && rnd() < dt * 9) W.puff('spray', g.x + e * 3.9, .2, z + s[2], e * rnd(1, 2), rnd(1, 3), -g.speed * .4, { life: .5, s: .2, g: 10, a: .5, c: [.5, .6, .6] }); });
    g.toss += dt * 3.4; W.POSE.helm(boat.helm, t, clamp(g.vx / 14, -1, 1)); if (g.toss < 1) W.POSE.toss(boat.helm, smooth(.1, .7, g.toss)); boat.helm.o.visible = true;
    /* lanterns are the boat's lives */
    const flick = .93 + .07 * sin(t * 11) * sin(t * 7.3); boat.lamps.forEach((q, i) => { q.l.visible = i < g.maxLamps; q.f.visible = q.h.visible = i < g.lamps; q.h.scale.setScalar(3.1 * flick); }); if (g.safe > 0) g.safe -= dt; W.light(g.x, o.position.y + 4.3, z + 1.4, (.32 + .68 * g.lamps / g.maxLamps) * flick * (1 - sinkK)); W.U.uBoat.value.set(g.x, z, -g.yaw, 1 - sinkK);
    /* foam behind and beside the hull */
    g.wake -= dt * g.speed; if (g.wake < 0 && g.speed > 3) { g.wake = 1.5; W.addFoam(g.x + rnd(-.3, .3), z + 6.2, .9, { grow: 1.05, life: 1.9, a: .85 }); for (const e of [-1, 1]) W.addFoam(g.x + e * 1.35, z - 3.4, .45, { grow: 1.5, life: 1.0, a: .55 }); } if (g.speed > 6 && rnd() < dt * 34) { const e = rnd() < .5 ? -1 : 1; W.puff('spray', g.x + e * .5 + sin(g.yaw) * -6, o.position.y + .5, z - 6.0, e * rnd(1.6, 3.8), rnd(1.6, 3.8), -g.speed * .75, { life: .62, s: rnd(.12, .32), g: 10, a: .5, c: [.55, .66, .66] }); }
  }
  function stepCam(dt) {
    const tall = innerWidth < innerHeight, f = g.phase === 'boss' && g.boss && !g.boss.down ? smooth(0, 1.6, g.boss.t) : 0; let to;
    if (state === 'menu' || state === 'load') { const a = -.62 + .16 * sin(t * .13); to = { x: g.x + sin(a) * (tall ? 16 : 13), y: tall ? 4.6 : 4.2, z: -g.d + cos(a) * (tall ? 16 : 13), lx: g.x + (tall ? 1.3 : 0), ly: tall ? 1.6 : 2.6, lz: -g.d - 1.5 }; }
    else if (state === 'over') { to = tall ? { x: 0, y: 6.6, z: -g.d - 8.5 + .4 * sin(t * .4), lx: 0, ly: 2.6, lz: -g.d - 30 } : { x: 3, y: 6.4, z: -g.d - 9, lx: 6.5, ly: 6, lz: -g.d - 30 }; }
    else if (state === 'dying') { const k = smooth(.2, 2.2, g.phaseT); to = { x: g.x, y: lerp(11, 1.0, k), z: -g.d + lerp(16.5, 11, k), lx: g.x, ly: lerp(1, 1.4, k), lz: -g.d - lerp(12, 2, k) }; }
    else { const k = tall ? 1 : .86; to = { x: g.x * .74, y: (12.6 - f * 2.4) * k, z: -g.d + (19 + f * .8) * k, lx: g.x * .80, ly: .4 + f * 4.4, lz: -g.d - 15 - f * 6 }; }
    const s = view.snap ? 1 : 1 - exp(-dt * (state === 'play' ? 9 : 4)); view.snap = false; view.oz = (view.oz ?? g.d); const move = g.d - view.oz; view.oz = g.d; view.z -= move; view.lz -= move; for (const k in to) view[k] = lerp(view[k], to[k], s);
    shake = max(0, shake - dt * 1.9); const q = shake * shake * .9; cam.position.set(view.x + sin(t * 61) * q, max(.6, view.y + sin(t * 53 + 1) * q), view.z); cam.up.set(sin(t * 47) * q * .05 - g.vx * .0016, 1, 0); cam.lookAt(view.lx, view.ly, view.lz);
  }

  /* ---------- one moment ---------- */
  function step(dt) {
    t += dt; if (sayT > 0 && (sayT -= dt) <= 0) $('say').classList.remove('on');
    if (state === 'play') {
      if (g.hold > 0) g.hold -= dt; else { g.speed = lerp(g.speed, g.phase === 'boss' ? min(20, rowSpeed()) : rowSpeed(), 1 - exp(-dt * 1.5)); g.d += g.speed * dt; g.score += g.speed * dt * .5; if (g.comboT > 0) { g.comboT -= dt / 5.5; if (g.comboT <= 0) g.combo = 0; }
        if (g.phase === 'row') { lay(); if (g.d > g.start + length()) startBoss(); } else if (g.phase === 'boss') stepBoss(dt); else { g.phaseT += dt; if (g.phaseT > 5.2 && !g.fading) { g.fading = 1; $('black').style.transition = 'opacity .5s'; $('black').style.opacity = 1; } if (g.phaseT > 5.8) { g.fading = 0; nextNight(); } }
        if (g.phase !== 'dawn' && nightMood(g.night).storm) { g.flash -= dt; if (g.flash < 0) { g.flash = rnd(4, 9); g.bolt = 1; } } }
      stepThings(dt); stepPearls(dt); stepShot(dt); g.score = max(0, g.score);
    } else if (state === 'menu' || state === 'load') { g.speed = lerp(g.speed, 3, dt); g.d += g.speed * dt; W.drawPearls([]); }
    else if (state === 'dying') { g.phaseT += dt; g.speed *= exp(-dt * 2.2); g.d += g.speed * dt; stepPearls(dt); const k = g.phaseT; g.grab.forEach(({ h, s }) => { const u = smooth(0, .8, k), c = smooth(.7, 1.2, k); h.o.position.set(g.x + s * lerp(6.4, 5.0, c), -12 + u * 11.5 - smooth(1.3, 2.6, k) * 7, -g.d + s * 1.2); h.o.rotation.set(0, 0, 0); h.o.rotation.y = -s * PI / 2; h.o.rotation.x = c * .95; W.curl(h, .2 + c * .5, 1); }); if (k > .15 && rnd() < dt * 9) W.splash(g.x + rnd(-6, 6), -g.d + rnd(-5, 5), 1.1); $('black').style.transition = 'none'; $('black').style.opacity = smooth(1.7, 2.6, k); if (k > 2.75) { finish(); view.snap = true; } }
    else if (state === 'over') { const o = boss.o; o.position.y = 3.2 + .3 * sin(t * .9); boss.B[1].rotation.set(.10, .10 * sin(t * .5), .05 * sin(t * .37)); boss.B[2].rotation.x = .10 + .10 * max(0, sin(t * .8)); boss.eyes.forEach((e, i) => { if (i % 2) e.scale.setScalar(.62 * (1 + .1 * sin(t * 3))); }); W.light(0, 8.5, -g.d - 13, 1.0); W.U.uBoat.value.w = 0; W.drawPearls([]); }
    if (state === 'over') W.faceLight(-7, 9, -g.d - 19, 34); else if (g.phase === 'boss' && boss.o.visible) W.faceLight(boss.o.position.x - 6, 9, boss.o.position.z + 13, 42 * smooth(.3, 2, g.boss.t)); else W.faceLight(0, 0, 0, 0); g.bolt = (g.bolt || 0) * exp(-dt * 5); W.U.uFlash.value = g.bolt > .02 ? g.bolt * (.6 + .4 * sin(t * 70)) : 0;
    if (state !== 'over') stepBoat(dt); stepCam(dt); W.step(dt, t); W.render(view.lx, -g.d); Sound.speed(clamp(g.speed / 26, 0, 1)); Sound.mood(state === 'play' ? g.phase === 'boss' || g.phase === 'dawn' ? g.phase : 'play' : MOODS[state] || 'menu'); tick();
  }
  const MOODS = { dying: 'dying', over: 'over' };
  let shown = {}; const put1 = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } };
  function tick() { if (state !== 'play') return; put1('hScore', floor(g.score).toLocaleString('en')); put1('hPearls', g.pearls); const m = mult(), e = $('multi'); e.classList.toggle('on', m > 1); if (m > 1) { if (shown.m !== m) e.firstChild.textContent = '×' + m; e.lastChild.style.transform = `scaleX(${clamp(g.comboT, 0, 1)})`; } shown.m = m; $('road').firstChild.style.transform = `scaleX(${g.phase === 'boss' ? g.boss.hp / g.boss.max : g.phase === 'dawn' ? 1 : clamp((g.d - g.start) / length(), 0, 1)})`; const q = g.fire > 0 && !!target(); if (shown.aim !== q) { shown.aim = q; $('throw').classList.toggle('aim', q); } if (floor(g.score) && g.lamps !== shown.lamps) hud(); }
  function hud() { $('hMen').textContent = g.men; $('hOf').textContent = `of 12 men · night ${g.night}`; shown.lamps = g.lamps; $('hLamps').innerHTML = Array.from({ length: g.maxLamps }, (_, i) => `<i class="${i < g.lamps ? '' : 'off'}"></i>`).join(''); $('hLamps').setAttribute('aria-label', `${g.lamps} lanterns lit`); $('throw').firstChild.textContent = g.fire; $('throw').classList.toggle('on', state === 'play' && g.fire > 0); }

  /* ---------- screens and controls ---------- */
  function show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); $('hud').classList.toggle('on', state === 'play' && !id); if (state !== 'play') { $('throw').classList.remove('on'); $('multi').classList.remove('on'); $('say').classList.remove('on'); } document.querySelectorAll('[data-go=sound]').forEach(b => b.textContent = save.sound ? 'Sound: on' : 'Sound: off'); }
  function menu() { clear(); g = fresh(); g.crew = [0, 0, 0, 0, 0, 0]; state = 'menu'; view.snap = true; W.setMood(W.NIGHTS[0], true); $('black').style.opacity = 0; $('mTitle').textContent = save.runs ? `${TITLES.findLast(q => save.saved >= q[0])[1]} · ${save.saved} men saved · best ${save.best.toLocaleString('en')}` : ''; show('menu'); }
  function play() { Sound.start(); if (g && g.grab && state === 'dying') g.grab.forEach(q => give('hand', q.h)); clear(); g = fresh(); state = 'play'; g.speed = 9; shown = {}; view.snap = true; view.oz = 0; $('road').classList.remove('boss'); newPlan(); $('black').style.transition = 'none'; $('black').style.opacity = 0; W.setMood(W.NIGHTS[0], true); show(null); hud(); if (save.seen.drag >= 2) say('Night 1', 1.4); else teach('drag', matchMedia('(pointer:coarse)').matches ? 'Slide your finger to steer' : 'Drag, or use the arrow keys, to steer', 3); }
  function shop() { state = state === 'over' || state === 'menu' ? 'menu' : state; if (boss.o.visible) menu(); $('sPurse').textContent = save.pearls.toLocaleString('en'); const ul = $('shop'); ul.innerHTML = ''; for (const k in UP) { const [n, d, p] = UP[k], lv = save.up[k], li = document.createElement('li'); li.innerHTML = `<div><b>${n}</b><small>${d}</small><em>${p.map((_, i) => `<i class="${i < lv ? 'got' : ''}"></i>`).join('')}</em></div>`; const b = document.createElement('button'); if (lv >= p.length) { b.textContent = 'Full'; b.disabled = true; } else { b.innerHTML = '<i class="pearl"></i>'; b.append(p[lv]); b.disabled = save.pearls < p[lv]; b.setAttribute('aria-label', `Buy ${n} for ${p[lv]} pearls`); b.onclick = () => { save.pearls -= p[lv]; save.up[k]++; store(); Sound.start(); Sound.play('pearl', .8, 1.5); shop(); }; } li.append(b); ul.append(li); } show('boat'); }
  const pause = () => { if (state !== 'play') return; state = 'pause'; show('pause'); Sound.mood('pause'); }, resume = () => { state = 'play'; drag.on = false; keys.l = keys.r = false; g.want = g.x; show(null); hud(); };
  const GO = { play, menu, boat: shop, resume, sound: () => { Sound.start(); Sound.on(!save.sound); show(document.querySelector('.screen.on').id); } };
  document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) GO[b.dataset.go](); }); $('pauseBtn').onclick = pause; $('throw').addEventListener('pointerdown', e => { e.preventDefault(); toss(); });
  el.addEventListener('pointerdown', e => { if (state !== 'play' || drag.on) return; drag.on = true; drag.id = e.pointerId; drag.x = e.clientX; drag.from = g.x; try { el.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ } });
  el.addEventListener('pointermove', e => { if (!drag.on || e.pointerId !== drag.id || state !== 'play') return; const k = 27 / min(innerWidth, 560); let w = drag.from + (e.clientX - drag.x) * k; if (abs(w) > EDGE) { drag.from += (w > 0 ? EDGE : -EDGE) - w; w = clamp(w, -EDGE, EDGE); } g.want = w; });
  const up = e => { if (e.pointerId === drag.id) drag.on = false; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  addEventListener('keydown', e => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.l = true; else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.r = true; else if (e.code === 'Space' && state === 'play') { e.preventDefault(); if (!e.repeat) toss(); } else if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) state === 'pause' ? resume() : pause(); else if (e.code === 'Enter' && state === 'over' && document.activeElement === document.body) play(); });
  addEventListener('keyup', e => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.l = false; if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.r = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); Sound.pause(document.hidden); });
  /* phones allow sound only after a touch: the first one anywhere wakes it */
  for (const e of ['pointerup', 'keydown']) addEventListener(e, () => Sound.start()); document.addEventListener('contextmenu', e => e.preventDefault());

  /* ---------- running it: the picture gets a little softer on slow phones instead of slower ---------- */
  let dpr = min(2, devicePixelRatio || 1), last = 0, slow = 0, frames = 0; const fit = () => W.size(innerWidth, innerHeight, dpr); addEventListener('resize', fit); fit();
  function loop(now) { requestAnimationFrame(loop); const ms = now - last; last = now; if (api.manual || state === 'pause') return; step(min(.05, max(.001, ms / 1000))); if (ms < 250) { slow += ms; if (++frames === 50) { const a = slow / 50; if (a > 24 && dpr > .8) { dpr = max(.8, dpr * .82); fit(); } slow = frames = 0; } } }
  const api = window.BlackWater = { manual: false, step, toss, get g() { return g; }, get state() { return state; }, get things() { return things; }, get pearls() { return pearls; }, wayAt: d => g.plan ? wayAt(d) : 0, save, startBoss, play, menu, music: Sound.music, get sound() { return Sound.now; } };
  /* draw one of everything once, so the first hand does not make the game stutter */
  g = fresh(); const warm = ['rock', 'man', 'fake', 'hand', 'hand', 'jar', 'wreck', 'lamp'].map(k => { const b = take(k); b.o.position.set(0, 0, -20); return [k, b]; }); boss.o.visible = true; boss.o.position.set(0, 2, -30); missile.o.visible = true; W.addFoam(0, -10, 1, { life: .1 }); menu.call(null); boss.o.visible = true; step(.016); warm.forEach(([k, b]) => give(k, b)); boss.o.visible = missile.o.visible = false; step(.016); $('load').classList.add('off'); requestAnimationFrame(n => { last = n; loop(n); });
})();
