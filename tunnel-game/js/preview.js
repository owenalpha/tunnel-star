// Plays a few seconds of a song while the mouse is over it in a list.
// Built-in songs have a short clip in songs/previews/. A player's own file gives a piece from its middle.
let ctx, now = null, wait = 0, turn = 0; const kept = new Map();
async function clip(song) {
  if (!song.file) { const r = await fetch(song.src.replace('songs/', 'songs/previews/')); if (!r.ok) throw new Error('no preview'); return ctx.decodeAudioData(await r.arrayBuffer()); }
  const f = song.file; // an MP3 can be read from anywhere, which is much quicker than reading all of it
  if (/\.mp3$/i.test(f.name) && f.size > 1.5e6) try { return await ctx.decodeAudioData(await f.slice(f.size / 3, f.size / 3 + 5e5).arrayBuffer()); } catch { }
  return ctx.decodeAudioData(await f.arrayBuffer());
}
export function stopPreview() {
  clearTimeout(wait); turn++; if (!now) return; const { src, gain, el } = now, t = ctx.currentTime; now = null; el.classList.remove('playing');
  gain.gain.cancelScheduledValues(t); gain.gain.setTargetAtTime(0, t, 0.04); src.stop(t + 0.25);
}
async function play(el, key, find) {
  const mine = turn; try {
    ctx ||= new AudioContext(); ctx.resume().catch(() => { }); // stays silent if the browser allows no sound yet
    let b = kept.get(key); if (!b) { const s = await find(); if (!s) return; b = await clip(s); kept.set(key, b); if (kept.size > 12) kept.delete(kept.keys().next().value); }
    if (mine !== turn || ctx.state !== 'running') return;
    const src = ctx.createBufferSource(), gain = ctx.createGain(), t = ctx.currentTime, at = b.duration > 30 ? b.duration / 3 : 0, len = Math.min(9, b.duration - at); src.buffer = b;
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(0.7, t + 0.15); gain.gain.setValueAtTime(0.7, t + len - 1); gain.gain.linearRampToValueAtTime(0, t + len);
    src.connect(gain).connect(ctx.destination); src.start(t, at, len); el.classList.add('playing'); now = { src, gain, el, key }; src.onended = () => { if (now?.src === src) { now = null; el.classList.remove('playing'); } };
  } catch { } // no preview is no reason to bother the player
}
// find() gives the song, { src } or { file }, when it is needed.
export function previewOn(el, key, find) {
  const go = () => { stopPreview(); wait = setTimeout(play, 220, el, key, find); };
  el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') go(); }); el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') stopPreview(); });
  return go;
}
export const previewing = () => now?.key;
