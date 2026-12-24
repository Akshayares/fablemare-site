/* The Fablemare Atlas: a small WebGL2 Earth. No libraries and no outside services: every image comes from /atlas/.
   Stories, countries and undiscovered lights come from stories.js; the panel is drawn by fx.js.
   If WebGL2 is missing or fails, the flat map (or list) already in the page stays in place. */
(() => {
  const map = document.querySelector('.atlas .map'), panel = document.querySelector('#atlas-panel'), db = window.FablemareStories;
  if (!map || !panel || !db || !window.FablemareAtlas) return;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return;

  const RAD = Math.PI / 180, TAN = Math.tan(17.5 * RAD);
  const page = document.body.classList.contains('atlas-page');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const wrap = d => ((d + 540) % 360 + 360) % 360 - 180;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

  const HOME = { lon: 47, lat: 20, r: 2.95 };
  const find = key => db.stories.find(s => s.id === key) || db.countries.find(c => c.id === key);
  const viewOf = key => {
    const f = find(key), u = db.undiscovered.find(x => x.id === key);
    return f ? f.view : u ? { lon: u.at[0], lat: u.at[1], r: .1 } : db.region.view;
  };
  const LABELS = [
    ['Arabian Gulf', 51.2, 27.3, .1, 1.1, 'sea'], ['Gulf of Oman', 58.9, 24.9, .1, .9, 'sea'], ['Arabian Sea', 63, 16, .3, 2.2, 'sea'], ['Indian Ocean', 75, -8, 1.2, 4, 'sea'],
    ...db.countries.map(c => [c.name, ...c.label, .1, .75, 'land']),
    ['Dubai', 55.3, 25.24, .004, .1], ['Abu Dhabi', 54.4, 24.42, .004, .18], ['Doha', 51.5, 25.29, .004, .18], ['Manama', 50.57, 26.21, .004, .1],
    ['Kuwait City', 47.98, 29.37, .004, .18], ['Muscat', 58.4, 23.59, .004, .25], ['Riyadh', 46.7, 24.7, .004, .4], ['Sharjah', 55.41, 25.36, .004, .06],
    ['Palm Jumeirah', 55.135, 25.118, .004, .02], ['Jebel Ali', 55.03, 25.0, .004, .03], ['Al Ain', 55.75, 24.2, .01, .16], ['Liwa', 53.78, 23.13, .004, .1],
    ['Ras Al Khaimah', 55.95, 25.79, .02, .1], ['Empty Quarter', 51.5, 20.8, .05, .6]
  ];
  /* sharper areas: west, east, south, north and the closest useful distance there */
  const PATCH = [
    { b: [44, 62, 20, 32], min: .05, files: [[3, 'gulf-land'], [4, 'gulf-field']] },
    { b: [54.7, 55.7, 24.75, 25.55], min: .011, files: [[5, 'uae-land'], [6, 'uae-field']] },
    { b: [53.65, 54.75, 22.4, 23.4], min: .013, files: [[7, 'guest-land']] }
  ];

  /* ---------- shader: one ray per pixel against a unit sphere ---------- */
  const VS = '#version 300 es\nin vec2 p;out vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}';
  const FS = `#version 300 es
precision highp float;precision highp sampler2D;
in vec2 v;out vec4 o;
uniform vec3 eye,fw,rt,up,cE,cN,cU;uniform vec2 lens,off;uniform float cc,lat0,lon0,far,px,zoom,time,sel;
uniform sampler2D t0,t1,t2,t3,t4,t5,t6,t7,t8;
uniform vec4 b0,b1,b2,finger,spot;uniform float on[9];
const float DEG=57.2957795;
const vec3 GOLD=vec3(.80,.62,.33),LAMP=vec3(1.,.70,.36),AIR=vec3(.66,.47,.21);
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p,int n){float a=.5,s=0.;for(int i=0;i<5;i++){if(i>=n)break;s+=a*noise(p);p=p*2.03+vec3(11.3,4.7,7.9);a*=.5;}return s;}
float inside(vec2 q,float f){vec2 e=min(q,1.-q);return smoothstep(0.,f,min(e.x,e.y));}
/* a fine field only knows distances up to R; past that keep the coarse distance with the fine sign */
float refine(float d,float f,float R,float a){float k=smoothstep(.7,.95,abs(f)/R);return mix(d,mix(f,(f<0.?-1.:1.)*max(abs(d),R),k),a);}
float isSel(vec2 q){ivec2 s=ivec2(900,600);vec2 u=q*vec2(s)-.5;ivec2 i=ivec2(floor(u));vec2 f=fract(u);
 #define ID(a) (abs(texelFetch(t8,clamp(i+a,ivec2(0),s-1),0).r*12.75-sel)<.3?1.:0.)
 return mix(mix(ID(ivec2(0,0)),ID(ivec2(1,0)),f.x),mix(ID(ivec2(0,1)),ID(ivec2(1,1)),f.x),f.y);}
void main(){
 vec3 d=normalize(fw+rt*(v.x-off.x)*lens.x+up*(v.y-off.y)*lens.y);
 float b=dot(eye,d),h=b*b-cc;vec3 near=eye-d*min(b,0.);float closest=length(near);
 vec3 L=normalize(cU*.30-cE*.78+cN*.52);
 vec3 col=vec3(.0085,.0095,.012);
 /* faint stars, fixed to the sky */
 vec3 s=d*170.,ip=floor(s);float n=hash(ip);
 if(n>.982){vec3 c=ip+.5+(vec3(hash(ip+3.1),hash(ip+7.7),hash(ip+5.3))-.5)*.6;
  col+=vec3(.80,.84,.92)*smoothstep(.13+px*110.,0.,length(s-c))*(n-.982)*42.*(.75+.25*sin(time*.8+n*900.));}
 float lit=smoothstep(-.45,.95,dot(normalize(near),L));
 if(b<0.&&h<=0.){float q=max(closest-1.,0.),w=.72+.5*noise(vec3(normalize(near)*3.5+time*.05));
  col+=AIR*(exp(-q/mix(.004,.012,far))*(.10+.62*lit)+exp(-q/mix(.010,.060,far))*(.03+.17*lit)*w);}
 if(h>0.&&b<0.){
  float t=cc/(-b+sqrt(h));vec3 p=eye+d*t;float ndv=clamp(-dot(p,d),0.,1.);
  float x=dot(p,cE),y=dot(p,cN),z=dot(p,cU),sl=sin(lat0),cl=cos(lat0),eq=z*cl-y*sl;
  vec2 g=vec2(atan(x,eq),atan(z*sl+y*cl,length(vec2(x,eq))))*DEG;                  /* degrees, longitude from the camera */
  vec2 e=vec2((lon0*DEG+g.x)/360.+.5,.5-g.y/180.);
  vec2 q0=(g-b0.xy)/b0.zw,q1=(g-b1.xy)/b1.zw,q2=(g-b2.xy)/b2.zw;q0.y=1.-q0.y;q1.y=1.-q1.y;q2.y=1.-q2.y;
  float a0=inside(q0,.09),a1=inside(q1,.09),a2=inside(q2,.09);
  vec3 c=texture(t0,e).rgb;
  c=mix(c,texture(t3,q0).rgb,a0*on[3]);c=mix(c,texture(t5,q1).rgb,a1*on[5]);c=mix(c,texture(t7,q2).rgb,a2*on[7]);
  /* distance to the coast and to a border, in degrees */
  float sd=(textureLod(t1,e,0.).r-.5)*2.46,bd=9.;
  vec2 f0=textureLod(t4,q0,0.).rg;
  if(a0*on[4]>0.){sd=refine(sd,(f0.r-.5)*.423,.2115,a0*on[4]);bd=mix(9.,f0.g*.2115,step(.5,a0*on[4]));}
  if(a1*on[6]>0.)sd=refine(sd,(textureLod(t6,q1,0.).r-.5)*.078,.039,a1*on[6]);
  float pd=t*px*DEG/max(ndv,.2),land=smoothstep(pd,-pd,sd),lum=dot(c,vec3(.3,.5,.2));
  /* the grade: charcoal land with only a breath of its own colour, ink-navy sea */
  float relief=pow(clamp(lum*2.1,0.,1.4),1.55);
  vec3 ground=vec3(.215,.222,.235)*relief+c*vec3(1.05,.92,.78)*relief*.42;
  vec3 sea=vec3(.0085,.0090,.0095)+dot(c,vec3(.2,.4,.4))*vec3(.150,.150,.140);
  c=mix(sea,ground,land);lum=relief*.3;
  float day=smoothstep(-.22,1.,dot(p,L));vec2 m0=(v-off)*lens/.3153;
  /* close up, a pool of light rests on the place being told and the rest falls away */
  float shade=mix(.36+1.30*exp(-dot(m0,m0)*.95),.12+2.4*day,far),known=mix(on[3]*smoothstep(1.14,.66,length(q0*2.-1.)+(fbm(p*9.,2)-.37)*.45),1.,far);
  shade*=mix(.30,1.,known);
  /* a lantern under the finger or mouse brings the ground out of the dark */
  float k=length(p-finger.xyz)/(zoom*mix(.26,.13,far)),lamp=exp(-k*k)*finger.w;
  c*=1.45*shade*(1.+lamp*1.5);c+=LAMP*lamp*(.010+lum*.42)*mix(.4,1.,land);
  /* the lantern of the open story warms the ground around it */
  float g0=length(p-spot.xyz)/(zoom*.30),fl=exp(-g0*g0*1.6)*spot.w*(1.+.10*sin(time*2.3)+.06*sin(time*5.1));
  c+=LAMP*fl*(.018+lum*.85)*mix(.35,1.,land);
  /* moonlight on the water */
  vec3 H=normalize(L-d);c+=vec3(.86,.68,.40)*pow(max(dot(p,H),0.),46.)*.13*(1.-land)*far;
  /* city lights, strongest on the dark side */
  float cl2=textureLod(t2,e,far*1.2).r;
  c+=LAMP*cl2*mix((.16+lum*2.2)*smoothstep(.012,.16,zoom),1.25*(1.02-day),far)*.75;
  /* aged gold coastline */
  float w=pd*mix(.85,.75,far);
  c+=GOLD*(exp(-sd*sd/(w*w))*mix(.44,.16+.55*day,far)*mix(.45,1.,known)+exp(-abs(sd)/(pd*6.))*mix(.055,.02+.07*day,far))*(1.+lamp*.8);
  /* borders of the Gulf countries, and the chosen one glows */
  float show=smoothstep(1.4,.7,zoom),chosen=0.,edge=0.;
  if(sel>.5&&a0*on[8]>0.){chosen=isSel(q0);vec2 m=vec2(max(pd*3.,.03))/b0.zw;
   edge=max(chosen,max(max(isSel(q0+vec2(m.x,0.)),isSel(q0-vec2(m.x,0.))),max(isSel(q0+vec2(0.,m.y)),isSel(q0-vec2(0.,m.y)))));}
  c+=GOLD*exp(-bd*bd/(w*w))*.17*show*land*known*smoothstep(.0,.10,zoom);
  c+=GOLD*(chosen*.045+edge*(exp(-min(abs(sd),bd)/(pd*7.))*.22+exp(-pow(min(abs(sd),bd)/(w*1.25),2.))*.42))*show*smoothstep(.025,.12,zoom);
  /* clouds high up, thin drifting fog down low */
  if(far>.02){float a=time*.0045;vec3 q=vec3(p.x*cos(a)-p.y*sin(a),p.x*sin(a)+p.y*cos(a),p.z*1.7);
   float m=fbm(q*2.3+fbm(q*4.1+3.,3)*1.5,5),cd=smoothstep(.47,.74,m)*.55*far;
   c=mix(c,vec3(.275,.265,.245)*(.05+1.1*day),cd);}
  if(far<.98){float sc=exp2(floor(log2(1.9/zoom))),mixs=fract(log2(1.9/zoom));vec3 dr=vec3(time*.035,time*.02,0.);
   float m=mix(fbm(p*sc+dr,4),fbm(p*sc*2.+dr,4),mixs),dist=smoothstep(1.05,3.4,t/zoom);
   float fa=(smoothstep(.40,.72,m)*mix(.16+.35*(1.-known),.55,dist)+dist*.25)*(1.-far)*(1.-lamp*.7);
   c=mix(c,vec3(.044,.043,.041),fa);}
  float rim=pow(1.-ndv,mix(5.5,3.6,far));
  c+=AIR*rim*mix(.10,.10+.55*lit*lit,far);
  col=c;
 }
 vec2 vg=v*v;col*=1.-.26*smoothstep(.5,2.,vg.x+vg.y);
 col=1.-exp(-col*1.25);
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
  const U = {}; 'eye fw rt up cE cN cU lens off cc lat0 lon0 far px zoom time sel finger spot b0 b1 b2 on t0 t1 t2 t3 t4 t5 t6 t7 t8'.split(' ').forEach(n => { U[n] = gl.getUniformLocation(prog, n); });
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const maxTex = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), (navigator.deviceMemory || 8) <= 2 ? 2048 : 4096);
  const N = 9, fade = new Float32Array(N), ready = Array(N).fill(false), asked = [];
  const tex = ready.map((_, i) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    gl.uniform1i(U['t' + i], i); return t;
  });
  const load = (i, src) => asked[i] || (asked[i] = new Promise((ok, no) => {
    const im = new Image(); im.onerror = () => { asked[i] = null; no(new Error(src)); };
    im.onload = () => {
      let s = im; const k = maxTex / Math.max(im.width, im.height), ids = i === 8;
      if (k < 1) { s = document.createElement('canvas'); s.width = Math.round(im.width * k); s.height = Math.round(im.height * k); s.getContext('2d').drawImage(im, 0, 0, s.width, s.height); }
      if (ids) { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); idMap = x.getImageData(0, 0, c.width, c.height); }
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, s); if (!ids) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, ids ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, ids ? gl.NEAREST : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, i < 3 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso && !ids) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      ready[i] = true; wake(); ok();
    };
    im.src = '/atlas/' + src + (i === 8 ? '.png' : '.webp') + '?v=1';
  }));
  const quiet = (i, src) => load(i, src).catch(() => {});
  let idMap = null;
  const countryAt = g => {
    if (!idMap || !g) return null; const b = PATCH[0].b, x = Math.floor((g.lon - b[0]) / (b[1] - b[0]) * idMap.width), y = Math.floor((b[3] - g.lat) / (b[3] - b[2]) * idMap.height);
    if (x < 0 || y < 0 || x >= idMap.width || y >= idMap.height) return null;
    const n = Math.round(idMap.data[(y * idMap.width + x) * 4] / 20); return db.countries.find(c => c.n === n) || null;
  };

  /* ---------- camera ---------- */
  const cam = { lon: page ? HOME.lon : -40, lat: page ? HOME.lat : 12, r: page ? HOME.r : 3.3, head: 0 };
  const off = { x: 0, y: 0, tx: 0, ty: 0 }; /* slides the scene aside for the panel */
  let W = 1, H = 1, lx = 1, ly = 1, B = null, clock = 40;
  const vec = (lon, lat) => { const a = lon * RAD, b = lat * RAD, c = Math.cos(b); return [c * Math.cos(a), c * Math.sin(a), Math.sin(b)]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const mix = (a, x, b, y, c, z) => [0, 1, 2].map(i => a[i] * x + b[i] * y + c[i] * z);
  const tiltFor = r => (1 - smooth(.08, .9, Math.pow(r, .55))) * 60 * RAD;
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
    return { x: ((dot(q, B.rt) / z / lx + off.x) * .5 + .5) * W, y: (.5 - (dot(q, B.up) / z / ly + off.y) * .5) * H, on: z > 0 && dot(p, B.eye) > 1.0 };
  };
  const pick = (x, y) => {
    const u = (x / W * 2 - 1 - off.x) * lx, v = (1 - y / H * 2 - off.y) * ly, d = mix(B.fw, 1, B.rt, u, B.up, v), n = Math.hypot(...d);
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
  const stage = el('div', 'globe' + (page ? ' live' : '')), layer = el('div', 'globe-layer'), hud = el('div', 'globe-hud'), credit = el('p', 'globe-credit');
  canvas.tabIndex = 0; canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'Interactive globe. Arrow keys move, plus and minus zoom. The story buttons fly to each legend.');
  credit.textContent = 'Artwork adapted from NASA imagery, Natural Earth and © ESA WorldCover project, containing modified Copernicus Sentinel data (2021)';
  const hint = el('div', 'globe-hint', coarse ? 'Touch the globe' : 'Click the globe to explore');
  const icon = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const tool = (name, d, fn) => { const b = el('button'); b.type = 'button'; b.setAttribute('aria-label', name); b.title = name; b.innerHTML = icon(d); b.addEventListener('click', () => { stopTour(); live(); fn(); }); hud.append(b); return b; };
  const compass = tool('Face north', '<path d="M12 3l4 9H8z" fill="currentColor"/><path d="M8 12l4 9 4-9"/>', () => scene ? scenes.reset() : fly({ ...cam, head: 0 }, 700));
  tool('Zoom in', '<path d="M12 5v14M5 12h14"/>', () => scene ? zoomScene(.75) : fly({ ...cam, r: cam.r * .5 }, 600));
  tool('Zoom out', '<path d="M5 12h14"/>', () => scene ? zoomScene(1.35) : fly({ ...cam, r: cam.r * 2 }, 600));
  tool('Return to Earth', '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>', () => { setFilter('all'); window.FablemareAtlas.show('gulf'); fly({ ...HOME, head: 0 }); });

  const labels = LABELS.map(([t, lon, lat, a, b, kind]) => { const n = el('span', 'globe-label' + (kind ? ' ' + kind : ''), t); n.setAttribute('aria-hidden', 'true'); layer.append(n); return { n, lon, lat, a, b, w: 0 }; });

  /* Fablemare markers: a lantern. Gold when published, dim with a lock when upcoming, a faint light when undiscovered */
  const lantern = inner => `<svg viewBox="0 0 40 48" width="34" height="41" aria-hidden="true"><path class="frame" d="M20 3 33 22 20 45 7 22z"/><path class="line" d="M20 8.5 29 22 20 38.5 11 22z"/>${inner}</svg>`;
  const flame = '<path class="flame" d="M20 14.5c3.6 4 4.6 6.4 4.6 8.8a4.6 4.6 0 0 1-9.2 0c0-2.400 1-4.800 4.600-8.800z"/>';
  const lock = '<path class="lock" d="M16.200 22h7.600v5.600h-7.600z"/><path class="line" d="M17.600 22v-2.300a2.400 2.400 0 0 1 4.800 0V22"/>';
  const marker = (key, at, cls, html, name, text) => {
    const n = el('button', 'mark ' + cls); n.type = 'button'; n.innerHTML = html; n.setAttribute('aria-label', name); n.setAttribute('aria-pressed', 'false');
    n.append(el('em', '', text)); n.lastChild.setAttribute('aria-hidden', 'true'); layer.append(n);
    n.addEventListener('click', () => { stopTour(); go(key); }); return { n, key, at };
  };
  const marks = [
    ...db.stories.map(s => ({ ...marker(s.id, s.at, s.status, lantern(s.status === 'published' ? flame : lock), s.title + ', ' + s.episode + (s.status === 'published' ? '' : ', premiere soon'), s.title), story: s })),
    ...db.undiscovered.map(u => ({ ...marker(u.id, u.at, 'undiscovered', '<i></i>', 'Undiscovered light', 'Undiscovered'), hidden: true }))
  ];
  const cluster = marker('gulf', [53.6, 25], 'published cluster', lantern(`<text x="20" y="27.500" text-anchor="middle">${db.stories.length}</text>`), 'The Arabian Gulf, ' + db.stories.length + ' legends. Fly closer.', 'Arabian Gulf');

  /* filters */
  const bar = el('div', 'globe-bar'), chips = {}; let filter = 'all';
  const fits = s => filter === 'all' || (filter === 'soon' ? s.status !== 'published' : s.category === filter);
  const setFilter = k => { filter = k; Object.keys(chips).forEach(c => chips[c].setAttribute('aria-pressed', String(c === k))); marks.forEach(m => m.n.classList.toggle('faded', filter !== 'all' && !(m.story && fits(m.story)))); wake(); };
  [['all', 'All stories'], ...Object.entries(db.categories), ...(db.stories.some(s => s.status !== 'published') ? [['soon', 'Coming soon']] : [])].forEach(([k, t]) => {
    const b = el('button', 'chip', t); b.type = 'button'; chips[k] = b; bar.append(b);
    b.addEventListener('click', () => { stopTour(); setFilter(k); const f = db.stories.filter(fits); go(k !== 'all' && f.length === 1 ? f[0].id : 'gulf'); });
  });
  const tourBtn = el('button', 'chip tour', 'Take the tour'); tourBtn.type = 'button'; tourBtn.addEventListener('click', () => tour ? stopTour() : startTour()); bar.append(tourBtn);
  if (!page) { const a = el('a', 'chip enter', 'Enter the full Atlas'); a.href = '/atlas.html'; bar.prepend(a); }

  /* on the home page a small story card opens on the globe itself, because the panel sits below it on a phone */
  const card = el('div', 'globe-card'), order = db.stories.map(s => s.id); card.hidden = true;
  const openCard = key => {
    card.hidden = page || !order.includes(key); if (card.hidden) return;
    const d = window.FablemareAtlas.describe(key), body = el('div', 'txt'), nav = el('div', 'nav-row'); card.innerHTML = '';
    if (d.image) { const im = el('img'); im.src = d.image; im.alt = ''; card.append(im); }
    body.append(el('p', 'kicker' + (d.soon ? ' soon' : ''), d.kicker), el('h4', '', d.title));
    const step = (name, sign, by) => { const b = el('button', '', sign); b.type = 'button'; b.setAttribute('aria-label', name); b.addEventListener('click', () => { stopTour(); go(order[(order.indexOf(key) + by + order.length) % order.length]); }); return b; };
    const a = el('a', 'btn small gold', 'Open story'); a.href = find(key).page;
    nav.append(step('Previous legend', '‹', -1), a, step('Next legend', '›', 1)); body.append(nav); card.append(body);
  };

  /* ---------- movement ---------- */
  let flight = null, vel = null, raf = 0, last = 0, shown = false, active = page, tour = 0, introDone = false, spin = page && !reduce, sel = 0, current = 'gulf';
  let slow = 0, scale = 1;
  let covered = false; /* true while a 3D story scene hides the globe, so the globe can rest */
  const wake = () => { if (!raf && shown && !covered) { last = 0; raf = requestAnimationFrame(frame); } };
  const halt = () => { flight = vel = null; spin = false; introDone = true; };
  const fly = (to, ms) => {
    halt();
    const from = { ...cam }, dLon = wrap(to.lon - from.lon), dLat = to.lat - from.lat, dHead = wrap((to.head || 0) - from.head);
    const r1 = clamp(to.r, .011, 3.6), dist = Math.hypot(dLon * Math.cos(to.lat * RAD), dLat) * RAD;
    const hump = Math.max(0, Math.log(Math.min(dist * 1.3, 2.4) / Math.max(from.r, r1)));
    if (reduce) { Object.assign(cam, { lon: to.lon, lat: to.lat, r: r1, head: to.head || 0 }); settle(); wake(); return; }
    flight = { from, dLon, dLat, dHead, a: Math.log(from.r), z: Math.log(r1), hump, t: 0, ms: ms || clamp(1900 + Math.abs(Math.log(from.r / r1)) * 520 + hump * 650, 1900, 4400) };
    wake();
  };
  const closeTo = (b, lon, lat, m) => lon > b[0] - m && lon < b[1] + m && lat > b[2] - m && lat < b[3] + m;
  /* fetch sharper images only when the camera is heading there */
  const need = (lon, lat, r) => {
    if (!ready[0]) return;
    if (r < 1.5 && closeTo(PATCH[0].b, lon, lat, 12)) { PATCH[0].files.forEach(f => quiet(...f)); quiet(8, 'countries'); }
    PATCH.slice(1).forEach(p => { if (r < .2 && closeTo(p.b, lon, lat, .8)) p.files.forEach(f => quiet(...f)); });
  };
  const aside = () => {
    off.tx = off.ty = 0;
    if (page) { document.body.classList.toggle('has-panel', !panel.hidden); document.body.style.setProperty('--bar', Math.round(bar.offsetHeight + credit.offsetHeight) + 'px'); }
    if (page && document.body.classList.contains('intro')) { if (W > 820) off.tx = .36;
      else { const t = document.querySelector('.atlas-title p:not(.eyebrow)'); off.ty = clamp(1 - 2 * ((t ? t.getBoundingClientRect().bottom - stage.getBoundingClientRect().top : H * .4) + 14 + .415 * W) / H, -.5, 0); } }
    else if (page && !panel.hidden) { if (W > 820) off.tx = -(panel.offsetWidth + 24) / W; else off.ty = Math.min(.62, panel.offsetHeight / H); }
    else if (!card.hidden) off.ty = Math.min(.3, card.offsetHeight / H * .9);
    if (reduce) { off.x = off.tx; off.y = off.ty; }
    if (scene) { const top = page ? 64 : 0, side = page && W > 820 && !panel.hidden ? panel.offsetWidth + 90 : 0, low = page ? (W > 820 ? 0 : panel.offsetHeight) : card.hidden ? 0 : card.offsetHeight + 8; scenes.view({ W, H, x: 0, y: top, w: W - side, h: Math.max(180, H - top - low) }); }
  };

  /* ---------- 3D story scenes (scenes.js): the camera dives from the globe into the place ---------- */
  const view3d = el('canvas', 'globe-scene'), line = el('p', 'globe-line'); view3d.setAttribute('aria-hidden', 'true');
  let scenes = null, scenesAsked = null, scene = null, wanted = null;
  const closeScene = () => { wanted = null; if (!scene) return; scene = null; covered = false; stage.classList.remove('in-scene'); wake(); setTimeout(() => { if (!scene) scenes.close(); }, 900); };
  const loadScenes = () => scenesAsked || (scenesAsked = new Promise(ok => {
    const s = document.createElement('script'); s.src = '/scenes.js?v=1'; s.onerror = () => ok(null); document.body.append(s);
    s.onload = () => { scenes = window.FablemareScenes.create(view3d, { reduce, onLeave: () => { closeScene(); scenes = null; } }); ok(scenes); };
  }));
  const openScene = k => {
    const s = find(k); wanted = null; if (!scenes || !scenes.has(k)) return;
    scene = k; line.textContent = s.line || ''; aside(); scenes.open(k); stage.classList.add('in-scene');
    setTimeout(() => { if (scene === k) covered = true; }, 1000);
  };
  const askScene = k => { wanted = k; loadScenes().then(x => { if (!x || wanted !== k) return; x.warm(k); if (!flight) openScene(k); }); };
  const zoomScene = f => { if (scenes.zoom(f)) go('gulf'); };
  { const p3 = new Map(); let gap = 0;
    view3d.addEventListener('pointerdown', e => { live(); try { view3d.setPointerCapture(e.pointerId); } catch (x) { /* synthetic event */ } p3.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
    view3d.addEventListener('pointermove', e => {
      const p = p3.get(e.pointerId); if (!p || !scene) return; p3.set(e.pointerId, [e.clientX, e.clientY]);
      if (p3.size === 1) scenes.drag(e.clientX - p[0], e.clientY - p[1]);
      else { const [a, b] = [...p3.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; if (gap) zoomScene(clamp(gap / d, .8, 1.25)); gap = d; }
    });
    ['pointerup', 'pointercancel'].forEach(t => view3d.addEventListener(t, e => { p3.delete(e.pointerId); gap = 0; })); }
  const go = key => { live(); window.FablemareAtlas.show(key); };
  addEventListener('atlas:show', e => {
    const k = current = e.detail, v = viewOf(k), c = db.countries.find(x => x.id === k), s = db.stories.find(x => x.id === k);
    document.body.classList.remove('intro'); stage.classList.add('seen');
    marks.forEach(m => m.n.setAttribute('aria-pressed', String(m.key === k)));
    closeScene(); if (s && !fits(s)) setFilter('all');
    if (c) sel = c.n; selOn = !!c; if (s) glow.p = vec(...s.at); glow.to = s ? (s.status === 'published' ? 1 : .45) : 0; if (reduce) glow.k = glow.to; openCard(k); aside(); need(v.lon, v.lat, v.r); fly({ head: 0, ...v }); if (s) askScene(k); else if (k === 'gulf') setTimeout(loadScenes, 2500);
  });
  let selOn = false; const glow = { p: [0, 0, 1], k: 0, to: 0 };
  const startTour = () => {
    setFilter('all'); tourBtn.textContent = 'Stop the tour'; const keys = [...order, 'gulf']; let i = 0;
    const step = () => { const k = keys[i++]; tour = i < keys.length ? setTimeout(step, 17000) : 0; go(k); if (!tour) tourBtn.textContent = 'Take the tour'; }; step();
  };
  const stopTour = () => { if (!tour) return; clearTimeout(tour); tour = 0; tourBtn.textContent = 'Take the tour'; };

  /* on the home page the page scrolls normally over the globe until the first tap */
  const live = () => { stage.classList.add('seen'); if (!active) { active = true; stage.classList.add('live'); } };
  const rest = () => { if (active && !page) { active = false; stage.classList.remove('live'); } };
  document.addEventListener('pointerdown', e => { if (active && !map.contains(e.target)) rest(); });

  /* ---------- pointers: drag, pinch, twist, tap, double tap, wheel ---------- */
  const touch = { p: [0, 0, 1], k: 0, on: 0 };
  const feel = (x, y) => { const g = B && pick(x, y); if (g) touch.p = vec(g.lon, g.lat); touch.on = g ? 1 : 0; wake(); };
  canvas.addEventListener('pointerleave', () => { touch.on = 0; });
  const pts = new Map(); let trail = [], pinch = null, moved = 0, tapAt = 0, tapX = 0, tapY = 0, tapWait = 0;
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
  /* one tap: a country opens; from space, a tap near the Gulf dives in */
  const tapped = (x, y) => {
    basis(); const g = pick(x, y); if (!g) return;
    if (cam.r < 1.25) { const c = countryAt(g); if (c && c.id !== current) go(c.id); } else if (closeTo(PATCH[0].b, g.lon, g.lat, 9)) go('gulf');
  };
  canvas.addEventListener('pointerdown', e => {
    basis(); halt(); stopTour(); try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* synthetic event */ }
    const p = at(e); feel(p.x, p.y); p.rot = e.button === 2 || e.ctrlKey; pts.set(e.pointerId, p);
    if (pts.size === 1) { moved = 0; trail = []; } if (pts.size === 2) { pinch = two(); moved = 99; live(); }
    if (e.pointerType === 'mouse') live();
  });
  canvas.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId), q = at(e); if (pts.size < 2) feel(q.x, q.y); if (!p) return; q.rot = p.rot;
    if (!active && e.pointerType === 'touch' && pts.size === 1 && Math.abs(q.y - p.y) >= Math.abs(q.x - p.x)) return; /* a page scroll, not a spin */
    if (pts.size === 1) {
      moved += Math.hypot(q.x - p.x, q.y - p.y);
      if (moved > 6) { live(); if (p.rot) { cam.head += (q.x - p.x) * .4; settle(); } else { const m = drag(p, q); trail.push([e.timeStamp, ...m]); if (trail.length > 6) trail.shift(); } }
      pts.set(e.pointerId, q);
    } else if (pts.size === 2) {
      pts.set(e.pointerId, q); const n = two();
      drag(pinch, n); zoomAt(clamp(pinch.d / n.d, .5, 2), n); cam.head += -wrap(n.a - pinch.a); settle(); pinch = n;
    }
    wake();
  });
  const up = e => {
    const p = pts.get(e.pointerId); if (!p) return; pts.delete(e.pointerId); if (e.pointerType !== 'mouse') touch.on = 0; trail = pts.size ? [] : trail;
    if (pts.size || e.type === 'pointercancel') return;
    if (moved <= 6) {
      live(); clearTimeout(tapWait);
      if (e.timeStamp - tapAt < 320 && Math.hypot(p.x - tapX, p.y - tapY) < 30) { const g = pick(p.x, p.y); if (g) fly({ lon: g.lon, lat: g.lat, r: cam.r * .4, head: cam.head }, 900); tapAt = 0; }
      else { tapAt = e.timeStamp; tapX = p.x; tapY = p.y; tapWait = setTimeout(() => tapped(p.x, p.y), 330); }
    } else if (trail.length > 2 && e.timeStamp - trail[trail.length - 1][0] < 60 && !reduce) {
      const dt = Math.max(16, trail[trail.length - 1][0] - trail[0][0]); vel = [0, 0]; trail.slice(1).forEach(t => { vel[0] += t[1] / dt; vel[1] += t[2] / dt; });
    }
    wake();
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  stage.addEventListener('wheel', e => { /* on the stage, so it also works over a marker */
    if (!active && !e.ctrlKey) return;
    if (scene) { e.preventDefault(); stopTour(); zoomScene(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * .0012)); return; }
    const f = Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * (e.ctrlKey ? .01 : .0022));
    if (!page && f > 1 && cam.r > 3.55) return; /* fully zoomed out: let the page scroll */
    e.preventDefault(); halt(); stopTour(); basis(); zoomAt(f, at(e)); wake();
  }, { passive: false });
  canvas.addEventListener('keydown', e => {
    const s = cam.r * 9, k = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key];
    if (k) fly({ lon: cam.lon + k[0], lat: clamp(cam.lat + k[1], -78, 78), r: cam.r, head: cam.head }, 300);
    else if (e.key === '+' || e.key === '=') fly({ ...cam, r: cam.r * .6 }, 350); else if (e.key === '-') fly({ ...cam, r: cam.r / .6 }, 350); else return;
    live(); stopTour(); e.preventDefault();
  });
  addEventListener('keydown', e => { if (page && e.key === 'Escape' && !panel.hidden) go('gulf'); });

  /* ---------- drawing ---------- */
  const resize = () => {
    W = stage.clientWidth || 1; H = stage.clientHeight || 1; const dpr = Math.min(devicePixelRatio || 1, 1.75) * scale;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); gl.viewport(0, 0, canvas.width, canvas.height);
    const m = Math.min(W, H); lx = TAN * W / m; ly = TAN * H / m; labels.forEach(l => { l.w = 0; }); aside(); wake();
  };
  const place = (n, p, vis) => { n.style.visibility = vis ? 'visible' : 'hidden'; if (vis) n.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`; };
  const overlay = () => {
    const P = marks.map(m => ({ ...m, q: project(...m.at) })), S = P.filter(m => m.story), c = project(...cluster.at);
    let gap = 1e9; S.forEach((a, i) => S.slice(i + 1).forEach(b => { gap = Math.min(gap, Math.hypot(a.q.x - b.q.x, a.q.y - b.q.y)); }));
    const near = cam.r > .55 && gap < 58, used = []; place(cluster.n, c, near && c.on);
    if (near && c.on) used.push([c.x - 60, c.y - 26, c.x + 60, c.y + 46]);
    P.forEach(m => {
      const v = m.q.on && m.q.x > -20 && m.q.x < W + 20 && m.q.y > -20 && m.q.y < H + 20 && (m.hidden ? cam.r < .62 : !near);
      place(m.n, m.q, v); if (v) used.push(m.hidden ? [m.q.x - 14, m.q.y - 14, m.q.x + 14, m.q.y + 14] : [m.q.x - 56, m.q.y - 24, m.q.x + 56, m.q.y + 44]);
    });
    labels.forEach(l => {
      let v = cam.r > l.a && cam.r < l.b; const p = v && project(l.lon, l.lat); v = v && p.on && p.x > 30 && p.x < W - 30 && p.y > (page ? 84 : 20) && p.y < H - 16;
      if (v) { l.w = l.w || l.n.offsetWidth; const q = [p.x - l.w / 2 - 6, p.y - 11, p.x + l.w / 2 + 6, p.y + 11]; v = !used.some(u => q[0] < u[2] && q[2] > u[0] && q[1] < u[3] && q[3] > u[1]); if (v) used.push(q); }
      place(l.n, p, v);
    });
    compass.firstChild.style.transform = `rotate(${-cam.head}deg)`;
  };
  const draw = () => {
    basis();
    ['eye', 'fw', 'rt', 'up', 'cE', 'cN', 'cU'].forEach(k => gl.uniform3fv(U[k], B[k]));
    gl.uniform2f(U.lens, lx, ly); gl.uniform2f(U.off, off.x, off.y); gl.uniform1f(U.cc, B.c); gl.uniform1f(U.lat0, cam.lat * RAD); gl.uniform1f(U.lon0, cam.lon * RAD);
    gl.uniform1f(U.far, smooth(.3, 1.7, cam.r)); gl.uniform1f(U.px, 2 * ly / canvas.height); gl.uniform1f(U.zoom, cam.r); gl.uniform1f(U.time, clock);
    gl.uniform1f(U.sel, selOn ? sel : 0); gl.uniform4f(U.finger, ...touch.p, touch.k); gl.uniform4f(U.spot, ...glow.p, glow.k);
    PATCH.forEach((p, i) => gl.uniform4f(U['b' + i], wrap(p.b[0] - cam.lon), p.b[2], p.b[1] - p.b[0], p.b[3] - p.b[2]));
    gl.uniform1fv(U.on, fade); gl.drawArrays(gl.TRIANGLES, 0, 3); overlay();
  };
  const frame = now => {
    raf = 0; if (covered) { last = 0; return; }
    const moving = flight || vel || pts.size;
    if (last && !moving && now - last < 30) { raf = requestAnimationFrame(frame); return; } /* half speed while idle saves battery */
    const dt = last ? Math.min(50, now - last) : 16; last = now; let busy = !reduce; if (!reduce) clock += dt / 1000;
    if (dt > (moving ? 36 : 44)) { if (++slow > 24 && scale > .5) { scale *= .78; slow = 0; resize(); } } else slow = Math.max(0, slow - 1); /* slower phones get fewer pixels */
    touch.k += (touch.on - touch.k) * (1 - Math.exp(-dt / (touch.on ? 140 : 600))); if (Math.abs(touch.on - touch.k) > .01) busy = true;
    const ease = 1 - Math.exp(-dt / 420); glow.k += ((flight ? 0 : glow.to) - glow.k) * ease; off.x += (off.tx - off.x) * ease; off.y += (off.ty - off.y) * ease;
    if (flight) {
      const f = flight; f.t = Math.min(1, f.t + dt / f.ms); const t = f.t, e = t * t * t * (t * (t * 6 - 15) + 10);
      cam.lon = wrap(f.from.lon + f.dLon * e); cam.lat = f.from.lat + f.dLat * e; cam.head = f.from.head + f.dHead * e;
      cam.r = Math.exp(f.a + (f.z - f.a) * e + f.hump * Math.sin(Math.PI * e)); busy = true;
      if (t > .84 && wanted && scenes) openScene(wanted);
      if (t >= 1) { flight = null; settle(); spin = !reduce && Math.abs(cam.r - HOME.r) < .01 && !cam.head; }
    } else if (vel) {
      cam.lon += vel[0] * dt; cam.lat += vel[1] * dt; const k = Math.exp(-dt / 420); vel[0] *= k; vel[1] *= k; settle(); if (Math.hypot(...vel) * dt < cam.r * .003) vel = null; busy = true;
    } else if (spin) cam.lon = wrap(cam.lon - dt * .0013);
    for (let i = 0; i < N; i++) if (ready[i] && fade[i] < 1) { fade[i] = reduce ? 1 : Math.min(1, fade[i] + dt / 700); busy = true; }
    need(cam.lon, cam.lat, cam.r); draw();
    if (busy && shown) raf = requestAnimationFrame(frame); else last = 0;
  };

  /* ---------- start: swap the flat map for the globe once Earth has loaded ---------- */
  const flat = map.querySelector('.map-canvas');
  canvas.addEventListener('webglcontextlost', () => {
    shown = false; stopTour(); [stage, bar, credit].forEach(n => n.remove()); flat.hidden = false; map.classList.remove('has-globe'); document.body.classList.remove('intro', 'globe-ready');
  });
  Promise.all([load(0, 'earth-land'), load(1, 'earth-field'), load(2, 'lights')]).then(() => {
    stage.append(canvas, layer, view3d, line, hint, hud, card); flat.hidden = true; map.classList.add('has-globe'); map.prepend(stage); stage.after(bar); map.append(credit);
    document.body.classList.add('globe-ready');
    setFilter('all'); const lead = document.querySelector('#atlas .lead'); if (lead) lead.textContent = 'Turn the Earth, dive into the Gulf, and open a lantern to uncover its legend.';
    document.querySelectorAll('[data-atlas]').forEach(b => b.addEventListener('click', () => b.dataset.atlas === 'tour' ? startTour() : go('gulf')));
    resize(); off.x = off.tx; off.y = off.ty; new ResizeObserver(resize).observe(stage);
    new IntersectionObserver(es => {
      shown = es[0].isIntersecting; if (scene) scenes.show(shown); if (!shown) { rest(); return; } wake();
      if (!page && !introDone && es[0].intersectionRatio > .35) fly({ ...HOME, head: 0 }, 3200);
    }, { threshold: [0, .4] }).observe(stage);
  }).catch(() => {});
})();
