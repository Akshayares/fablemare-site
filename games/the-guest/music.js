/* Background music. Each file holds its loop with a little extra on both sides, so the repeat is cut inside the sound and never clicks or leaves a gap. */
window.Music = (() => {
  const PAD = .25, LEVEL = { menu: .85, play: .6, pause: .35, result: .5, lost: .25 };
  let ctx, out, gain, node, track, wanted, mood = 'menu', cache = {};
  function set(name) { mood = name; if (gain) { const t = ctx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setTargetAtTime(LEVEL[name] ?? .6, t, .5); } }
  /* a small dip, so an important sound is heard clearly */
  function dip(seconds) { if (!gain) return; const t = ctx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setTargetAtTime(.18, t, .15); gain.gain.setTargetAtTime(LEVEL[mood] ?? .6, t + seconds, .9); }
  function begin(buffer, t) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer; s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + t.loop; g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.6); s.connect(g).connect(gain); s.start(0, PAD); return { s, g }; }
  function stop() { if (!node) return; const { s, g } = node, t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .25); s.stop(t + 1.5); node = null; }
  async function play(manager, t) {
    if (!manager.context || wanted === t) return; wanted = t; if (!t) { stop(); track = null; return; } ctx = manager.context; out = manager.destination;
    if (!gain) { gain = ctx.createGain(); gain.gain.value = LEVEL[mood]; gain.connect(out); }
    try { const buffer = cache[t.file] = cache[t.file] || await ctx.decodeAudioData(await (await fetch(t.file)).arrayBuffer()); if (wanted !== t) return; stop(); track = t; node = begin(buffer, t); } catch (e) { wanted = null; console.error('Could not play the music', e); }
  }
  return { manager: null, play, set, dip, get track() { return track; } };
})();
