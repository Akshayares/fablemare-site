/* The picture a player can share: drawn from the game's own art when the share page opens. */
window.Card = (() => {
  const W = 1080, H = 1350, LINK = 'https://fablemare.com/games/the-guest/', FONT = 'Cardo, Georgia, serif';
  const $ = id => document.getElementById(id), nice = n => n.toLocaleString('en');
  const loaded = {}, picture = src => loaded[src] || (loaded[src] = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { delete loaded[src]; no(new Error('Could not load ' + src)); }; i.src = src; }));
  let file = null, words = '', turn = 0, back = null, now = null, ready = null, wait = 0;

  /* the player's name stays on this device; the name picked in Don't Look Back is offered the first time */
  const KEY = 'fm_last_pour_name', clean = s => String(s).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);
  const Name = {
    get() { try { const mine = localStorage.getItem(KEY); return clean(mine !== null ? mine : JSON.parse(localStorage.getItem('fm_dlb_name')) || ''); } catch (e) { return ''; } },
    set(v) { try { localStorage.setItem(KEY, clean(v)); } catch (e) { /* private browsing: the name is used once */ } }
  };

  function text(x, str, px, py, size, color, { bold = false, align = 'center', max = 0 } = {}) {
    const font = s => `${bold ? '700 ' : ''}${s}px ${FONT}`; x.font = font(size);
    if (max) while (size > 24 && x.measureText(str).width > max) x.font = font(size -= 2);
    x.textAlign = align; x.fillStyle = color; x.fillText(str, px, py);
  }

  /* everything behind the words: drawn once, then reused while the player types */
  let scenery = null;
  async function backdrop() {
    if (scenery) return scenery;
    const [wall, guest] = await Promise.all([picture('art/room-tall.webp'), picture('art/loom.webp'), document.fonts.load(`700 40px Cardo`), document.fonts.load(`40px Cardo`)]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#07080a'; x.fillRect(0, 0, W, H);
    /* the majlis wall, with the lamp to the left of him, as in the picture of the Guest */
    x.drawImage(wall, 0, 180, 960, 1000, 0, -40, W, W * 1000 / 960);
    x.globalCompositeOperation = 'color'; x.fillStyle = 'rgba(96,60,28,.9)'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; /* no cold tones: only lamp brown */
    let g = x.createRadialGradient(40, 470, 0, 40, 470, 760); g.addColorStop(0, 'rgba(255,160,62,.5)'); g.addColorStop(.45, 'rgba(196,98,26,.2)'); g.addColorStop(1, 'rgba(120,50,10,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.drawImage(guest, 160, 34, 760, 950);
    g = x.createLinearGradient(0, 640, 0, 960); g.addColorStop(0, 'rgba(7,8,10,0)'); g.addColorStop(.55, 'rgba(7,8,10,.86)'); g.addColorStop(1, '#07080a'); x.fillStyle = g; x.fillRect(0, 640, W, H - 640);
    g = x.createLinearGradient(0, 0, 0, 200); g.addColorStop(0, 'rgba(7,8,10,.75)'); g.addColorStop(1, 'rgba(7,8,10,0)'); x.fillStyle = g; x.fillRect(0, 0, W, 200);
    return scenery = c;
  }

  async function draw(d) {
    const under = await backdrop(), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(under, 0, 0);
    const up = d.name ? 1 : 0; /* a name needs one more line, so the rest moves up a little */
    if (d.stars) for (let i = 0; i < 3; i++) Stars.still(x, W / 2 + (i - 1) * 150, 866 - up * 20 - (i === 1 ? 12 : 0), (i === 1 ? 66 : 56) - up * 6, i < d.stars, i);
    text(x, nice(d.score), W / 2, 1062 - up * 38, 158 - up * 22, '#fff0c9', { bold: true, max: 900 });
    if (up) text(x, d.name, W / 2, 1098, 60, '#f6e9cb', { bold: true, max: 900 });
    text(x, d.line, W / 2, up ? 1147 : 1130, 42 - up * 4, '#efe6d2', { max: 940 });
    text(x, d.title, W / 2, up ? 1194 : 1183, 42 - up * 2, '#d9b364', { bold: true, max: 940 });
    x.fillStyle = 'rgba(201,164,92,.4)'; x.fillRect(64, 1218, W - 128, 2);
    text(x, 'The Guest', 64, 1274, 50, '#f6e9cb', { bold: true, align: 'left' }); text(x, 'The Last Pour', 64, 1314, 34, '#d9b364', { align: 'left' });
    text(x, 'Play free', W - 64, 1270, 38, '#efe6d2', { align: 'right' }); text(x, 'fablemare.com/games/the-guest', W - 64, 1314, 34, '#d9b364', { align: 'right' });
    return c;
  }

  const say = t => { $('shareNote').textContent = t; };
  /* d: { score, stars, line, title, say } ; from: the page to go back to */
  function open(d, from) {
    now = d; back = from; words = d.say; $('shareName').value = Name.get(); $('shareSave').hidden = true; $('shareImg').hidden = true; say('Drawing your card');
    $('share').classList.add('on'); $('share').scrollTop = 0; $('shareClose').focus({ preventScroll: true }); return redraw();
  }
  const redraw = () => { clearTimeout(wait); wait = 0; return ready = paint({ ...now, name: clean($('shareName').value) }); };
  async function paint(d) {
    const me = ++turn; file = null;
    try {
      const url = (await draw(d)).toDataURL('image/jpeg', .93); if (me !== turn) return; /* toBlob waits for an idle moment, which can take seconds while the game runs */
      file = new File([Uint8Array.from(atob(url.split(',')[1]), ch => ch.charCodeAt(0))], 'the-last-pour.jpg', { type: 'image/jpeg' });
      $('shareImg').src = url; $('shareImg').alt = `Share card${d.name ? ' of ' + d.name : ''}: ${nice(d.score)} points. ${d.line}. ${d.title}.`; $('shareImg').hidden = false; $('shareSave').href = url; $('shareSave').hidden = false; say('');
    } catch (e) { console.error(e); if (me === turn) say('The picture could not be drawn. You can still share the link.'); }
  }
  function close() { turn++; clearTimeout(wait); wait = 0; $('share').classList.remove('on'); if (back) back.focus({ preventScroll: true }); }

  async function send() {
    if (wait) redraw(); await ready; /* never send a card with a half-typed name */
    const both = `${words} ${LINK}`;
    try {
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], text: both });
      if (navigator.share) return await navigator.share({ title: 'The Guest: The Last Pour', text: words, url: LINK });
    } catch (e) { if (e.name === 'AbortError') return; }
    copy(file ? 'Sharing is not available here. The text and link are copied, and you can save the picture.' : undefined);
  }
  async function copy(done = 'Text and link copied.') {
    const both = `${words} ${LINK}`; try { await navigator.clipboard.writeText(both); say(done); } catch (e) { say(both); }
  }
  $('shareName').oninput = () => { Name.set($('shareName').value); clearTimeout(wait); wait = setTimeout(redraw, 150); };
  $('shareName').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
  $('shareSend').onclick = send; $('shareCopy').onclick = () => copy(); $('shareClose').onclick = close;
  return { open, close, draw, get shown() { return $('share').classList.contains('on'); } };
})();
