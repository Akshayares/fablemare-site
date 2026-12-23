/* Fablemare site behaviour: no trackers, no cookies, nothing leaves the browser. */
(() => {
  const doc = document.documentElement;
  doc.classList.remove('no-js');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };

  /* header turns solid on scroll */
  const header = $('.site-header');
  const onScroll = () => header && header.classList.toggle('solid', scrollY > 30);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* mobile drawer */
  const drawer = $('#drawer'), menuBtn = $('.menu-btn');
  let lastFocus = null;
  const setDrawer = (open) => {
    if (!drawer) return;
    drawer.classList.toggle('open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    menuBtn && menuBtn.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('locked', open);
    if (open) { lastFocus = document.activeElement; setTimeout(() => { const a = $('.close', drawer); a && a.focus(); }, 60); }
    else if (lastFocus) lastFocus.focus();
  };
  menuBtn && menuBtn.addEventListener('click', () => setDrawer(true));
  drawer && drawer.addEventListener('click', e => { if (e.target.closest('.scrim,.close,a')) setDrawer(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && drawer && drawer.classList.contains('open')) setDrawer(false); });
  drawer && drawer.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const f = $$('a,button', $('.panel', drawer)); if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });

  /* reveal on scroll */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => {
    es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }) : null;
  $$('.reveal').forEach(el => io ? io.observe(el) : el.classList.add('in'));

  /* film grain */
  if (!reduce) { const g = document.createElement('div'); g.className = 'grain'; g.setAttribute('aria-hidden', 'true'); document.body.appendChild(g); }

  /* custom cursor on mouse/trackpad only */
  let mx = innerWidth / 2, my = innerHeight / 2;
  if (fine && !reduce) {
    doc.classList.add('has-cursor');
    const dot = document.createElement('div'); dot.className = 'cursor-dot';
    const ring = document.createElement('div'); ring.className = 'cursor-ring';
    dot.setAttribute('aria-hidden', 'true'); ring.setAttribute('aria-hidden', 'true');
    document.body.append(dot, ring);
    let rx = mx, ry = my;
    addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; dot.style.transform = `translate3d(${mx}px,${my}px,0)`; }, { passive: true });
    document.addEventListener('mouseover', e => ring.classList.toggle('hover', !!e.target.closest('a,button,.card,input')));
    document.addEventListener('mouseleave', () => { dot.style.opacity = ring.style.opacity = 0; });
    document.addEventListener('mouseenter', () => { dot.style.opacity = ring.style.opacity = 1; });
    (function loop() { rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18; ring.style.transform = `translate3d(${rx}px,${ry}px,0)`; requestAnimationFrame(loop); })();
  }

  /* ambient sound, off until the visitor turns it on */
  const soundBtns = $$('.sound');
  if (soundBtns.length) {
    let audio = null, on = false, fade = 0;
    const set = (v) => {
      on = v;
      soundBtns.forEach(b => { b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Turn ambient sound off' : 'Turn ambient sound on'); });
      if (on && !audio) { audio = new Audio('/follow/ambience.mp3'); audio.loop = true; audio.volume = 0; }
      if (!audio) return;
      clearInterval(fade);
      if (on) audio.play().catch(() => set(false));
      fade = setInterval(() => {
        const target = on ? 0.35 : 0, v2 = audio.volume + (target - audio.volume) * 0.15;
        audio.volume = Math.abs(target - v2) < 0.01 ? target : v2;
        if (audio.volume === target) { clearInterval(fade); if (!on) audio.pause(); }
      }, 50);
    };
    soundBtns.forEach(b => b.addEventListener('click', () => set(!on)));
  }

  /* legends archive: status chips + live search */
  const cards = $$('#archive .card[data-status]');
  if (cards.length) {
    const chips = $$('#archive .chip'), q = $('#legend-search'), empty = $('#archive .empty'), count = $('#archive-count');
    let filter = 'all';
    const apply = () => {
      const term = (q && q.value || '').trim().toLowerCase();
      let shown = 0;
      cards.forEach(c => {
        const st = c.dataset.status;
        const okF = filter === 'all' || st === filter;
        const okQ = !term || (c.dataset.search + ' ' + c.textContent).toLowerCase().includes(term);
        const vis = st === 'open' ? (filter === 'all' && !term) : (okF && okQ);
        c.hidden = !vis; if (vis && st !== 'open') shown++;
      });
      empty && empty.classList.toggle('show', shown === 0);
      if (count) count.textContent = shown === 1 ? '1 legend shown' : shown + ' legends shown';
    };
    chips.forEach(ch => ch.addEventListener('click', () => {
      filter = ch.dataset.filter;
      chips.forEach(c => c.setAttribute('aria-pressed', String(c === ch)));
      apply();
    }));
    q && q.addEventListener('input', apply);
    $$('[data-set-filter]').forEach(a => a.addEventListener('click', () => {
      const ch = chips.find(c => c.dataset.filter === a.dataset.setFilter); ch && ch.click();
    }));
  }

  /* folklore atlas */
  const atlas = $('#atlas-panel');
  if (atlas) {
    const L = {
      gulf: { kicker: 'Chapter one · 3 stories', title: 'The Arabian Gulf', text: 'Where Fablemare begins: warnings told on the corniche after dark, by pearl divers on the night watch, and around the coffee pot in a desert majlis.', facts: [['I. Umm Al Duwais', 'Live · Watch & play'], ['II. Bu Darya', 'Live · Watch'], ['III. The Guest', 'Premiere soon']], btns: [['See the Gulf legends', '#archive', 1]] },
      umm: { img: '/umm.jpg', kicker: 'Episode 01 · Live', title: 'Umm Al Duwais', text: 'The woman who smells of oud and gold, walking the shore road at night. Emirati parents warned that whoever follows her does not come home.', facts: [['Where', 'UAE coast'], ['Film', '8:24'], ['Game', "Don't Look Back"]], btns: [['Read the dossier', '/legends/umm-al-duwais.html', 1], ['Play the legend', '/follow/', 0]] },
      bud: { img: '/budarya.jpg', kicker: 'Episode 02 · Live', title: 'Bu Darya', text: 'The Father of the Sea. Pearl divers said he climbs aboard while the crew sleeps, or calls from the black water like a drowning man.', facts: [['Where', 'Gulf pearl banks'], ['Film', '9:23'], ['Told by', 'Pearling crews']], btns: [['Read the dossier', '/legends/bu-darya.html', 1]] },
      guest: { kicker: 'Episode 03 · Premiere soon', title: 'The Guest', soon: true, text: 'A farm at the end of a dead caravan road. Three knocks. A guest whose coffee cup must never be left empty.', facts: [['Where', 'Desert interior'], ['Film', '8:45'], ['Status', 'Finished · not yet released']], btns: [['Read the dossier', '/legends/the-guest.html', 1]] }
    };
    const pins = $$('.pin');
    const show = (key) => {
      const d = L[key]; if (!d) return;
      pins.forEach(p => p.setAttribute('aria-pressed', String(p.dataset.key === key)));
      atlas.innerHTML = '';
      const k = document.createElement('p'); k.className = 'kicker' + (d.soon ? ' soon' : ''); k.textContent = d.kicker;
      const h = document.createElement('h3'); h.textContent = d.title;
      const p = document.createElement('p'); p.textContent = d.text;
      const dl = document.createElement('dl'); dl.className = 'facts';
      d.facts.forEach(([a, b]) => { const r = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = a; dd.textContent = b; r.append(dt, dd); dl.append(r); });
      const bw = document.createElement('div'); bw.className = 'btns';
      d.btns.forEach(([t, href, gold]) => { const a = document.createElement('a'); a.className = 'btn small' + (gold ? ' gold' : ''); a.href = href; a.textContent = t; bw.append(a); });
      if (key !== 'gulf') { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small'; b.textContent = 'Back to the Gulf'; b.addEventListener('click', () => show('gulf')); bw.append(b); }
      atlas.append(k, h, p, dl, bw);
      dispatchEvent(new CustomEvent('atlas:show', { detail: key }));
    };
    window.FablemareAtlas = { show, stories: L };
    pins.forEach(p => p.addEventListener('click', () => show(p.getAttribute('aria-pressed') === 'true' ? 'gulf' : p.dataset.key)));
    /* the 3D globe loads only when the visitor gets near the atlas */
    const loadGlobe = () => { const g = document.createElement('script'); g.src = '/globe.js?v=1'; document.body.append(g); };
    if ('IntersectionObserver' in window) {
      const gio = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { gio.disconnect(); loadGlobe(); } }, { rootMargin: '900px 0px' });
      gio.observe(atlas.closest('section'));
    }
  }

  /* game: best night saved on this device by the game itself */
  const bestEl = $('#best-night');
  if (bestEl) {
    const n = Number(read('fm_dlb_best_night', 0)) || 0, s = Number(read('fm_dlb_best_score', 0)) || 0;
    bestEl.textContent = n ? 'Night ' + n : 'No nights yet';
    const sc = $('#best-score'); if (sc) sc.textContent = s ? s.toLocaleString('en') + ' points' : 'Your first walk is waiting';
    $$('.ranks li[data-night]').forEach(li => li.classList.toggle('got', n >= Number(li.dataset.night)));
  }

  /* privacy + terms in a modal (falls back to the normal page) */
  const dlg = $('#legal');
  $$('a[data-modal]').forEach(a => a.addEventListener('click', async e => {
    if (!dlg || typeof dlg.showModal !== 'function') return;
    e.preventDefault();
    try {
      const r = await fetch(a.getAttribute('href'), { cache: 'no-cache' });
      const html = new DOMParser().parseFromString(await r.text(), 'text/html');
      const main = html.querySelector('main.doc'); if (!main) throw 0;
      $('.mhead h2', dlg).textContent = (main.querySelector('h1') || {}).textContent || a.textContent;
      const body = $('.mbody', dlg); body.innerHTML = main.innerHTML; body.scrollTop = 0;
      doc.classList.remove('has-cursor');
      dlg.showModal();
    } catch (err) { location.href = a.href; }
  }));
  if (dlg) {
    dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.mclose')) dlg.close(); });
    dlg.addEventListener('close', () => { if (fine && !reduce) doc.classList.add('has-cursor'); });
  }

  /* YouTube: load the player only after a click (privacy-enhanced mode) */
  $$('.player button[data-yt]').forEach(b => b.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(b.dataset.yt) + '?autoplay=1&rel=0';
    f.title = b.dataset.title || 'Fablemare episode';
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.allowFullscreen = true;
    b.replaceWith(f);
  }));

  /* dossier: highlight the section being read */
  const toc = $$('.toc a');
  if (toc.length && 'IntersectionObserver' in window) {
    const map = new Map(toc.map(a => [a.getAttribute('href').slice(1), a]));
    const tio = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { toc.forEach(a => a.classList.remove('on')); const a = map.get(e.target.id); a && a.classList.add('on'); }
    }), { rootMargin: '-30% 0px -60% 0px' });
    map.forEach((a, id) => { const s = document.getElementById(id); s && tio.observe(s); });
  }

  /* hero: drifting fog and embers that brighten near the pointer */
  const hero = $('.hero'), cv = hero && $('canvas', hero);
  if (!cv || reduce) return;
  const ctx = cv.getContext('2d');
  let W, H, DPR = Math.min(devicePixelRatio || 1, 2), lx = .7, ly = .45, tx = .7, ty = .45, lastMove = -1e9, visible = true;
  const size = () => { W = hero.clientWidth; H = hero.clientHeight; cv.width = W * DPR; cv.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); };
  size(); addEventListener('resize', size);
  hero.addEventListener('mousemove', e => { const r = hero.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width; ty = (e.clientY - r.top) / r.height; lastMove = performance.now(); }, { passive: true });
  if (io) new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(hero);
  const fog = Array.from({ length: 8 }, () => ({ x: Math.random(), y: .45 + Math.random() * .55, r: .25 + Math.random() * .35, v: (Math.random() * .4 + .15) * (Math.random() < .5 ? -1 : 1) / 1000, a: .04 + Math.random() * .05 }));
  const embers = Array.from({ length: 28 }, () => ({ x: Math.random(), y: Math.random(), v: .0004 + Math.random() * .0009, s: .6 + Math.random() * 1.6, p: Math.random() * 6.28 }));
  (function frame(t) {
    requestAnimationFrame(frame);
    if (!visible) return;
    if (!fine || t - lastMove > 2500) { tx = .66 + Math.sin(t / 3200) * .2; ty = .45 + Math.sin(t / 2300) * .12; }
    lx += (tx - lx) * .06; ly += (ty - ly) * .06;
    ctx.clearRect(0, 0, W, H);
    const gx = lx * W, gy = ly * H, glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, 320);
    glow.addColorStop(0, 'rgba(255,190,110,.10)'); glow.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    for (const f of fog) {
      f.x += f.v; if (f.x < -.4) f.x = 1.4; if (f.x > 1.4) f.x = -.4;
      const fx = f.x * W, fy = f.y * H, fr = f.r * Math.max(W, H), g = ctx.createRadialGradient(fx, fy, 0, fx, fy, fr);
      g.addColorStop(0, `rgba(170,185,190,${f.a})`); g.addColorStop(1, 'rgba(170,185,190,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    for (const e of embers) {
      e.y -= e.v; e.p += .02; if (e.y < -.05) { e.y = 1.05; e.x = Math.random(); }
      const d = Math.hypot(e.x - lx, (e.y - ly) * H / W), a = Math.max(.15, 1 - d * 2.2);
      ctx.fillStyle = `rgba(255,${170 + (e.s * 20) | 0},100,${.55 * a})`;
      ctx.beginPath(); ctx.arc((e.x + Math.sin(e.p) * .01) * W, e.y * H, e.s, 0, 6.283); ctx.fill();
    }
  })(0);
})();
