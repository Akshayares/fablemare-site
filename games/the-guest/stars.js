/* The stars on the result page, drawn on a canvas: molten gold is poured into each star, it hardens into cut metal, and three full stars fuse into one. */
window.Stars = (() => {
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k, part = (t, a, b) => clamp((t - a) / (b - a), 0, 1), rnd = (a, b) => a + Math.random() * (b - a);
  const inOut = k => k * k * (3 - 2 * k), out3 = k => 1 - (1 - k) ** 3;
  const FIRST = .4, EACH = .8, FALL = .16, FILL = .52, GATHER = 2.95, HIT = 3.85, HOME = 5, SHOWN = 5.25;
  const RIM = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .47 : 1; return [Math.cos(a) * r, Math.sin(a) * r, 0]; });
  /* metal colours from shade to highlight */
  const GOLD = [[34, 17, 6], [104, 58, 16], [176, 113, 34], [226, 166, 70], [255, 220, 138], [255, 249, 226]];
  const gold = (v, heat) => { v = clamp(v, 0, 1) * (GOLD.length - 1); const i = Math.min(GOLD.length - 2, v | 0), k = v - i; return `rgb(${GOLD[i].map((c, n) => Math.round(lerp(lerp(c, GOLD[i + 1][n], k), [255, 236, 186][n], heat))).join()})`; };
  let canvas, ctx, glowMap, S = null;

  function glow(x, y, r, a) { if (a > .004 && r > 1) { ctx.globalAlpha = Math.min(1, a); ctx.drawImage(glowMap, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; } }
  function outline(x, y, r) { ctx.beginPath(); RIM.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](x + p[0] * r, y + p[1] * r)); ctx.closePath(); }

  /* a cut gold star turned in space; every facet is lit by its own angle to the light */
  function metal(x, y, r, turn, tilt, light, heat, alpha = 1) {
    const cy = Math.cos(turn), sy = Math.sin(turn), cx = Math.cos(tilt), sx = Math.sin(tilt), rot = ([a, b, c]) => { const X = a * cy + c * sy, Z = c * cy - a * sy; return [X, b * cx - Z * sx, b * sx + Z * cx]; };
    const rim = RIM.map(rot), lx = Math.cos(light) * .62, ly = -.5, lz = .72, ln = Math.hypot(lx, ly, lz), faces = [];
    for (const side of [1, -1]) {
      const top = rot([0, 0, .36 * side]);
      for (let i = 0; i < 10; i++) {
        const p = rim[i], q = rim[(i + 1) % 10], u = [p[0] - top[0], p[1] - top[1], p[2] - top[2]], v = [q[0] - top[0], q[1] - top[1], q[2] - top[2]];
        let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]].map(c => c * side); const len = Math.hypot(...n); n = n.map(c => c / len); if (n[2] <= .01) continue;
        const d = Math.max(0, (n[0] * lx + n[1] * ly + n[2] * lz) / ln), h = Math.max(0, (n[0] * lx + n[1] * ly + n[2] * (lz + ln)) / Math.hypot(lx, ly, lz + ln));
        faces.push({ p, q, top, z: p[2] + q[2] + top[2], v: .17 + d * .52 + h ** 22 * .5 });
      }
    }
    faces.sort((a, b) => a.z - b.z); ctx.globalAlpha = alpha; ctx.lineJoin = 'round';
    for (const f of faces) {
      const X = p => x + p[0] * r, Y = p => y + p[1] * r, mx = (X(f.p) + X(f.q)) / 2, my = (Y(f.p) + Y(f.q)) / 2, g = ctx.createLinearGradient(X(f.top), Y(f.top), mx, my);
      g.addColorStop(0, gold(f.v + .1, heat)); g.addColorStop(.55, gold(f.v, heat)); g.addColorStop(1, gold(f.v - .12, heat));
      ctx.beginPath(); ctx.moveTo(X(f.top), Y(f.top)); ctx.lineTo(X(f.p), Y(f.p)); ctx.lineTo(X(f.q), Y(f.q)); ctx.closePath(); ctx.fillStyle = ctx.strokeStyle = g; ctx.lineWidth = .7; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(f.p), Y(f.p)); ctx.lineTo(X(f.q), Y(f.q)); ctx.strokeStyle = gold(f.v + .24, heat); ctx.lineWidth = Math.max(.8, r * .016); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* the empty mould, the falling gold, and the gold rising inside it */
  function mould(x, y, r, k, stream, t, high) {
    outline(x, y, r); ctx.fillStyle = 'rgba(8,7,7,.86)'; ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.4, r * .045); ctx.strokeStyle = '#6d5128'; ctx.stroke();
    if (stream > 0) {
      const top = y - r * high, from = lerp(top, y - r * .2, part(k, .86, 1)), to = lerp(top, y - r * .2, stream), w = r * .055, g = ctx.createLinearGradient(0, top, 0, y);
      if (k < 1) { g.addColorStop(0, 'rgba(255,170,60,0)'); g.addColorStop(.5, 'rgba(255,190,86,.9)'); g.addColorStop(1, '#fff0bd'); ctx.fillStyle = g; ctx.fillRect(x - w / 2, from, w, Math.max(0, to - from)); ctx.globalCompositeOperation = 'lighter'; glow(x, to, r * .55, .7); ctx.globalCompositeOperation = 'source-over'; }
    }
    if (k > 0) {
      ctx.save(); outline(x, y, r); ctx.clip(); const y0 = y + r * .84, y1 = y - r * 1.05, level = lerp(y0, y1, k), amp = r * .05 * (1 - k * .6), g = ctx.createLinearGradient(0, level, 0, y0);
      g.addColorStop(0, '#fff3c4'); g.addColorStop(.12, '#ffcf6b'); g.addColorStop(.55, '#f09a2c'); g.addColorStop(1, '#a94f10'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - r, y0 + 2);
      for (let i = 0; i <= 16; i++) ctx.lineTo(x - r + r * i / 8, level + Math.sin(i * .9 + t * 13) * amp + Math.sin(i * 1.7 - t * 9) * amp * .5); ctx.lineTo(x + r, y0 + 2); ctx.closePath(); ctx.fill(); ctx.restore();
      outline(x, y, r); ctx.strokeStyle = `rgba(255,196,96,${.35 + k * .5})`; ctx.stroke(); ctx.globalCompositeOperation = 'lighter'; glow(x, lerp(y + r * .4, y, k), r * (1.2 + k * .8), k * .4); ctx.globalCompositeOperation = 'source-over';
    }
  }

  /* hot metal thrown off by the blow: it slows in the air, falls and cools */
  function spray(x, y, n, speed, size) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = speed * (.16 + Math.random() ** 1.7); S.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * .1, t: 0, life: rnd(.5, 1.7), w: size * rnd(.45, 1.1) }); } }
  function sparks(dt) {
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    S.sparks = S.sparks.filter(p => { p.t += dt; const k = p.t / p.life; if (k >= 1) return false; const drag = Math.exp(-dt * 2.3); p.vx *= drag; p.vy = p.vy * drag + 620 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.strokeStyle = k < .18 ? '#fff4d2' : k < .5 ? '#ffc561' : k < .78 ? '#ee8527' : '#a03f10'; ctx.globalAlpha = (1 - k) ** .7; ctx.lineWidth = p.w * (1 - k * .5); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * .026, p.y - p.vy * .026); ctx.stroke(); return true; });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  function draw(dt) {
    const s = S, t0 = s.t, t = s.t += dt, W = innerWidth, H = innerHeight, hit = at => t0 < at && t >= at, box = s.slot.getBoundingClientRect(), bx = box.left + box.width / 2, by = box.top + box.height / 2;
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const all = s.n === 3, R = all ? Math.min(W * .115, H * .125, 62) : Math.min(33, box.height * .44), gap = R * 2.5, cx = all ? W / 2 : bx, cy = all ? H * .44 : by;
    for (let i = 0; i < s.n; i++) {
      const at = FIRST + i * EACH; if (hit(at)) s.play('pour', .5, 1.5); if (hit(at + FALL + FILL)) { s.play('bell', .8, [.84, 1, 1.26][i]); spray(cx + (i - 1) * gap, cy, 26, R * 9, R * .045); }
    }
    if (!all || t < HIT) {
      const lift = inOut(part(t, GATHER, GATHER + .34)), pull = part(t, GATHER + .22, HIT) ** 2.4, spot = (i, q) => { const a = -Math.PI / 2 + (i - 1) * TAU / 3 + q * TAU * 1.35, d = R * 1.75 * (1 - q); return [lerp(cx + (i - 1) * gap, cx + Math.cos(a) * d, lift), lerp(cy, cy + Math.sin(a) * d, lift)]; };
      if (all && t > GATHER) { ctx.globalCompositeOperation = 'lighter'; glow(cx, cy, R * (1 + pull * 4), pull * .9); ctx.globalCompositeOperation = 'source-over'; }
      for (let i = 0; i < 3; i++) {
        const at = FIRST + i * EACH, k = i < s.n ? part(t, at + FALL, at + FALL + FILL) : 0, cool = t - at - FALL - FILL, [x, y] = all ? spot(i, pull) : [cx + (i - 1) * gap, cy];
        if (k < 1) { mould(x, y, R, k, i < s.n ? part(t, at, at + FALL) : 0, t, all ? 5.5 : 1.7); continue; }
        if (pull > .01) { ctx.globalCompositeOperation = 'lighter'; for (let n = 16; n; n--) { const [tx, ty] = spot(i, Math.max(0, pull - n * .014 * (.3 + pull))); glow(tx, ty, R * (1.15 - n * .05), .3 * (1 - n / 17)); } ctx.globalCompositeOperation = 'source-over'; }
        const heat = Math.max(Math.exp(-cool * 3.2), pull * .8), pop = 1 + .16 * Math.exp(-cool * 7) * Math.cos(cool * 16);
        ctx.globalCompositeOperation = 'lighter'; glow(x, y, R * 2.1, .2 + heat * .5); ctx.globalCompositeOperation = 'source-over'; metal(x, y, R * pop * (1 - pull * .25), Math.sin(t * 1.3 + i) * .28 + pull * 5, .06, t * 1.1 + i * .7, heat);
        if (cool < .5) { ctx.globalCompositeOperation = 'lighter'; const f = (1 - cool / .5) ** 2; glow(x, y, R * (2 + cool * 5), f); ctx.globalAlpha = f; ctx.drawImage(glowMap, x - R * 3.4, y - R * .07, R * 6.8, R * .14); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
      }
      if (pull > .3) { ctx.globalCompositeOperation = 'lighter'; glow(cx, cy, R * (1.5 + pull * 2.5), (pull - .3) * 1.4); ctx.globalCompositeOperation = 'source-over'; }
      if (hit(GATHER + .1) && all) s.play('puff', .9, .8);
    } else {
      if (t0 < HIT) { s.play('boom', 1); s.play('bell', 1, .63); s.play('clang', .5, .8); spray(cx, cy, 190, Math.min(W, H) * 2.6, Math.max(2.2, R * .06)); }
      const q = t - HIT, home = inOut(part(t, HOME - .35, HOME + .35)), x = lerp(cx, bx, home), y = lerp(cy, by, home), big = lerp(R * 1.95, box.height * .46, home), heat = Math.exp(-q * 1.9), grow = 1 - Math.exp(-q * 9) * Math.cos(q * 13);
      ctx.globalCompositeOperation = 'lighter';
      glow(x, y, big * 2.5, .34 + heat * .6 + Math.sin(t * 1.4) * .03); glow(cx, cy, Math.max(W, H) * (.5 + q), Math.exp(-q * 3.4));
      { const w = big * (3.2 + heat * 7), h = big * (.05 + heat * .12); ctx.globalAlpha = clamp(.16 + heat, 0, 1); ctx.drawImage(glowMap, x - w, y - h, w * 2, h * 2); ctx.globalAlpha = 1; }
      for (const [late, reach, wide] of [[0, .95, .16], [.13, .6, .07]]) { const k = (q - late) / 1.05; if (k > 0 && k < 1) { const r = out3(k) * Math.max(W, H) * reach, w = R * wide * 8 * (1 - k * .5), g = ctx.createRadialGradient(cx, cy, Math.max(0, r - w), cx, cy, r + 1); g.addColorStop(0, 'rgba(255,150,50,0)'); g.addColorStop(.82, `rgba(255,190,96,${.34 * (1 - k) ** 1.6})`); g.addColorStop(.96, `rgba(255,240,205,${.85 * (1 - k) ** 1.6})`); g.addColorStop(1, 'rgba(255,220,150,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r + 1, 0, TAU); ctx.fill(); } }
      ctx.globalCompositeOperation = 'source-over'; metal(x, y, big * Math.max(.05, grow), Math.sin(t * .8) * .34 + (1 - out3(part(q, 0, 1.9))) * TAU * 2, .08, t * .9, heat * .92);
      if (heat > .03) { ctx.globalCompositeOperation = 'lighter'; glow(x, y, big * 1.7, heat * .9); ctx.globalCompositeOperation = 'source-over'; }
      /* fine gold dust that keeps hanging around the finished star */
      ctx.globalCompositeOperation = 'lighter'; for (const d of s.dust) { const a = d.a + t * d.s, r = big * d.r * (1 + .05 * Math.sin(t + d.a * 3)); ctx.globalAlpha = part(q, .5, 1.6) * (.25 + .5 * Math.max(0, Math.sin(t * d.f + d.a * 9))); ctx.fillStyle = '#ffd487'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * .62, d.w, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    sparks(dt);
    if (!s.shown && t >= (all ? SHOWN : FIRST)) { s.shown = true; s.reveal(); }
  }

  function light() {
    if (glowMap) return; glowMap = document.createElement('canvas'); glowMap.width = glowMap.height = 256; const g = glowMap.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [k, c] of [[0, '255,238,200,.95'], [.12, '255,206,120,.62'], [.32, '244,150,52,.26'], [.62, '190,92,22,.07'], [1, '150,60,10,0']]) r.addColorStop(k, `rgba(${c})`); g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  }
  function start(slot, n, play, reveal) {
    if (!canvas) { canvas = document.getElementById('starCanvas'); ctx = canvas.getContext('2d'); } light();
    const me = S = { t: 0, n, slot, play, reveal, shown: false, sparks: [], dust: Array.from({ length: 34 }, () => ({ a: Math.random() * TAU, r: rnd(1.1, 2.5), s: rnd(.03, .16), f: rnd(.6, 1.7), w: rnd(.5, 1.3) })), dpr: 0 }, page = canvas.parentNode;
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) skip();
    let last = 0; const loop = now => { if (S !== me) return; if (!page.classList.contains('on')) { S = null; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); return; } const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now; if (!window.__hold) step(dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }
  function step(dt) { const d = Math.min(2, devicePixelRatio || 1), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } S.dpr = d; draw(dt); }
  function skip() { if (S && !S.shown) { S.t = S.n === 3 ? 6.2 : 4; S.sparks = []; S.shown = true; S.reveal(); } }
  /* one resting star on another canvas, for the share card */
  function still(target, x, y, r, full, i) {
    const old = ctx; light(); ctx = target;
    if (full) { ctx.globalCompositeOperation = 'lighter'; glow(x, y, r * 2.2, .34); ctx.globalCompositeOperation = 'source-over'; metal(x, y, r, (i - 1) * -.3, .1, 2.4 + i * .35, .06); } else mould(x, y, r, 0, 0, 0, 1);
    ctx = old;
  }
  return { start, still, step, skip, get busy() { return !!S && !S.shown; } };
})();
