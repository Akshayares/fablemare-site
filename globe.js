/* Fablemare folklore globe: a golden digital sphere in WebGL2. No libraries, everything served from this site.
   If WebGL2 is missing or fails, the flat map in the page stays in place. */
(() => {
  const map = document.querySelector('#atlas .map'), panel = document.querySelector('#atlas-panel');
  if (!map || !panel || !window.FablemareAtlas) return;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return;

  const RAD = Math.PI / 180, TAN = Math.tan(17.5 * RAD);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const wrap = d => ((d + 540) % 360 + 360) % 360 - 180;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

  /* where the camera goes: r is the distance to the ground in Earth radii */
  const HOME = { lon: 47, lat: 22, r: 2.95 };
  const VIEWS = {
    gulf: { lon: 52.6, lat: 25.3, r: .4 },
    umm: { lon: 55.17, lat: 25.14, r: .04, head: 38 },
    bud: { lon: 52.2, lat: 26.1, r: .13, head: -30 },
    guest: { lon: 54.2, lat: 23.1, r: .075, head: 0 }
  };
  const NAMES = { umm: 'Umm Al Duwais', bud: 'Bu Darya', guest: 'The Guest' };
  const PINS = { umm: [55.14, 25.1], bud: [52.25, 26.2], guest: [54.2, 22.93] };
  const LABELS = [
    ['Arabian Gulf', 51.2, 27.3, .1, 1.1, 1], ['Gulf of Oman', 58.6, 24.9, .1, .9, 1], ['Arabian Sea', 63, 16, .3, 2.2, 1], ['Indian Ocean', 75, -8, 1.2, 4, 1],
    ['Dubai', 55.3, 25.24, .012, .42], ['Abu Dhabi', 54.4, 24.42, .012, .5], ['Doha', 51.5, 25.29, .012, .5], ['Manama', 50.57, 26.21, .012, .5],
    ['Kuwait City', 47.98, 29.37, .012, .7], ['Muscat', 58.4, 23.59, .012, .7], ['Riyadh', 46.7, 24.7, .012, .7], ['Sharjah', 55.41, 25.36, .004, .06],
    ['Palm Jumeirah', 55.135, 25.118, .004, .02], ['Jebel Ali', 55.03, 25.0, .004, .05], ['Al Ain', 55.75, 24.2, .02, .16], ['Liwa', 53.78, 23.13, .004, .16],
    ['Ras Al Khaimah', 55.95, 25.79, .02, .16], ['Empty Quarter', 51.5, 20.8, .05, .8]
  ];
  /* finer coastlines: west, east, south, north, and the closest useful distance there */
  const PATCH = [
    { src: 'gulf-field', b: [44, 62, 20, 32], min: .02 },
    { src: 'uae-field', b: [54.7, 55.7, 24.75, 25.55], min: .009, key: 'umm' }
  ];

  /* ---------- shader: one ray per pixel against a unit sphere ---------- */
  const VS = '#version 300 es\nin vec2 p;out vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}';
  const FS = `#version 300 es
precision highp float;precision highp sampler2D;
in vec2 v;out vec4 o;
uniform vec3 eye,fw,rt,up,cE,cN,cU;uniform vec2 lens;uniform float cc,lat0,lon0,far,px,zoom,time;
uniform sampler2D tE,t0,t1,t2;uniform vec4 b0,b1;uniform vec4 on;uniform vec3 pin[3];
const float DEG=57.2957795;
const vec3 AMBER=vec3(.62,.36,.10),GOLD=vec3(.96,.73,.36),HOT=vec3(1.,.93,.74);
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return noise(p)*.55+noise(p*2.1+7.)*.3+noise(p*4.3+3.)*.15;}
/* signed distance to the coast in degrees, below zero on land. g is (longitude from camera, latitude) in degrees */
/* a fine field only knows distances up to R; past that keep the coarse distance with the fine sign */
float refine(float d,float f,float R,float a){float k=smoothstep(.7,.95,abs(f)/R);return mix(d,mix(f,(f<0.?-1.:1.)*max(abs(d),R),k),a);}
float coast(vec2 g){
 float d=(textureLod(tE,vec2((lon0*DEG+g.x)/360.+.5,.5-g.y/180.),0.).r-.5)*2.46;
 vec2 q=(g-b0.xy)/b0.zw,e=min(q,1.-q);float a=smoothstep(0.,.05,min(e.x,e.y))*on.y;
 if(a>0.)d=refine(d,(textureLod(t0,vec2(q.x,1.-q.y),0.).r-.5)*.423,.2115,a);
 q=(g-b1.xy)/b1.zw;e=min(q,1.-q);a=smoothstep(0.,.06,min(e.x,e.y))*on.z;
 if(a>0.){float f=(textureLod(t1,vec2(q.x,1.-q.y),0.).r-.5)*.078;d=refine(d,f,.039,a);}
 return d;}
vec2 power(vec2 g){return textureLod(t2,vec2((lon0*DEG+g.x)/360.+.5,.5-g.y/180.),0.).rg;}
/* one lattice of light points with spacing s degrees */
vec3 points(vec2 g,float s,float pd){
 float row=floor(g.y/s),la=(row+.5)*s,c=cos(la/DEG),n=max(floor(360.*c/s),1.);
 float u=(lon0*DEG+g.x)/360.*n,k=floor(u),lo=(k+.5)/n*360.-lon0*DEG;
 vec2 m=vec2(lo,la);float sd=coast(m);if(sd>0.)return vec3(0.);
 vec2 e=power(m);float h=hash(vec3(mod(k,977.),row,3.)),tw=.72+.28*sin(time*(1.+h*2.5)+h*40.);
 float edge=exp(sd/(s*1.6)),pw=.20+e.g*.55+e.r*1.7+edge*.55;pw*=tw*(h>.985?2.4:1.);
 float d=length(vec2((g.x-lo)*c,g.y-la)),rad=s*(.17+.13*min(pw,1.4));
 float a=smoothstep(rad+pd,rad-pd*.6,d)+exp(-d*d/(s*s*.12))*.28*pw;
 return mix(mix(AMBER,GOLD,clamp(pw*1.1,0.,1.)),HOT,clamp(pw-.95,0.,1.))*a*pw;}
vec3 surface(vec3 p,float t,float ndv,float detail){
 float x=dot(p,cE),y=dot(p,cN),z=dot(p,cU),sl=sin(lat0),cl=cos(lat0),eq=z*cl-y*sl;
 vec2 g=vec2(atan(x,eq),atan(z*sl+y*cl,length(vec2(x,eq))))*DEG;
 float pd=t*px*DEG/max(ndv,.22),S=log2(max(t,.004)*mix(.46,.33,far)),L=floor(S),f=smoothstep(.15,.85,S-L);
 vec3 c=points(g,exp2(L),pd)*(1.-f)+points(g,exp2(L+1.),pd)*f;
 float sd=coast(g),w=pd*1.1;
 c+=GOLD*(exp(-sd*sd/(w*w))*.85+exp(-abs(sd)/(pd*7.))*.22);
 /* energy running along the coast */
 float run=pow(noise(p*mix(60.,7.,far)+vec3(0.,0.,time*.35)),5.);c+=HOT*run*exp(-abs(sd)/(pd*3.))*2.2;
 if(detail>.5){
  float gs=exp2(L+3.);vec2 q=vec2(lon0*DEG+g.x,g.y)/gs,k=abs(fract(q-.5)-.5)*gs/pd;
  c+=AMBER*(1.-min(min(k.x,k.y),1.))*.16;
  /* wave of light sweeping round the sphere */
  float sw=fract((lon0*DEG+g.x+g.y*.35)/360.-time*.045),band=exp(-(1.-sw)*22.);
  c*=1.+band*1.5*far;c+=GOLD*band*.07*far;
  for(int i=0;i<3;i++){float d=length(p-pin[i]);if(d<zoom*.4){for(int j=0;j<2;j++){float a=fract(time*.22+float(i)*.31+float(j)*.5),R=a*zoom*.3;
   c+=GOLD*exp(-pow((d-R)/(t*px*1.6),2.))*(1.-a)*(1.-a)*1.1;}
   c+=GOLD*exp(-d/(zoom*.035))*mix(.5,.10,far);}}
 }
 return c;}
vec3 orbit(vec3 d,vec3 N,float R,float sp,float ts){
 float q=dot(d,N),t=-dot(eye,N)/q;if(t<0.)return vec3(0.);
 vec3 p=eye+d*t;float w=t*px/max(abs(q),.4),l=length(p)-R;
 vec3 a=normalize(cross(N,vec3(.3,.2,1.))),b=cross(N,a);float an=fract(atan(dot(p,b),dot(p,a))/6.2831853-time*sp);
 float comet=exp(-(1.-an)*9.)*smoothstep(1.,.985,an),tick=step(.5,fract(an*90.));
 vec3 c=GOLD*exp(-l*l/(w*w*1.3))*(.10+.10*tick+comet*1.3)+HOT*exp(-abs(l)/(w*7.))*exp(-pow((an-.975)*60.,2.))*.6;
 return c*(t>ts?.10:1.);}
void main(){
 vec3 d=normalize(fw+rt*v.x*lens.x+up*v.y*lens.y);
 float b=dot(eye,d),h=b*b-cc;vec3 near=eye-d*min(b,0.);float closest=length(near);
 vec3 col=vec3(.020,.017,.016)*(1.-.5*length(v));
 vec3 s=d*150.,ip=floor(s);float n=hash(ip);
 if(n>.984){vec3 c=ip+.5+(vec3(hash(ip+3.1),hash(ip+7.7),hash(ip+5.3))-.5)*.6;
  col+=GOLD*smoothstep(.13+px*90.,0.,length(s-c))*(n-.984)*50.*(.6+.4*sin(time*2.+n*900.));}
 float ts=1e9;
 if(b<0.){
  /* burning corona */
  float e=max(closest-1.,0.);vec3 q=normalize(near)*3.2;
  float fl=fbm(q+vec3(0.,time*.10,-e*5.+time*.16)),fl2=fbm(q*2.3-vec3(time*.2,0.,e*9.));
  float hal=exp(-e/mix(.010,.034,far))*.75+exp(-e/mix(.02,.15,far))*pow(fl,1.7)*1.25*mix(.5,1.,far);
  col+=(mix(AMBER,GOLD,fl)*hal+HOT*exp(-e/mix(.003,.008,far))*(.25+fl2*.8))*step(h,0.);
 }
 if(h>0.&&b<0.){
  float q=sqrt(h);ts=cc/(-b+q);vec3 p=eye+d*ts;float ndv=clamp(-dot(p,d),0.,1.);
  vec3 body=vec3(.024,.019,.014)+AMBER*.05*fbm(p*4.+time*.08);
  if(far>.02){float t2=-b+q;vec3 k=eye+d*t2;body+=surface(k,t2,ndv,0.)*.045*far;}
  body+=surface(p,ts,ndv,1.);
  float rim=pow(1.-ndv,mix(5.,3.4,far)),fl=fbm(p*5.-time*.18);
  body+=mix(AMBER,GOLD,rim)*rim*(.30+fl*.7)*mix(.6,.85,far);
  col=body;
 }
 if(far>.01){
  col+=(orbit(d,normalize(vec3(.25,-.35,.9)),1.085,.05,ts)+orbit(d,normalize(vec3(-.55,.2,.8)),1.13,-.035,ts)+orbit(d,normalize(vec3(.75,.55,.45)),1.175,.028,ts)*.7)*far;
 }
 col=1.-exp(-col*1.35);
 o=vec4(col+(hash(vec3(gl_FragCoord.xy,1.))-.5)/255.,1.);
}`;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.bindAttribLocation(prog, 0, 'p'); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('globe', gl.getShaderInfoLog(gl.getAttachedShaders(prog)[1])); return; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = {}; 'eye fw rt up cE cN cU lens cc lat0 lon0 far px zoom time pin tE t0 t1 t2 b0 b1 on'.split(' ').forEach(n => { U[n] = gl.getUniformLocation(prog, n); });
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const maxTex = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), (navigator.deviceMemory || 8) <= 2 ? 2048 : 4096);
  let clock = 8, sway = -1, slow = 0, scale = 1;
  const fade = [0, 0, 0, 0], ready = [false, false, false, false], asked = [];
  const tex = [0, 1, 2, 3].map(i => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(i === 3 ? [0, 0, 0, 255] : [255, 255, 255, 255])); return t;
  });
  gl.uniform1i(U.tE, 0); gl.uniform1i(U.t0, 1); gl.uniform1i(U.t1, 2); gl.uniform1i(U.t2, 3);
  const load = (i, src) => {
    if (asked[i]) return asked[i];
    return asked[i] = new Promise((ok, no) => {
      const im = new Image(); im.onerror = () => { asked[i] = null; no(new Error(src)); };
      im.onload = () => {
        let s = im; const k = maxTex / Math.max(im.width, im.height);
        if (k < 1) { s = document.createElement('canvas'); s.width = Math.round(im.width * k); s.height = Math.round(im.height * k); s.getContext('2d').drawImage(im, 0, 0, s.width, s.height); }
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, s); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, i ? gl.CLAMP_TO_EDGE : gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        ready[i] = true; wake(); ok();
      };
      im.src = '/atlas/' + src + '.webp?v=1';
    });
  };

  /* ---------- camera ---------- */
  const cam = { lon: -60, lat: 12, r: 3.3, head: 0 };
  let W = 1, H = 1, lx = 1, ly = 1, B = null;
  const vec = (lon, lat) => { const a = lon * RAD, b = lat * RAD, c = Math.cos(b); return [c * Math.cos(a), c * Math.sin(a), Math.sin(b)]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const mix = (a, x, b, y, c, z) => [0, 1, 2].map(i => a[i] * x + b[i] * y + c[i] * z);
  const tiltFor = r => (1 - smooth(.08, .9, Math.pow(r, .55))) * 62 * RAD;
  const basis = () => {
    const a = cam.lon * RAD, b = cam.lat * RAD;
    const cU = vec(cam.lon, cam.lat), cE = [-Math.sin(a), Math.cos(a), 0], cN = [-Math.sin(b) * Math.cos(a), -Math.sin(b) * Math.sin(a), Math.cos(b)];
    const h = cam.head * RAD, t = tiltFor(cam.r), O = [0, 0, 0];
    const ahead = mix(cN, Math.cos(h), cE, Math.sin(h), O, 0), rt = mix(cE, Math.cos(h), cN, -Math.sin(h), O, 0);
    const back = mix(cU, Math.cos(t), ahead, -Math.sin(t), O, 0);
    const c = cam.r * cam.r + 2 * cam.r * Math.cos(t); /* |eye|^2 - 1 without losing precision */
    return B = { cU, cE, cN, rt, fw: back.map(v => -v), up: mix(cU, Math.sin(t), ahead, Math.cos(t), O, 0), eye: mix(cU, 1, back, cam.r, O, 0), c };
  };
  const project = (lon, lat) => {
    const p = vec(lon, lat), q = [p[0] - B.eye[0], p[1] - B.eye[1], p[2] - B.eye[2]], z = dot(q, B.fw);
    return { x: (dot(q, B.rt) / z / lx * .5 + .5) * W, y: (.5 - dot(q, B.up) / z / ly * .5) * H, on: z > 0 && dot(p, B.eye) > 1.0 };
  };
  const pick = (x, y) => {
    const u = (x / W * 2 - 1) * lx, v = (1 - y / H * 2) * ly, d = mix(B.fw, 1, B.rt, u, B.up, v), n = Math.hypot(...d).valueOf();
    const e = d.map(k => k / n), b = dot(B.eye, e), h = b * b - B.c;
    if (h <= 0 || b >= 0) return null;
    const t = B.c / (-b + Math.sqrt(h)), p = mix(B.eye, 1, e, t, e, 0);
    return { lon: Math.atan2(p[1], p[0]) / RAD, lat: Math.asin(clamp(p[2], -1, 1)) / RAD };
  };
  const minR = () => {
    let m = .5;
    PATCH.forEach(p => {
      const c = Math.cos(cam.lat * RAD), dx = Math.max(p.b[0] - cam.lon, cam.lon - p.b[1], 0) * c, dy = Math.max(p.b[2] - cam.lat, cam.lat - p.b[3], 0);
      m = Math.min(m, p.min + Math.hypot(dx, dy) * .03);
    });
    return m;
  };
  const settle = () => { cam.lat = clamp(cam.lat, -78, 78); cam.lon = wrap(cam.lon); cam.head = wrap(cam.head); cam.r = clamp(cam.r, minR(), 3.6); };

  /* ---------- page elements ---------- */
  const stage = el('div', 'globe'), layer = el('div', 'globe-layer'), hud = el('div', 'globe-hud'), credit = el('p', 'globe-credit');
  canvas.tabIndex = 0; canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'Interactive globe. Arrow keys move, plus and minus zoom, Escape leaves full screen. The story buttons below fly to each legend.');
  credit.textContent = 'Coastlines and city lights adapted from NASA data and © ESA WorldCover project, containing modified Copernicus Sentinel data (2021)';
  const readout = el('div', 'globe-read'); readout.setAttribute('aria-hidden', 'true');
  const hint = el('div', 'globe-hint', matchMedia('(pointer: coarse)').matches ? 'Tap the globe to explore' : 'Click the globe to explore');
  const icon = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const tool = (name, d, fn) => { const b = el('button'); b.type = 'button'; b.setAttribute('aria-label', name); b.title = name; b.innerHTML = icon(d); b.addEventListener('click', fn); hud.append(b); return b; };
  const bigIcon = '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', smallIcon = '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>';
  const fullBtn = tool('Full screen', bigIcon, () => setFull(!full));
  const compass = tool('Face north', '<path d="M12 3l4 9H8z" fill="currentColor"/><path d="M8 12l4 9 4-9"/>', () => { live(); fly({ ...cam, head: 0 }, 600); });
  tool('Zoom in', '<path d="M12 5v14M5 12h14"/>', () => { live(); fly({ ...cam, r: cam.r * .5 }, 500); });
  tool('Zoom out', '<path d="M5 12h14"/>', () => { live(); fly({ ...cam, r: cam.r * 2 }, 500); });
  tool('Whole globe', '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>', () => { live(); fly({ ...HOME, head: 0 }); });

  const labels = LABELS.map(([t, lon, lat, a, b, sea]) => { const n = el('span', 'globe-label' + (sea ? ' sea' : ''), t); n.setAttribute('aria-hidden', 'true'); layer.append(n); return { n, lon, lat, a, b, w: 0 }; });
  const pins = Array.from(map.querySelectorAll('.pin')).map(n => ({ n, key: n.dataset.key, css: n.style.cssText, home: n.parentNode, up: false, em: n.querySelector('em'), text: n.querySelector('em').textContent, cls: n.className }));
  const cluster = el('button', 'pin cluster'); cluster.type = 'button';
  cluster.innerHTML = '<i>3</i><em aria-hidden="true">Arabian Gulf</em>'; cluster.setAttribute('aria-label', 'The Arabian Gulf, 3 legends. Fly closer.');
  cluster.addEventListener('click', () => go('gulf'));

  const bar = el('div', 'globe-bar'), chips = {};
  [['gulf', 'The Gulf'], ['umm', 'Umm Al Duwais'], ['bud', 'Bu Darya'], ['guest', 'The Guest']].forEach(([k, t]) => {
    const b = el('button', 'chip', t); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => { stopTour(); go(k); }); chips[k] = b; bar.append(b);
  });
  const tourBtn = el('button', 'chip tour', 'Take the tour'); tourBtn.type = 'button'; tourBtn.addEventListener('click', () => tour ? stopTour() : startTour()); bar.prepend(tourBtn);

  /* ---------- movement ---------- */
  let flight = null, vel = null, raf = 0, last = 0, shown = false, active = false, full = false, tour = 0, introDone = false;
  const wake = () => { if (!raf && shown) { last = 0; raf = requestAnimationFrame(frame); } };
  const fly = (to, ms) => {
    vel = null; sway = -1;
    const from = { ...cam }, dLon = wrap(to.lon - from.lon), dLat = to.lat - from.lat, dHead = wrap((to.head || 0) - from.head);
    const r1 = clamp(to.r, .009, 3.6), dist = Math.hypot(dLon * Math.cos(to.lat * RAD), dLat) * RAD;
    const hump = Math.max(0, Math.log(Math.min(dist * 1.3, 2.4) / Math.max(from.r, r1)));
    if (reduce) { Object.assign(cam, { lon: to.lon, lat: to.lat, r: r1, head: to.head || 0 }); settle(); wake(); return; }
    flight = { from, dLon, dLat, dHead, a: Math.log(from.r), z: Math.log(r1), hump, t: 0, ms: ms || clamp(1500 + Math.abs(Math.log(from.r / r1)) * 380 + hump * 500, 1500, 3400) };
    wake();
  };
  const need = key => { if (ready[0]) { load(1, 'gulf-field').catch(() => {}); PATCH.forEach((p, i) => { if (i && (p.key === key || (!key && inside(p)))) load(i + 1, p.src).catch(() => {}); }); } };
  const inside = p => cam.r < .3 && cam.lon > p.b[0] - 1 && cam.lon < p.b[1] + 1 && cam.lat > p.b[2] - 1 && cam.lat < p.b[3] + 1;
  const go = key => { live(); window.FablemareAtlas.show(key); };
  addEventListener('atlas:show', e => {
    const k = e.detail; Object.keys(chips).forEach(c => chips[c].setAttribute('aria-pressed', String(c === k)));
    introDone = true; need(k); fly({ head: 0, ...VIEWS[k] });
  });
  const startTour = () => { live(); const keys = ['umm', 'bud', 'guest', 'gulf']; let i = 0; tourBtn.textContent = 'Stop the tour'; const step = () => { if (i >= keys.length) return stopTour(); go(keys[i++]); tour = setTimeout(step, 7500); }; step(); };
  const stopTour = () => { if (!tour) return; clearTimeout(tour); tour = 0; tourBtn.textContent = 'Take the tour'; };

  /* until the first tap the page scrolls normally over the globe */
  const live = () => { if (!active) { active = true; stage.classList.add('live'); } };
  const rest = () => { if (active && !full) { active = false; stage.classList.remove('live'); } };
  document.addEventListener('pointerdown', e => { if (active && !map.contains(e.target)) rest(); });

  /* full screen fills the window; the phone's Back button closes it */
  const wrapEl = map.closest('.atlas');
  const setFull = (v, fromBack) => {
    if (v === full) return; full = v;
    document.documentElement.classList.toggle('atlas-full', v); wrapEl.classList.toggle('full', v);
    fullBtn.innerHTML = icon(v ? smallIcon : bigIcon); fullBtn.title = v ? 'Leave full screen' : 'Full screen'; fullBtn.setAttribute('aria-label', fullBtn.title);
    if (v) { live(); history.pushState({ atlas: 1 }, ''); } else if (!fromBack && history.state && history.state.atlas) history.back();
    resize();
  };
  addEventListener('popstate', () => setFull(false, true));
  addEventListener('keydown', e => { if (e.key === 'Escape' && full) setFull(false); });
  panel.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a || !full) return;
    e.preventDefault(); const to = document.querySelector(a.getAttribute('href')); setFull(false);
    setTimeout(() => to && to.scrollIntoView(), 120);
  });

  /* ---------- pointers: drag, pinch, twist, double tap, wheel ---------- */
  const pts = new Map(); let trail = [], pinch = null, moved = 0, tapAt = 0, tapX = 0, tapY = 0;
  const at = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const drag = (p, q) => {
    const a = pick(p.x, p.y), b = pick(q.x, q.y), k = cam.r * ly * 2 / H / RAD, cl = Math.max(.25, Math.cos(cam.lat * RAD));
    const h = cam.head * RAD, dx = q.x - p.x, dy = q.y - p.y, nx = -(dx * Math.cos(h) - dy * Math.sin(h)) * k / cl, ny = (dy * Math.cos(h) + dx * Math.sin(h)) * k;
    let mx = nx, my = ny; const lim = Math.hypot(dx, dy) * k * 3 / cl;
    if (a && b) { mx = clamp(wrap(a.lon - b.lon), -lim, lim); my = clamp(a.lat - b.lat, -lim, lim); }
    cam.lon += mx; cam.lat += my; settle(); basis(); return [mx, my];
  };
  const zoomAt = (f, p) => {
    const a = pick(p.x, p.y); cam.r *= f; settle(); basis();
    if (a && cam.r < 1.4) { const b = pick(p.x, p.y); if (b) { const lim = cam.r * 40; cam.lon += clamp(wrap(a.lon - b.lon), -lim, lim); cam.lat += clamp(a.lat - b.lat, -lim, lim); settle(); basis(); } }
  };
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x) / RAD, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  canvas.addEventListener('pointerdown', e => {
    basis(); flight = vel = null; sway = -1; introDone = true; stopTour(); try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ }
    const p = at(e); p.rot = e.button === 2 || e.ctrlKey; pts.set(e.pointerId, p); if (pts.size === 1) { moved = 0; trail = []; } if (pts.size === 2) { pinch = two(); live(); }
    if (e.pointerType === 'mouse') live();
  });
  canvas.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; const q = at(e); q.rot = p.rot;
    if (!active && e.pointerType === 'touch' && pts.size === 1 && Math.abs(q.y - p.y) >= Math.abs(q.x - p.x)) return; /* a page scroll, not a spin */
    if (pts.size === 1) {
      moved += Math.hypot(q.x - p.x, q.y - p.y);
      if (moved > 5) { live(); if (p.rot) { cam.head += (q.x - p.x) * .4; settle(); } else { const m = drag(p, q); trail.push([e.timeStamp, ...m]); if (trail.length > 6) trail.shift(); } }
      pts.set(e.pointerId, q);
    } else if (pts.size === 2) {
      pts.set(e.pointerId, q); const n = two(); moved = 99;
      drag(pinch, n); zoomAt(clamp(pinch.d / n.d, .5, 2), n); cam.head += -wrap(n.a - pinch.a); settle(); pinch = n;
    }
    wake();
  });
  const up = e => {
    const p = pts.get(e.pointerId); if (!p) return; pts.delete(e.pointerId); trail = pts.size ? [] : trail;
    if (pts.size || e.type === 'pointercancel') return;
    if (moved <= 5) {
      live(); const near = Math.hypot(p.x - tapX, p.y - tapY) < 30;
      if (e.timeStamp - tapAt < 320 && near) { const g = pick(p.x, p.y); if (g) fly({ lon: g.lon, lat: g.lat, r: cam.r * .4, head: cam.head }, 700); tapAt = 0; } else { tapAt = e.timeStamp; tapX = p.x; tapY = p.y; }
    } else if (trail.length > 2 && e.timeStamp - trail[trail.length - 1][0] < 60 && !reduce) {
      const dt = Math.max(16, trail[trail.length - 1][0] - trail[0][0]); vel = [0, 0]; trail.slice(1).forEach(t => { vel[0] += t[1] / dt; vel[1] += t[2] / dt; });
    }
    wake();
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => {
    if (!active && !e.ctrlKey) return;
    const f = Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * (e.ctrlKey ? .01 : .0022));
    if (!full && f > 1 && cam.r > 3.55) return; /* fully zoomed out: let the page scroll */
    e.preventDefault(); flight = vel = null; sway = -1; stopTour(); basis(); zoomAt(f, at(e)); wake();
  }, { passive: false });
  canvas.addEventListener('keydown', e => {
    const s = cam.r * 9, k = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key];
    if (k) fly({ lon: cam.lon + k[0], lat: clamp(cam.lat + k[1], -78, 78), r: cam.r, head: cam.head }, 260);
    else if (e.key === '+' || e.key === '=') fly({ ...cam, r: cam.r * .6 }, 300); else if (e.key === '-') fly({ ...cam, r: cam.r / .6 }, 300); else return;
    live(); stopTour(); e.preventDefault();
  });

  /* ---------- drawing ---------- */
  const resize = () => {
    W = stage.clientWidth || 1; H = stage.clientHeight || 1; const dpr = Math.min(devicePixelRatio || 1, 1.75) * scale;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); lights.width = canvas.width; lights.height = canvas.height; gl.viewport(0, 0, canvas.width, canvas.height);
    const m = Math.min(W, H); lx = TAN * W / m; ly = TAN * H / m; labels.forEach(l => { l.w = 0; }); wake();
  };
  const place = (n, p, vis) => { n.style.visibility = vis ? 'visible' : 'hidden'; if (vis) n.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`; };
  /* arcs of light between the legends, and a beam standing on each one */
  const lights = el('canvas', 'globe-lights'), c2 = lights.getContext('2d'), keys = Object.keys(PINS), P3 = keys.map(k => vec(...PINS[k]));
  const project3 = p => {
    const q = [p[0] - B.eye[0], p[1] - B.eye[1], p[2] - B.eye[2]], z = dot(q, B.fw), h = dot(p, B.eye);
    return { x: (dot(q, B.rt) / z / lx * .5 + .5) * W, y: (.5 - dot(q, B.up) / z / ly * .5) * H, on: z > 0 && h > 1 };
  };
  const stroke = (a, b, w, al, hot) => { c2.lineWidth = w; c2.strokeStyle = `rgba(${hot ? '255,236,190' : '240,186,96'},${al})`; c2.beginPath(); c2.moveTo(a.x, a.y); c2.lineTo(b.x, b.y); c2.stroke(); };
  const drawLights = () => {
    c2.setTransform(1, 0, 0, 1, 0, 0); c2.clearRect(0, 0, lights.width, lights.height); c2.setTransform(lights.width / W, 0, 0, lights.height / H, 0, 0);
    c2.globalCompositeOperation = 'lighter'; c2.lineCap = 'round';
    P3.forEach(p => {
      const h = 1 + Math.min(.16, cam.r * .16), a = project3(p), b = project3(p.map(v => v * h)); if (!a.on) return;
      const g = c2.createLinearGradient(a.x, a.y, b.x, b.y); g.addColorStop(0, 'rgba(255,226,165,.9)'); g.addColorStop(1, 'rgba(210,160,80,0)');
      c2.strokeStyle = g; [[7, .16], [1.6, .9]].forEach(([w, al]) => { c2.globalAlpha = al; c2.lineWidth = w; c2.beginPath(); c2.moveTo(a.x, a.y); c2.lineTo(b.x, b.y); c2.stroke(); }); c2.globalAlpha = 1;
    });
    [[0, 1], [1, 2], [2, 0]].forEach(([i, j], n) => {
      const N = 36, head = (clock * .28 + n * .37) % 1.35; let prev = null;
      for (let k = 0; k <= N; k++) {
        const t = k / N, m = mix(P3[i], 1 - t, P3[j], t, P3[j], 0), l = Math.hypot(...m) / (1 + .018 * Math.sin(Math.PI * t)), q = project3(m.map(v => v / l));
        if (prev && q.on) { const d = head - t, tail = d >= 0 && d < .35 ? 1 - d / .35 : 0; stroke(prev, q, 1.1, .34); if (tail) { stroke(prev, q, 6, tail * .16); stroke(prev, q, 2, tail, true); } }
        prev = q.on ? q : null;
      }
    });
  };
  const overlay = () => {
    const P = pins.map(p => ({ ...p, at: project(...PINS[p.key]) })), a = P[0].at, b = P[1].at;
    const near = Math.hypot(a.x - b.x, a.y - b.y) < 64, c = project(53.6, 25);
    place(cluster, c, near && c.on);
    const used = [];
    if (near && c.on) used.push([c.x - 70, c.y - 24, c.x + 70, c.y + 48]);
    P.forEach(p => { const v = !near && p.at.on && p.at.x > -20 && p.at.x < W + 20 && p.at.y > -20 && p.at.y < H + 20; place(p.n, p.at, v); if (v) used.push([p.at.x - 62, p.at.y - (p.up ? 40 : 22), p.at.x + 62, p.at.y + (p.up ? 22 : 40)]); });
    labels.forEach(l => {
      let v = cam.r > l.a && cam.r < l.b; const p = v && project(l.lon, l.lat); v = v && p.on && p.x > 30 && p.x < W - 30 && p.y > 20 && p.y < H - 20;
      if (v) { l.w = l.w || l.n.offsetWidth; const q = [p.x - l.w / 2 - 6, p.y - 11, p.x + l.w / 2 + 6, p.y + 11]; v = !used.some(u => q[0] < u[2] && q[2] > u[0] && q[1] < u[3] && q[3] > u[1]); if (v) used.push(q); }
      place(l.n, p, v);
    });
    const f = (v, x, y) => Math.abs(v).toFixed(2) + '° ' + (v < 0 ? y : x);
    readout.textContent = `${f(cam.lat, 'N', 'S')}  ${f(cam.lon, 'E', 'W')}`;
    compass.firstChild.style.transform = `rotate(${-cam.head}deg)`;
  };
  gl.uniform3fv(U.pin, new Float32Array(P3.flat()));
  const draw = () => {
    basis();
    ['eye', 'fw', 'rt', 'up', 'cE', 'cN', 'cU'].forEach(k => gl.uniform3fv(U[k], B[k]));
    gl.uniform2f(U.lens, lx, ly); gl.uniform1f(U.cc, B.c); gl.uniform1f(U.lat0, cam.lat * RAD); gl.uniform1f(U.lon0, cam.lon * RAD);
    gl.uniform1f(U.far, smooth(.25, 1.6, cam.r)); gl.uniform1f(U.px, 2 * ly / canvas.height);
    PATCH.forEach((p, i) => gl.uniform4f(U['b' + i], wrap(p.b[0] - cam.lon), p.b[2], p.b[1] - p.b[0], p.b[3] - p.b[2]));
    gl.uniform4fv(U.on, fade); gl.uniform1f(U.zoom, cam.r); gl.uniform1f(U.time, clock); gl.drawArrays(gl.TRIANGLES, 0, 3); drawLights(); overlay();
  };
  const frame = now => {
    raf = 0; const dt = last ? Math.min(50, now - last) : 16; last = now; let busy = !reduce; if (!reduce) clock += dt / 1000;
    if (dt > 42) { if (++slow > 24 && scale > .5) { scale *= .78; slow = 0; resize(); } } else slow = Math.max(0, slow - 1); /* slower phones get fewer pixels */
    if (flight) {
      const f = flight; f.t = Math.min(1, f.t + dt / f.ms); const t = f.t, e = t < .5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2;
      cam.lon = wrap(f.from.lon + f.dLon * e); cam.lat = f.from.lat + f.dLat * e; cam.head = f.from.head + f.dHead * e;
      cam.r = Math.exp(f.a + (f.z - f.a) * e + f.hump * Math.sin(Math.PI * e)); busy = true; if (t >= 1) { flight = null; settle(); if (Math.abs(cam.r - HOME.r) < .01 && !cam.head) sway = 0; }
    } else if (vel) {
      cam.lon += vel[0] * dt; cam.lat += vel[1] * dt; const k = Math.exp(-dt / 320); vel[0] *= k; vel[1] *= k; settle();
      if (Math.hypot(...vel) * dt < cam.r * .004) vel = null; busy = true;
    } else if (sway >= 0 && !reduce) { sway += dt / 1000; cam.lon = wrap(HOME.lon - 16 * Math.sin(sway * .22)); }
    for (let i = 0; i < 4; i++) if (ready[i] && fade[i] < 1) { fade[i] = reduce ? 1 : Math.min(1, fade[i] + dt / 500); busy = true; }
    if (cam.r < 1.2) need();
    draw();
    if (busy && shown) raf = requestAnimationFrame(frame); else last = 0;
  };

  /* ---------- start: swap the flat map for the globe once Earth has loaded ---------- */
  const flat = map.querySelector('.map-canvas');
  canvas.addEventListener('webglcontextlost', () => {
    setFull(false); shown = false; stopTour(); pins.forEach(p => { p.n.style.cssText = p.css; p.n.className = p.cls; p.em.textContent = p.text; p.home.append(p.n); });
    [stage, bar, credit].forEach(n => n.remove()); flat.hidden = false; map.classList.remove('has-globe');
  });
  Promise.all([load(0, 'earth-field'), load(3, 'energy')]).then(() => {
    stage.append(canvas, lights, layer, readout, hint, hud); layer.append(cluster);
    pins.forEach(p => { p.n.style.cssText = ''; p.n.classList.toggle('up', p.up); p.em.textContent = NAMES[p.key]; layer.append(p.n); });
    flat.hidden = true; map.classList.add('has-globe'); map.prepend(stage); stage.after(bar); map.after(credit); map.append(credit);
    const lead = document.querySelector('#atlas .lead'); if (lead) lead.textContent = 'Spin the sphere, dive in, and open a light to see where each story is told.';
    resize(); new ResizeObserver(resize).observe(stage);
    new IntersectionObserver(es => {
      shown = es[0].isIntersecting; if (!shown) { rest(); return; } wake();
      if (!introDone && es[0].intersectionRatio > .35) { introDone = true; fly({ ...HOME, head: 0 }, 2800); }
    }, { threshold: [0, .4] }).observe(stage);
  }).catch(() => {});
})();
