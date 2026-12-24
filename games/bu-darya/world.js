/* Bu Darya: Black Water. The world: sea, sky, light, the dhow, the men, his hands and his face. */
window.World = (() => {
  const T = THREE, { sin, cos, min, max, abs, pow, PI, sqrt, floor, exp } = Math, TAU = PI * 2;
  const clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const V = (x, y, z) => new T.Vector3(x, y, z), hash = (a, b = 0) => { const h = sin(a * 127.1 + b * 311.7) * 43758.5453; return h - floor(h); };

  /* ---------- waves: the same sums in JS and in the shaders, so everything floats on the sea you see ---------- */
  const WAVES = [[.10, .15, 1.05, .50], [-.19, .22, 1.5, .30], [.40, .33, 2.1, .13]];
  const sea = { t: 0, amp: 1 };
  const height = (x, z) => { let h = 0; for (const [a, b, s, m] of WAVES) h += m * sin(x * a + z * b + sea.t * s); return h * sea.amp; };
  const WAVE_GLSL = `uniform float uT, uAmp;\nvec3 wave(vec2 p){ vec3 r=vec3(0.); float a;\n${WAVES.map(([a, b, s, m]) => `a=p.x*${a.toFixed(3)}+p.y*${b.toFixed(3)}+uT*${s.toFixed(3)}; r+=vec3(sin(a)*${m.toFixed(3)},cos(a)*${(m * a).toFixed(5)},cos(a)*${(m * b).toFixed(5)});`).join('\n')}\nreturn r*uAmp; }`;

  const U = { uT: { value: 0 }, uAmp: { value: 1 }, uMoon: { value: V(.07, .165, -1).normalize() }, uMoonC: { value: new T.Color(.95, .98, .92) }, uHor: { value: new T.Color() }, uZen: { value: new T.Color() }, uDeep: { value: new T.Color() }, uFog: { value: .0115 }, uLamp: { value: V(0, 3, 0) }, uLampC: { value: new T.Color(1, .52, .18) }, uLampK: { value: 1 }, uFlash: { value: 0 }, uBoat: { value: new T.Vector4(0, 0, 0, 1) }, uFire: { value: new T.Vector4(0, 0, 0, 0) } };
  /* one look for each night, then they repeat */
  const NIGHTS = [
    { hor: [.022, .052, .064], zen: [.003, .007, .018], deep: [.0030, .0165, .0195], moon: [.95, 1, .90], fog: .0105, amp: 1 },
    { hor: [.036, .078, .062], zen: [.003, .010, .011], deep: [.0030, .0190, .0140], moon: [.80, 1, .82], fog: .0140, amp: 1.15 },
    { hor: [.036, .044, .066], zen: [.004, .006, .013], deep: [.0040, .0100, .0170], moon: [.80, .88, 1], fog: .0125, amp: 1.55, storm: 1 },
    { hor: [.105, .032, .020], zen: [.014, .004, .007], deep: [.0130, .0060, .0070], moon: [1, .42, .22], fog: .0110, amp: 1.25 }
  ];
  const DAWN = { hor: [.62, .30, .13], zen: [.035, .055, .10], deep: [.010, .030, .032], moon: [1, .82, .6], fog: .0085, amp: .8 };

  const SKY_GLSL = `uniform vec3 uHor,uZen,uMoon,uMoonC; uniform float uFlash;
    vec3 sky(vec3 d){ float h=max(d.y,0.); vec3 c=mix(uHor,uZen,1.-exp(-h*5.2)); float m=max(dot(d,uMoon),0.); c+=uMoonC*(pow(m,14.)*.055+pow(m,130.)*.20); return c+uFlash*vec3(.30,.34,.42)*(.4+.6*exp(-h*3.)); }`;
  const NOISE_GLSL = `float h21(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
    float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+7.1; a*=.5; } return s; }`;
  const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>';

  let face, R, scene, cam, moonLight, fillLight, hemi, lamp, fireLight, water, skyMesh;
  function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
  function texture(c, srgb, repeat) { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; }
  const TEX = {}, EYE = { value: 1 };
  function makeTextures() {
    /* tiling ripples as a normal map */
    const N = 256, H = new Float32Array(N * N), wavesN = []; for (let i = 0; i < 46; i++) { const a = floor(hash(i, 1) * 23) - 11, b = floor(hash(i, 2) * 23) - 11; if (a || b) wavesN.push([a, b, hash(i, 3) * TAU, 1 / pow(a * a + b * b, .62)]); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (const [a, b, p, m] of wavesN) s += m * sin((a * x + b * y) / N * TAU + p); H[y * N + x] = 1 - abs(s) * .5; }
    const D = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const g = (a, b) => H[(b + N) % N * N + (a + N) % N], i = (y * N + x) * 4; D[i] = clamp(128 + (g(x - 1, y) - g(x + 1, y)) * 420, 0, 255); D[i + 1] = clamp(128 + (g(x, y - 1) - g(x, y + 1)) * 420, 0, 255); D[i + 2] = clamp(g(x, y) * 200, 0, 255); D[i + 3] = 255; }
    TEX.ripple = new T.DataTexture(D, N, N); TEX.ripple.wrapS = TEX.ripple.wrapT = T.RepeatWrapping; TEX.ripple.magFilter = T.LinearFilter; TEX.ripple.minFilter = T.LinearMipmapLinearFilter; TEX.ripple.generateMipmaps = true; TEX.ripple.anisotropy = 4; TEX.ripple.needsUpdate = true;
    TEX.dot = texture(canvas(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (let i = 0; i <= 12; i++) { const r = i / 12, v = Math.round(255 * pow(1 - r, 2.6) * (1 - r * .2)); q.addColorStop(r, `rgb(${v},${v},${v})`); } g.fillStyle = q; g.fillRect(0, 0, 64, 64); }));
    TEX.wood = texture(canvas(256, 256, (g, w, h) => { g.fillStyle = '#b9b2a8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { const y = hash(i, 1) * h, x = hash(i, 2) * w, l = 20 + hash(i, 3) * 120, d = hash(i, 4); g.strokeStyle = d > .5 ? `rgba(40,28,18,${.05 + d * .12})` : `rgba(255,240,215,${.04 + d * .12})`; g.lineWidth = .5 + hash(i, 5) * 1.4; for (const o of [0, -w]) { g.beginPath(); g.moveTo(x + o, y); g.bezierCurveTo(x + o + l * .3, y + 2, x + o + l * .7, y - 2, x + o + l, y); g.stroke(); } } for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(12,8,5,.85)'; g.fillRect(0, y, w, 2.5); g.fillStyle = 'rgba(255,235,205,.18)'; g.fillRect(0, y + 3, w, 1.5); const x = hash(y) * w; g.fillStyle = 'rgba(12,8,5,.7)'; g.fillRect(x, y, 2, 32); for (const q of [-9, 9]) { g.beginPath(); g.arc(x + q, y + 16, 1.7, 0, 7); g.fill(); } } }), 1, 1);
    TEX.rock = texture(canvas(256, 256, (g, w, h) => { g.fillStyle = '#8b8b88'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const x = hash(i, 1) * w, y = hash(i, 2) * h, r = 1 + pow(hash(i, 3), 3) * 15, d = hash(i, 4); g.fillStyle = d > .5 ? `rgba(235,235,225,${.03 + d * .07})` : `rgba(15,18,18,${.05 + d * .22})`; for (const a of [-w, 0, w]) for (const b of [-h, 0, h]) { if (x + a < -r || x + a > w + r || y + b < -r || y + b > h + r) continue; g.beginPath(); g.ellipse(x + a, y + b, r, r * (.5 + hash(i, 6) * .5), hash(i, 5) * 3, 0, 7); g.fill(); } } }), 1, 1);
  }

  /* ---------- sea and sky ---------- */
  function makeSea() {
    const g = new T.PlaneGeometry(1, 1, 96, 150); g.rotateX(-PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = .5 - p.getZ(i); p.setX(i, (u * 40 + pow(abs(u), 3) * Math.sign(u) * 210) ); p.setZ(i, 34 - v * 90 - pow(v, 3) * 330); }
    water = new T.Mesh(g, new T.ShaderMaterial({
      uniforms: { ...U, uRip: { value: TEX.ripple } },
      vertexShader: `${WAVE_GLSL} varying vec3 vP; varying vec3 vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vec3 q=wave(w.xz); float far=exp(-distance(w.xz,cameraPosition.xz)*.008); w.y+=q.x*far; vP=w.xyz; vN=vec3(-q.y*far,1.,-q.z*far); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `precision highp float; varying vec3 vP,vN; uniform sampler2D uRip; uniform float uT,uFog,uLampK; uniform vec3 uDeep,uLamp,uLampC; uniform vec4 uBoat,uFire; ${SKY_GLSL}
        void main(){ vec3 V=cameraPosition-vP; float D=length(V); V/=D;
          vec3 a=texture2D(uRip,vP.xz*.045+vec2(.013,.021)*uT).xyz, b=texture2D(uRip,vP.xz*vec2(.013,.017)-vec2(.008,.004)*uT).xyz, c=texture2D(uRip,vP.xz*.16+vec2(-.05,.03)*uT).xyz;
          float near=exp(-D*.022); vec2 n=(a.xy-.502)*.75+(b.xy-.502)*.85+(c.xy-.502)*.55*near; vec3 N=normalize(vN+vec3(n.x,0.,n.y)*mix(.55,1.,near));
          float F=.03+.97*pow(1.-max(dot(N,V),0.),5.); F=min(F,.85); vec3 r=reflect(-V,N); r.y=abs(r.y)+.015; r=normalize(r);
          vec3 col=uDeep*(1.+1.6*max(vP.y,0.))+uDeep*pow(max(dot(-V,uMoon)*.5+.5,0.),4.)*1.3;
          col=mix(col,sky(r),F); float m=max(dot(r,uMoon),0.); col+=uMoonC*(pow(m,520.)*1.5+pow(m,70.)*.07);
          vec3 L=uLamp-vP; float l=length(L); L/=l; float at=uLampK/(1.+l*l*.028); vec3 hv=normalize(L+V);
          col+=uLampC*at*(pow(max(dot(N,hv),0.),220.)*.55+max(dot(N,L),0.)*.030+uDeep*2.);
          vec3 K=uFire.xyz-vP; float k=length(K); K/=k; col+=vec3(1.,.42,.1)*uFire.w/(1.+k*k*.03)*(pow(max(dot(N,normalize(K+V)),0.),60.)*2.4+max(dot(N,K),0.)*.05);
          float crest=smoothstep(.45,1.05,vP.y+a.z*.35-.1)*smoothstep(.62,.80,c.z*.6+a.z*.45)*near; col+=vec3(.20,.26,.26)*crest*.7;
          vec2 q=(vP.xz-uBoat.xy); q=vec2(q.x*cos(uBoat.z)-q.y*sin(uBoat.z),q.x*sin(uBoat.z)+q.y*cos(uBoat.z)); col*=1.-.62*uBoat.w*smoothstep(1.5,.55,length(q/vec2(2.5,7.2)));
          float f=1.-exp(-pow(D*uFog,1.55)); vec3 d=-V; d.y=max(d.y,0.)+.004; col=mix(col,sky(normalize(d)),f); gl_FragColor=vec4(col,1.); ${OUT}\n}`
    })); water.frustumCulled = false; scene.add(water);
    skyMesh = new T.Mesh(new T.SphereGeometry(600, 32, 20), new T.ShaderMaterial({
      uniforms: { ...U, uStorm: { value: 0 } }, side: T.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }',
      fragmentShader: `precision highp float; varying vec3 vD; uniform float uT; ${SKY_GLSL} ${NOISE_GLSL}
        void main(){ vec3 d=normalize(vD); vec3 c=sky(normalize(vec3(d.x,max(d.y,.004),d.z))); vec3 X=normalize(cross(uMoon,vec3(0,1,0))),Y=cross(X,uMoon); vec2 m=vec2(dot(d,X),dot(d,Y))/.048; float r=length(m); float disc=smoothstep(1.,.955,r)*step(0.,dot(d,uMoon));
          float mar=fbm(m*1.7+3.)*.55+fbm(m*4.5+9.)*.25; c=mix(c,uMoonC*(1.25-mar*1.45)*(.72+.28*sqrt(max(0.,1.-r*r))),disc);
          vec2 s=d.xz/(d.y+.14); float cl=smoothstep(.46,.86,fbm(s*1.15+vec2(uT*.006,uT*.003))); float lit=pow(max(dot(d,uMoon),0.),9.); c=mix(c,uHor*.55+uMoonC*lit*.17+uFlash*.22,cl*.82*smoothstep(.0,.12,d.y));
          vec2 g=vec2(atan(d.x,-d.z),d.y)*95.; vec2 i=floor(g); float st=h21(i); vec2 o=fract(g)-.5; c+=step(.975,st)*smoothstep(.16,.0,length(o))*(1.-cl)*smoothstep(.08,.4,d.y)*.5*(.7+.3*sin(uT*2.+st*90.))*(1.-disc);
          gl_FragColor=vec4(c,1.); ${OUT}\n}`
    })); skyMesh.frustumCulled = false; skyMesh.renderOrder = -2; scene.add(skyMesh);
  }

  /* ---------- building shapes ---------- */
  class Shape {
    constructor() { this.p = []; this.c = []; this.u = []; this.i = []; }
    sheet(a, b, f, col, uv = (u, v) => [u, v]) { const o = this.p.length / 3; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const u = i / a, v = j / b; this.p.push(...f(u, v)); this.c.push(...(typeof col === 'function' ? col(u, v) : col)); this.u.push(...uv(u, v)); } for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const q = o + j * (a + 1) + i; this.i.push(q, q + 1, q + a + 1, q + 1, q + a + 2, q + a + 1); } return this; }
    tube(pts, r, col, seg = 7) { const c = new T.CatmullRomCurve3(pts.map(p => V(...p))), n = pts.length < 3 ? 1 : (pts.length - 1) * 5, F = c.computeFrenetFrames(n), len = c.getLength(); return this.sheet(seg, n, (u, v) => { const k = Math.round(v * n), P = c.getPointAt(v), a = u * TAU, q = typeof r === 'function' ? r(v) : r; return P.addScaledVector(F.normals[k], cos(a) * q).addScaledVector(F.binormals[k], sin(a) * q).toArray(); }, col, (u, v) => [v * len * .3, u * .12 + .02]); }
    lathe(prof, col, at = [0, 0, 0], seg = 16) { const n = prof.length - 1; return this.sheet(seg, n, (u, v) => { const [y, r] = prof[Math.round(v * n)], a = -u * TAU; return [at[0] + sin(a) * r, at[1] + y, at[2] + cos(a) * r]; }, col, (u, v) => [u * 2, v * .12 + .02]); }
    box(x, y, z, w, h, d, col, rot = 0) { const c = cos(rot), s = sin(rot), f = (a, b, e) => [x + a * w / 2 * c + e * d / 2 * s, y + b * h / 2, z - a * w / 2 * s + e * d / 2 * c]; for (const [o, p, q] of [[[-1, -1, 1], [2, 0, 0], [0, 2, 0]], [[1, -1, -1], [-2, 0, 0], [0, 2, 0]], [[-1, 1, 1], [2, 0, 0], [0, 0, -2]], [[-1, -1, -1], [2, 0, 0], [0, 0, 2]], [[1, -1, 1], [0, 0, -2], [0, 2, 0]], [[-1, -1, -1], [0, 0, 2], [0, 2, 0]]]) this.sheet(1, 1, (u, v) => f(o[0] + p[0] * u + q[0] * v, o[1] + p[1] * u + q[1] * v, o[2] + p[2] * u + q[2] * v), col, (u, v) => [u * max(w, d) * .3, .02 + v * .1]); return this; }
    geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
  }
  const MAT = {};
  function makeMaterials() {
    MAT.wood = new T.MeshStandardMaterial({ vertexColors: true, map: TEX.wood, bumpMap: TEX.wood, bumpScale: 1.4, roughness: .72, side: T.DoubleSide });
    MAT.rock = new T.MeshStandardMaterial({ vertexColors: true, map: TEX.rock, bumpMap: TEX.rock, bumpScale: 5, roughness: .42, color: 0xffffff });
    MAT.man = new T.MeshStandardMaterial({ vertexColors: true, roughness: .8 });
    MAT.swim = new T.MeshStandardMaterial({ vertexColors: true, roughness: .55, color: new T.Color(1.9, 1.75, 1.6), emissive: new T.Color(.17, .085, .042) });
    MAT.dead = new T.MeshStandardMaterial({ vertexColors: true, roughness: .32, color: new T.Color(.62, .95, .82), emissive: new T.Color(.05, .13, .10) });
    TEX.skin = new T.TextureLoader().load('skin.webp?v=1', t => R.initTexture(t)); TEX.skin.colorSpace = T.SRGBColorSpace; TEX.skin.wrapS = TEX.skin.wrapT = T.MirroredRepeatWrapping; TEX.skin.anisotropy = 4;
    MAT.skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: .40, map: TEX.skin, bumpMap: TEX.skin, bumpScale: 1.6, emissive: 0x000000 }); MAT.skin.color.setScalar(2.7);
    /* hollows and dark hair must not shine, because nothing here casts real shadows */
    MAT.skin.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float hollow=smoothstep(.02,.20,dot(vColor.rgb,vec3(.4))); reflectedLight.directSpecular*=hollow; reflectedLight.directDiffuse*=.35+.65*hollow; }'); };
    /* Bu Darya himself wears his face from the episode, drawn by hand and laid over the sculpt. His eyes are lit by uEye. */
    TEX.boss = new T.TextureLoader().load('boss.webp?v=1', t => R.initTexture(t)); TEX.boss.colorSpace = T.SRGBColorSpace; TEX.boss.anisotropy = 4;
    MAT.boss = new T.MeshStandardMaterial({ vertexColors: true, map: TEX.boss, bumpMap: TEX.boss, bumpScale: 1.3, roughness: .6, emissive: 0x000000 });
    MAT.boss.onBeforeCompile = s => { s.uniforms.uEye = EYE; s.fragmentShader = 'uniform float uEye;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance *= .10 + 2.6 * diffuseColor.rgb;
      { vec2 e = vec2(abs(vMapUv.x - .50098) - .1514, (1. - vMapUv.y) * 1.25 - .3885) / vec2(.050, .0165); totalEmissiveRadiance += smoothstep(1.15, .8, length(e)) * smoothstep(.10, .42, diffuseColor.g) * uEye * vec3(.62, 1., .68); }`).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float hollow=smoothstep(.004,.05,dot(diffuseColor.rgb,vec3(.4))); reflectedLight.directSpecular*=.55*hollow; }'); };
    MAT.pearl = new T.MeshStandardMaterial({ color: 0xfff3dd, roughness: .16, metalness: .05, emissive: 0xffe2b0, emissiveIntensity: 1.25 });
  }

  /* ---------- characters with bones ---------- */
  const MESH = {};
  function unpack(m) {
    const raw = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
    const g = new T.BufferGeometry(), p = new Int16Array(raw(m.p)), P = new Float32Array(p.length); for (let i = 0; i < p.length; i++) P[i] = p[i] / 32767 * m.r;
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(raw(m.n)), 3, true)); g.setAttribute('color', new T.BufferAttribute(new Uint8Array(raw(m.c)), 3, true)); g.setAttribute('skinIndex', new T.BufferAttribute(new Uint8Array(raw(m.si)), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(new Uint8Array(raw(m.sw)), 4, true)); g.setIndex(new T.BufferAttribute(new Uint16Array(raw(m.i)), 1));
    if (m.uv) { const q = new Uint16Array(raw(m.uv)), uv = new Float32Array(q.length); for (let i = 0; i < q.length; i += 2) { uv[i] = q[i] / 65535; uv[i + 1] = 1 - q[i + 1] / 65535; } g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return { g, bones: m.bones }; }
    const uv = new Float32Array(p.length / 3 * 2); for (let i = 0; i < p.length / 3; i++) { uv[i * 2] = (P[i * 3] + P[i * 3 + 2]) * .35; uv[i * 2 + 1] = P[i * 3 + 1] * .35; } g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    return { g, bones: m.bones };
  }
  function creature(name, mat) {
    const { g, bones } = MESH[name], B = bones.map(() => new T.Bone()); bones.forEach(([p, at], i) => { const o = p < 0 ? [0, 0, 0] : bones[p][1]; B[i].position.set(at[0] - o[0], at[1] - o[1], at[2] - o[2]); if (p >= 0) B[p].add(B[i]); });
    const m = new T.SkinnedMesh(g, mat); m.add(B[0]); m.frustumCulled = false; m.updateMatrixWorld(true); m.bind(new T.Skeleton(B)); const o = new T.Group(); o.add(m); return { o, m, B, rest: bones };
  }
  const q1 = new T.Quaternion(), q2 = new T.Quaternion(), v1 = V(0, 0, 0), v2 = V(0, 0, 0);
  /* point an arm or leg: a is the direction of the upper part, b of the lower part, both seen from the body */
  const LIMB = { ar: [3, 4, [.23, -.18, .02], [.21, -.18, -.06]], al: [5, 6, [-.23, -.18, .02], [-.21, -.18, -.06]], lr: [7, 8, [.03, -.40, -.01], [.01, -.40, .03]], ll: [9, 10, [-.03, -.40, -.01], [-.01, -.40, .03]] };
  function limb(man, name, a, b) { const [i, j, r1, r2] = LIMB[name]; q1.setFromUnitVectors(v1.set(...r1).normalize(), v2.set(...a).normalize()); man.B[i].quaternion.copy(q1); q2.setFromUnitVectors(v1.set(...r2).normalize(), v2.set(...b).normalize().applyQuaternion(q1.clone().invert())); man.B[j].quaternion.copy(q2); }
  const POSE = {
    row(m, k) { /* k from -1 (reach) to 1 (pull) */ m.B[0].position.y = .30; m.B[1].rotation.set(-.28 + k * .40, 0, 0); m.B[2].rotation.set(.1 - k * .15, 0, 0); for (const s of [1, -1]) { limb(m, s > 0 ? 'lr' : 'll', [s * .22, .12, -1], [s * .05, -.8, -.45]); limb(m, s > 0 ? 'ar' : 'al', [s * (.18 + .30 * max(k, 0)), -.35 - .25 * k, -.9 + .75 * k], [-s * .12, .02 + .1 * k, -1]); } },
    helm(m, t, lean) { m.B[0].position.y = .92; m.B[1].rotation.set(.04 + .02 * sin(t * 1.7), lean * .25, -lean * .12); m.B[2].rotation.set(0, lean * .3, 0); limb(m, 'lr', [.22, -1, -.1], [.05, -1, .1]); limb(m, 'll', [-.22, -1, .12], [-.05, -1, .15]); limb(m, 'ar', [.45, -.7, .25 + lean * .3], [.1, -.4, -.8]); limb(m, 'al', [-.4, -.75, -.2 - lean * .3], [.25, -.1, -.9]); },
    toss(m, k) { m.B[1].rotation.set(.3 - k * .6, -.5 + k, 0); limb(m, 'ar', [.3, .8, .6 - k * 1.5], [.05, .9 - k * .8, .3 - k * 1.2]); },
    call(m, t, seed) { const a = sin(t * 5.2 + seed), b = sin(t * 5.2 + seed + 1.9); m.B[1].rotation.set(.12, .15 * a, .12 * b); m.B[2].rotation.set(.25, 0, .1 * a); limb(m, 'ar', [.5 + .3 * a, .9, -.15], [.35 * a - .1, 1, -.2]); limb(m, 'al', [-.5 + .3 * b, .8, -.15], [.4 * b + .1, 1, -.25]); limb(m, 'lr', [.1, -1, .2 * a], [0, -1, .3]); limb(m, 'll', [-.1, -1, -.2 * a], [0, -1, .3]); },
    drift(m, t, seed) { /* one arm held up, perfectly still */ m.B[1].rotation.set(.1, 0, 0); m.B[2].rotation.set(.12, 0, .30 + .02 * sin(t * .7 + seed)); limb(m, 'ar', [.16, 1, -.12], [.05, 1, -.1]); limb(m, 'al', [-.95, -.15, -.1], [-1, .05, -.1]); limb(m, 'lr', [.1, -1, 0], [0, -1, .1]); limb(m, 'll', [-.1, -1, 0], [0, -1, .1]); },
    fly(m) { m.B[1].rotation.set(-.3, 0, 0); m.B[2].rotation.set(.2, 0, 0); limb(m, 'ar', [.2, 1, -.4], [0, 1, -.4]); limb(m, 'al', [-.2, 1, -.4], [0, 1, -.4]); limb(m, 'lr', [.1, -1, .4], [0, -1, .8]); limb(m, 'll', [-.1, -1, .2], [0, -1, .9]); }
  };

  /* ---------- the dhow. The bow points to -z ---------- */
  const LAMPS = [[-1.18, 3.0, 4.35], [1.18, 3.0, 4.35], [0, 4.55, -.95], [-1.45, 2.5, .9], [1.45, 2.5, .9], [0, 3.35, -5.7]];
  const SEATS = Array.from({ length: 12 }, (_, i) => [i % 2 ? .66 : -.66, .72, 2.55 - floor(i / 2) * 1.12]);
  function makeBoat() {
    const s = new Shape(), W = [.23, .135, .075], L = [.34, .215, .125], K = [.12, .07, .042], g = u => 1.02 + 1.35 * pow(max(u, 0), 2.6) + .80 * pow(max(-u, 0), 2.6), beam = u => 1.72 * (u > 0 ? pow(max(0, 1 - pow(u, 2.4)), .78) : 1 - .34 * pow(-u, 2.6));
    const hull = (u, v, e, k = 1) => [e * beam(u) * k * pow(max(v, .0001), .42) * (.86 + .14 * v), lerp(-.75 + .5 * pow(max(u, 0), 4), g(u), v), -(5.5 * u + pow(max(u, 0), 3) * v * 1.7) + pow(max(-u, 0), 3) * v * .6];
    for (const e of [-1, 1]) {
      s.sheet(60, 14, (u, v) => hull(u * 2 - 1, v, e), (u, v) => v > .87 ? [.42, .20, .09] : v > .82 ? [.10, .16, .15] : v < .34 ? K : W, (u, v) => [u * 3.2, v * 1.12]);
      s.sheet(60, 8, (u, v) => hull(u * 1.985 - 1, .5 + v * .5, e, .93), L, (u, v) => [u * 3.2, v]);
      s.tube(Array.from({ length: 25 }, (_, i) => hull(i / 12 - 1, 1, e, .97)), .085, L); s.tube(Array.from({ length: 25 }, (_, i) => hull(i / 12 - 1, .80, e, 1.015)), .05, [.40, .26, .13]);
      for (let i = 0; i < 11; i++) { const u = -.86 + i * .155; s.tube([.52, .7, .85, .99].map(v => hull(u, v, e, .90)), .045, W, 5); }
      for (let i = 0; i < 6; i++) { const z = 2.2 - i * 1.12, u = -z / 5.5; s.tube([[e * beam(u) * .97, g(u) - .02, z], [e * beam(u) * .97, g(u) + .26, z]], .035, K, 5); }
    }
    s.sheet(8, 10, (u, v) => { const a = hull(-1, v, -1), b = hull(-1, v, 1); return [lerp(a[0], b[0], u), a[1], a[2] - .06 * sin(u * PI) * 0]; }, W, (u, v) => [u * .8, v * 1.4]);
    s.sheet(4, 30, (u, v) => { const q = v * 1.86 - .96; return [(u * 2 - 1) * beam(q) * .86, .34 + .40 * pow(abs(q), 3), -5.35 * q]; }, [.27, .175, .105], (u, v) => [v * 3.4, u * .9]);
    s.sheet(4, 4, (u, v) => [(u * 2 - 1) * (1.12 + v * .12), .98, 5.25 - v * 1.75], L, (u, v) => [v * .6, u * .8]); s.box(0, .66, 3.5, 2.4, .62, .06, W);
    for (let i = 0; i < 6; i++) { const z = 2.55 - i * 1.12; s.box(0, .69, z, 2 * beam(-z / 5.5) * .92, .07, .34, L); }
    s.tube([[0, -.5, -5.0], [0, .7, -6.2], [0, 1.9, -7.2], [0, 2.75, -7.75], [0, 3.15, -7.85]], v => .15 - v * .05, L, 8); s.box(0, .1, 5.75, .09, 2.3, .55, K); s.tube([[0, 1.45, 5.85], [0, 1.72, 5.0], [.1, 1.86, 4.45]], .05, L);
    s.tube([[0, .3, -.6], [0, 2.4, -.78], [0, 4.75, -.98]], v => .11 - v * .04, L, 8); s.box(0, 4.42, -1.15, .08, .06, .5, K);
    for (const e of [-1, 1]) { s.tube([[e * 1.18, 1.0, 4.65], [e * 1.2, 2.6, 4.72], [e * 1.18, 3.24, 4.36]], .035, K, 5); s.tube([[0, 4.6, -.97], [e * .9, 2.7, -.2], [e * 1.55, 1.1, .9]], .014, [.40, .34, .25], 4); }
    s.tube([[0, 4.6, -.97], [0, 3.7, -4], [0, 2.9, -7.6]], .014, [.40, .34, .25], 4);
    s.lathe([[0, .24], [.12, .30], [.3, .28], [.36, .22], [.37, .02]], [.33, .24, .15], [-.55, .42, -3.95]); s.lathe([[0, .20], [.1, .25], [.22, .24], [.27, .18], [.27, .02]], [.30, .20, .12], [.5, .42, -4.2]);
    for (let i = 0; i < 4; i++) s.tube(Array.from({ length: 13 }, (_, k) => { const a = k / 12 * TAU, r = .30 - i * .03; return [.72 + cos(a) * r, 1.03 + i * .045, 4.75 + sin(a) * r]; }), .03, [.46, .38, .26], 5);
    const o = new T.Group(); o.add(new T.Mesh(s.geo(), MAT.wood));
    /* oars, one for each man */
    const og = new Shape().tube([[-.75, 0, 0], [2.9, 0, 0]], .036, L, 6).sheet(2, 4, (u, v) => [2.7 + v * .95, (u - .5) * .02, (u - .5) * .26 * (.55 + .45 * sin(v * PI * .8 + .3))], [.42, .20, .09]).geo();
    const oars = SEATS.map(([x, , z], i) => { const p = new T.Group(), m = new T.Mesh(og, MAT.wood); p.add(m); const u = -(z - .35) / 5.5; p.position.set(Math.sign(x) * beam(u) * .97, g(u) + .24, z - .35); p.visible = false; o.add(p); return p; });
    /* lanterns */
    const lg = new Shape().lathe([[-.24, .02], [-.24, .13], [-.19, .14], [-.18, .085]], [.20, .14, .07], [0, 0, 0], 10).lathe([[.13, .085], [.15, .14], [.20, .12], [.27, .03], [.30, .02]], [.20, .14, .07], [0, 0, 0], 10).geo(); const cage = new Shape(); for (let i = 0; i < 4; i++) cage.tube([[cos(i * PI / 2) * .10, -.18, sin(i * PI / 2) * .10], [cos(i * PI / 2) * .125, 0, sin(i * PI / 2) * .125], [cos(i * PI / 2) * .10, .15, sin(i * PI / 2) * .10]], .01, [.2, .14, .07], 4);
    const metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: .4, metalness: .6, side: T.DoubleSide }), cg = cage.geo(), fg = new T.SphereGeometry(.075, 10, 8); fg.scale(1, 1.8, 1);
    const lamps = LAMPS.map(p => { const l = new T.Group(); l.position.set(...p); l.add(new T.Mesh(lg, metal), new T.Mesh(cg, metal)); const f = new T.Mesh(fg, new T.MeshBasicMaterial({ color: new T.Color(5, 2.4, .7) })), h = glow([1, .42, .12], 3.2, .8); l.add(f, h); l.visible = false; o.add(l); return { l, f, h }; });
    /* the men on board */
    const helm = creature('man', MAT.man); helm.o.position.set(-.05, .98, 4.15); o.add(helm.o);
    const crew = SEATS.map(p => { const m = creature('man', MAT.man); m.o.position.set(...p); m.o.rotation.y = PI; m.o.visible = false; o.add(m.o); return m; });
    scene.add(o); return { o, oars, lamps, helm, crew };
  }

  const dotMat = c => new T.SpriteMaterial({ map: TEX.dot, color: c, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, fog: false });
  function glow(c, size, k = 1) { const s = new T.Sprite(dotMat(new T.Color(...c).multiplyScalar(k))); s.scale.setScalar(size); return s; }

  /* ---------- things in the sea ---------- */
  const ROCKS = [];
  function makeRocks() {
    for (let k = 0; k < 6; k++) { const g = new T.IcosahedronGeometry(1, 14), p = g.attributes.position, c = [], n3 = (x, y, z) => sin(x * 2.1 + k * 5 + sin(z * 1.7 + y)) * sin(y * 1.9 + k + sin(x * 1.3)) * sin(z * 2.3 + k * 2.2 + sin(y * 2.1)); const uv = [];
      const peaks = Array.from({ length: 4 }, (_, i) => [hash(k, i) * 1.3 - .65, hash(k, i + 9) * 1.1 - .55, .55 + hash(k, i + 5) * .75, 3 + hash(k, i + 7) * 4]);
      for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1 + .28 * n3(x * 1.4, y * 1.4, z * 1.4) + .12 * n3(x * 4, y * 4, z * 4) + .05 * n3(x * 9, y * 9, z * 9); let Y = y * r * .5; if (y > -.1) for (const [a, b, h, w] of peaks) Y += h * exp(-((x - a) ** 2 + (z - b) ** 2) * w); Y += .05 * sin(Y * 14 + x * 3); p.setXYZ(i, x * r, Y, z * r); uv.push((x * r + z * r * .6) * .5, Y * .5 + z * .2); const wet = smooth(.55, .05, Y), t = smooth(-.1, .9, Y) * (.6 + .4 * n3(x * 5, y * 5, z * 5)); c.push(lerp(.13, .34, t) * (1 - wet * .55), lerp(.15, .335, t) * (1 - wet * .4), lerp(.145, .30, t) * (1 - wet * .45)); }
      g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.deleteAttribute('normal'); g.computeVertexNormals(); /* smooth the seams between triangles */
      const N = g.attributes.normal, map = new Map(); for (let i = 0; i < p.count; i++) { const q = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`, e = map.get(q) || [0, 0, 0, []]; e[0] += N.getX(i); e[1] += N.getY(i); e[2] += N.getZ(i); e[3].push(i); map.set(q, e); } for (const e of map.values()) { const l = Math.hypot(e[0], e[1], e[2]) || 1; e[3].forEach(i => N.setXYZ(i, e[0] / l, e[1] / l, e[2] / l)); }
      ROCKS.push(g); }
  }
  let jarGeo, wreckGeo;
  function makeProps() {
    jarGeo = new Shape().lathe([[-.55, .02], [-.55, .22], [-.4, .42], [-.1, .56], [.2, .50], [.42, .28], [.5, .22], [.62, .29], [.66, .28], [.62, .2], [.5, .02]], (u, v) => v > .3 && v < .48 ? [.55, .42, .26] : [.46, .20, .10], [0, 0, 0], 20).geo();
    const s = new Shape(), L = [.25, .16, .095], K = [.13, .085, .055]; for (let i = 0; i < 9; i++) s.box(-3.1 + i * .78, .25 + hash(i) * .35, (hash(i, 2) - .5) * 1.1, .7, .16, 2.2 + hash(i, 3) * 1.2, i % 3 ? L : K, (hash(i, 4) - .5) * .7);
    s.box(-1.7, .95, 0, 1.25, 1.25, 1.25, L, .4); s.box(-1.7, 1.0, 0, 1.34, .14, 1.34, K, .4); s.box(1.3, .85, .3, 1.05, 1.05, 1.05, L, -.3); s.box(1.3, .85, .3, 1.13, .13, 1.13, K, -.3); s.tube([[-3.4, .4, .8], [-.4, 1.5, .2], [2.7, 2.9, -.6]], .13, L, 7); s.tube([[.8, 2.15, -.1], [1.2, 3.4, -.5]], .07, K, 6); s.sheet(8, 8, (u, v) => [-.2 + u * 2.3, 1.55 + u * .85 - v * 1.4 + .15 * sin(u * 9), .35 + .35 * sin(v * 3 + u * 4)], [.36, .32, .25], (u, v) => [u * .1, .02 + v * .08]); wreckGeo = s.geo();
  }

  /* ---------- foam patches that lie on the waves ---------- */
  const foam = { n: 170, list: [] };
  function makeFoam() {
    const q = new T.PlaneGeometry(1, 1, 6, 6); q.rotateX(-PI / 2); const g = new T.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); foam.a = new T.InstancedBufferAttribute(new Float32Array(foam.n * 4), 4); foam.b = new T.InstancedBufferAttribute(new Float32Array(foam.n * 4), 4); foam.a.setUsage(T.DynamicDrawUsage); foam.b.setUsage(T.DynamicDrawUsage); g.setAttribute('ia', foam.a); g.setAttribute('ib', foam.b);
    foam.m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { ...U, uRip: { value: TEX.ripple } }, transparent: true, depthWrite: false,
      vertexShader: `${WAVE_GLSL} attribute vec4 ia,ib; varying vec2 vQ; varying vec4 vB; varying vec3 vP; void main(){ float c=cos(ib.x),s=sin(ib.x); vec2 q=position.xz*2.; vQ=q; vB=ib; vec2 r=vec2(q.x*c-q.y*s,q.x*s+q.y*c)*ia.w; vec3 w=vec3(ia.x+r.x,0.,ia.z+r.y); w.y=wave(w.xz).x*exp(-distance(w.xz,cameraPosition.xz)*.008)+.07; vP=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); gl_Position.z-=.0006*gl_Position.w; }`,
      fragmentShader: `precision highp float; varying vec2 vQ; varying vec4 vB; varying vec3 vP; uniform sampler2D uRip; uniform float uFog,uT; uniform vec3 uHor,uMoonC,uLamp,uLampC; uniform float uLampK;
        void main(){ float r=length(vQ); if(r>1.) discard; vec3 a=texture2D(uRip,vP.xz*.11+vec2(.03,.02)*uT).xyz,b=texture2D(uRip,vP.xz*.29-vec2(.05,.01)*uT).xyz; float n=a.z*.62+b.z*.5; float body=vB.z<1.5?mix(1.-r,smoothstep(1.,.80,r)*smoothstep(.42,.74,r),vB.z):0.; float al=smoothstep(.52,.98,n*.80+body*.42)*smoothstep(1.,.55,r)*vB.y;
          float at=uLampK/(1.+pow(distance(uLamp,vP),2.)*.03); vec3 c=vec3(.30,.38,.38)*(.55+.45*uMoonC)+uLampC*at*.30; if(vB.z>1.5){ al=(smoothstep(1.,.1,r)*.62+smoothstep(.62,.9,n)*.28*smoothstep(1.,.4,r))*vB.y; c=vec3(.16,.62,.46)*(.75+.25*sin(uT*9.+r*7.)); }
          float D=distance(cameraPosition,vP); al*=exp(-pow(D*uFog,1.55)); gl_FragColor=vec4(c,al); ${OUT}\n}` }));
    foam.m.frustumCulled = false; foam.m.renderOrder = 1; scene.add(foam.m);
  }
  /* kind: 0 patch, 1 ring, 2 the pale glow of something below */
  function addFoam(x, z, size, o = {}) { const f = { x, z, size, grow: 0, life: 1e9, age: 0, a: 1, rot: hash(x, z) * 6, kind: 0, ...o }; if (foam.list.length >= foam.n) { const i = foam.list.findIndex(q => q.life < 1e8); if (i < 0) return f; foam.list.splice(i, 1); } foam.list.push(f); return f; }
  function stepFoam(dt) { foam.list = foam.list.filter(f => !f.dead && (f.age += dt) < f.life); foam.list.forEach((f, i) => { const k = f.life > 1e8 ? 1 : 1 - f.age / f.life; f.size += f.grow * dt; foam.a.setXYZW(i, f.x, 0, f.z, f.size); foam.b.setXYZW(i, f.rot, f.a * k * min(1, f.age * 6), f.kind, 0); }); foam.m.geometry.instanceCount = foam.list.length; foam.a.needsUpdate = foam.b.needsUpdate = true; }

  /* ---------- spray, sparks and fire ---------- */
  const pools = {};
  function makePool(name, n, blending) {
    const g = new T.BufferGeometry(), P = { n, i: 0, p: new Float32Array(n * 3), v: new Float32Array(n * 3), c: new Float32Array(n * 4), s: new Float32Array(n), d: Array.from({ length: n }, () => null) };
    g.setAttribute('position', new T.BufferAttribute(P.p, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('col', new T.BufferAttribute(P.c, 4).setUsage(T.DynamicDrawUsage)); g.setAttribute('size', new T.BufferAttribute(P.s, 1).setUsage(T.DynamicDrawUsage));
    P.m = new T.Points(g, new T.ShaderMaterial({ uniforms: { uTex: { value: TEX.dot }, uH: { value: 800 } }, transparent: true, depthWrite: false, blending, vertexShader: 'attribute vec4 col; attribute float size; uniform float uH; varying vec4 vC; void main(){ vC=col; vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=size>0.?clamp(size*uH/-q.z,1.,240.):0.; }', fragmentShader: `uniform sampler2D uTex; varying vec4 vC; void main(){ float a=texture2D(uTex,gl_PointCoord).r*vC.a; if(a<.004) discard; gl_FragColor=vec4(vC.rgb,a); ${OUT}\n}` }));
    P.m.frustumCulled = false; P.m.renderOrder = 3; scene.add(P.m); pools[name] = P;
  }
  function puff(pool, x, y, z, vx, vy, vz, o) { const P = pools[pool], i = P.i = (P.i + 1) % P.n; P.p.set([x, y, z], i * 3); P.v.set([vx, vy, vz], i * 3); P.d[i] = { t: 0, life: 1, s: .3, g: 0, a: 1, drag: 0, c: [1, 1, 1], ...o }; }
  function stepPools(dt) { for (const k in pools) { const P = pools[k]; for (let i = 0; i < P.n; i++) { const d = P.d[i]; if (!d) { P.s[i] = 0; continue; } d.t += dt; if (d.t > d.life) { P.d[i] = null; P.s[i] = 0; continue; } const j = i * 3, q = d.t / d.life; P.v[j + 1] -= d.g * dt; const f = exp(-d.drag * dt); for (let a = 0; a < 3; a++) { P.v[j + a] *= f; P.p[j + a] += P.v[j + a] * dt; } if (d.g > 0 && P.p[j + 1] < height(P.p[j], P.p[j + 2]) - .1) { P.d[i] = null; P.s[i] = 0; continue; } P.s[i] = d.s * (d.grow ? 1 + d.grow * q : 1); const c2 = d.c2, m = c2 ? q : 0; P.c.set([lerp(d.c[0], c2 ? c2[0] : 0, m), lerp(d.c[1], c2 ? c2[1] : 0, m), lerp(d.c[2], c2 ? c2[2] : 0, m), d.a * (1 - q) * min(1, d.t * 18)], i * 4); } for (const a of ['position', 'col', 'size']) P.m.geometry.attributes[a].needsUpdate = true; } }
  const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
  function splash(x, z, k = 1, vz = 0) { const y = height(x, z); for (let i = 0, n = floor(26 * min(k, 2.6)); i < n; i++) { const a = rnd(TAU), r = rnd(.2, 1) * k; puff('spray', x + cos(a) * r * .5, y + .1, z + sin(a) * r * .5, cos(a) * r * 2.6, rnd(3, 8.5) * sqrt(k), sin(a) * r * 2.6 + vz, { life: rnd(.6, 1.35), s: rnd(.10, .34) * sqrt(k), g: 15, a: rnd(.25, .6), c: [.52, .63, .63], grow: .8 }); } for (let i = 0; i < 6 * k; i++) puff('spray', x + rnd(-k, k), y + .5, z + rnd(-k, k), rnd(-1, 1), rnd(.6, 2.6), vz * .6, { life: rnd(.6, 1.1), s: rnd(.7, 1.4) * min(k, 1.6), a: .10, c: [.45, .56, .56], grow: 1.3, drag: 1 }); addFoam(x, z, .8 * k, { grow: 3.4 * k, life: 1.7, kind: 1, a: .9 }); addFoam(x, z, 1.3 * k, { grow: .9 * k, life: 2.2, a: .9 }); }
  function burst(x, y, z, k = 1) { for (let i = 0; i < 34 * k; i++) { const a = rnd(TAU), e = rnd(-.3, 1.3), s = rnd(2, 10) * sqrt(k); puff('fire', x, y, z, cos(a) * cos(e) * s, sin(e) * s + 2, sin(a) * cos(e) * s, { life: rnd(.35, .95), s: rnd(.4, 1.5) * k, drag: 2.6, g: -1.5, a: .85, c: [1.9, .95, .28], c2: [.8, .10, .01] }); } for (let i = 0; i < 26 * k; i++) { const a = rnd(TAU), s = rnd(4, 13); puff('fire', x, y, z, cos(a) * s, rnd(2, 12), sin(a) * s, { life: rnd(.5, 1.3), s: rnd(.07, .17), g: 13, a: 1, c: [2.2, 1.2, .4], c2: [1.3, .3, .04] }); } for (let i = 0; i < 9 * k; i++) puff('spray', x + rnd(-1, 1), y + rnd(1), z + rnd(-1, 1), rnd(-1, 1), rnd(1.5, 4), rnd(-1, 1), { life: rnd(1.2, 2.2), s: rnd(1.6, 3) * k, a: .32, c: [.05, .045, .045], grow: 1.6, drag: .8 }); }
  function flame(x, y, z, k = 1, vz = 0) { puff('fire', x + rnd(-.12, .12) * k, y, z + rnd(-.12, .12) * k, rnd(-.3, .3), rnd(1.4, 2.8) * k, rnd(-.3, .3) + vz, { life: rnd(.25, .5), s: rnd(.45, .85) * k, a: .55, c: [1.8, .85, .24], c2: [.9, .12, .01] }); }

  /* ---------- pearls ---------- */
  const pearls = { max: 140 };
  function makePearls() { pearls.m = new T.InstancedMesh(new T.SphereGeometry(.36, 16, 12), MAT.pearl, pearls.max); pearls.m.frustumCulled = false; pearls.m.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(pearls.m); const g = new T.BufferGeometry(); pearls.g = new Float32Array(pearls.max * 3); g.setAttribute('position', new T.BufferAttribute(pearls.g, 3).setUsage(T.DynamicDrawUsage)); pearls.h = new T.Points(g, new T.PointsMaterial({ map: TEX.dot, size: 2.7, color: new T.Color(1, .74, .36), fog: false, transparent: true, opacity: .75, depthWrite: false, blending: T.AdditiveBlending })); pearls.h.frustumCulled = false; scene.add(pearls.h); }
  const M4 = new T.Matrix4();
  function drawPearls(list) { const n = min(list.length, pearls.max); for (let i = 0; i < n; i++) { const p = list[i]; M4.makeScale(p.s || 1, p.s || 1, p.s || 1); M4.setPosition(p.x, p.y, p.z); pearls.m.setMatrixAt(i, M4); pearls.g.set([p.x, p.y, p.z], i * 3); } pearls.m.count = n; pearls.m.instanceMatrix.needsUpdate = true; pearls.h.geometry.setDrawRange(0, n); pearls.h.geometry.attributes.position.needsUpdate = true; }

  /* ---------- light, mood and set-up ---------- */
  const mood = { from: NIGHTS[0], to: NIGHTS[0], k: 1, now: null };
  function setMood(m, fast) { mood.from = mood.now || m; mood.to = m; mood.k = fast ? 1 : 0; }
  function stepMood(dt) { mood.k = min(1, mood.k + dt / 2.2); const a = mood.from, b = mood.to, k = smooth(0, 1, mood.k), mix = q => a[q].map((v, i) => lerp(v, b[q][i], k)); const n = mood.now = { hor: mix('hor'), zen: mix('zen'), deep: mix('deep'), moon: mix('moon'), fog: lerp(a.fog, b.fog, k), amp: lerp(a.amp, b.amp, k) }; U.uHor.value.setRGB(...n.hor); U.uZen.value.setRGB(...n.zen); U.uDeep.value.setRGB(...n.deep); U.uMoonC.value.setRGB(...n.moon); U.uFog.value = n.fog; sea.amp = U.uAmp.value = n.amp;
    const fl = U.uFlash.value; scene.fog.color.setRGB(...n.hor.map((v, i) => v + fl * [.3, .34, .42][i])); scene.fog.density = n.fog * .96; moonLight.color.setRGB(...n.moon); moonLight.intensity = 3.1 + fl * 6; hemi.color.setRGB(...n.hor.map(v => v * 4.4 + .04)); hemi.groundColor.setRGB(...n.deep.map(v => v * 9)); hemi.intensity = 1.15 + fl * 3; fillLight.intensity = .62 + fl; }
  function init(el) {
    R = new T.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' }); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.32;
    scene = new T.Scene(); scene.fog = new T.FogExp2(0, .01); cam = new T.PerspectiveCamera(60, 1, .3, 900);
    makeTextures(); makeMaterials(); for (const k in MODELS) MESH[k] = unpack(MODELS[k]); makeSea(); makeRocks(); makeProps(); makeFoam(); makePool('spray', 700, T.NormalBlending); makePool('fire', 420, T.AdditiveBlending); makePearls();
    moonLight = new T.DirectionalLight(0xffffff, 3); moonLight.position.set(3.4, 5.2, -8); scene.add(moonLight, moonLight.target); fillLight = new T.DirectionalLight(new T.Color(.55, .75, .85), .6); fillLight.position.set(-4, 6, 9); scene.add(fillLight, fillLight.target); hemi = new T.HemisphereLight(0xffffff, 0, 1); scene.add(hemi);
    lamp = new T.PointLight(new T.Color(1, .56, .22), 17, 60, 1.15); scene.add(lamp); fireLight = new T.PointLight(new T.Color(1, .45, .12), 0, 60, 1.5); scene.add(fireLight); face = new T.PointLight(new T.Color(.85, .95, .75), 0, 46, 1.3); scene.add(face); stepMood(0);
  }
  const fire = { k: 0 };
  function flash(x, y, z, k = 1) { fireLight.position.set(x, y, z); fire.k = max(fire.k, k); }
  function step(dt, t) { sea.t = U.uT.value = t; stepMood(dt); fire.k *= exp(-dt * 4.2); if (fire.k < .004) fire.k = 0; fireLight.intensity = fire.k * 420; U.uFire.value.set(fireLight.position.x, fireLight.position.y, fireLight.position.z, fire.k * 1.6); stepFoam(dt); stepPools(dt); }
  function light(x, y, z, k) { lamp.position.set(x, y, z); lamp.intensity = 17 * k; U.uLamp.value.set(x, y, z); U.uLampK.value = k; }
  function size(w, h, dpr) { R.setPixelRatio(dpr); R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 66 : 50; cam.updateProjectionMatrix(); const H = h * dpr / (2 * Math.tan(cam.fov * PI / 360)); for (const k in pools) pools[k].m.material.uniforms.uH.value = H; }
  function render(x, z) { water.position.set(Math.round(x), 0, Math.round(z / 2) * 2); R.render(scene, cam); }
  /* his hand: curl 0 is open, 1 is a fist */
  function curl(h, k, spread = 0) { for (let f = 0; f < 4; f++) for (let j = 0; j < 3; j++) { const b = h.B[2 + f * 3 + j]; b.rotation.x = k * [.75, 1.15, .8][j] + (j ? 0 : .06); if (!j) b.rotation.z = (1.5 - f) * -spread * .12; } h.B[14].rotation.set(k * .3, k * -.5, k * .35); h.B[15].rotation.set(k * .2, 0, k * .6); h.B[16].rotation.set(0, 0, k * .6); }
  return { EYE, init, step, faceLight(x, y, z, k) { face.position.set(x, y, z); face.intensity = k; }, render, size, light, flash, sea, height, U, NIGHTS, DAWN, setMood, creature, limb, POSE, makeBoat, LAMPS, SEATS, glow, get rocks() { return ROCKS; }, get jar() { return jarGeo; }, get wreck() { return wreckGeo; }, MAT, TEX, addFoam, puff, splash, burst, flame, drawPearls, curl, get scene() { return scene; }, get cam() { return cam; }, get renderer() { return R; }, clamp, lerp, smooth, rnd, hash };
})();
