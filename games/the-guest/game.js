/* The Guest: The Last Pour. Phaser 3 with Matter physics. Menus and the score line are HTML, the stage is the canvas. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const clamp = Phaser.Math.Clamp, lerp = Phaser.Math.Linear;

/* ---------- constants ---------- */
const STAGE_W = 760, TALL_W = 860, TALL_X = 335,   // upright phones: how much of the stage is shown, and its middle
  TALL_MAX = 1060,                              // the widest an upright phone can zoom out to
   FLOOR = 0, STEP = 1000 / 60;
const GRAVITY = 0.001 * STEP * STEP;                 // what Matter adds to the speed on every step
const SLING = { x: 112, y: -128 }, BEAN_R = 16;      // y is negative above the floor
const MIN_SPEED = 5, MAX_SPEED = 16.5;
const DROPS = 42, DROPS_TO_FILL = 26;
const POINTS = { crate: 100, pot: 150, lantern: 200, jar: 200, beam: 50, gate: 250, stone: 150, shelf: 200, canopy: 100, chain: 50, coffee: 1000, spare: 500 };
const COINS = { crate: 2, pot: 4, jar: 4, stone: 5, lantern: 3, coin: 5, star: 25 };
const BREAKABLE = ['crate', 'pot', 'lantern', 'jar', 'stone', 'gate', 'shelf'];   // counted for the third star
const FRAGILE = ['crate', 'pot', 'lantern', 'jar'];                               // an ordinary bean can break these
const BURN = { crate: 1.3, beam: 1.3, gate: 1.6, shelf: 1.5, canopy: 1.6, jar: .4 };  // seconds from catching fire to falling apart
const POWERS = {
  swift: { name: 'Swift bean', price: 30, after: 0, text: 'Flies fast and straight, and smashes through crates and pots.', tip: 'Swift bean: fast, straight and strong.' },
  fire: { name: 'Fire bean', price: 60, after: 1, text: 'Burns wood and ropes. The fire spreads, and oil jars explode.', tip: 'Fire bean: aim at wood or oil.' },
  bomb: { name: 'Bomb bean', price: 90, after: 2, text: 'Blows up on impact, or when you tap in the air. Breaks stone.', tip: 'Bomb bean: tap to blow it up.' }
};
/* how fast time runs while a bean is in the air: an easy flight you can follow. The swift bean keeps the full speed. */
const FLIGHT = 0.6, FLIGHT_NEAR = 0.5, SWIFT = 1.3;
/* width, height and vertical centre of each bean picture */
const SKIN = { bean: [30, 34, .5], swift: [31, 38, .5], fire: [32, 46, .62], bomb: [32, 46, .62] };
const TITLES = [[0, 'Water Carrier'], [3, 'Coffee Server'], [6, 'Keeper of the Fire'], [10, 'Master of the Dallah'], [20, 'Host of the Last Night'], [28, 'Equal of the Guest']];
const RIVALS = [['The Guest', 44000], ['The Night Traveller', 36000], ['The Camel Herder', 28000], ['The Well Digger', 20000], ['The Old Neighbour', 13000], ['The Lamp Seller', 7500], ['The Pearl Diver', 3000]];
/* the height each sprite is shown at, in world units */
const SHOWN = { guest: 232, cup: 33, dallah: 116, pot: 54, crate: 70, crate2: 70, lantern: 95, bean: 34, beam: 18, sling: 147, hood: 232, drink: 232, fire: 48, bomb: 48, swift: 40, coin: 30, jar: 56, stone: 72, gate: 330, shelf: 42 };
const CAT = { solid: 1, shard: 2 };
const MUSIC = { file: 'sfx/music.mp3', loop: 47.9797 };
const SOUNDS = { launch: .55, pull: .5, thud: .5, crack: .75, smash: .7, clang: .6, pour: .9, cup: .8, bell: .5, splat: .45, room: .45, breath: .28, boom: .8, puff: .6, fire: .5, bomb: .8, coin: .5 };

/* ---------- saved progress ---------- */
const Progress = {
  key: 'fm_last_pour',
  read() { try { return JSON.parse(localStorage.getItem(this.key)) || {}; } catch (e) { return {}; } },
  write(d) { try { localStorage.setItem(this.key, JSON.stringify(d)); } catch (e) { /* private browsing: play on without saving */ } },
  best(level) { return (this.read().levels || {})[level] || { stars: 0, score: 0 }; },
  record(level, stars, score) {
    const d = this.read(), old = this.best(level); d.levels = d.levels || {};
    d.levels[level] = { stars: Math.max(stars, old.stars), score: Math.max(score, old.score) }; this.write(d); return score > old.score;
  },
  stars() { return LEVELS.reduce((n, _, i) => n + this.best(i).stars, 0); },
  total() { return LEVELS.reduce((n, _, i) => n + this.best(i).score, 0); },
  open(i) { return i === 0 || this.best(i - 1).stars > 0; },
  title(n = this.stars()) { return TITLES.filter(t => n >= t[0]).pop()[1]; },
  get coins() { return this.read().coins || 0; },
  addCoins(n) { const d = this.read(); d.coins = Math.max(0, (d.coins || 0) + n); this.write(d); },
  owned(k) { return (this.read().items || {})[k] || 0; },
  addItem(k, n) { const d = this.read(); d.items = d.items || {}; d.items[k] = Math.max(0, (d.items[k] || 0) + n); this.write(d); },
  unlocked(k) { return this.best(POWERS[k].after).stars > 0; },
  buy(k) { if (!this.unlocked(k) || this.coins < POWERS[k].price) return false; this.addCoins(-POWERS[k].price); this.addItem(k, 1); return true; },
  get muted() { return !!this.read().muted; },
  set muted(v) { const d = this.read(); d.muted = v; this.write(d); }
};

/* ---------- stage ---------- */
class Game extends Phaser.Scene {
  constructor() { super('game'); }

  preload() {
    this.load.on('progress', p => { $('load').style.setProperty('--p', p); });
    this.load.on('loaderror', f => console.error('Could not load', f.key));
    const tall = innerHeight > innerWidth;
    this.load.image('room', tall ? 'art/room-tall.webp' : 'art/room-wide.webp'); this.roomTall = tall;
    for (const k of ['guest', 'cup', 'dallah', 'pot', 'crate', 'crate2', 'lantern', 'bean', 'beam', 'sling', 'hood', 'drink', 'fire', 'bomb', 'swift', 'coin', 'jar', 'stone', 'gate', 'shelf', 'yard', 'desert']) this.load.image(k, `art/${k}.webp`);
    for (const k in SOUNDS) this.load.audio(k, `sfx/${k}.mp3`);
  }

  create() {
    this.makeTextures();
    this.sound.pauseOnBlur = false; Music.manager = this.sound; this.sound.mute = Progress.muted; drawMute(Progress.muted);
    this.matter.world.autoUpdate = false;
    this.matter.world.on('collisionstart', e => e.pairs.forEach(p => this.hit(p.bodyA, p.bodyB)));
    this.input.on('pointerdown', p => this.grab(p));
    this.input.on('pointermove', p => this.pull(p));
    this.input.on('pointerup', p => this.release(p));
    this.input.on('pointerupoutside', p => this.release(p));
    this.scale.on('resize', () => this.layout());
    this.room = this.add.image(0, 0, 'room').setDepth(0);
    /* the yard: a far desert that moves slowly, the yard itself, and plain dark above and below */
    this.night = this.add.rectangle(0, 0, 10, 10, 0x0b0b0a).setDepth(0); this.desert = this.add.image(0, 0, 'desert').setDepth(.1).setOrigin(.5, 1); this.skyFade = this.add.image(0, 0, 'skyfade').setDepth(.2).setOrigin(.5, 0);
    this.yard = this.add.image(0, 0, 'yard').setDepth(.4).setOrigin(0, 0); this.sandFade = this.add.image(0, 0, 'sandfade').setDepth(.5).setOrigin(.5, 0); this.deep = this.add.rectangle(0, 0, 10, 10, 0x1a100a).setDepth(.5).setOrigin(.5, 0);
    this.vignette = this.add.image(0, 0, 'vignette').setDepth(60);
    this.dark = this.add.rectangle(0, 0, 10, 10, 0x040507).setDepth(55).setAlpha(0); this.veil = 0;
    this.fingers = new Map(); this.build(0); this.layout();
    this.input.on('wheel', (p, over, dx, dy) => this.wheel(p, dy));
    this.screen = 'menu'; Pages.menu(); showScreen('menu'); $('load').classList.remove('on');
  }

  /* Shrink the sprites once to the size this screen needs. The graphics chip would otherwise skip pixels and the ink lines would shimmer. */
  fitSprites() {
    const w = this.scale.width, h = this.scale.height, long = Math.max(w, h), short = Math.min(w, h), s = Math.max(short / 700, Math.min(long / STAGE_W, short / 545));
    for (const k in SHOWN) {
      const img = this.textures.get(k).getSourceImage(), H = Math.ceil(SHOWN[k] * s * 1.1); if (img.height <= H * 1.15) continue;
      const W = Math.round(img.width * H / img.height), c = document.createElement('canvas'); let src = img, sw = img.width, sh = img.height;
      while (sh / 2 > H) { const t = document.createElement('canvas'); t.width = sw = Math.round(sw / 2); t.height = sh = Math.round(sh / 2); const q = t.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(src, 0, 0, sw, sh); src = t; }
      c.width = W; c.height = H; const q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(src, 0, 0, W, H); this.textures.remove(k); this.textures.addCanvas(k, c);
    }
  }

  makeTextures() {
    this.fitSprites();
    const canvas = (key, w, h, draw) => { const t = this.textures.createCanvas(key, w, h); draw(t.getContext()); t.refresh(); };
    canvas('glow', 256, 256, c => { const q = c.createRadialGradient(128, 128, 0, 128, 128, 128); q.addColorStop(0, 'rgba(255,190,100,1)'); q.addColorStop(.3, 'rgba(255,140,50,.42)'); q.addColorStop(1, 'rgba(255,110,30,0)'); c.fillStyle = q; c.fillRect(0, 0, 256, 256); });
    canvas('puff', 64, 64, c => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,.7)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); });
    canvas('skyfade', 4, 256, c => { const q = c.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, 'rgba(11,11,10,1)'); q.addColorStop(1, 'rgba(11,11,10,0)'); c.fillStyle = q; c.fillRect(0, 0, 4, 256); });
    canvas('sandfade', 4, 256, c => { const q = c.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, 'rgba(26,16,10,0)'); q.addColorStop(1, 'rgba(26,16,10,1)'); c.fillStyle = q; c.fillRect(0, 0, 4, 256); });
    /* one lumpy cloud of smoke, white so it can be tinted */
    canvas('cloud', 128, 128, c => { for (const [x, y, k, a] of [[64, 66, 44, .5], [42, 54, 30, .45], [86, 52, 32, .45], [50, 86, 30, .4], [84, 84, 28, .4], [64, 38, 26, .4]]) { const q = c.createRadialGradient(x, y, k * .2, x, y, k); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(.6, `rgba(255,255,255,${a * .7})`); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.beginPath(); c.arc(x, y, k, 0, 7); c.fill(); } });
    canvas('dot', 16, 16, c => { c.fillStyle = '#fff'; c.beginPath(); c.arc(8, 8, 7, 0, 7); c.fill(); });
    canvas('vignette', 256, 256, c => { const q = c.createRadialGradient(128, 128, 70, 128, 128, 182); q.addColorStop(0, 'rgba(4,6,8,0)'); q.addColorStop(1, 'rgba(4,6,8,.62)'); c.fillStyle = q; c.fillRect(0, 0, 256, 256); });
    canvas('shard', 40, 36, c => { c.beginPath(); c.moveTo(3, 12); c.lineTo(24, 3); c.lineTo(37, 20); c.lineTo(14, 33); c.closePath(); c.fillStyle = '#b5562c'; c.fill(); c.fillStyle = '#d9743d'; c.beginPath(); c.moveTo(3, 12); c.lineTo(24, 3); c.lineTo(18, 17); c.closePath(); c.fill(); c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = '#150b06'; c.beginPath(); c.moveTo(3, 12); c.lineTo(24, 3); c.lineTo(37, 20); c.lineTo(14, 33); c.closePath(); c.stroke(); });
    canvas('chip', 40, 36, c => { const path = () => { c.beginPath(); c.moveTo(4, 14); c.lineTo(18, 3); c.lineTo(36, 11); c.lineTo(33, 29); c.lineTo(11, 33); c.closePath(); }; path(); c.fillStyle = '#5d5650'; c.fill(); c.fillStyle = '#857c70'; c.beginPath(); c.moveTo(4, 14); c.lineTo(18, 3); c.lineTo(36, 11); c.lineTo(17, 18); c.closePath(); c.fill(); path(); c.lineWidth = 3.5; c.lineJoin = 'round'; c.strokeStyle = '#120e0b'; c.stroke(); });
    /* mud-brick plinth, drawn at 2x */
    canvas('plinth', 180, 480, c => {
      const q = c.createLinearGradient(0, 0, 180, 0); q.addColorStop(0, '#8a5b34'); q.addColorStop(.22, '#6b4428'); q.addColorStop(.7, '#40291b'); q.addColorStop(1, '#232322'); c.fillStyle = q; c.fillRect(14, 6, 152, 472);
      c.strokeStyle = 'rgba(14,8,5,.75)'; c.lineWidth = 3; for (let y = 58, r = 0; y < 476; y += 46, r++) { c.beginPath(); c.moveTo(14, y); c.lineTo(166, y + (r % 2 ? 2 : -2)); c.stroke(); for (const x of r % 2 ? [66, 120] : [44, 94, 142]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 2, Math.min(y + 46, 476)); c.stroke(); } }
      c.fillStyle = 'rgba(255,190,110,.13)'; for (let y = 62, r = 0; y < 470; y += 46, r++) c.fillRect(16, y, r % 2 ? 48 : 26, 5);
      c.fillStyle = '#7d5230'; c.fillRect(5, 4, 170, 30); c.fillStyle = '#a4703f'; c.fillRect(5, 4, 100, 9); c.strokeStyle = '#120a06'; c.lineWidth = 5; c.strokeRect(5, 4, 170, 30); c.strokeRect(14, 34, 152, 442);
    });
  }

  /* ---------- camera: side view; drag beside the slingshot to pan, pinch or scroll to zoom ---------- */
  layout() {
    const w = this.scale.width, h = this.scale.height, tall = h > w; if (!w || !h) return;
    const F = this.far, floorAt = this.floorAt = tall ? (this.level.out ? .75 : .69) : .87, mid = this.mid = (tall ? TALL_X : STAGE_W / 2) + F / 2;
    this.zoom0 = tall ? Math.min(w / TALL_W, h / 860) : Math.min(w / STAGE_W, h / 640); this.zoomMin = this.zoom0 * (tall ? TALL_W / TALL_MAX : .84); this.zoomMax = this.zoom0 * 1.8; if (F) this.zoomMin = Math.min(this.zoomMin, w / (900 + F));
    /* the painted room fills everything the camera can ever reach */
    const bw = w / this.zoomMin, bh = h / this.zoomMin; this.area = { x: mid - bw / 2, y: -bh * floorAt, w: bw, h: bh };
    if (this.roomTall !== tall) { const key = tall ? 'room-tall' : 'room-wide'; this.roomTall = tall; const use = () => { this.room.setTexture(key); this.fitRoom(); }; if (this.textures.exists(key)) use(); else { this.load.image(key, `art/${key}.webp`); this.load.once('complete', use); this.load.start(); } }
    /* where the camera rests, and where it shows the target */
    const half = w / this.zoom0 / 2, y = (.5 - floorAt) * h / this.zoom0; this.home = { x: tall ? TALL_X : F ? -190 + half : STAGE_W / 2, y, z: this.zoom0 }; this.goal = { x: (tall ? 400 : 380) + this.at, y, z: this.zoom0 };
    this.fitRoom(); this.fitYard(); this.resetView();
  }
  fitYard() {
    const A = this.area, out = !!this.level.out; this.room.setVisible(!out); for (const o of [this.night, this.desert, this.skyFade, this.yard, this.sandFade, this.deep]) o.setVisible(out); if (!out) return;
    const cx = A.x + A.w / 2, left = Math.min(-360, A.x - 20), k = Math.max(2240, A.x + A.w + 20 - left) / this.yard.width, H = this.yard.height * k, W = A.w + 40; this.night.setPosition(cx, A.y + A.h / 2).setSize(W, A.h + 40);
    this.yard.setScale(k).setPosition(left, FLOOR - H * .745); const low = this.yard.y + H; this.sandFade.setPosition(cx, low - 110).setDisplaySize(W, 111); this.deep.setPosition(cx, low - 1).setSize(W, Math.max(10, A.y + A.h - low + 40));
    const dw = Math.max(1500, W) * (this.scale.height > this.scale.width ? 1.4 : 1.1), slack = dw / 2 - W / 2; this.desert.setScale(dw / this.desert.width);
    /* slide the painting so the moon hangs over the target */
    this.moonShift = clamp(this.far * .19 + (this.scale.height > this.scale.width ? 130 : 330) - .295 * dw, -slack, slack); this.desert.y = FLOOR - 40; this.skyFade.setDisplaySize(W, this.desert.displayHeight * .3).setPosition(cx, this.desert.y - this.desert.displayHeight - 1);
  }
  fitRoom() {
    const A = this.area, tall = this.room.height > this.room.width, k = Math.max(A.w / this.room.width, A.h / this.room.height) * (tall ? 1.14 : 1.005), line = tall ? .735 : .845, h = this.room.height * k;
    const y = clamp(FLOOR - line * h, A.y + A.h - h, A.y); this.room.setOrigin(.5, 0).setScale(k).setPosition(this.mid, y);
  }
  resetView() { this.gesture = this.follow = this.intro = null; const v = this.home; this.look(v.x, v.y, v.z); }
  /* point the camera at a spot, without ever showing past the edge of the room */
  look(x, y, zoom) {
    const w = this.scale.width, h = this.scale.height, A = this.area, z = clamp(zoom, this.zoomMin, this.zoomMax), hw = w / z / 2, hh = h / z / 2, cam = this.cameras.main;
    x = clamp(x, A.x + hw, Math.max(A.x + hw, A.x + A.w - hw)); y = clamp(y, A.y + hh, Math.max(A.y + hh, A.y + A.h - hh)); this.view = { x, y, z }; this.desert.x = A.x + A.w / 2 + (x - A.x - A.w / 2) * .62 + (this.moonShift || 0);
    cam.setZoom(z); cam.setScroll(x - w / 2, y - h / 2); this.vignette.setPosition(x, y).setDisplaySize(hw * 2 + 4, hh * 2 + 4); this.dark.setPosition(x, y).setSize(hw * 2 + 8, hh * 2 + 8);
  }
  /* The camera helps. It shows the target first, gives room to pull the bean, flies with the bean, stays for whatever happens, and comes back. */
  stepCamera(dt) {
    const v = this.view, w = this.scale.width, h = this.scale.height, d = this.drag, F = this.far, floorY = z => (.5 - this.floorAt) * h / z;
    if (this.intro) { this.intro.t += dt; const k = Phaser.Math.Easing.Sine.InOut(clamp((this.intro.t - 1.1) / 1.5, 0, 1)), G = this.goal, H = this.home; this.look(lerp(G.x, H.x, k), lerp(G.y, H.y, k), lerp(G.z, H.z, k)); if (k >= 1) this.intro = null; return; }
    let x = v.x, y = v.y, z = v.z, pace = 5;
    if (d) {
      const power = this.aim().power; if (F) { z = Math.max(this.zoomMin, Math.min(d.z, this.zoom0 * (1 - .42 * clamp(power * 1.3, 0, 1)))); y = floorY(z); }
      const room = this.fullPull() * 1.08 / z, hw = w / z / 2; if (F) x = SLING.x - room + hw; else { if (SLING.x - (x - hw) >= room - 1) return; x = SLING.x - room + hw; } pace = 7;
    } else if (this.follow && !this.gesture) {
      const b = this.flying, near = F ? this.zoom0 * .86 : v.z; z = near;
      if (this.tipped) { x = F ? this.goal.x + 40 : this.pot.x; z = F ? this.zoom0 : v.z; y = F ? floorY(z) : this.cupTop - 60; }
      else if (b && !b.hitAt && b.x < this.goal.x + 330) { const bx = b.dx ?? b.x, by = b.dy ?? b.y, lead = F ? w / near * .12 : 0; x = Math.max(bx + lead, this.home.x - (F ? 0 : 400)); y = F ? Math.min(floorY(z), by + h / z * .3) : Math.min(by, SLING.y); pace = 9; }
      else if (this.clock - this.eventAt < 1.5 || this.burning.length) { x = F ? clamp(this.eventX, this.home.x, this.goal.x + 40) : v.x; y = F ? floorY(z) : v.y; pace = 4.5; }
      else { const R = F ? this.home : this.follow; x = R.x; y = R.y; z = R.z; pace = 3.6; if (Math.hypot(x - v.x, y - v.y) < 3 && Math.abs(z / v.z - 1) < .01) { this.look(x, y, z); this.follow = null; return; } }
    } else return;
    const k = 1 - Math.exp(-dt * pace); this.look(lerp(v.x, x, k), lerp(v.y, y, k), lerp(v.z, z, k));
  }
  event(x) { this.eventAt = this.clock; this.eventX = x; }
  fullPull() { const w = this.scale.width, h = this.scale.height; return Math.min(w * (h > w ? .235 : .36), h * .32, 150 * DPR()); }
  worldAt(px, py, v = this.view) { return { x: v.x + (px - this.scale.width / 2) / v.z, y: v.y + (py - this.scale.height / 2) / v.z }; }
  /* one finger pans, two fingers pan and zoom around the point between them */
  startGesture() { this.follow = this.intro = null; const f = [...this.fingers.values()]; if (!f.length) { this.gesture = null; return; } const c = this.spread(f); this.gesture = { at: this.worldAt(c.x, c.y), size: c.size, z: this.view.z }; }
  spread(f) { const a = f[0], b = f[1] || a; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, size: Math.hypot(a.x - b.x, a.y - b.y) }; }
  moveGesture() { const g = this.gesture; if (!g) return; const c = this.spread([...this.fingers.values()]), z = clamp(g.size > 20 ? g.z * c.size / g.size : g.z, this.zoomMin, this.zoomMax); this.look(g.at.x - (c.x - this.scale.width / 2) / z, g.at.y - (c.y - this.scale.height / 2) / z, z); }
  wheel(p, dy) { if (this.screen !== 'play' || this.drag) return; this.follow = this.intro = null; const at = this.worldAt(p.x, p.y), z = clamp(this.view.z * Math.exp(-dy * .0012), this.zoomMin, this.zoomMax); this.look(at.x - (p.x - this.scale.width / 2) / z, at.y - (p.y - this.scale.height / 2) / z, z); }

  /* ---------- level ---------- */
  build(index) {
    /* a wider view is kept from level to level; a close-up starts again from the full view */
    const wide = this.view && this.view.z < this.zoom0 * .99 && !this.far && !LEVELS[index].far; this.fingers.clear(); this.gesture = this.follow = this.intro = null;
    if (this.things) { this.things.forEach(o => o.destroy()); this.matter.world.remove(this.matter.world.getAllConstraints()); this.matter.world.remove(this.matter.world.getAllBodies()); }
    this.tweens.killAll(); this.tweens.resumeAll(); this.time.removeAllEvents(); this.time.paused = false;
    const L = this.level = LEVELS[index], F = this.far = L.far || 0; this.at = L.steps ? L.steps[0] : F; this.step = 0; this.moving = false; this.vmax = F ? 1.22 * Math.sqrt(GRAVITY * (540 + F)) : MAX_SPEED; if (this.view && !wide) this.layout(); this.index = index; this.things = []; this.solids = []; this.shards = []; this.drops = []; this.bean = null; this.trail = [];
    Object.assign(this, { drag: null, beans: L.beans, used: 0, score: 0, broken: 0, breakable: [...L.objects, ...(L.way || [])].filter(o => BREAKABLE.includes(o.type)).length, over: false, tipped: false, filled: 0, poured: 0, pourWait: 0, idle: 0, slow: 1, slowFor: 0, acc: 0, ready: 0, clock: 0, light: 1, veil: 0, lastBreak: -9, chain: 0, power: null, coins: 0, eventAt: -9, eventX: 0, burning: [], twang: null, ropes: [], coinList: [], pending: 0, gift: { swift: 0, fire: 0, bomb: 0, ...L.gift } });
    const own = o => { this.things.push(o); return o; }, M = this.matter;
    own({ destroy() {} });
    M.add.rectangle(STAGE_W / 2, FLOOR + 60, 8000, 120, { isStatic: true, friction: .9, label: 'floor' });

    /* light on the left: every shadow in the painting falls to the right */
    this.lampGlow = own(this.add.image(38, -52, 'glow').setBlendMode('ADD').setDepth(3).setScale(2.5).setAlpha(.5));
    own(this.add.image(38, FLOOR + 3, 'lantern').setOrigin(.5, 1).setDisplaySize(49, 95).setDepth(4));

    /* the guest */
    const D = { x: L.dallah.x + this.at, y: L.dallah.y }, k = 232 / 739, cupX = D.x + 57;
    this.aura = own(this.add.image(cupX + 105, -120, 'glow').setBlendMode('ADD').setTint(0x3f9a90).setScale(1.9).setAlpha(.3).setDepth(2));
    this.guest = own(this.add.image(cupX - 45 * k, FLOOR + 5, 'guest').setOrigin(0, 1).setDepth(10)); this.guest.setScale(this.guestK = 232 / this.guest.height);
    this.cup = own(this.add.image(cupX, -133, 'cup').setOrigin(.5, 1).setDisplaySize(40, 32.4).setDepth(12)); this.cupTop = -133 - 32;
    this.coffee = own(this.add.graphics().setDepth(13));

    this.hood = own(this.add.image(0, 0, 'hood').setOrigin(.601, .311).setDepth(10.5)); this.hood.setScale(232 / this.hood.height); this.hoodY = this.guest.y - 232 * .689;
    this.hood.setPosition(this.guest.x + this.guest.displayWidth * .601, this.hoodY); this.hoodTurn = 0;

    /* plinth and the dallah, which tips around one corner of its base */
    this.plinth = own(this.add.image(D.x + 5, FLOOR + 1, 'plinth').setOrigin(1, 1).setDisplaySize(84, D.y + 1).setDepth(8));
    this.plinthBody = M.add.rectangle(D.x - 37, -D.y / 2, 74, D.y, { isStatic: true, friction: .6, label: 'plinth' });
    this.pot = { a: 0, v: 0, x: D.x - 3, y: -D.y, body: M.add.rectangle(0, 0, 44, 92, { isStatic: true, friction: .4, label: 'dallah' }) };
    this.pot.img = own(this.add.image(0, 0, 'dallah').setOrigin(.585, .992).setDepth(11)); this.pot.img.setScale(116 / this.pot.img.height); this.placePot();

    this.ropeArt = own(this.add.graphics().setDepth(14));
    for (const o of L.objects) this.solids.push(own(this.makeObject({ ...o, x: o.x + F }))); for (const o of L.way || []) this.solids.push(own(this.makeObject(o)));
    for (const [x, y] of L.arc ? this.arcCoins(L.arc) : L.coins || []) this.coinList.push(own(this.add.image(x, -y, 'coin').setDepth(16)));

    /* slingshot */
    this.bandBack = own(this.add.graphics().setDepth(19)); own(this.add.image(SLING.x, FLOOR + 5, 'sling').setOrigin(.5, 1).setDisplaySize(94, 147).setDepth(20)); this.bandFront = own(this.add.graphics().setDepth(23));
    this.seat = own(this.add.image(SLING.x, SLING.y, 'bean').setDisplaySize(30, 34).setDepth(22));
    this.beanSkin = own(this.add.image(0, 0, 'bean').setDepth(24).setVisible(false)); this.dots = own(this.add.graphics().setDepth(18)); this.coach = own(this.add.graphics().setDepth(40));
    this.fx = own(this.add.particles(0, 0, 'dot', { speed: { min: 60, max: 260 }, angle: { min: 200, max: 340 }, gravityY: 700, lifespan: 600, scale: { start: .3, end: 0 }, tint: 0x9a5a28, emitting: false }).setDepth(30));
    this.dust = own(this.add.particles(0, 0, 'puff', { speed: { min: 10, max: 70 }, lifespan: 700, scale: { start: .5, end: 1.3 }, alpha: { start: .4, end: 0 }, tint: 0xb08a62, emitting: false }).setDepth(29));
    this.sparks = own(this.add.particles(0, 0, 'dot', { speed: { min: 40, max: 230 }, lifespan: 700, gravityY: 260, scale: { start: .28, end: 0 }, tint: 0xffc562, blendMode: 'ADD', emitting: false }).setDepth(41));
    this.flames = own(this.add.particles(0, 0, 'puff', { speedX: { min: -14, max: 14 }, speedY: { min: -120, max: -50 }, lifespan: { min: 260, max: 520 }, scale: { start: .52, end: .05 }, alpha: { start: .85, end: 0 }, tint: [0xffd27a, 0xff9a35, 0xff6a1c, 0xff8a2a], blendMode: 'ADD', emitting: false }).setDepth(26));
    this.cloud = own(this.add.particles(0, 0, 'cloud', { speed: { min: 14, max: 95 }, gravityY: -26, lifespan: { min: 1100, max: 2500 }, scale: { start: .3, end: 1.35, ease: 'Cubic.easeOut' }, rotate: { start: 0, end: 90 }, alpha: { start: .85, end: 0 }, color: [0xffa850, 0x7a4526, 0x4a3b31, 0x40362e, 0x2a231e], colorEase: 'Linear', emitting: false }).setDepth(27));
    this.trailSmoke = own(this.add.particles(0, 0, 'cloud', { speed: { min: 2, max: 14 }, gravityY: -14, lifespan: { min: 700, max: 1300 }, scale: { start: .12, end: .55 }, alpha: { start: .5, end: 0 }, tint: 0x8a7a68, emitting: false }).setDepth(21));
    this.smoke = own(this.add.particles(0, 0, 'puff', { speedX: { min: -20, max: 20 }, speedY: { min: -90, max: -40 }, lifespan: 1100, scale: { start: .4, end: 1.5 }, alpha: { start: .3, end: 0 }, tint: 0x17130f, emitting: false }).setDepth(25));
    this.dark.setAlpha(0); hud(this);
  }

  /* coins laid along the path of one good shot */
  arcCoins({ deg, power, at }) { const v = MIN_SPEED + power * (this.vmax - MIN_SPEED), a = deg * Math.PI / 180, vx = Math.cos(a) * v, vy = Math.sin(a) * v, end = (this.level.dallah.x + this.far - SLING.x) / vx; return at.map(k => { const n = end * k; return [SLING.x + vx * n, -SLING.y + vy * n - GRAVITY * n * (n + 1) / 2]; }); }

  makeObject(o) {
    const M = this.matter.add; let g;
    if (o.type === 'crate') { g = M.image(o.x, -o.y, 'crate', null, { density: .0009, friction: .6, frictionStatic: .8, restitution: .05, chamfer: 0 }); g.setDisplaySize(o.size, o.size); g.hp = 2; }
    if (o.type === 'beam') { g = M.image(o.x, -o.y, 'beam', null, { density: .0008, friction: .6, restitution: .05 }); g.setDisplaySize(o.w, o.h); g.hp = Infinity; }
    if (o.type === 'pot') { g = M.image(o.x, -o.y - 27, 'pot'); g.setDisplaySize(50, 54); g.setBody({ type: 'rectangle', width: 46, height: 54 }, { density: .001, friction: .5, restitution: .1, chamfer: { radius: 12 } }); g.hp = 1; }
    if (o.type === 'lantern') { g = M.image(o.x, -o.y - 31, 'lantern'); g.setDisplaySize(32, 62); g.setBody({ type: 'rectangle', width: 28, height: 62 }, { density: .001, friction: .6, restitution: .1 }); g.hp = 1; g.glow = this.add.image(o.x, -o.y - 26, 'glow').setBlendMode('ADD').setDepth(17).setScale(.9).setAlpha(.6); this.things.push(g.glow); }
    if (o.type === 'jar') { g = M.image(o.x, -o.y - 27, 'jar'); g.setDisplaySize(45, 55); g.setBody({ type: 'rectangle', width: 40, height: 54 }, { density: .001, friction: .6, restitution: .05, chamfer: { radius: 8 } }); g.hp = 1; }
    if (o.type === 'stone') { g = M.image(o.x, -o.y, 'stone', null, { density: .0022, friction: .8, restitution: 0 }); g.setDisplaySize(o.size, o.size); g.setStatic(true); g.hp = Infinity; }
    if (o.type === 'gate') { g = M.image(o.x, -o.y, 'gate', null, { density: .001, friction: .7 }); g.setDisplaySize(o.w, o.h); g.setStatic(true); g.hp = Infinity; }
    if (o.type === 'canopy') { g = M.image(o.x, -o.y, 'beam', null, { density: .001, friction: .7 }); g.setDisplaySize(o.w, o.h); g.setStatic(true); g.hp = Infinity; for (const k of [-.4, .4]) this.ropes.push({ g, off: { x: o.w * k, y: 0 }, x: o.x + o.w * k, y: -1300 }); }
    if (o.type === 'shelf') { g = M.image(o.x, -o.y, 'shelf'); g.setDisplaySize(o.w, o.w * .308); g.setBody({ type: 'rectangle', width: o.w, height: o.w * .15 }, { density: .0012, friction: .9, restitution: 0 }); g.setOrigin(.5, .72); g.hp = Infinity; for (const k of [-.4, .4]) this.hang(g, { x: o.w * k, y: -o.w * .15 }, o.x + o.w * k, -o.y - o.rope); }
    if (o.hang) this.hang(g, { x: 0, y: -29 }, o.x - o.hang * .5, -o.y - 60 - o.hang * .87);
    g.w = g.body.bounds.max.x - g.body.bounds.min.x; g.h = g.body.bounds.max.y - g.body.bounds.min.y;
    g.kind = o.type; g.setDepth(15); g.setCollisionCategory(CAT.solid); g.setCollidesWith(CAT.solid); g.body.label = o.type; return g;
  }

  /* a rope from a fixed point above to a point on the object; fire can cut it */
  hang(g, off, x, y) { const len = Math.hypot(g.x + off.x - x, g.y + off.y - y), con = this.matter.add.worldConstraint(g.body || g, len, .9, { pointA: { x, y }, pointB: { ...off }, damping: .02 }); g.setFrictionAir(g.kind === 'shelf' ? .02 : 0); g.hung = (g.hung || 0) + 1; this.ropes.push({ g, off, x, y, con }); }
  ropeEnd(r) { const c = Math.cos(r.g.rotation), s = Math.sin(r.g.rotation); return { x: r.g.x + r.off.x * c - r.off.y * s, y: r.g.y + r.off.x * s + r.off.y * c }; }
  cut(r) { if (r.con) this.matter.world.removeConstraint(r.con); r.gone = true; if (r.g.active && r.g.hung) r.g.hung--; }

  placePot() { const p = this.pot, c = Math.cos(p.a), s = Math.sin(p.a), lx = -22, ly = -46; p.img.setPosition(p.x, p.y).setRotation(p.a); this.matter.body.setPosition(p.body, { x: p.x + lx * c - ly * s, y: p.y + lx * s + ly * c }); this.matter.body.setAngle(p.body, p.a); }
  spout() { const p = this.pot, c = Math.cos(p.a), s = Math.sin(p.a), x = 40, y = -69; return { x: p.x + x * c - y * s, y: p.y + x * s + y * c }; }

  /* ---------- slingshot: drag from the bean, or anywhere around it ---------- */
  get canShoot() { return this.screen === 'play' && !this.moving && !this.owesStep && !this.over && !this.tipped && this.beans > 0; }
  get flying() { const b = this.bean; return b && b.body && !b.spent && b.age < 5 ? b : null; }
  has(k) { return this.gift[k] + Progress.owned(k); }
  choose(k) { if (!this.canShoot) return; if (this.power === k) this.power = null; else if (this.has(k)) { this.power = k; hint(POWERS[k].tip, 3); } else if (Progress.unlocked(k)) { if (Progress.coins >= POWERS[k].price) { Progress.buy(k); this.power = k; this.play('coin'); } else hint(`You need ${POWERS[k].price} coins.`, 2.5); } hud(this); }
  grab(p) { const f = this.flying; if (f && f.power === 'bomb') { this.detonate(f); return; }
    if (this.drag || this.screen !== 'play') return; const at = this.worldAt(p.x, p.y), reach = Math.max(95, 62 * DPR() / this.view.z);
    if (this.fingers.size || !this.canShoot || at.x > SLING.x + reach || at.y < SLING.y - reach || at.y > FLOOR + 90) { if (this.fingers.size < 2) { this.fingers.set(p.id, { x: p.x, y: p.y, x0: p.x, y0: p.y }); this.startGesture(); } return; }
    this.follow = this.intro = null; this.drag = { z: this.view.z, id: p.id, x0: p.x, y0: p.y, x: p.x, y: p.y, sounded: false }; }
  pull(p) { const f = this.fingers.get(p.id); if (f) { if (this.screen !== 'play') { this.fingers.clear(); this.gesture = null; return; } if (Math.hypot(p.x - f.x0, p.y - f.y0) > 8 * DPR()) f.moved = true; f.x = p.x; f.y = p.y; this.moveGesture(); return; } const d = this.drag; if (!d || p.id !== d.id) return; d.x = p.x; d.y = p.y; if (!d.sounded && this.aim().power > .25) { d.sounded = true; this.play('pull'); } }
  aim() {
    const d = this.drag; if (!d) return { power: 0 }; const dx = d.x0 - d.x, dy = d.y0 - d.y, len = Math.hypot(dx, dy), full = this.fullPull(), power = clamp(len / full, 0, 1);
    const ux = len ? dx / len : 1, uy = len ? dy / len : 0, v = (MIN_SPEED + power * (this.vmax - MIN_SPEED)) * (this.power === 'swift' ? SWIFT : 1); return { power, ux, uy, vx: ux * v, vy: uy * v, x: SLING.x - ux * power * 92, y: SLING.y - uy * power * 92 };
  }
  release(p) { const f = this.fingers.get(p.id); if (f) { this.fingers.delete(p.id); this.startGesture(); if (this.far && !this.fingers.size && !f.moved) this.follow = { ...this.home }; return; } const d = this.drag; if (!d || p.id !== d.id) return; const a = this.aim(); this.drag = null; if (a.power > .1 && this.canShoot) this.launch(a.vx, a.vy); }
  launch(vx, vy) {
    const kind = this.power; if (kind) { if (this.gift[kind]) this.gift[kind]--; else Progress.addItem(kind, -1); this.power = null; }
    if (this.bean) this.retire(this.bean); const b = this.bean = this.matter.add.image(SLING.x, SLING.y, kind || 'bean'); b.power = kind; b.setDisplaySize(...SKIN[kind || 'bean'].slice(0, 2)); b.setCircle(BEAN_R, { density: .0042, friction: .5, frictionAir: 0, restitution: .25, label: 'bean' }); b.setCollisionCategory(CAT.solid); b.setCollidesWith(CAT.solid); b.setOrigin(.5, SKIN[kind || 'bean'][2]); b.setDepth(24); b.kind = 'bean'; b.age = 0; b.setVelocity(vx, vy); b.setAngularVelocity(.12); this.things.push(b);
    if (this.far || this.view.z > this.zoom0 * 1.03) this.follow = { x: this.view.x, y: this.view.y, z: this.view.z }; { const n = Math.hypot(vx, vy); this.twang = { t: 0, x: vx / n, y: vy / n }; } this.beans--; this.used++; this.ready = .45; this.idle = 0; this.trail = []; this.trailOn = true; this.chain = 0; if (kind === 'fire' || kind === 'bomb') this.play('fire', .5); this.play('launch'); buzz(12); hud(this); hint('');
  }
  retire(b) { if (!b.spent) b.setVisible(true); this.time.delayedCall(2200, () => this.fade(b)); }
  fade(b) { if (this.bean === b) this.bean = null; if (!b.body || !b.active) return; if (!b.spent) b.setVisible(true); b.setCollidesWith(0); b.setSensor(true); this.tweens.add({ targets: b, alpha: 0, duration: 250, onComplete: () => b.destroy() }); }

  /* ---------- collisions ---------- */
  hit(A, B) {
    if (this.screen !== 'play' && !this.over) return;
    const speed = Math.hypot(A.velocity.x - B.velocity.x, A.velocity.y - B.velocity.y), ga = A.gameObject, gb = B.gameObject; if (speed < 1.2) return;
    if (ga === this.bean || gb === this.bean) { this.trailOn = false; const b = this.bean; if (b && !b.hitAt) { b.hitAt = this.clock; this.event(b.x); } if (b && b.power === 'bomb' && !b.spent) (this.after = this.after || []).push(() => this.detonate(b)); }
    for (const [me, other] of [[A, B], [B, A]]) {
      if (me.label === 'dallah' && !other.isStatic) this.knockPot(other, speed);
      const g = me.gameObject; if (!g || g.dead || !FRAGILE.includes(g.kind)) continue;
      const byBean = other.label === 'bean'; if (byBean && other.gameObject && other.gameObject.power === 'fire' && BURN[g.kind]) { (this.after = this.after || []).push(() => this.ignite(g)); continue; }
      const force = speed * (byBean ? (other.gameObject && other.gameObject.power === 'swift' ? 3 : 1.5) : other.isStatic ? .85 : 1), limit = g.kind === 'crate' ? 6.2 : 4.6; if (force < limit || this.clock < .4) continue;
      g.hp -= force > limit * 1.75 ? 2 : 1; const vel = byBean ? { ...other.velocity } : null, bean = other.gameObject;
      /* change bodies only after the physics step has finished */
      (this.after = this.after || []).push(() => { if (g.dead) return; if (g.hp > 0) { g.setTexture('crate2'); g.setDisplaySize(g.displayWidth, g.displayHeight); this.play('thud'); return; } this.smash(g, byBean); if (vel && bean && bean.body) { const keep = bean.power === 'swift' ? .97 : .85; bean.setVelocity(vel.x * keep, vel.y * keep); }; });
    }
    if (speed > 2.4 && this.clock - (this.lastThud || 0) > .07) { this.lastThud = this.clock; const wood = [A, B].some(b => /crate|beam|plinth|gate|shelf|canopy|stone/.test(b.label)); if (wood) this.play('thud', clamp(speed / 9, .2, 1)); else if ([A, B].some(b => b.label === 'dallah')) this.play('clang', clamp(speed / 9, .3, 1)); }
  }
  smash(g, direct, burnt) {
    if (g.dead) return; g.dead = true; if (BREAKABLE.includes(g.kind)) this.broken++; const { x, y } = g, v = { ...g.body.velocity }, stone = g.kind === 'stone', wood = BURN[g.kind] && g.kind !== 'jar', long = g.h > 120 || g.w > 100, chained = !direct || this.clock - this.lastBreak < .35; this.lastBreak = this.clock; this.chain++; this.event(x);
    const count = long ? 9 : 6, key = wood ? 'beam' : stone ? 'chip' : 'shard';
    for (let i = 0; i < count; i++) {
      const s = this.matter.add.image(x + Phaser.Math.FloatBetween(-.4, .4) * g.w, y + Phaser.Math.FloatBetween(-.4, .4) * g.h, key), w = wood ? Phaser.Math.Between(26, long ? 60 : 46) : Phaser.Math.Between(13, stone ? 28 : 22), h = wood ? 9 : w * .9;
      s.setDisplaySize(w, h); s.setBody({ type: 'rectangle', width: w, height: h }, { density: .0005, friction: .7, restitution: .25 }); s.setCollisionCategory(CAT.shard); s.setCollidesWith(CAT.solid); s.setDepth(16); if (burnt && wood) s.setTint(0x4a3a30); else if (g.kind === 'lantern') s.setTint(0xd8b060); else if (g.kind === 'jar') s.setTint(0x6a5a55);
      s.setVelocity(v.x * .5 + Phaser.Math.FloatBetween(-3, 3), v.y * .4 - Phaser.Math.FloatBetween(1, 5)); s.setAngularVelocity(Phaser.Math.FloatBetween(-.3, .3)); s.body.collisionFilter.mask = 0; this.shards.push(s); this.things.push(s);
      this.tweens.add({ targets: s, alpha: 0, delay: 1500 + i * 90, duration: 500, onComplete: () => { s.destroy(); } });
    }
    this.dust.explode(wood ? 9 : 6, x, y); if (g.glow) { this.sparks.explode(26, x, y); g.glow.setVisible(false); if (g.kind === 'lantern') this.play('puff'); }
    this.play(wood || stone ? 'crack' : 'smash'); buzz(18); let pts = POINTS[g.kind]; if (chained) pts += POINTS.chain; this.earn(COINS[g.kind] || 0);
    this.add_(pts, x, y - 20, this.chain > 2 ? `Chain x${this.chain}  +${pts}` : '+' + pts, this.chain > 4);
    for (const r of this.ropes) if (r.g === g && !r.gone) this.cut(r);
    /* whatever a fixed stone or gate was carrying is free to fall now */
    if (stone) for (const o of this.solids) if (o.kind === 'stone' && !o.dead && Math.abs(o.x - x) < 40 && o.y < y) o.setStatic(false);
    if (g.kind === 'lantern') this.igniteNear(x, y, 72);
    g.destroy();
  }

  /* ---------- fire and explosions ---------- */
  /* distance from a point to the edge of a boxy object */
  gap(g, x, y) { const c = Math.cos(-g.rotation), s = Math.sin(-g.rotation), dx = x - g.x, dy = y - g.y; return Math.hypot(Math.max(Math.abs(dx * c - dy * s) - g.w / 2, 0), Math.max(Math.abs(dx * s + dy * c) - g.h / 2, 0)); }
  ropeGap(r, x, y) { const e = this.ropeEnd(r), dx = e.x - r.x, dy = e.y - r.y, k = clamp(((x - r.x) * dx + (y - r.y) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(x - r.x - dx * k, y - r.y - dy * k); }
  igniteNear(x, y, d) { for (const g of this.solids) if (!g.dead && BURN[g.kind] && this.gap(g, x, y) < d) this.ignite(g); for (const r of this.ropes) if (r.con && !r.gone && r.burn === undefined && this.ropeGap(r, x, y) < d * .7) r.burn = 0; }
  ignite(g) {
    if (g.dead || g.burn !== undefined || !BURN[g.kind]) return; g.burn = 0; this.burning.push(g); if (this.clock - (this.lastFire || -9) > .5 || this.clock < this.lastFire) { this.lastFire = this.clock; this.play('fire'); }
    if (!g.glow) this.keep(g.glow = this.add.image(g.x, g.y, 'glow').setBlendMode('ADD').setDepth(17).setAlpha(.6)); g.glow.setScale(Math.max(1, Math.max(g.w, g.h) / 130));
  }
  stepFire(dt) {
    const b = this.bean; if (b && b.body && b.power === 'fire' && b.age < 2.5) this.igniteNear(b.x, b.y, BEAN_R + 5);
    this.fireTick = (this.fireTick || 0) + 1;
    for (const g of this.burning) {
      if (g.dead) continue; g.burn += dt; const k = g.burn / BURN[g.kind], c = Math.round(lerp(255, 90, clamp(k, 0, 1))); g.setTint(Phaser.Display.Color.GetColor(c, c * .9, c * .82));
      if (g.kind === 'jar') { if (k >= 1) { const { x, y } = g; this.smash(g, false, true); this.blast(x, y, 118, true); } continue; }
      /* flames climb: they reach a little further up than sideways */
      if (g.burn > .35 && this.fireTick % 5 === 0) { const n = Math.ceil(Math.max(g.w, g.h) / 40), cs = Math.cos(g.rotation), sn = Math.sin(g.rotation); for (let i = 0; i <= n; i++) for (const e of [-.5, .5]) { const lx = g.w >= g.h ? (i / n - .5) * g.w : e * g.w, ly = g.w >= g.h ? e * g.h : (i / n - .5) * g.h; this.igniteNear(g.x + lx * cs - ly * sn, g.y + lx * sn + ly * cs - 4, 13); } }
      if (k >= 1) this.smash(g, false, true);
    }
    this.burning = this.burning.filter(g => !g.dead);
    for (const r of this.ropes) if (r.burn !== undefined && !r.gone && (r.burn += dt) > .45) this.cut(r);
    this.ropes = this.ropes.filter(r => !r.gone);
  }
  detonate(b) { if (b.spent || !b.body) return; b.spent = true; const { x, y } = b; this.blast(x, y, 145, false); b.setCollidesWith(0); b.setVisible(false); this.fade(b); }
  blast(x, y, R, fiery) {
    this.play('bomb'); buzz([30, 30, 90]); this.slowFor = Math.max(this.slowFor, .28); this.sparks.explode(46, x, y); for (let i = 0; i < 22; i++) { const a = i * 2.4, q = Math.sqrt(i / 22) * R * .62; this.cloud.emitParticleAt(x + Math.cos(a) * q, y + Math.sin(a) * q * .8, 1); } this.dust.explode(12, x, y); this.event(x); for (let i = 0; i < 16; i++) this.flames.emitParticleAt(x + Phaser.Math.Between(-46, 46), y + Phaser.Math.Between(-40, 40), 1);
    const f = this.keep(this.add.image(x, y, 'glow').setBlendMode('ADD').setDepth(42).setScale(.5)); this.tweens.add({ targets: f, scale: R / 42, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: () => f.destroy() });
    const ring = this.keep(this.add.circle(x, y, R, 0, 0).setStrokeStyle(5, 0xffd9a0, .8).setDepth(42).setScale(.2)); this.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 330, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    for (const g of [...this.solids]) {
      if (g.dead) continue; const d = this.gap(g, x, y); if (d > R) continue;
      if (g.kind === 'jar') { this.ignite(g); continue; }
      if (d < R * (g.kind === 'stone' ? .55 : g.kind === 'gate' ? .3 : .45)) { this.smash(g, false, fiery); continue; }
      if (fiery && d < R * .75) this.ignite(g); if (g.body.isStatic) continue; const n = Math.hypot(g.x - x, g.y - y) || 1, k = (1 - d / R) * 13; g.setVelocity(g.body.velocity.x + (g.x - x) / n * k, g.body.velocity.y + (g.y - y) / n * k - 1.5);
    }
    for (const r of this.ropes) if (r.con && !r.gone && this.ropeGap(r, x, y) < R * .4) this.cut(r);
    const p = this.pot, px = p.x - 22, py = p.y - 46, d = Math.hypot(px - x, py - y); if (!this.tipped && d < R + 24) { p.v += (x < px + 8 ? 1 : -.5) * lerp(5.4, 3.3, d / (R + 24)); this.play('clang'); }
  }

  /* ---------- coins ---------- */
  earn(n) { if (n) { this.coins += n; hud(this); } }
  stepCoins() {
    const b = this.bean; if (!b || !b.body || b.spent) return;
    for (const c of this.coinList) if (!c.got && Math.hypot(c.x - b.x, c.y - b.y) < 36) { c.got = true; this.earn(COINS.coin); this.play('coin'); this.sparks.explode(10, c.x, c.y); this.pop(c.x, c.y - 16, `+${COINS.coin} coins`); this.tweens.add({ targets: c, y: c.y - 50, alpha: 0, duration: 380, onComplete: () => c.destroy() }); }
    this.coinList = this.coinList.filter(c => !c.got);
  }
  add_(n, x, y, text, big) { this.score += n; hud(this); this.pop(x, y, text, big); }
  pop(x, y, text, big) { const c = this.cameras.main, e = document.createElement('div'); e.className = 'pop' + (big ? ' big' : ''); e.textContent = text; if (text.startsWith('Chain')) { for (const o of document.querySelectorAll('.pop.chain')) o.remove(); e.classList.add('chain'); } $('ui').append(e); const edge = e.offsetWidth / 2 + 10; e.style.left = clamp(((x - c.scrollX - c.width / 2) * c.zoom + c.width / 2) / DPR(), edge, innerWidth - edge) + 'px'; e.style.top = ((y - c.scrollY - c.height / 2) * c.zoom + c.height / 2) / DPR() + 'px'; setTimeout(() => e.remove(), 1000); }

  /* ---------- the dallah ---------- */
  knockPot(other, speed) {
    const p = this.pot; if (this.tipped) return; const dir = other.position.x < p.x - 10 ? 1 : -.4; p.v += dir * clamp(speed * Math.min(other.mass, 4) * .8, .8, 5.5); this.play('clang', clamp(speed / 8, .35, 1)); this.sparks.explode(8, other.position.x, other.position.y); buzz(25);
  }
  stepPot(dt) {
    const p = this.pot, END = 1.76, edge = .34; if (!p.v && !p.a) return;
    p.v += (p.a > edge ? 9 : -13 * (p.a > 0 ? 1 : 0)) * dt; p.a += p.v * dt;
    if (p.a > edge && !this.tipped) { this.tipped = true; this.slowFor = .75; this.drag = null; $('hud').classList.add('quiet'); }
    if (p.a < 0) { p.a = 0; p.v = Math.abs(p.v) > .8 ? -p.v * .3 : 0; }
    if (p.a > END) { p.a = END; p.v = Math.abs(p.v) > .7 ? -p.v * .22 : 0; }
    this.placePot();
  }
  stepCoffee(dt) {
    if (this.tipped && this.pot.a > 1.45 && this.poured < DROPS) { if (!this.poured) this.play('pour'); this.pourWait -= dt; while (this.pourWait <= 0 && this.poured < DROPS) { this.pourWait += .042; this.poured++; const s = this.spout(); this.drops.push({ x: s.x + Phaser.Math.FloatBetween(-1.5, 1.5), y: s.y, v: .6, img: this.keep(this.add.image(s.x, s.y, 'dot').setTint(0x7a4116).setDepth(11.5)) }); } }
    for (const d of this.drops) {
      d.v += GRAVITY; const y0 = d.y; d.y += d.v; d.img.setPosition(d.x, d.y).setDisplaySize(6.5, 9 + d.v * 1.6);
      if (y0 < this.cupTop + 6 && d.y >= this.cupTop + 6 && Math.abs(d.x - this.cup.x) < 18) { d.gone = true; this.filled++; if (this.filled % 6 === 0) this.fx.explode(2, d.x, this.cupTop); if (this.filled === DROPS_TO_FILL) this.win(); }
      else if (d.y > FLOOR) { d.gone = true; this.fx.explode(2, d.x, FLOOR); }
      if (d.gone) d.img.destroy();
    }
    this.drops = this.drops.filter(d => !d.gone);
  }
  keep(o) { this.things.push(o); return o; }

  /* ---------- the guest changes place, only while the light is down ---------- */
  comeTo(step, text, after) {
    this.moving = true; this.follow = this.drag = null; this.play('puff'); this.time.delayedCall(350, () => this.play('boom', .7));
    this.tweens.add({ targets: this, veil: 1, duration: 480, yoyo: true, hold: 520, ease: 'Sine.easeInOut', onComplete: () => { this.moving = false; } });
    this.time.delayedCall(720, () => {
      const dx = this.level.steps[step] - this.at; this.step = step; this.at += dx; this.goal.x += dx; for (const o of [this.guest, this.hood, this.cup, this.aura, this.plinth]) o.x += dx;
      this.matter.body.setPosition(this.plinthBody, { x: this.plinthBody.position.x + dx, y: this.plinthBody.position.y }); const p = this.pot; p.x += dx; p.a = p.v = 0; this.placePot(); if (after) after();
      if (this.bean) { this.bean.setCollidesWith(0); this.bean.setVisible(false); this.bean.spent = true; this.fade(this.bean); }
      this.look(this.goal.x, this.goal.y, this.goal.z); this.intro = { t: -.5 }; hint(text, 3);
    });
  }
  /* level 9: after every miss he is closer */
  get owesStep() { const L = this.level; return !!L.closer && this.step < L.steps.length - 1 && this.used > this.step; }
  stepGuest() {
    if (!this.owesStep || this.moving || this.tipped || this.over || !this.beans) return;
    const b = this.bean; if ((b && b.body && b.age < 2.6) || this.pot.a > .02 || this.burning.length || this.clock - this.eventAt < 1.3 || this.drag) return;
    this.comeTo(this.step + 1, this.step ? 'He is closer.' : 'He moved. He is closer.');
  }

  /* ---------- results ---------- */
  win() {
    const L = this.level; if (this.over || this.moving) return;
    if (L.cups && this.step < L.cups - 1) {
      this.moving = true;
      const c = this.cup, n = this.step + 1; this.play('bell'); this.play('cup'); this.sparks.explode(34, c.x, this.cupTop); this.add_(POINTS.coffee, c.x, this.cupTop - 70, `Cup ${n} of ${L.cups} +1000`, true);
      this.time.delayedCall(1500, () => this.comeTo(n, 'He holds it out again. Keep pouring.', () => { this.drops.forEach(d => d.img.destroy()); this.drops = []; this.poured = this.filled = 0; this.pourWait = 0; this.tipped = false; $('hud').classList.remove('quiet'); })); return;
    }
    this.over = true; this.play('bell'); this.play('cup'); buzz([20, 40, 60]); const c = this.cup; this.sparks.explode(34, c.x, this.cupTop); this.add_(POINTS.coffee, c.x, this.cupTop - 70, 'Coffee served +1000', true);
    this.time.delayedCall(900, () => { if (this.beans) this.add_(this.beans * POINTS.spare, SLING.x + 40, SLING.y - 60, this.beans + (this.beans > 1 ? ' beans left +' : ' bean left +') + this.beans * POINTS.spare); });
    /* he drinks: the light goes down, and when it comes back the cup is at the hood */
    const D = 1500; this.tweens.add({ targets: this, veil: 1, duration: 650, delay: D, yoyo: true, hold: 250, ease: 'Sine.easeInOut' });
    this.time.delayedCall(D + 760, () => { this.guest.setTexture('drink'); this.guest.setScale(this.guestK = 232 / this.guest.height); for (const o of [this.hood, this.cup, this.coffee]) o.setVisible(false); });
    this.time.delayedCall(4200, () => {
      const share = this.broken / this.breakable, few = this.used <= this.level.par, stars = 1 + (few ? 1 : 0) + (few && share >= this.level.destruction ? 1 : 0), before = { stars: Progress.best(this.index).stars, title: Progress.title() };
      if (this.screen !== 'play') return; this.screen = 'result'; const best = Progress.record(this.index, stars, this.score); this.coins += Math.max(0, stars - before.stars) * COINS.star + (stars === 3 ? before.stars < 3 ? 30 : 10 : 0); Progress.addCoins(this.coins); showResult(this, true, stars, best, before);
    });
  }
  lose() {
    if (this.over) return; this.over = true; this.play('boom'); this.play('puff'); buzz([60, 60, 200]); hud(this);
    this.tweens.add({ targets: this, light: 0, duration: 1700 }); this.time.delayedCall(2300, () => { this.screen = 'result'; Progress.addCoins(this.coins); showResult(this, false, 0, false, { stars: 0, title: Progress.title() }); });
  }

  /* ---------- clock ---------- */
  update(time, ms) { if (this.screen === 'pause' || window.__hold) return; this.tick(Math.min(ms, 50)); }
  tick(ms) {
    const dt = ms / 1000; if (this.slowFor > 0) this.slowFor -= dt; this.slow = lerp(this.slow, this.slowFor > 0 ? .38 : this.flying && !this.flying.hitAt && this.flying.power !== 'swift' ? (this.far ? FLIGHT : FLIGHT_NEAR) : 1, 1 - Math.exp(-dt * 14)); this.acc += ms * this.slow;
    let n = 0; while (this.acc >= STEP && n++ < 5) { this.acc -= STEP; this.fixed(STEP / 1000); } if (n >= 5) this.acc = 0; this.paint(dt);
  }
  fixed(dt) {
    if (this.bean && this.bean.body) { const o = this.bean; o.px = o.x; o.py = o.y; o.pr = o.rotation; } this.clock += dt; this.matter.world.step(STEP); if (this.after) { const q = this.after; this.after = null; q.forEach(f => f()); } this.stepFire(dt); this.stepGuest(); this.stepCoins(); this.stepPot(dt); this.stepCoffee(dt);
    if (this.ready > 0) this.ready -= dt;
    for (const s of this.shards) if (s.body && s.body.collisionFilter.mask === 0 && s.body.velocity.y > 0 && s.y > FLOOR - 26) s.body.collisionFilter.mask = CAT.solid;
    this.shards = this.shards.filter(s => s.body); this.solids = this.solids.filter(s => { if (s.dead) return false; if (s.x < -400 || s.x > 1200 + this.far) { for (const r of this.ropes) if (r.g === s) this.cut(r); s.dead = true; s.destroy(); return false; } return true; });
    const b = this.bean; if (b && b.body) { b.age += dt; if (this.trailOn && Math.floor(b.age / .05) > this.trail.length) this.trail.push([b.x, b.y]); if (b.x > this.guest.x + 60 && !b.through && b.y > -230) { b.through = true; this.dust.explode(8, b.x, b.y); } if (b.age > 5 || b.x > 1300 + this.far || b.x < -300) this.fade(b); }
    /* out of beans: wait until everything has settled, then the cup stays empty */
    if (this.screen === 'play' && !this.over && !this.moving && !this.tipped && !this.beans) { const moving = this.pot.a > .02 || (b && b.body && Math.hypot(b.body.velocity.x, b.body.velocity.y) > .5) || this.burning.length || this.ropes.some(r => r.burn !== undefined) || this.solids.some(s => !s.hung && s.body.speed > .6); this.idle = moving ? 0 : this.idle + dt; if (this.idle > 1.2) this.lose(); }
  }

  paint(dt) {
    /* time runs slower than the screen while a bean flies, so its picture is drawn between two physics steps */
    const bb = this.bean, sk = this.beanSkin, live = bb && bb.body && !bb.spent; sk.setVisible(!!live);
    if (live) { const q = bb.px === undefined ? 1 : clamp(this.acc / STEP, 0, 1); bb.setVisible(false); if (sk.texture.key !== bb.texture.key) sk.setTexture(bb.texture.key); sk.setDisplaySize(bb.displayWidth, bb.displayHeight).setOrigin(.5, bb.originY).setAlpha(bb.alpha); bb.dx = lerp(bb.px === undefined ? bb.x : bb.px, bb.x, q); bb.dy = lerp(bb.py === undefined ? bb.y : bb.py, bb.y, q); let turn = bb.rotation - (bb.pr === undefined ? bb.rotation : bb.pr); turn = Math.atan2(Math.sin(turn), Math.cos(turn)); sk.setPosition(bb.dx, bb.dy).setRotation(bb.rotation - turn * (1 - q)); }
    this.stepCamera(dt);
    const t = this.time.now / 1000, a = this.drag ? this.aim() : null, flick = 1 + .05 * Math.sin(t * 9) + .035 * Math.sin(t * 14.3);
    /* the light sinks a little with every bean used */
    const mood = this.over ? 1 : lerp(.8, 1, this.beans / this.level.beans); this.lampGlow.setAlpha(.5 * flick * this.light * mood); this.dark.setAlpha(Math.max((1 - this.light) * .86 + (1 - mood) * .4, this.veil));
    const breath = this.sound.get('breath'); if (breath && breath.isPlaying) breath.setVolume(SOUNDS.breath * lerp(2.6, 1, this.beans / this.level.beans));
    for (const s of this.solids) if (s.glow && !s.dead) s.glow.setPosition(s.x, s.y).setAlpha((s.burn === undefined ? .6 : .8) * flick * this.light);
    this.guest.setScale(this.guestK, this.guestK * (1 + .004 * Math.sin(t * 1.4)));
    /* the hood follows the bean, slowly */
    const fb = this.flying, H = this.hood, want = fb && !this.over && fb.x < H.x + 40 ? clamp(Math.atan2(H.y - fb.y, H.x - fb.x + 60) * .16, -.05, .085) : 0; this.hoodTurn = lerp(this.hoodTurn, want, 1 - Math.exp(-dt * 5)); H.setRotation(this.hoodTurn); H.y = this.guest.y - 232 * .689 * (1 + .004 * Math.sin(t * 1.4));
    for (const c of this.coinList) { const k = .74 + .26 * Math.cos(t * 3 + c.x * .02); c.setDisplaySize(28 * k, 28.5); }
    /* flames, embers and ropes */
    this.flameWait = (this.flameWait || 0) - dt * this.slow; if (this.flameWait <= 0) { this.flameWait = .03; const F = Phaser.Math.FloatBetween;
      for (const g of this.burning) { const c = Math.cos(g.rotation), sn = Math.sin(g.rotation), n = Math.min(4, 1 + Math.round(g.w * g.h / 5000)); for (let i = 0; i < n; i++) { const lx = F(-.5, .5) * g.w, ly = F(-.5, .4) * g.h; this.flames.emitParticleAt(g.x + lx * c - ly * sn, g.y + lx * sn + ly * c, 1); } if (Math.random() < .25) this.smoke.emitParticleAt(g.x, g.y - g.h / 2, 1); }
      for (const r of this.ropes) if (r.burn !== undefined) { const e = this.ropeEnd(r), k = F(.5, 1); this.flames.emitParticleAt(lerp(r.x, e.x, k), lerp(r.y, e.y, k), 1); }
      if (fb && !fb.hitAt && (fb.power || this.far)) this.trailSmoke.emitParticleAt(fb.dx ?? fb.x, fb.dy ?? fb.y, 1);
      if (fb && fb.power === 'fire' && fb.age < 2.5) this.flames.emitParticleAt(fb.dx ?? fb.x, fb.dy ?? fb.y - 4, 1); if (fb && fb.power === 'bomb') this.sparks.emitParticleAt(fb.dx ?? fb.x, fb.dy ?? fb.y - 14, 1); }
    const ra = this.ropeArt; ra.clear(); for (const r of this.ropes) { if (!r.g.active) continue; const e = this.ropeEnd(r); 
      /* long ropes disappear into the dark above */
      const col = r.burn !== undefined ? 0x4a2a16 : 0xa87a42, low = r.con ? r.y : Math.max(r.y, -560); ra.lineStyle(7, 0x120a06).lineBetween(r.x, low, e.x, e.y); ra.lineStyle(3.6, col).lineBetween(r.x, low, e.x, e.y); if (r.y < low) for (let i = 0; i < 16; i++) { const y = low - i * 16; ra.lineStyle(7, 0x120a06, 1 - i / 16).lineBetween(r.x, y, r.x, y - 16); ra.lineStyle(3.6, col, 1 - i / 16).lineBetween(r.x, y, r.x, y - 16); }
      if (r.con) { ra.fillStyle(0x120a06).fillCircle(r.x, r.y, 7); ra.fillStyle(0x6a5a4a).fillCircle(r.x, r.y, 4); } }
    /* slingshot */
    const seat = this.seat, skin = this.power || 'bean'; if (seat.texture.key !== skin) { seat.setTexture(skin).setDisplaySize(...SKIN[skin].slice(0, 2)).setOrigin(.5, SKIN[skin][2]); } const loaded = this.beans > 0 && (this.ready <= 0 || a) && !this.tipped && !this.over; seat.setVisible(loaded); if (a && a.power) { seat.setPosition(a.x, a.y).setRotation(Math.atan2(a.uy, a.ux)); } else { seat.x = lerp(seat.x, SLING.x, .4); seat.y = lerp(seat.y, SLING.y, .4); seat.rotation *= .8; }
    const L = { x: SLING.x - 30, y: -132 }, R = { x: SLING.x + 30, y: -132 }, B = loaded ? { x: seat.x, y: seat.y } : { x: SLING.x, y: SLING.y + 8 }; const tw = this.twang; if (tw) { tw.t += dt; const k = 34 * Math.exp(-6.5 * tw.t) * Math.cos(34 * tw.t); if (!loaded) { B.x += tw.x * k; B.y += tw.y * k; } if (tw.t > .7) this.twang = null; }
    for (const [g, f] of [[this.bandBack, R], [this.bandFront, L]]) { g.clear(); g.lineStyle(9, 0x120a06).lineBetween(f.x, f.y, B.x, B.y); g.lineStyle(5, 0x8a4a26).lineBetween(f.x, f.y, B.x, B.y); }
    /* aiming dots: the exact path of the bean */
    const d = this.dots; d.clear(); if (a && a.power > .1) { let x = SLING.x, y = SLING.y, vy = a.vy; for (let i = 1; i < 190; i++) { vy += GRAVITY; x += a.vx; y += vy; if (y > FLOOR - 6 || x > 800 + this.far) break; if (i % 3 === 0) { const q = this.zoom0 / this.view.z, m = Math.max(.45, 1 - i * .0055) * q; d.fillStyle(0x120a06, .7).fillCircle(x, y, 6 * m); d.fillStyle(0xffe2a0, Math.max(.3, 1 - i * .006)).fillCircle(x, y, 4.4 * m); } } }
    else if (this.beans && !this.tipped) for (const [x, y] of this.trail) d.fillStyle(0xf0dcb0, .3).fillCircle(x, y, 3);
    /* first-shot lesson */
    const c = this.coach; c.clear(); if (this.screen === 'play' && !this.used && !this.drag) { const k = (t * .45) % 1, p = Phaser.Math.Easing.Sine.InOut(clamp(k / .55, 0, 1)), al = k > .8 ? (1 - k) / .2 : 1, x = SLING.x - 62 * p, y = SLING.y + 70 * p; c.lineStyle(3, 0xffe2a0, .8 * al).lineBetween(SLING.x, SLING.y, x, y); c.fillStyle(0xffe2a0, .28 * al).fillCircle(x, y, 24); c.lineStyle(3, 0xffe2a0, al).strokeCircle(x, y, 24); }
    /* coffee in the cup */
    const g = this.coffee, f = clamp(this.filled / DROPS_TO_FILL, 0, 1); g.clear(); if (f > 0) { const x = this.cup.x, bot = -137, top = bot - 25 * f, half = y => 10 + 7.5 * Math.pow(clamp((bot - y) / 25, 0, 1), .5); g.fillStyle(0x5a2c10, .82); const pts = []; for (let i = 0; i <= 8; i++) { const y = lerp(bot, top, i / 8); pts.push({ x: x - half(y), y }); } for (let i = 8; i >= 0; i--) { const y = lerp(bot, top, i / 8); pts.push({ x: x + half(y), y }); } g.fillPoints(pts, true); g.fillStyle(0xc98238).fillRect(x - half(top), top - 1, half(top) * 2, 2.4); }
  }

  play(k, v = 1, rate) { if (this.cache.audio.exists(k)) this.sound.play(k, { volume: SOUNDS[k] * v, rate: rate || (/thud|crack|smash|launch/.test(k) ? Phaser.Math.FloatBetween(.92, 1.08) : 1) }); }
  ambience(on) { for (const k of ['room', 'breath']) { if (!this.cache.audio.exists(k)) continue; const s = this.sound.get(k) || this.sound.add(k, { loop: true, volume: SOUNDS[k] }); if (on && !s.isPlaying) s.play(); if (!on && s.isPlaying) s.stop(); } }
}

/* ---------- HTML around the stage ---------- */
const DPR = () => Math.min(devicePixelRatio || 1, 2.5);
const buzz = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* not supported */ } };
let scene, hintTimer;
function hint(text, secs = 5) { clearTimeout(hintTimer); $('hint').textContent = text || $('hint').textContent; $('hint').classList.toggle('on', !!text); if (text) hintTimer = setTimeout(() => $('hint').classList.remove('on'), secs * 1000); }
const COIN = '<img class="coin" src="art/coin.webp" alt="coins">';
function hud(s) {
  $('score').textContent = s.score.toLocaleString('en'); $('purse').textContent = Progress.coins + s.coins;
  $('beans').innerHTML = Array.from({ length: s.level.beans }, (_, i) => `<img src="art/bean.webp" alt="" class="${i < s.beans ? '' : 'used'}">`).join(''); $('beans').setAttribute('aria-label', s.beans + ' coffee beans left');
  for (const k in POWERS) { const b = $('use-' + k), n = s.has(k), open = Progress.unlocked(k); b.hidden = !n && !open; b.classList.toggle('sel', s.power === k); b.setAttribute('aria-pressed', String(s.power === k)); b.querySelector('b').innerHTML = n ? 'x' + n : COIN + POWERS[k].price; b.setAttribute('aria-label', n ? `${POWERS[k].name}, ${n} left` : `Buy a ${POWERS[k].name.toLowerCase()} for ${POWERS[k].price} coins`); }
}
/* once per visit: a level is easier to see with the phone held sideways */
let turnTimer = 0, turnShown = false;
function turnHint(on) {
  clearTimeout(turnTimer); const el = $('turn');
  if (!on) { el.classList.remove('on'); return; }
  if (turnShown || innerWidth > innerHeight || !matchMedia('(pointer:coarse)').matches) return;
  try { if (sessionStorage.getItem('fm_last_pour_turn')) return; sessionStorage.setItem('fm_last_pour_turn', '1'); } catch (e) { /* private browsing: once per page */ }
  turnShown = true; el.lastElementChild.textContent = 'Turn sideways for a wider view'; el.classList.add('on'); turnTimer = setTimeout(turnHint, 7000);
}
function showScreen(id) { if (id) turnHint(false); for (const e of document.querySelectorAll('.screen')) e.classList.toggle('on', e.id === id); $('hud').classList.toggle('on', !id); $('power').classList.toggle('on', !id); $('hud').classList.remove('quiet'); Music.set(!id ? 'play' : id === 'paused' ? 'pause' : 'menu'); if (id !== null) hint(''); }
function drawMute(m) { for (const b of document.querySelectorAll('.mute')) { b.textContent = m ? 'Sound: off' : 'Sound: on'; b.setAttribute('aria-pressed', String(!m)); } }
function startLevel(i = 0) { scene.sound.resumeAll(); scene.build(i); scene.screen = 'play'; if (scene.far) { scene.intro = { t: 0 }; scene.stepCamera(0); } showScreen(null); $('levelName').textContent = `Level ${i + 1}: ${scene.level.name}`; hint(scene.level.hint, 7); turnHint(true); scene.ambience(true); }
const STAR = '<svg viewBox="0 0 48 46" aria-hidden="true"><path d="M24 2l6.6 14.2L46 18.1 34.6 28.7 37.6 44 24 36.4 10.4 44l3-15.3L2 18.1l15.4-1.9z"/></svg>';
const stars3 = n => [1, 2, 3].map(k => `<i class="${k <= n ? 'got' : ''}">${STAR}</i>`).join('');
const nice = n => n.toLocaleString('en');
/* every menu page is drawn from the save each time it opens */
const Pages = {
  menu() { const n = Progress.stars(); $('mTitle').innerHTML = n ? `<b>${Progress.title()}</b> ${n} of ${LEVELS.length * 3} stars, ${Progress.coins} coins` : ''; },
  levels() {
    $('levelList').innerHTML = LEVELS.map((L, i) => { const open = Progress.open(i), b = Progress.best(i); return `<li><button ${open ? '' : 'disabled'} data-level="${i}"><span class="n">${i + 1}</span><span class="t"><b>${L.name}</b><small>${open ? (b.score ? 'Best ' + nice(b.score) : 'Not poured yet') : 'Clear level ' + i + ' first'}</small></span><span class="s" aria-label="${b.stars} of 3 stars">${stars3(b.stars)}</span></button></li>`; }).join('');
    for (const b of $('levelList').querySelectorAll('button')) b.onclick = () => startLevel(+b.dataset.level);
  },
  shop() {
    $('shopCoins').innerHTML = COIN + Progress.coins;
    $('shopList').innerHTML = Object.entries(POWERS).map(([k, P]) => { const open = Progress.unlocked(k), can = Progress.coins >= P.price; return `<li class="${open ? '' : 'locked'}"><img src="art/${k}.webp" alt=""><span class="t"><b>${P.name}</b><small>${P.text}</small><small class="own">${open ? 'You have ' + Progress.owned(k) : 'Clear level ' + (P.after + 1) + ' to unlock'}</small></span><button data-buy="${k}" ${open && can ? '' : 'disabled'} aria-label="Buy a ${P.name.toLowerCase()} for ${P.price} coins">${COIN}${P.price}</button></li>`; }).join('');
    for (const b of $('shopList').querySelectorAll('button')) b.onclick = () => { if (Progress.buy(b.dataset.buy)) { scene.play('coin'); Pages.shop(); } };
  },
  ranks() {
    const me = Progress.total(), n = Progress.stars(), next = TITLES.find(t => t[0] > n);
    $('rankTitle').textContent = Progress.title(); $('rankNext').textContent = next ? `${next[0] - n} more ${next[0] - n > 1 ? 'stars' : 'star'} to become ${next[1]}.` : 'You hold the highest title.';
    $('shareRank').hidden = !me; $('shareRank').onclick = () => Card.open({ score: me, stars: 0, line: `Total score, ${n} of ${LEVELS.length * 3} stars`, title: Progress.title(), say: `I am ${Progress.title()} in The Guest: The Last Pour, with ${nice(me)} points. Can you beat me?` }, $('shareRank'));
    drawRanks(null); $('joinBox').hidden = true; $('joinNote').textContent = ''; $('rankNote').textContent = 'Looking for other players'; loadBoard();
  }
};
const plain = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
function drawRanks(board) {
  $('rankList').innerHTML = Board.merge(board, RIVALS, { name: Board.joined() || 'You', pts: Progress.total() }).map(r => r.gap ? '<li class="gap" aria-hidden="true">...</li>' : `<li class="${r.me ? 'me' : r.story ? 'story' : ''}"><span>${r.rank || ''}</span><b dir="auto">${plain(r.name)}</b><em>${nice(r.pts)}</em></li>`).join('');
}
let boardTurn = 0;
async function loadBoard() {
  const turn = ++boardTurn, late = () => turn !== boardTurn || scene.screen !== 'ranks', ready = await Board.ready(); if (late()) return;
  const alone = 'You are ranked by your best scores against characters from the story. Your scores are saved on this device.';
  if (!ready) { $('rankNote').textContent = ready === null ? 'The worldwide list cannot be reached right now. ' + alone : alone; return; }
  const sent = await Board.send(Progress.total(), Progress.stars()), board = await Board.top(); if (late()) return;
  if (!board) { $('rankNote').textContent = 'The worldwide list cannot be reached right now. ' + alone; return; }
  const name = Board.joined(); drawRanks(board); $('joinBox').hidden = !!name || !Progress.total(); if (!name && !$('joinName').value) $('joinName').value = Board.suggest();
  $('rankNote').innerHTML = 'Names in italics are characters from the story.' + (name ? (sent ? '' : ' Your newest score has not been sent yet.') + ' <button class="link" id="rename">Change my name</button>' : Progress.total() ? '' : ' Clear a level to join the worldwide list.');
  if (name) $('rename').onclick = () => { $('joinBox').hidden = false; $('joinName').value = Board.joined(); $('joinName').focus(); };
}
$('joinBox').onsubmit = async e => {
  e.preventDefault(); if ($('joinGo').disabled) return; $('joinGo').disabled = true; $('joinNote').textContent = 'One moment'; const r = await Board.join($('joinName').value); $('joinGo').disabled = false; $('joinNote').textContent = r.ok ? '' : r.text; if (r.suggest) $('joinName').value = r.suggest;
  if (r.ok) { document.activeElement.blur(); $('joinBox').hidden = true; loadBoard(); }
};
function openPage(id) { if (Pages[id]) Pages[id](); scene.screen = id; showScreen(id); }
function toMenu() { scene.sound.stopAll(); scene.build(0); openPage('menu'); }
function countUp(el, to) { const t0 = performance.now(), run = now => { const k = Math.min(1, Math.max(0, (now - t0) / 900)); el.textContent = nice(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1 && scene.screen === 'result') requestAnimationFrame(run); else el.textContent = nice(to); }; requestAnimationFrame(run); }
$('result').addEventListener('click', e => { if (Stars.busy && $('result').classList.contains('wait')) { e.stopPropagation(); Stars.skip(); } }, true);
function showResult(s, won, stars, best, before) {
  showScreen('result'); Music.set(won ? 'result' : 'lost'); if (stars === 3) Music.dip(5); $('result').classList.toggle('lost', !won); const L = s.level, share = Math.round(s.broken / s.breakable * 100), few = s.used <= L.par;
  $('rTitle').textContent = won ? stars === 3 ? 'A perfect pour.' : 'The cup is full.' : 'The cup is empty.'; $('rText').textContent = won ? stars === 3 ? 'He drinks. He asks for nothing more.' : scene.level.cups ? 'Three cups. The night is over.' : 'He drinks. He holds it out again.' : 'The lantern fades. He is still waiting.';
  const page = $('result'); $('rStars').hidden = !won; page.classList.toggle('perfect', stars === 3); page.classList.toggle('wait', stars === 3); page.scrollTop = 0;
  if (won) Stars.start($('rStars'), stars, (k, v, rate) => scene.play(k, v, rate), () => { page.classList.remove('wait'); countUp($('rScore'), s.score); });
  $('rStars').setAttribute('aria-label', stars + ' of 3 stars');
  $('rScore').textContent = nice(s.score); $('rBest').innerHTML = `${best ? 'New best score' : 'Best: ' + nice(Math.max(Progress.best(s.index).score, won ? s.score : 0))} <span class="got-coins">${COIN}+${s.coins}</span>`;
  const news = []; if (won) { if (Progress.title() !== before.title) news.push(`New title: ${Progress.title()}`); for (const k in POWERS) if (POWERS[k].after === s.index && !before.stars) news.push(`${POWERS[k].name}s are now in the shop`); }
  $('rNews').hidden = !news.length; $('rNews').innerHTML = news.map(t => `<span>${t}</span>`).join('');
  $('rGoals').hidden = !won; $('rGoals').innerHTML = [[true, 'Coffee in the cup'], [few, `${L.par} beans or fewer (you used ${s.used})`], [few && share >= L.destruction * 100, `And break ${Math.round(L.destruction * 100)}% of the objects (you broke ${share}%)`]].map(([ok, t]) => `<li class="${ok ? 'ok' : ''}">${t}</li>`).join('');
  if (won) Board.send(Progress.total(), Progress.stars());
  const more = won && s.index + 1 < LEVELS.length; $('next').hidden = !more; $('retry').textContent = won ? 'Play again' : 'Try again'; $('retry').classList.toggle('main', !more);
  $('shareScore').hidden = !won; $('shareScore').onclick = () => Card.open({ score: s.score, stars, line: `${best ? 'My best on level' : 'Level'} ${s.index + 1}: ${L.name}`, title: Progress.title(), say: `I scored ${nice(s.score)} on level ${s.index + 1} of The Guest: The Last Pour. Can you beat me?` }, $('shareScore'));
}
function pause(on) { if (on && scene.screen !== 'play') return; if (!on && scene.screen !== 'pause') return; scene.screen = on ? 'pause' : 'play'; scene.drag = null; scene.time.paused = on; on ? scene.tweens.pauseAll() : scene.tweens.resumeAll(); showScreen(on ? 'paused' : null); if (on) scene.sound.pauseAll(); else scene.sound.resumeAll(); }

const size = () => [Math.round(innerWidth * DPR()), Math.round(innerHeight * DPR())];
const game = new Phaser.Game({
  type: Phaser.AUTO, parent: 'stage', width: size()[0], height: size()[1], backgroundColor: '#07080a', banner: false, scene: [Game],
  scale: { mode: Phaser.Scale.NONE, zoom: 1 / DPR() }, loader: { imageLoadType: 'HTMLImageElement' }, input: { activePointers: 2 }, render: { antialias: true, powerPreference: 'high-performance' },
  physics: { default: 'matter', matter: { gravity: { y: 1 }, positionIterations: 10, velocityIterations: 8, enableSleeping: false } }
});
game.events.once('ready', () => { scene = game.scene.getScene('game'); });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { game.scale.setZoom(1 / DPR()); game.scale.resize(...size()); Object.assign(game.canvas.style, { width: innerWidth + 'px', height: innerHeight + 'px' }); game.scale.refresh(); }, 80); });
/* browsers allow sound only after the first touch */
for (const e of ['pointerup', 'keydown']) addEventListener(e, () => { if (!scene) return; const c = scene.sound.context; if (c && c.state !== 'running') c.resume(); Music.play(scene.sound, MUSIC); });
document.addEventListener('visibilitychange', () => { if (!scene) return; const c = scene.sound.context; if (document.hidden) { pause(true); if (c) c.suspend(); } else if (c) c.resume(); });
$('playBtn').onclick = () => Progress.stars() ? openPage('levels') : startLevel(0);
$('retry').onclick = $('restart').onclick = () => startLevel(scene.index); $('next').onclick = () => startLevel(scene.index + 1);
for (const b of document.querySelectorAll('[data-page]')) b.onclick = () => openPage(b.dataset.page);
for (const k in POWERS) $('use-' + k).onclick = () => scene.choose(k);
$('pauseBtn').onclick = () => pause(true); $('resume').onclick = () => pause(false);
for (const b of document.querySelectorAll('.toMenu')) b.onclick = toMenu;
for (const b of document.querySelectorAll('.mute')) b.onclick = () => { const m = !Progress.muted; Progress.muted = m; scene.sound.mute = m; drawMute(m); }; /* the sound manager itself answers late, so never read the state back from it */
addEventListener('keydown', e => { if (!scene) return; if (Card.shown) { if (e.key === 'Escape') Card.close(); return; } if (e.target.tagName === 'INPUT') return; if (e.key === 'Escape') pause(scene.screen === 'play'); if (e.key.toLowerCase() === 'r' && scene.screen === 'play') startLevel(scene.index); });
addEventListener('contextmenu', e => { if (e.target.id !== 'shareImg') e.preventDefault(); }); /* press and hold saves the share card */
if (new URLSearchParams(location.search).has('test')) window.__g = { showResult, get s() { return scene; }, Progress, POWERS, open: openPage, start: startLevel, game };
})();
