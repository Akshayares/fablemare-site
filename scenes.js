/* The Fablemare Atlas: 3D story scenes. Every shape is built here in code (no model files, no libraries).
   globe.js opens a scene when the camera reaches a lantern and closes it on the way out.
   To add one: write a builder like SCENES.bud below, using the story id from stories.js as its name. */
(() => {
  const TAU = Math.PI * 2, { sin, cos, abs, max, min, pow, sqrt, exp, floor, hypot } = Math;
  const clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /* repeatable random numbers, so the scenes look the same on every visit */
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const hash = (x, y) => { const s = sin(x * 127.1 + y * 311.7) * 43758.5453; return s - floor(s); };
  const noise = (x, y) => { const i = floor(x), j = floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };

  /* ---------- 4x4 matrices, column major ---------- */
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const place = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => {
    const a = cos(ry), b = sin(ry), c = cos(rx), d = sin(rx), e = cos(rz), f = sin(rz);
    const R = [a * e + b * d * f, c * f, -b * e + a * d * f, -a * f + b * d * e, c * e, b * f + a * d * e, b * c, -d, a * c];
    return new Float32Array([R[0] * s, R[1] * s, R[2] * s, 0, R[3] * s, R[4] * s, R[5] * s, 0, R[6] * s, R[7] * s, R[8] * s, 0, x, y, z, 1]);
  };
  const look = (eye, at) => { const f = norm(sub(at, eye)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f); return { f, r, u, m: new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1]) }; };

  /* ---------- modelling ---------- */
  const M = { plain: 0, wood: 1, cloth: 2, plaster: 3, sand: 4, paving: 5, metal: 6, glow: 7, dark: 8, wet: 9, leaf: 10 };
  class Model {
    constructor() { this.v = []; this.i = []; }
    /* a sheet of nu x nv points; f(u, v) gives [x, y, z], and aux(u, v) gives [sway, detail] */
    sheet(nu, nv, f, col, mat, aux, wrap) {
      const base = this.v.length / 12, P = [], N = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(f(i / nu, j / nv)); N.push([0, 0, 0]); }
      const w = nu + 1, add = (a, b, c) => { const n = cross(sub(P[b], P[a]), sub(P[c], P[a])); [a, b, c].forEach(k => { N[k][0] += n[0]; N[k][1] += n[1]; N[k][2] += n[2]; }); this.i.push(base + a, base + b, base + c); };
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i; add(a, a + 1, a + w); add(a + 1, a + w + 1, a + w); }
      if (wrap) for (let j = 0; j <= nv; j++) { const a = j * w, b = a + nu, n = [N[a][0] + N[b][0], N[a][1] + N[b][1], N[a][2] + N[b][2]]; N[a] = N[b] = n; }
      P.forEach((p, k) => { const i = k % w / nu, j = floor(k / w) / nv, x = aux ? aux(i, j) : [0, 0], c = typeof col === 'function' ? col(i, j, p) : col; this.v.push(...p, ...norm(N[k]), ...c, mat, ...x); });
      return this;
    }
    tube(pts, r, col, mat, seg = 6, sway) {
      const n = pts.length - 1, R = typeof r === 'function' ? r : () => r;
      return this.sheet(seg, n, (u, v) => {
        const k = Math.round(v * n), a = pts[max(0, k - 1)], b = pts[min(n, k + 1)], d = norm(sub(b, a)), s = norm(cross(d, abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), t = cross(d, s), q = R(v), c = cos(u * TAU) * q, e = sin(u * TAU) * q, p = pts[k];
        return [p[0] + s[0] * c + t[0] * e, p[1] + s[1] * c + t[1] * e, p[2] + s[2] * c + t[2] * e];
      }, col, mat, sway ? (u, v) => [sway(v), 0] : (u, v) => [0, v * n], true);
    }
    box(x, y, z, sx, sy, sz, col, mat, ry = 0) {
      const c = cos(ry), s = sin(ry), q = [x, y, z], h = [sx / 2, sy / 2, sz / 2];
      [[0, 1, 2], [1, 2, 0], [2, 0, 1]].forEach(([a, b, d]) => [-1, 1].forEach(k => {
        const base = this.v.length / 12, n = [0, 0, 0]; n[a] = k;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j]) => { const p = [0, 0, 0]; p[a] = k * h[a]; p[b] = i * h[b]; p[d] = j * h[d]; this.v.push(q[0] + p[0] * c + p[2] * s, q[1] + p[1], q[2] - p[0] * s + p[2] * c, n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c, ...col, mat, 0, p[1] * 4); });
        this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
      })); return this;
    }
    /* rings: [height, width, depth, shift x, shift z], joined smoothly */
    loft(rings, col, mat, { seg = 28, steps = 40, ripple, aux, at = [0, 0, 0] } = {}) {
      const n = rings.length - 1, g = (v, k) => { const t = v * n, i = min(n - 1, floor(t)), f = t - i, a = rings[max(0, i - 1)][k] || 0, b = rings[i][k] || 0, c = rings[i + 1][k] || 0, d = rings[min(n, i + 2)][k] || 0; return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); };
      return this.sheet(seg, steps, (u, v) => { const a = u * TAU, q = ripple ? ripple(a, v) : 1; return [at[0] + sin(a) * g(v, 1) * q + g(v, 3), at[1] + g(v, 0), at[2] + cos(a) * g(v, 2) * q + g(v, 4)]; }, col, mat, aux, true);
    }
    ball(x, y, z, rx, ry, rz, col, mat, seg = 14) { return this.sheet(seg, seg, (u, v) => [x + sin(u * TAU) * sin(v * Math.PI) * rx, y + cos(v * Math.PI) * ry, z + cos(u * TAU) * sin(v * Math.PI) * rz], col, mat, null, true); }
  }
  const curve = (a, b, c, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = 1 - t; return [0, 1, 2].map(k => a[k] * s * s + 2 * b[k] * s * t + c[k] * t * t); });

  /* a date palm: curved trunk, and fronds made of separate leaflets */
  const palm = (m, x, z, h, lean = .5, y0 = 0) => {
    const top = [x + lean, y0 + h, z + lean * .3], trunk = curve([x, y0 - .2, z], [x - lean * .3, y0 + h * .5, z], top, 22);
    m.tube(trunk, v => .20 - v * .07 + (floor(v * 44) % 2) * .018, [.20, .155, .11], M.wood, 9);
    m.ball(top[0], top[1] - .1, top[2], .26, .34, .26, [.17, .13, .08], M.wood, 8);
    for (let k = 0; k < 19; k++) {
      const a = k / 19 * TAU + rnd() * .3, up = .9 - (k % 3) * .55 - rnd() * .25, L = 2.5 + rnd() * .7, d = [cos(a), sin(a)];
      const rib = curve(top, [top[0] + d[0] * L * .55, top[1] + up * 1.35, top[2] + d[1] * L * .55], [top[0] + d[0] * L, top[1] + up - 1.35, top[2] + d[1] * L], 16);
      m.tube(rib, v => .028 * (1 - v * .8), [.15, .15, .09], M.leaf, 4, v => v * .5);
      for (let i = 2; i < 34; i++) for (const s of [-1, 1]) {
        const t = i / 34 * 16, j = min(15, floor(t)), p = mix3(rib[j], rib[j + 1], t - j), f = norm(sub(rib[j + 1], rib[j])), side = norm(cross(f, [0, 1, 0])), l = .62 * sin(min(1, .25 + i / 34) * Math.PI * .93) + .1;
        const q = [p[0] + (side[0] * s * .75 + f[0] * .6) * l, p[1] - l * .42 + f[1] * l * .4, p[2] + (side[2] * s * .75 + f[2] * .6) * l], w = [f[0] * .028, f[1] * .028, f[2] * .028];
        const base = m.v.length / 12, n = norm(cross(sub(q, p), f)), c = [.13 + rnd() * .04, .16 + rnd() * .03, .085], sw = i / 34 * .5;
        [[p[0] - w[0], p[1] - w[1], p[2] - w[2], sw], [p[0] + w[0], p[1] + w[1], p[2] + w[2], sw], [...q, sw + .25]].forEach(e => m.v.push(e[0], e[1], e[2], ...n, ...c, M.leaf, e[3], 0)); m.i.push(base, base + 1, base + 2);
      }
    }
  };
  /* a standing figure in a long hooded cloak; the face is always an empty dark */
  const cloak = (m, { slim = 1, h = 1.85, col = [.032, .030, .031], wide = 1, trim }) => {
    const k = h / 1.85, fit = q => q.map((x, i) => x * k * (i === 1 || i === 2 ? slim : 1)), sway = v => pow(1 - min(1, v * 1.15), 1.4) * .9;
    m.loft([[0, .50 * wide, .47, 0, -.05], [.25, .43 * wide, .39, 0, -.03], [.7, .335 * wide, .27, 0, 0], [1.08, .30 * wide, .215, 0, 0], [1.34, .29, .19, 0, -.005], [1.46, .235, .165, 0, 0], [1.54, .135, .135, 0, .01], [1.6, .12, .13, 0, .015]].map(fit), col, M.cloth, {
      seg: 60, steps: 46, aux: (u, v) => [sway(v), 0], ripple: (a, v) => { const f = pow(1 - v, .7); return 1 + f * (.085 * sin(a * 7 + 1.3 * sin(a * 2 + v * 3)) + .04 * sin(a * 13 + v * 4)) + .01 * sin(a * 19); }
    });
    /* hood: a peaked shell, a dark hollow and a soft lip around it */
    m.loft([[1.44, .20, .165, 0, -.01], [1.53, .165, .165, 0, 0], [1.64, .162, .180, 0, .005], [1.74, .150, .172, 0, -.005], [1.82, .108, .135, 0, -.025], [1.87, .045, .06, 0, -.055], [1.885, .003, .003, 0, -.07]].map(r => r.map(x => x * k)), col, M.cloth, { seg: 26, steps: 26, ripple: (a, v) => 1 + .02 * sin(a * 5 + v * 9) });
    const lip = (a, s) => { const y = cos(a), x = sin(a); return [x * .098 * s * k * (y > 0 ? 1 - y * y * .30 : 1), (1.652 + y * (y > 0 ? .152 : .125) * s) * k, (.168 + (y > 0 ? .012 * y : .03 * y)) * k]; };
    m.sheet(24, 4, (u, v) => { const p = lip(u * TAU, v); p[2] += .004 - (1 - v) * .012; return p; }, [0, 0, 0], M.dark, null, true);
    m.tube(Array.from({ length: 33 }, (_, i) => lip(i / 32 * TAU, 1.10)), .021 * k, col, M.cloth, 7);
    [-1, 1].forEach(s => m.tube(curve([s * .19 * slim * k, 1.36 * k, .02], [s * .335 * slim * k, 1.06 * k, .02], [s * .10 * k, 1.045 * k, .235 * k], 12), v => (.085 + v * .012) * k, col, M.cloth, 10));
    if (trim) {
      /* gold thread: around the hem, down the front and around the hood */
      const R = [[0, .50 * wide, .47, -.05], [.25, .43 * wide, .39, -.03], [.7, .335 * wide, .27, 0], [1.08, .30 * wide, .215, 0], [1.34, .29, .19, 0], [1.46, .235, .165, 0]];
      const on = (a, y) => { const j = max(0, min(4, R.findIndex(q => q[0] > y) - 1)), t = (y - R[j][0]) / (R[j + 1][0] - R[j][0]), v = y / 1.6, f = pow(1 - v, .7), q = 1.015 + f * (.085 * sin(a * 7 + 1.3 * sin(a * 2 + v * 3)) + .04 * sin(a * 13 + v * 4)); return [sin(a) * lerp(R[j][1], R[j + 1][1], t) * slim * q * k, y * k, (cos(a) * lerp(R[j][2], R[j + 1][2], t) * slim * q + lerp(R[j][3], R[j + 1][3], t)) * k]; };
      const hem = y => m.tube(Array.from({ length: 81 }, (_, i) => on(i / 80 * TAU, y)), .0075, trim, M.metal, 5, () => .85); hem(.03); hem(.075);
      [-.16, .16].forEach(a => m.tube(Array.from({ length: 30 }, (_, i) => on(a * (1 + .5 * (1 - i / 29)), .05 + i / 29 * 1.34)), .0060, trim, M.metal, 5, v => pow(1 - v, 1.4) * .85));
      m.tube(Array.from({ length: 33 }, (_, i) => { const q = lip(i / 32 * TAU, 1.10); return [q[0], q[1], q[2] + .021 * k]; }), .0045, trim, M.metal, 5);
    }
  };

  /* ---------- the scenes ---------- */
  const SCENES = {
    /* Bu Darya: a pearling dhow at anchor. Something far larger than the boat comes up beside the bow. */
    bud: {
      cam: { at: [1.2, 4.0, 0], yaw: .42, pitch: .062, dist: 22, span: 15.2, high: 12.4 }, loop: 17,
      sky: { hor: [.050, .062, .060], zen: [.006, .008, .009], moon: norm([-.165, .170, -.97]), light: [.74, .76, .66], fog: .015, mist: .55, amb: .55 }, sea: 0,
      build() {
        const m = new Model(), W = [.155, .098, .058], T = [.21, .145, .088], g = u => .95 + 1.05 * pow(max(u, 0), 2.2) + .85 * pow(max(-u, 0), 2.4);
        const beam = u => 1.6 * (u > 0 ? pow(max(0, 1 - pow(u, 2.5)), .8) : 1 - .45 * pow(-u, 3));
        const hull = (u, v, s, k = 1) => { const y0 = -.85 + .55 * pow(max(u, 0), 4); return [5.4 * u + pow(max(u, 0), 3) * v * 1.9 - pow(max(-u, 0), 3) * v * .8, lerp(y0, g(u), v), s * beam(u) * k * pow(v, .40) * (.86 + .14 * v)]; };
        for (const s of [-1, 1]) {
          m.sheet(56, 14, (u, v) => hull(u * 2 - 1, v, s), (u, v) => v > .86 ? [.24, .17, .10] : W, M.wood, (u, v) => [0, v * 10]);
          m.sheet(56, 5, (u, v) => hull(u * 2 - 1, .55 + v * .45, s, .93), T, M.wood, (u, v) => [0, v * 5]);
          m.tube(Array.from({ length: 41 }, (_, i) => hull(i / 20 - 1, 1, s, .97)), .075, [.26, .18, .105], M.wood, 7);
          m.tube(Array.from({ length: 41 }, (_, i) => hull(i / 20 - 1, .8, s, 1.01)), .045, [.22, .15, .09], M.wood, 6);
        }
        m.sheet(10, 8, (u, v) => { const a = hull(-1, v, -1), b = hull(-1, v, 1); return mix3(a, b, u); }, T, M.wood, (u, v) => [0, v * 7]);
        m.sheet(40, 6, (u, v) => { const x = u * 1.84 - .98; return [5.2 * x, .42 + .42 * pow(abs(x), 3), (v * 2 - 1) * beam(x) * .86]; }, [.20, .14, .085], M.wood, (u, v) => [0, v * 9]);
        m.tube([[4.9, -.7, 0], [5.9, .5, 0], [7.0, 1.75, 0], [7.75, 2.75, 0], [7.95, 3.15, 0]], v => .12 - v * .03, [.24, .165, .10], M.wood, 8);
        m.box(-6.05, .25, 0, .5, 2.2, .09, W, M.wood); m.tube([[-6.2, 1.35, 0], [-4.9, 1.75, 0]], .04, T, M.wood);
        for (const x of [-3.4, -1.2, 3]) m.box(x, .86, 0, .34, .08, 2.7, T, M.wood);
        /* mast, long lateen yard, sail and ropes */
        m.tube(curve([.5, .3, 0], [.8, 3.6, 0], [1.35, 7.1, 0], 12), v => .125 - v * .05, [.25, .175, .105], M.wood, 9);
        const tack = [5.5, 3.0, .22], peak = [-3.3, 10.0, .22], clew = [-4.1, 3.35, 1.1], yard = t => { const p = mix3(tack, peak, t); p[1] += .38 * sin(t * Math.PI); return p; };
        m.tube(Array.from({ length: 25 }, (_, i) => yard(i / 24)), v => .035 + .05 * sin(v * Math.PI), [.25, .175, .105], M.wood, 7);
        m.sheet(34, 26, (a, b) => { const q = mix3(yard(a), mix3(tack, clew, a), b); q[2] += 1.15 * sin(b * Math.PI * .92) * pow(a, .8) * (1 - .3 * a); q[1] -= .25 * sin(a * Math.PI) * b; return q; }, (a, b) => { const p = hash(floor(a * 7), floor(b * 8)); const c = .36 + p * .05; return [c, c * .83, c * .62]; }, M.cloth, (a, b) => [.65 * sin(b * Math.PI) * a, .01 + b * 9]);
        [[[1.3, 6.9, 0], [7.6, 2.8, 0]], [[1.3, 6.8, 0], [-1.8, 1.1, 1.35]], [[1.3, 6.8, 0], [-1.8, 1.1, -1.35]], [[1.25, 6.6, 0], [2.2, 1.2, 1.3]], [clew, [-5.6, 1.9, .6]]].forEach(([a, b]) => m.tube(curve(a, mix3(a, b, .5).map((x, i) => x - (i === 1 ? .16 : 0)), b, 8), .016, [.27, .22, .15], M.plain, 4));
        m.tube(curve([7.1, 1.9, .1], [9.2, .7, .3], [10.4, -.9, .5], 10), .026, [.30, .24, .16], M.plain, 5); /* the anchor rope */
        /* baskets, coiled rope, and the boy on watch */
        m.loft([[0, .30, .30], [.25, .36, .36], [.42, .30, .30], [.44, .05, .05]], [.27, .20, .12], M.wood, { at: [-2.3, .45, -.5], seg: 16, steps: 10 }); m.loft([[0, .26, .26], [.22, .31, .31], [.36, .26, .26], [.38, .04, .04]], [.24, .17, .10], M.wood, { at: [2.1, .45, .45], seg: 16, steps: 10 });
        m.loft([[0, .20, .17], [.5, .19, .15], [.95, .20, .14], [1.22, .21, .13], [1.33, .08, .08], [1.38, .065, .07]], [.20, .175, .14], M.cloth, { at: [-4.05, .62, .42], seg: 18, steps: 20 }); m.ball(-4.05, 2.1, .42, .105, .13, .115, [.19, .125, .085], M.plain, 12); m.loft([[0, .115, .125], [.06, .12, .13], [.12, .08, .09], [.15, .01, .01]], [.04, .032, .028], M.cloth, { at: [-4.05, 2.12, .41], seg: 14, steps: 8 });
        m.tube(curve([-4.0, 1.78, .55], [-4.1, 1.7, .85], [-4.28, 1.92, 1.12], 6), .05, [.20, .175, .14], M.cloth, 7);
        /* his lantern */
        const l = this.lamp = [-4.3, 1.62, 1.16]; m.loft([[-.17, .085, .085], [-.13, .09, .09], [-.12, .05, .05]], [.10, .075, .05], M.metal, { at: l, seg: 12, steps: 5 }); m.loft([[.12, .08, .08], [.17, .07, .07], [.23, .015, .015]], [.10, .075, .05], M.metal, { at: l, seg: 12, steps: 5 }); m.ball(l[0], l[1], l[2], .062, .115, .062, [1, .66, .30], M.glow, 10); m.tube(curve([l[0] - .07, l[1] + .18, l[2]], [l[0], l[1] + .42, l[2]], [l[0] + .07, l[1] + .18, l[2]], 8), .008, [.12, .09, .06], M.metal, 4);

        /* Bu Darya: seaweed hair and beard, pale eyes */
        const b = new Model(), S = [.040, .050, .046], rough = (a, v) => 1 + .05 * sin(a * 3 + v * 17) + .03 * sin(a * 7 - v * 31);
        b.loft([[-4, 2.5, 1.5], [-2.2, 2.75, 1.6], [-.9, 2.75, 1.45], [-.05, 2.35, 1.25], [.42, 1.35, 1.0], [.78, .78, .78, 0, .08], [1.15, .74, .78, 0, .18], [1.6, .86, .92, 0, .26], [2.2, .95, 1.06, 0, .22], [2.8, .90, 1.05, 0, .10], [3.25, .62, .78, 0, 0], [3.45, .02, .02, 0, -.05]], S, M.wet, { seg: 40, steps: 60, ripple: rough });
        b.loft([[1.35, .16, .10], [1.6, .19, .22], [1.95, .11, .14], [2.15, .06, .05]], S, M.wet, { seg: 14, steps: 12, at: [0, 0, 1.10] });
        [-1, 1].forEach(s => { b.ball(s * .36, 1.98, 1.09, .25, .17, .12, [0, 0, 0], M.dark, 10); b.ball(s * .35, 1.95, 1.195, .050, .038, .03, [.42, .52, .45], M.glow, 10); });
        /* matted hair and beard: rippled curtains with ragged ends, parted over the face */
        const H = [.020, .028, .023], rag = a => hash(floor(a * 9), 2) * .7 + hash(floor(a * 23), 5) * .5;
        for (const [k, len, open] of [[0, 3.6, .62], [1, 2.7, .50]]) b.sheet(150, 26, (u, v) => { const a = open + u * (TAU - 2 * open), y = 3.52 - k * .02 - v * (len + rag(a)), q = v < .30 ? sqrt(1 - pow(1 - v / .30, 2)) : 1, w = lerp(1.04, 1.62, smooth(.36, .95, v)) + .07 * sin(a * 21 + v * 5 + k) + .05 * sin(a * 43 - v * 7), z = lerp(.02, .12, v); return [sin(a) * q * w, y, cos(a) * q * w * 1.08 + z]; }, H, M.wet, (u, v) => [v * v * .7, 0]);
        b.sheet(80, 20, (u, v) => { const a = (u - .5) * 2.7, w = lerp(.90, .72, v) + .06 * sin(a * 25 + v * 6) + .04 * sin(a * 47), y = 1.50 - .20 * cos(a) + .25 * abs(a) - v * (1.9 + rag(a + 9) * .9) * (1 - .25 * abs(a)); return [sin(a) * w, y, cos(a) * w + .30 + .16 * sin(v * 3)]; }, H, M.wet, (u, v) => [v * v * .6, 0]);
        for (let i = 0; i < 9; i++) { const x = (i / 8 - .5) * 1.5 + (rnd() - .5) * .12; if (abs(abs(x) - .36) < .2) continue; b.tube(curve([x * .6, 3.3, .75], [x * 1.05, 2.8, 1.35], [x * 1.12, 1.5 - rnd() * .9, 1.18], 10), v => .06 * (1 - v * .7), H, M.wet, 5, v => v * v * .5); }
        return [{ mesh: m, name: 'boat' }, { mesh: b, name: 'giant' }];
      },
      pose(s, t) {
        const up = smooth(5, 8.2, s) * (1 - smooth(12.2, 15, s)), hit = s > 6 ? exp(-(s - 6) * .42) * smooth(6, 6.7, s) : 0;
        const roll = .045 * sin(t * .85) + .018 * sin(t * 1.9 + 1) + hit * .15 * sin((s - 6) * 2.3), pitch = .028 * sin(t * .63 + .8) + hit * .06 * sin((s - 6) * 1.7), y = -.06 + .11 * sin(t * .72) + hit * .22 * sin((s - 6) * 2);
        const boat = place(0, y, 0, .05 * sin(t * .21), roll, pitch), l = this.lamp, f = i => boat[i] * l[0] + boat[4 + i] * l[1] + boat[8 + i] * l[2] + boat[12 + i];
        const flick = (.92 + .08 * sin(t * 9.1) * sin(t * 5.3)) * (1 - .55 * up * (.6 + .4 * sin(t * 23) * sin(t * 13)));
        return {
          boat, giant: place(4.7, -6.4 + up * 7.1 + .12 * sin(t * .8), -12, .30 + .06 * sin(t * .5), .06, .02 * sin(t * .6), 1.75), hide: up < .002 ? ['giant'] : [],
          lamps: [{ at: [f(0), f(1), f(2)], col: [1, .60, .24], k: 4.4 * flick, size: 1.7 }], eyes: smooth(8, 9, s) * (1 - smooth(12.4, 13.2, s)), ring: [4.7, -12, max(up * (1 - up) * 4, hit) * .34 + up * .05]
        };
      }
    },

    /* The Guest: the last farmhouse on a dead caravan road. He casts no shadow and leaves no footprints. */
    guest: {
      cam: { at: [-.2, 1.95, 1], yaw: -.36, pitch: .085, dist: 15, span: 11, high: 7.4 }, loop: 15,
      sky: { hor: [.078, .064, .047], zen: [.008, .008, .009], moon: norm([.222, .118, -.968]), light: [.72, .66, .53], fog: .017, mist: .50, amb: .62 },
      door: { z: 0, a: [-1.35, 0, -.15, 2.15], b: [1.75, 1.05, 2.55, 1.9] },
      build() {
        const m = new Model(), P = [.36, .285, .20], Q = [.31, .24, .165], W = [.17, .115, .07], h = 3.35, wall = (x0, x1, y0, y1, z = -.16) => m.box((x0 + x1) / 2, (y0 + y1) / 2, z, x1 - x0 + .02, y1 - y0 + .02, .34, P, M.plaster);
        wall(-4.4, -1.35, -.3, h); wall(-1.35, -.15, 2.15, h, -.163); wall(-.15, 1.75, -.3, h); wall(1.75, 2.55, -.3, 1.05, -.163); wall(1.75, 2.55, 1.9, h, -.163); wall(2.55, 4.2, -.3, h);
        m.box(-4.24, h / 2 - .15, -3.1, .34, h + .3, 6, P, M.plaster); m.box(4.04, h / 2 - .15, -3.1, .34, h + .3, 6, P, M.plaster); m.box(-.1, h / 2, -6, 8.6, h, .34, P, M.plaster); m.box(-.1, h - .32, -3, 8.4, .16, 6, Q, M.plaster);
        /* inside: a lit back wall, a rug and the coffee pot by the fire */
        m.box(-.1, 1.5, -3.6, 8, 3, .1, [.44, .32, .20], M.plaster); m.box(-.1, .01, -1.9, 8, .06, 3.4, [.30, .19, .12], M.plaster); m.box(-.8, .06, -1.5, 1.5, .03, 2.3, [.105, .036, .022], M.cloth);
        m.loft([[0, .12, .12], [.10, .17, .17], [.24, .09, .09], [.36, .10, .10], [.40, .02, .02], [.50, .015, .015]], [.62, .44, .19], M.metal, { at: [-.98, .1, -1.75], seg: 16, steps: 18 });
        /* parapet with small steps, and palm beams through the wall */
        for (let i = 0; i < 15; i++) { const x = -4.1 + i * .575; m.box(x, h + .13, -.16, .34, .28, .3, P, M.plaster); m.box(x, h + .33, -.16, .17, .16, .26, P, M.plaster); }
        for (let i = 0; i < 9; i++) m.tube([[-3.9 + i * .97, h - .42, -.1], [-3.9 + i * .97, h - .44, .34]], .055, W, M.wood, 8);
        /* wind tower */
        m.box(3.1, 3.9, -3.2, 2, 3.4, 2, P, M.plaster); for (const x of [2.45, 3.1, 3.75]) m.box(x, 4.65, -2.19, .34, 1.35, .05, [.03, .024, .02], M.plain); for (const z of [-3.85, -3.2, -2.55]) m.box(2.09, 4.65, z, .05, 1.35, .34, [.03, .024, .02], M.plain); m.box(3.1, 5.68, -3.2, 2.2, .16, 2.2, Q, M.plaster); for (let i = 0; i < 5; i++) m.box(2.2 + i * .45, 5.85, -2.2, .2, .2, .2, P, M.plaster);
        /* the open door, its frame, a shuttered window */
        m.box(-1.42, 1.1, .05, .12, 2.3, .16, W, M.wood); m.box(-.08, 1.1, .05, .12, 2.3, .16, W, M.wood); m.box(-.75, 2.24, .05, 1.46, .14, .16, W, M.wood); m.box(-1.86, 1.06, .42, 1.12, 2.1, .06, [.20, .13, .075], M.wood, -.92);
        for (let i = 0; i < 4; i++) m.box(1.88 + i * .18, 1.47, .0, .025, .86, .03, W, M.wood); m.box(2.15, 1.0, .06, 1, .09, .14, W, M.wood); m.box(1.5, 1.47, .06, .46, .86, .05, W, M.wood, .18);
        /* a lantern beside the door */
        const l = [-2.62, 2.2, .42]; m.tube([[-2.62, 2.52, 0], [-2.62, 2.55, .42]], .018, [.08, .06, .05], M.metal, 5); m.loft([[-.17, .08, .08], [-.12, .085, .085], [-.11, .05, .05]], [.10, .075, .05], M.metal, { at: l, seg: 12, steps: 5 }); m.loft([[.11, .08, .08], [.16, .07, .07], [.33, .010, .010]], [.10, .075, .05], M.metal, { at: l, seg: 12, steps: 5 }); m.ball(l[0], l[1], l[2], .060, .11, .060, [1, .66, .30], M.glow, 10);
        /* water jars, a palm-frond fence and two palms */
        const jar = (x, z, s) => m.loft([[0, .16, .16], [.2, .30, .30], [.46, .31, .31], [.66, .15, .15], [.74, .18, .18], [.75, .1, .1]].map(r => r.map(v => v * s)), [.33, .21, .13], M.plaster, { at: [x, -.02, z], seg: 20, steps: 24 }); jar(.65, .55, 1); jar(1.12, .42, .75);
        for (let i = 0; i < 46; i++) { const x = 4.4 + i * .105, q = 1.35 + hash(i, 3) * .45; m.tube([[x, -.1, .1 + hash(i, 1) * .06], [x + (hash(i, 7) - .5) * .12, q, .1]], .028, [.22, .165, .10], M.wood, 5); } m.tube([[4.3, .95, .16], [9.2, .9, .16]], .025, W, M.wood, 5); m.tube([[4.3, .4, .16], [9.2, .4, .16]], .025, W, M.wood, 5);
        palm(m, -5.7, -1.4, 5.7, -.6); palm(m, 6.2, -4.2, 6.6, .7); palm(m, -8.4, -6.5, 5.1, -.4);
        const g = new Model(); cloak(g, { h: 2.02, wide: 1.06 });
        g.ball(-.10, 1.10, .345, .042, .05, .055, [.40, .40, .38], M.plain, 10); g.ball(.10, 1.09, .345, .042, .05, .055, [.40, .40, .38], M.plain, 10); g.loft([[0, .022, .022], [.03, .040, .040], [.075, .050, .050], [.078, .044, .044], [.02, .02, .02]], [.80, .74, .62], M.plaster, { at: [0, 1.105, .40], seg: 16, steps: 14 });
        return [{ mesh: m, name: 'farm' }, { mesh: g, name: 'ghost', shadow: false }];
      },
      ground: (x, z) => { const r = hypot(x, z - 1), f = smooth(9, 46, r); return -.02 + (noise(x * .05 + 3, z * .05) * 7 + noise(x * .13, z * .13 + 5) * 1.6 - 1.4) * f + (noise(x * .35, z * .35) - .5) * .16 * smooth(1, 5, z) - .02; },
      pose(s, t) {
        /* the light dips twice; in the dark he is suddenly nearer, then back at the door */
        const dip = a => { const q = s - a; return q < 0 || q > 1.5 ? 0 : q < .5 ? .75 * abs(sin(q * 21)) : q < 1 ? 1 : .6 * abs(sin(q * 17)); }, d = max(dip(5), dip(10.6)), near = s > 5.75 && s < 11.35;
        const k = (.93 + .07 * sin(t * 8.3) * sin(t * 4.7)) * (1 - d), b = .012 * sin(t * .9);
        return {
          farm: place(0, 0, 0), ghost: near ? place(-1.95, 0, 6.2, -.42, .02, b) : place(-1.42, 0, 3.3, -.36 + .06 * sin(t * .3), 0, b), hide: [],
          lamps: [{ at: [-.75, 1.15, -1.75], col: [1, .60, .25], k: 7 * k, size: 1.1, dim: .45 }, { at: [2.15, 1.75, -1.6], col: [1, .60, .25], k: 3.2 * k, size: .1, dim: 0 }, { at: [-2.62, 2.2, .46], col: [1, .60, .25], k: 1.7 * k, size: 1.25, dim: 1.6 }], dust: 1
        };
      }
    },

    /* Umm Al Duwais: the shore road after dark. Never let her see that you are following. */
    umm: {
      cam: { at: [-.55, 1.62, -3], yaw: .30, pitch: .085, dist: 9.6, span: 5.6, high: 5.1 }, loop: 14,
      sky: { hor: [.046, .060, .058], zen: [.006, .008, .009], moon: norm([-.135, .142, -.98]), light: [.62, .65, .57], fog: .020, mist: .55, amb: .28, city: 1 }, sea: -1.7, shore: -3.3,
      build() {
        const m = new Model(), I = [.050, .044, .040], S = [.30, .25, .19];
        m.sheet(2, 60, (u, v) => [-3.4 + u * 16, 0, 12 - v * 130], [.150, .135, .115], M.paving);
        m.box(-3.55, -.9, -52, .5, 1.85, 130, S, M.plaster); m.box(-3.55, .36, -52, .42, .72, 130, S, M.plaster); m.box(-3.55, .76, -52, .56, .10, 130, [.34, .285, .215], M.plaster);
        for (let i = 0; i < 8; i++) m.box(-3.55, .48, 1.5 - i * 6, .66, .98, .66, [.33, .275, .21], M.plaster);
        for (let i = 0; i < 6; i++) {
          const z = -3.6 - i * 11, at = [-2.55, 0, z];
          m.loft([[0, .23, .23], [.10, .23, .23], [.16, .17, .17], [.55, .125, .125], [.68, .15, .15], [.76, .085, .085], [1.6, .060, .060], [2.6, .052, .052], [2.7, .085, .085], [2.78, .05, .05], [3.3, .045, .045], [3.4, .10, .10], [3.44, .12, .12]], I, M.metal, { at, seg: 14, steps: 70 });
          m.loft([[3.45, .10, .10], [3.95, .175, .175]], [1, .62, .27], M.glow, { at, seg: 4, steps: 3 }); m.loft([[3.94, .23, .23], [4.02, .22, .22], [4.2, .10, .10], [4.28, .035, .035], [4.42, .008, .008]], I, M.metal, { at, seg: 4, steps: 12 });
          for (let k = 0; k < 4; k++) { const a = k * TAU / 4; m.tube([[at[0] + sin(a) * .11, 3.44, z + cos(a) * .11], [at[0] + sin(a) * .19, 3.96, z + cos(a) * .19]], .012, I, M.metal, 4); }
        }
        palm(m, 3.6, -7.5, 5.6, .5); palm(m, 4.0, -17, 6.2, -.4); palm(m, 3.7, -28, 5.7, .4); palm(m, 4.1, -41, 6, -.3);
        m.box(5.4, .3, -50, 1.4, .62, 130, [.20, .17, .13], M.plaster);
        const w = new Model(), G = [.86, .60, .24]; cloak(w, { h: 1.78, wide: .90, slim: .84, col: [.024, .022, .024], trim: G });
        for (let i = 0; i < 5; i++) w.tube(Array.from({ length: 13 }, (_, k) => { const a = k / 12 * TAU; return [.145 + i * .016 + cos(a) * .03, 1.035 + i * .024 + sin(a) * .058, .215 - i * .020 + sin(a) * .035]; }), .0065, G, M.metal, 5);
        for (let i = 0; i < 16; i++) { const y = 1.60 - rnd() * .10, e = .16 + rnd() * .30, L = .5 + rnd() * .35, o = rnd() * 6, c = curve([-.075, y, .165], [-.17 - e * .3, y - .10, .24], [-.13 - e, y - L, .12 + rnd() * .12], 18).map((q, k) => [q[0] + .016 * sin(k * .55 + o) * k / 10, q[1] + .010 * cos(k * .6 + o) * k / 10, q[2]]); w.tube(c, v => .012 * (1 - v * .85), [.014, .011, .011], M.cloth, 5, v => v * v * 1.1); }
        /* the little sickle where a hand should be */
        w.sheet(16, 1, (u, v) => { const a = -.5 + u * 3.5, r = lerp(.17, .17 - .05 * sin(u * Math.PI * .9), v); return [-.10 - .13 + cos(a) * r, .90 + sin(a) * r - .02, .33]; }, [.70, .68, .62], M.metal); w.tube([[-.10, 1.02, .30], [-.075, .88, .33]], .017, [.12, .075, .04], M.wood, 6);
        return [{ mesh: m, name: 'road' }, { mesh: w, name: 'her' }];
      },
      pose(s, t) {
        const dip = a => { const q = s - a; return q < 0 || q > 1.6 ? 0 : q < .5 ? .7 * abs(sin(q * 23)) : q < 1.1 ? 1 : .6 * abs(sin(q * 19)); }, d = max(dip(4.8), dip(10.6)), near = s > 5.6 && s < 11.5, k = (.95 + .05 * sin(t * 7.1) * sin(t * 3.9)) * (1 - d), b = .010 * sin(t * .8);
        const x = near ? -.60 : -.55, z = near ? -1.5 : -4.4 - .09 * min(s, 5.4);
        return {
          road: place(0, 0, 0), her: place(x, 0, z, near ? .26 : 2.75 + .05 * sin(t * .4), 0, b), hide: [], caps: [x, z, .27, 1.72],
          lamps: [{ at: [-2.55, 3.7, -3.6], col: [1, .60, .25], k: 8.5 * k, size: 2.0 }, { at: [-2.55, 3.7, -14.6], col: [1, .60, .25], k: 7.5, size: 2.0 }, { at: [-2.55, 3.7, -25.6], col: [1, .60, .25], k: 7.5, size: 2.0 }], dust: .5
        };
      }
    }
  };

  /* ---------- shaders ---------- */
  const COMMON = `precision highp float;precision highp sampler2DShadow;
uniform vec3 uEye,uMoon,uMoonC,uHor,uZen;uniform float uT,uFog,uMist,uSea,uCity,uFade;
uniform vec3 uLp[3];uniform vec4 uLc[3];
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return noise(p)*.5+noise(p*2.03+7.1)*.25+noise(p*4.1+3.3)*.125+noise(p*8.3+1.7)*.0625;}
vec3 haze(vec3 d){float m=max(dot(normalize(vec3(d.x,max(d.y,0.),d.z)),uMoon),0.);return mix(uHor,uZen,1.-exp(-max(d.y,0.)*5.))+uMoonC*(pow(m,10.)*.055+pow(m,60.)*.07);}
vec3 sky(vec3 d){vec3 c=haze(d);float m=max(dot(d,uMoon),0.),h=max(d.y,0.);
 float cl=smoothstep(.42,.70,fbm(vec3(d.xz/(h+.22)*1.5+uT*.008,uT*.01)))*smoothstep(.0,.16,h);
 vec3 ip=floor(d*190.);float s=hash(ip);if(s>.988){vec3 q=ip+.5;c+=vec3(.75,.74,.68)*smoothstep(.42,0.,length(d*190.-q))*(s-.988)*50.*(1.-cl)*smoothstep(.02,.25,h);}
 float disc=smoothstep(.99958,.99966,m);c+=vec3(.80,.72,.54)*disc*(.40+.55*smoothstep(.25,.75,noise(d*75.)*.65+noise(d*190.)*.35));
 c=mix(c,uZen*1.6+uMoonC*(.035+.34*pow(m,18.)),cl*(.72-.35*disc));
 if(uCity>.5&&abs(d.y-.012)<.05&&d.z<.4){float a=atan(d.x,-d.z)*120.,k=floor(a),r=hash(vec3(k,3.,1.)),t=.004+.052*r*r*r*smoothstep(10.,-50.,a);float in1=step(d.y,t)*step(0.,d.y);
  c=mix(c,uHor*.55,in1*.85);vec2 g=vec2(fract(a*4.),fract(d.y*430.));float w=hash(vec3(floor(a*4.),floor(d.y*430.),5.));c+=vec3(1.,.62,.28)*in1*step(.80,w)*smoothstep(.5,.2,abs(g.x-.5))*smoothstep(.5,.2,abs(g.y-.5))*.5;
  c+=vec3(1.,.60,.26)*.05*exp(-abs(d.y-.003)*200.)*smoothstep(12.,-20.,a);}
 return c;}
vec3 fogged(vec3 c,vec3 p){vec3 v=p-uEye;float D=length(v);vec3 d=v/D;float f=1.-exp(-pow(D*uFog,1.6));
 float m=exp(-max(p.y-max(uSea,-.2),0.)*.75)*smoothstep(.25,.75,noise(vec3(p.xz*.17+uT*.07,uT*.05)))*smoothstep(3.,24.,D)*uMist;
 vec3 hz=haze(vec3(d.x,max(d.y,.0),d.z));for(int i=0;i<3;i++){vec3 q=uLp[i]-uEye;float a=max(dot(q,d),0.);hz+=uLc[i].rgb*uLc[i].a*.010*step(a,D+2.)/(.6+dot(q-d*a,q-d*a));}
 return mix(c,hz,clamp(f+m*.6,0.,1.));}
vec4 finish(vec3 c){c=1.-exp(-c*1.55);c=pow(c,vec3(.80));return vec4(c*uFade+(hash(vec3(gl_FragCoord.xy,uT))-.5)/200.,1.);}
`;
  const V_MESH = `#version 300 es
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;layout(location=3) in vec2 aA;
uniform mat4 uVP,uM;uniform float uT,uMirror,uSeaV;out vec3 vP,vN,vO,vC;out vec2 vA;flat out float vMat;
void main(){vec3 p=aP;float s=aA.x;p.x+=s*(sin(uT*1.15+p.y*1.9+p.z*.7)*.075+sin(uT*2.3+p.x*2.1+p.y*3.1)*.028);p.z+=s*sin(uT*.95+p.y*1.5+p.x*1.3)*.06;
 vec4 w=uM*vec4(p,1.);vP=w.xyz;vN=mat3(uM)*aN;vO=aP;vC=aC.rgb;vMat=aC.a;vA=aA;if(uMirror>.5)w.y=2.*uSeaV-w.y;gl_Position=uVP*w;}`;
  const F_MESH = '#version 300 es\n' + COMMON + `in vec3 vP,vN,vO,vC;in vec2 vA;flat in float vMat;out vec4 o;
uniform sampler2DShadow uShadow;uniform mat4 uSM;uniform float uMirror,uAmb,uEyes,uHasDoor;uniform vec4 uCaps,uDa,uDb;uniform float uDz;
vec3 bump(vec3 n,vec3 p,float k){float a=noise(p);vec3 g=vec3(noise(p+vec3(.12,0,0)),noise(p+vec3(0,.12,0)),noise(p+vec3(0,0,.12)))-a;g=g/.12*k;return normalize(n-(g-dot(g,n)*n));}
float rect(vec2 q,vec4 r,float s){vec2 a=smoothstep(r.xy-s,r.xy+s,q)*smoothstep(r.zw+s,r.zw-s,q);return a.x*a.y;}
float shadow(){vec4 q=uSM*vec4(vP+normalize(vN)*.05,1.);vec3 c=q.xyz*.5+.5;if(min(c.x,c.y)<.01||max(c.x,c.y)>.99)return 1.;c.z-=.0022;float s=0.;
 for(int i=0;i<4;i++)s+=texture(uShadow,c+vec3(float(i%2)-.5,float(i/2)-.5,0.)*vec3(1.6/1024.));return s*.25;}
void main(){
 if(uMirror>.5&&vP.y<uSea-.03)discard;
 int m=int(vMat+.5);vec3 V=normalize(uEye-vP),n=normalize(vN),alb=vC;if(dot(n,V)<0.)n=-n;
 if(m==8){o=finish(fogged(vec3(.0012),vP));return;}
 if(m==7){float k=vC.g>vC.r?uEyes*2.8:2.4*clamp(uLc[0].a*.35,0.04,1.);if(uCity>.5&&vP.z<-8.)k=2.4;o=finish(vC*k);return;}
 float sp=0.,sh=24.,rim=0.,wrap=0.;
 float fw=fwidth(vA.y),seam=smoothstep(.5-max(.06,fw*1.3),.5,abs(fract(vA.y)-.5))*(1.-smoothstep(.2,.6,fw));
 if(m==1){alb*=(.72+.5*noise(vO*vec3(2.2,9.,9.)))*mix(1.,.42,seam);n=bump(n,vO*vec3(3.,22.,22.),.16);sp=.22;}
 else if(m==2){alb*=.88+.22*noise(vO*26.);n=bump(n,vO*9.,.10);if(vA.y>.001)alb*=mix(1.,.62,seam);rim=.55;wrap=.35;}
 else if(m==3){float a=fbm(vO*1.6),b=noise(vO*11.);alb*=.76+.34*a+.16*b;n=bump(n,vO*5.,.13);alb*=mix(.62,1.,smoothstep(-.1,.9,vP.y));}
 else if(m==4){vec2 q=vP.xz;float w=noise(vec3(q*.28,1.))*5.,r=cos(dot(q,vec2(6.2,9.4))+w*2.2),f=1./(1.+.004*dot(vP-uEye,vP-uEye));n=normalize(n+vec3(.42,0.,.64)*r*.20*f);alb*=.80+.35*noise(vec3(q*.6,2.))+.10*r*f;}
 else if(m==5){vec2 q=vP.xz*vec2(1.15,1.7);q.x+=.5*mod(floor(q.y),2.);vec2 id=floor(q),g=abs(fract(q)-.5);float r=hash(vec3(id,1.)),ln=smoothstep(.475,.495,max(g.x*1.,g.y));
  alb*=(.62+.55*r)*mix(1.,.35,ln)*(.75+.5*noise(vec3(vP.xz*3.,1.)));n=normalize(n+vec3(r-.5,0.,hash(vec3(id,2.))-.5)*.07);n=bump(n,vP*vec3(7.,1.,7.),.06);sp=1.7*(1.-ln)*smoothstep(.25,.7,noise(vec3(vP.xz*.8,4.))+.12);sh=46.;}
 else if(m==6){sp=1.6;sh=36.;n=bump(n,vO*14.,.05);}
 else if(m==9){n=bump(n,vO*4.5,.20);sp=.55;sh=22.;rim=.40;}
 else if(m==10){rim=.5;wrap=.3;sp=.25;}
 float s=shadow(),md=dot(n,uMoon);
 vec3 lit=(mix(uHor*1.1,uZen*3.+uHor*.8,n.y*.5+.5))*uAmb*2.2+uMoonC*max((md+wrap)/(1.+wrap),0.)*s*.62,spc=uMoonC*pow(max(dot(n,normalize(uMoon+V)),0.),sh)*sp*s*.5;
 if(uCaps.z>0.&&m==5){float q=length(vP.xz-uCaps.xy);lit*=1.-.75*smoothstep(.62,.25,q);}
 float fr=pow(1.-max(dot(n,V),0.),3.);
 vec3 ed=uMoonC*fr*rim*(.05+.40*pow(max(dot(-V,uMoon),0.),2.));if(m==2&&vA.y>.001)lit+=uMoonC*max(-md,0.)*.55;if(m==5)spc*=.10;
 for(int i=0;i<3;i++){float a=uLc[i].a;if(a<.001)continue;vec3 q=uLp[i]-vP;float d2=dot(q,q);vec3 l=q/sqrt(d2);float k=a/(1.+d2*.55);
  if(uHasDoor>.5&&vP.z>uDz){vec3 w=mix(uLp[i],vP,(uDz-uLp[i].z)/(vP.z-uLp[i].z));if(i<2)k*=rect(w.xy,i==0?uDa:uDb,.05)*(1.+.16*d2)*.42;}else if(uHasDoor>.5&&i<2&&vP.y>3.05)k=0.;
  if(uCaps.z>0.&&i==0&&(m==3||m==5)){vec2 e=uLp[i].xz-vP.xz,c=uCaps.xy-vP.xz;float t=clamp(dot(c,e)/max(dot(e,e),1e-4),0.,1.),dd=length(c-e*t),y=mix(vP.y,uLp[i].y,t);k*=1.-.92*smoothstep(uCaps.z*1.35,uCaps.z*.65,dd)*smoothstep(uCaps.w+.12,uCaps.w-.12,y)*step(.004,t);}
  float nd=max((dot(n,l)+wrap)/(1.+wrap),0.);lit+=uLc[i].rgb*k*nd;spc+=uLc[i].rgb*k*pow(max(dot(n,normalize(l+V)),0.),sh)*sp*.9;ed+=uLc[i].rgb*k*fr*rim*(.05+1.3*pow(max(dot(-V,l),0.),1.5));}
 vec3 c=alb*lit+spc*(m==6?alb*2.4:vec3(1.))+ed*.55;
 o=finish(fogged(c,vP));if(uMirror>.5)o.a=1.;
}`;
  const WAVES = `uniform vec3 uRing;
float wave(vec2 p,float t,out vec2 g){float h=0.;g=vec2(0.);vec2 d;float a,k,w,c;
 #define W(DX,DY,A,K,S) d=vec2(DX,DY);a=A;k=K;w=dot(p,d)*k+t*S;h+=a*sin(w);c=a*k*cos(w);g+=d*c;
 W(.86,.51,.130,.42,.82) W(-.35,.94,.085,.71,1.02) W(.98,-.20,.050,1.23,1.45) W(.55,.83,.030,2.1,1.9) W(-.80,.60,.018,3.6,2.6)
 vec2 q=p-uRing.xy;float r=length(q)+.01,e=uRing.z*exp(-r*.13)*smoothstep(.0,2.,r);h+=e*sin(r*1.7-t*3.4);g+=q/r*e*1.7*cos(r*1.7-t*3.4);return h;}
`;
  const V_SEA = `#version 300 es
precision highp float;layout(location=0) in vec3 aP;uniform mat4 uVP;uniform float uT,uSeaV,uShore;uniform vec3 uOrg;${WAVES}
out vec3 vP;out float vF;void main(){vec2 p=aP.xz+uOrg.xz;vec2 g;float r=length(aP.xz);vF=1./(1.+r*r*.0008);float h=wave(p,uT,g)*vF;vP=vec3(p.x,uSeaV+h,p.y);gl_Position=uVP*vec4(vP,1.);}`;
  const F_SEA = '#version 300 es\n' + COMMON + WAVES + `in vec3 vP;in float vF;out vec4 o;uniform sampler2D uRefl;uniform vec2 uPx;uniform float uShore;
void main(){if(vP.x>uShore)discard;vec2 g;wave(vP.xz,uT,g);vec3 v=uEye-vP;float D=length(v);vec3 V=v/D;float near=1./(1.+D*D*.0016);
 vec2 q=vP.xz;float a=noise(vec3(q*2.6+uT*vec2(.5,.35),uT*.6)),b=noise(vec3(q*6.3-uT*vec2(.6,.2),uT*.9));
 vec2 s=vec2(noise(vec3(q*2.6+uT*vec2(.5,.35)+vec2(.15,0.),uT*.6))-a,noise(vec3(q*2.6+uT*vec2(.5,.35)+vec2(0.,.15),uT*.6))-a)*1.25+vec2(noise(vec3(q*6.3-uT*vec2(.6,.2)+vec2(.2,0.),uT*.9))-b,noise(vec3(q*6.3-uT*vec2(.6,.2)+vec2(0.,.2),uT*.9))-b)*.55;
 vec3 n=normalize(vec3(-(g*vF+s*near).x,1.,-(g*vF+s*near).y));float ndv=max(dot(n,V),.02),F=.03+.97*pow(1.-ndv,5.);
 vec3 r=reflect(-V,n);r.y=abs(r.y);vec3 c=haze(r);float mm=max(dot(r,uMoon),0.);c+=uMoonC*(pow(mm,700.)*5.+pow(mm,90.)*.35);
 vec4 m=texture(uRefl,gl_FragCoord.xy*uPx+n.xz*vec2(.055,.09)*near*2.);vec3 rc=mix(c,m.rgb,m.a);
 vec3 deep=vec3(.0035,.0070,.0066),w=deep;
 for(int i=0;i<3;i++){float A=uLc[i].a;if(A<.001)continue;vec3 e=uLp[i]-vP;float d2=dot(e,e);vec3 l=e/sqrt(d2);w+=uLc[i].rgb*vec3(.20,.30,.22)*A*.035/(1.+d2*.35);
  float k=max(dot(r,l),0.);w+=uLc[i].rgb*A*(pow(k,220.)*2.6+pow(k,24.)*.10)/(1.+d2*.05);}
 if(uCity>.5){float A=atan(-V.x,V.z)*48.,h=hash(vec3(floor(A),9.,2.));w+=vec3(1.,.60,.26)*step(.45,h)*h*smoothstep(.5,.1,abs(fract(A+s.x*.5)-.5))*exp(-V.y*17.)*(.10+.5*smoothstep(.45,.75,a))*.34*smoothstep(8.,-8.,A);}
 c=mix(w,rc,clamp(F*1.25+.06,0.,1.))+w*.35;o=finish(fogged(c,vP));}`;
  const V_FULL = '#version 300 es\nlayout(location=0) in vec3 aP;out vec2 v;void main(){v=aP.xy;gl_Position=vec4(aP.xy,.99999,1.);}';
  const F_SKY = '#version 300 es\n' + COMMON + 'in vec2 v;out vec4 o;uniform vec3 uF,uR,uU;uniform vec4 uLens;void main(){vec3 d=normalize(uF+uR*(v.x-uLens.z)*uLens.x+uU*(v.y-uLens.w)*uLens.y);vec3 c=sky(d);if(d.y<0.)c=haze(d)*mix(1.,.6,min(1.,-d.y*8.));o=finish(c);}';
  const V_GLOW = `#version 300 es
layout(location=0) in vec3 aP;uniform mat4 uVP;uniform vec3 uR,uU,uAt;uniform float uSize;out vec2 v;void main(){v=aP.xy;gl_Position=uVP*vec4(uAt+(uR*aP.x+uU*aP.y)*uSize,1.);}`;
  const F_GLOW = '#version 300 es\nprecision highp float;in vec2 v;out vec4 o;uniform vec4 uCol;void main(){float r=length(v);if(r>1.)discard;float a=pow(1.-r,3.2)*.40+exp(-r*r*90.)*.9;o=vec4(uCol.rgb*a*uCol.a,0.);}';
  const V_DUST = `#version 300 es
precision highp float;uniform mat4 uVP;uniform vec3 uAt;uniform float uT,uDpr;out float a;
float h(float n){return fract(sin(n*91.7)*43758.5);}
void main(){float i=float(gl_VertexID);vec3 p=vec3(h(i)*18.,h(i+.3)*3.4,h(i+.7)*16.);p.x=mod(p.x+uT*(.7+h(i+.9)*1.1),18.)-9.;p.y+=sin(uT*.6+i)*.25;p.z-=8.;a=smoothstep(9.,6.,abs(p.x))*(.25+.75*h(i+.5));vec4 q=uVP*vec4(uAt+p,1.);gl_Position=q;gl_PointSize=clamp(uDpr*(14.+20.*h(i+.2))/q.w,1.,7.*uDpr);}`;
  const F_DUST = '#version 300 es\nprecision highp float;in float a;out vec4 o;uniform vec4 uCol;void main(){float r=length(gl_PointCoord-.5)*2.;o=vec4(uCol.rgb*uCol.a*a*max(0.,1.-r),0.);}';
  const F_NONE = '#version 300 es\nprecision highp float;out vec4 o;void main(){o=vec4(1.);}';

  /* ---------- the stage ---------- */
  const create = (canvas, { reduce, onLeave }) => {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' }); if (!gl) return null;
    const program = (vs, fs) => {
      const p = gl.createProgram(); [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.warn('scene', gl.getShaderInfoLog(x)); gl.attachShader(p, x); });
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('scene shader'); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, k); } return { p, u };
    };
    let P; try { P = { mesh: program(V_MESH, F_MESH), depth: program(V_MESH, F_NONE), sea: program(V_SEA, F_SEA), sky: program(V_FULL, F_SKY), glow: program(V_GLOW, F_GLOW), dust: program(V_DUST, F_DUST) }; } catch (e) { return null; }
    const upload = m => {
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.v), gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 2, 40]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 48, o); });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.i), gl.STATIC_DRAW); return { vao, n: m.i.length };
    };
    /* a round sheet that is fine near the middle and reaches the horizon */
    const disc = (f, col, mat) => { const m = new Model(); return m.sheet(150, 84, (u, v) => { const r = .15 + pow(v, 3.2) * 420 + v * 14, a = u * TAU, x = sin(a) * r, z = cos(a) * r; return [x, f ? f(x, z) : 0, z]; }, col, mat, null, true); };
    const quad = new Model(); quad.v = [-1, -1, 0, 3, -1, 0, -1, 3, 0].reduce((a, x, i) => (i % 3 === 2 ? a.concat(x, 0, 0, 0, 0, 0, 0, 0, 0, 0) : a.concat(x)), []); quad.i = [0, 1, 2]; const full = upload(quad);
    let seaMesh = null; const built = {};
    const get = key => { if (!built[key]) { const S = SCENES[key]; seed = 7; const parts = S.build().map(p => ({ ...p, ...upload(p.mesh), mesh: null })); if (S.ground) parts.push({ name: 'ground', ...upload(disc(S.ground, [.40, .31, .205], M.sand)), fixed: true }); if (S.sea !== undefined && !seaMesh) seaMesh = upload(disc(null, [0, 0, 0], 0)); built[key] = parts; } return built[key]; };

    const texture = (w, h, a, b, c, near, cmp) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, a, w, h, 0, b, c, null); [[gl.TEXTURE_MIN_FILTER, near], [gl.TEXTURE_MAG_FILTER, near], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v)); if (cmp) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); return t; };
    const RS = 512, SS = 1024; gl.activeTexture(gl.TEXTURE0); const shTex = texture(SS, SS, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR, true), shF = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    const reTex = texture(RS, RS, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR), reF = gl.createFramebuffer(), rb = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, reF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, reTex, 0); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, RS, RS); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const st = { key: null, t: 30, s: 0, dive: 0, yaw: 0, pitch: 0, zoom: 1, tx: { yaw: 0, pitch: 0, zoom: 1 }, rect: { W: 1, H: 1, x: 0, y: 0, w: 1, h: 1 }, cur: null, raf: 0, last: 0, scale: 1, slow: 0, on: false, idle: 0 };
    const draw = () => {
      const S = SCENES[st.key], parts = get(st.key), C = S.cam, K = S.sky, R = st.rect, V = st.cur || (st.cur = { ...R });
      const e = st.dive, ez = 1 - pow(1 - e, 3), arrive = reduce ? 1 : ez, loop = reduce ? 1.5 : st.s % S.loop, pose = S.pose(loop, st.t);
      const yaw = C.yaw + st.yaw + (1 - arrive) * 1.15 + (reduce ? 0 : .045 * sin(st.t * .16)), pitch = clamp(C.pitch + st.pitch + (1 - arrive) * .95, .03, 1.35), dist = C.dist * st.zoom * (1 + (1 - arrive) * 2.6);
      const eye = [C.at[0] + sin(yaw) * cos(pitch) * dist, C.at[1] + sin(pitch) * dist, C.at[2] + cos(yaw) * cos(pitch) * dist]; if (S.sea !== undefined) eye[1] = max(eye[1], S.sea + .9); if (S.ground) eye[1] = max(eye[1], S.ground(eye[0], eye[2]) + .6);
      const L = look(eye, C.at), f = C.dist * min(V.w / C.span, V.h / C.high), sx = 2 * f / V.W, sy = 2 * f / V.H, ox = (V.x + V.w / 2) / V.W * 2 - 1, oy = 1 - (V.y + V.h / 2) / V.H * 2, zn = .25, zf = 900;
      const proj = new Float32Array([sx, 0, 0, 0, 0, sy, 0, 0, -ox, -oy, -(zf + zn) / (zf - zn), -1, 0, 0, -2 * zf * zn / (zf - zn), 0]), VP = mul(proj, L.m);
      /* moon shadows */
      const mc = [C.at[0], 2, C.at[2]], ml = look([mc[0] + K.moon[0] * 40, mc[1] + K.moon[1] * 40, mc[2] + K.moon[2] * 40], mc), b = 13, SM = mul(new Float32Array([1 / b, 0, 0, 0, 0, 1 / b, 0, 0, 0, 0, -2 / 80, 0, 0, 0, -1, 1]), ml.m);
      gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
      const meshes = (u, skip) => parts.forEach(p => { if (pose.hide.includes(p.name) || (skip && (p.fixed || p.shadow === false))) return; gl.uniformMatrix4fv(u.uM, false, p.fixed ? place(0, 0, 0) : pose[p.name]); gl.bindVertexArray(p.vao); gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_INT, 0); });
      gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, SS, SS); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(P.depth.p); gl.uniformMatrix4fv(P.depth.u.uVP, false, SM); gl.uniform1f(P.depth.u.uT, st.t); gl.uniform1f(P.depth.u.uMirror, 0); meshes(P.depth.u, true);

      const lp = new Float32Array(9), lc = new Float32Array(12); pose.lamps.forEach((l, i) => { lp.set(l.at, i * 3); lc.set([...l.col, l.k], i * 4); });
      const common = (u, up) => {
        gl.uniform3fv(u.uEye, eye); gl.uniform3fv(u.uMoon, K.moon); gl.uniform3fv(u.uMoonC, K.light); gl.uniform3fv(u.uHor, K.hor); gl.uniform3fv(u.uZen, K.zen);
        gl.uniform1f(u.uT, st.t); gl.uniform1f(u.uFog, K.fog * (1 + (1 - arrive) * .4)); gl.uniform1f(u.uMist, K.mist); gl.uniform1f(u.uSea, S.sea === undefined ? 0 : S.sea); gl.uniform1f(u.uCity, K.city || 0); gl.uniform1f(u.uFade, reduce ? 1 : smooth(0, .15, e)); gl.uniform3fv(u.uLp, lp); gl.uniform4fv(u.uLc, lc); if (up) gl.uniformMatrix4fv(u.uVP, false, VP);
      };
      const solid = mirror => {
        const u = P.mesh.u; gl.useProgram(P.mesh.p); common(u, true); gl.uniform1f(u.uMirror, mirror); gl.uniform1f(u.uSeaV, S.sea || 0); gl.uniform1f(u.uAmb, K.amb); gl.uniform1f(u.uEyes, pose.eyes || 0); gl.uniformMatrix4fv(u.uSM, false, SM); gl.uniform4fv(u.uCaps, pose.caps || [0, 0, 0, 0]);
        gl.uniform1f(u.uHasDoor, S.door ? 1 : 0); if (S.door) { gl.uniform1f(u.uDz, S.door.z); gl.uniform4fv(u.uDa, S.door.a); gl.uniform4fv(u.uDb, S.door.b); }
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.uniform1i(u.uShadow, 0); meshes(u);
      };
      if (S.sea !== undefined) { gl.bindFramebuffer(gl.FRAMEBUFFER, reF); gl.viewport(0, 0, RS, RS); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); solid(1); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT);
      solid(0);
      if (S.sea !== undefined) {
        const u = P.sea.u; gl.useProgram(P.sea.p); common(u, true); gl.uniform1f(u.uSeaV, S.sea); gl.uniform1f(u.uShore, S.shore === undefined ? 1e4 : S.shore); gl.uniform3fv(u.uOrg, [C.at[0], 0, C.at[2]]); gl.uniform3fv(u.uRing, pose.ring || [0, 0, 0]); gl.uniform2f(u.uPx, 1 / canvas.width, 1 / canvas.height);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, reTex); gl.uniform1i(u.uRefl, 0); gl.bindVertexArray(seaMesh.vao); gl.drawElements(gl.TRIANGLES, seaMesh.n, gl.UNSIGNED_INT, 0);
      }
      gl.useProgram(P.sky.p); common(P.sky.u); gl.uniform3fv(P.sky.u.uF, L.f); gl.uniform3fv(P.sky.u.uR, L.r); gl.uniform3fv(P.sky.u.uU, L.u); gl.uniform4f(P.sky.u.uLens, 1 / sx, 1 / sy, ox, oy); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(full.vao); gl.drawElements(gl.TRIANGLES, 3, gl.UNSIGNED_INT, 0); gl.depthFunc(gl.LESS);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); const fade = reduce ? 1 : smooth(.05, .3, e);
      gl.useProgram(P.glow.p); gl.uniformMatrix4fv(P.glow.u.uVP, false, VP); gl.uniform3fv(P.glow.u.uR, L.r); gl.uniform3fv(P.glow.u.uU, L.u);
      pose.lamps.forEach(l => { const q = norm(sub(eye, l.at)); gl.uniform3fv(P.glow.u.uAt, [l.at[0] + q[0] * .4, l.at[1] + q[1] * .4, l.at[2] + q[2] * .4]); gl.uniform1f(P.glow.u.uSize, l.size); gl.uniform4f(P.glow.u.uCol, ...l.col, clamp(l.k * .13, 0, .85) * (l.dim === undefined ? 1 : l.dim) * fade); gl.drawElements(gl.TRIANGLES, 3, gl.UNSIGNED_INT, 0); });
      if (pose.dust && !reduce) { gl.useProgram(P.dust.p); gl.uniformMatrix4fv(P.dust.u.uVP, false, VP); gl.uniform3fv(P.dust.u.uAt, [C.at[0], 0, C.at[2] + 2]); gl.uniform1f(P.dust.u.uT, st.t); gl.uniform1f(P.dust.u.uDpr, canvas.width / V.W); gl.uniform4f(P.dust.u.uCol, .55, .43, .28, .26 * pose.dust * fade); gl.drawArrays(gl.POINTS, 0, 150); }
      gl.depthMask(true); gl.bindVertexArray(null);
    };
    const size = () => { const d = min(devicePixelRatio || 1, 1.75) * st.scale, w = Math.round(st.rect.W * d), h = Math.round(st.rect.H * d); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } };
    const frame = now => {
      st.raf = 0; if (!st.key || !st.on) return; const dt = st.last ? min(100, now - st.last) : 16;
      st.last = now; if (!reduce) { st.t += dt / 1000; if (st.dive >= .98) st.s += dt / 1000; st.dive = min(1, st.dive + dt / 3600); }
      if (dt > 36) { if (++st.slow > 20 && st.scale > .6) { st.scale *= .8; st.slow = 0; size(); } } else st.slow = max(0, st.slow - 1);
      const k = reduce ? 1 : 1 - exp(-dt / 160), g = reduce ? 1 : 1 - exp(-dt / 380); ['yaw', 'pitch', 'zoom'].forEach(n => { st[n] += (st.tx[n] - st[n]) * k; }); if (st.cur) Object.keys(st.rect).forEach(n => { st.cur[n] += (st.rect[n] - st.cur[n]) * (n === 'W' || n === 'H' ? 1 : g); });
      draw(); if (!reduce) st.raf = requestAnimationFrame(frame); else st.last = 0;
    };
    const wake = () => { if (!st.raf && st.key && st.on) { st.last = 0; st.raf = requestAnimationFrame(frame); } };
    canvas.addEventListener('webglcontextlost', () => { st.key = null; onLeave(true); });
    return {
      has: k => !!SCENES[k], warm: k => { if (SCENES[k]) get(k); },
      open(k) { if (st.key !== k) Object.assign(st, { key: k, s: 0, dive: 0, yaw: 0, pitch: 0, zoom: 1, tx: { yaw: 0, pitch: 0, zoom: 1 }, cur: null }); st.on = true; size(); wake(); },
      close() { st.key = null; st.on = false; },
      show(v) { st.on = v; wake(); },
      view(r) { st.rect = r; size(); wake(); },
      drag(dx, dy) { st.tx.yaw = clamp(st.tx.yaw - dx * .005, -1.15, 1.15); st.tx.pitch = clamp(st.tx.pitch + dy * .004, -.08, .6); wake(); },
      reset() { st.tx = { yaw: 0, pitch: 0, zoom: 1 }; wake(); },
      zoom(f) { const z = st.tx.zoom * f; st.tx.zoom = clamp(z, .42, 1.5); wake(); return z > 1.75 && st.dive > .6; },
      get state() { return st; }
    };
  };
  window.FablemareScenes = { create };
})();
