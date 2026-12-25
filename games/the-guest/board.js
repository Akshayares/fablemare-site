/* The worldwide leaderboard. It uses the same Fablemare service and the same player as Don't Look Back. Nothing is sent before the player joins, and if the service does not know this game yet the rank list simply stays on the device. */
window.Board = (() => {
  const LIVE = 'https://script.google.com/macros/s/AKfycbwukLqKZLBv_a2wbd6-XA6ZTzdU5tWBeFjFog0b7hOApav3GWFHFzMUVFmKIkVI--87xw/exec', GAME = 'pour';
  const URL_ = location.hostname === 'localhost' && new URLSearchParams(location.search).get('lb') || LIVE;
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private browsing */ } } };
  const random = (n, chars) => Array.from(crypto.getRandomValues(new Uint8Array(n)), v => chars[v % chars.length]).join('');
  const LOW = 'abcdefghijklmnopqrstuvwxyz0123456789', ALL = LOW + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const day = () => new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
  let known = null, sending = null;

  const player = () => { const p = store.get('fm_player', null); return p && p.id && p.key ? p : null; };
  const joined = () => { const p = player(); return p && p.name && store.get('fm_last_pour_joined', false) ? p.name : ''; };
  async function ask(params) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000);
    try { return await (await fetch(URL_ + '?' + new URLSearchParams(params), { cache: 'no-store', signal: stop.signal })).json(); } catch (e) { return null; } finally { clearTimeout(t); }
  }
  /* true: the service knows this game. false: not yet. null: no connection */
  async function ready() { if (known) return true; const j = await ask({ a: 'pulse', game: GAME }); return j ? (known = !!j.ok) : null; }

  const tidy = s => String(s).trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_.\-\u0600-\u06ff]/g, '').slice(0, 14);
  async function join(raw) {
    const name = tidy(raw); if (name.length < 3) return { ok: false, text: 'Use 3 to 14 letters or numbers.' };
    const p = player() || { id: random(16, LOW), key: random(28, ALL), name: '' }, j = await ask({ a: 'claim', id: p.id, key: p.key, name });
    if (!j) return { ok: false, text: 'No connection. Try again in a moment.' };
    if (!j.ok) return { ok: false, text: j.err === 'taken' ? `That name is taken. ${j.suggest} is free.` : 'Please choose another name.', suggest: j.err === 'taken' ? j.suggest : '' };
    p.name = j.name; store.set('fm_player', p); store.set('fm_dlb_name', j.name); store.set('fm_last_pour_joined', true); return { ok: true };
  }

  /* send the total when it is higher than the last one the service took */
  async function send(total, stars) {
    if (!joined() || total <= store.get('fm_last_pour_sent', 0)) return true;
    while (sending) await sending;
    if (total <= store.get('fm_last_pour_sent', 0)) return true;
    const p = player(); sending = ask({ a: 'submit', d: JSON.stringify({ id: p.id, key: p.key, game: GAME, score: total, night: stars, dur: 0, seed: day() }) }); const j = await sending; sending = null;
    if (j && j.ok) store.set('fm_last_pour_sent', total); return !!(j && j.ok);
  }
  async function top() { const p = joined() && player(), j = await ask(p ? { a: 'board', game: GAME, b: 'all', id: p.id } : { a: 'board', game: GAME, b: 'all' }); return j && j.ok ? j : null; }

  /* players and story characters in one order. Returns the first ten, and the player's own place when it is lower down */
  function merge(j, characters, me) {
    const seen = new Set(), rows = characters.map(([name, pts]) => ({ name, pts, story: true })); let mine = false;
    const add = (r, place) => { if (r.staff || seen.has(r.name)) return; seen.add(r.name); if (r.me) mine = true; rows.push({ name: r.name, pts: r.score, me: !!r.me, place }); };
    ((j && j.top) || []).forEach((r, i) => add(r, i + 1)); ((j && j.near) || []).forEach(r => add(r, r.rank));
    if (!mine) { const above = rows.filter(r => !r.story && r.pts >= me.pts).length; rows.push({ name: me.name, pts: me.pts, me: true, place: above + 1, guess: !!j && j.total > j.top.length && above >= j.top.length }); }
    rows.sort((a, b) => b.pts - a.pts || (a.me ? 1 : b.me ? -1 : 0));
    rows.forEach((r, i) => {
      const before = i ? rows[i - 1].rank : 0;
      r.rank = r.guess ? 0 : r.story ? (i && !before ? 0 : before + 1) : r.place + rows.slice(0, i).filter(c => c.story).length + (!mine && !r.me && r.pts < me.pts ? 1 : 0);
    });
    const at = rows.findIndex(r => r.me); return at < 10 ? rows.slice(0, 10) : [...rows.slice(0, 8), { gap: true }, ...rows.slice(at - 1, at + 2)];
  }
  /* the name from Don't Look Back or from the share card, ready to use */
  const suggest = () => { let card = ''; try { card = localStorage.getItem('fm_last_pour_name') || ''; } catch (e) { /* private browsing */ } return tidy(store.get('fm_dlb_name', '') || card); };
  return { suggest, ready, join, joined, send, top, merge, tidy };
})();
