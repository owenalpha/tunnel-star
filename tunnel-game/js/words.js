// The words of the player's own song: typed or pasted by the player, timed by tapping along once, shown line by line while playing.
// Kept in this browser under the song's name. A timed lyrics file (.lrc) works too and needs no tapping.
import { stopPreview } from './preview.js';
import { readTags } from './tags.js';
// Words that come with the game, already timed: { title, durationSec, src }. Used when the player opens that song.
export const READY = [];
const same = (a, b) => { const n = x => x.toLowerCase().replace(/[^a-z0-9]+/g, ''); return !!n(a) && n(a) === n(b); };
export async function look(song) { // what the file itself brings along
  if (song.id !== 'file' || song.tags) return; song.tags = await readTags(song.file);
  const r = READY.find(x => same(x.title, song.tags.title) || same(x.title, song.title)); if (!r) return;
  try { const j = await (await fetch(r.src)).json(); song.ready = { text: j.lines.map(l => l.text).join('\n'), lines: j.lines.map(l => ({ t: l.t, end: l.end, s: l.text })), length: j.durationSec }; } catch { }
}
const $ = id => document.getElementById(id), KEY = 'tunnel.words';
const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const wordsOf = song => { if (song.id !== 'file') return null; const a = all(), mine = a[song.title] || a[song.file?.name.replace(/\.[^.]+$/, '')]; return mine?.lines.length ? mine : song.ready && !(Math.abs((song.buffer || song.sound)?.duration - song.ready.length) > 3) ? song.ready : mine || null; }; // { text, lines: [{ t, s }] }
function keep(title, w) { const a = all(); if (w) a[title] = w; else delete a[title]; try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch { return false; } }
export function parse(text) { // lines, with times when the text is in .lrc form
  const off = +(/^\s*\[offset:\s*([+-]?\d+)/im.exec(text)?.[1] || 0) / 1000, timed = [], plain = [];
  for (const raw of text.split(/\r?\n/)) {
    if (/^\s*\[[a-z#]+:/i.test(raw) || /^\s*\[(?!\d+:)[^\]]*\]\s*$/.test(raw)) continue; // title, artist and so on, or a label such as [Chorus]
    const at = [...raw.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)], s = raw.replace(/\[\d+:\d+(?:[.:]\d+)?\]|<\d+:\d+(?:[.:]\d+)?>/g, '').replace(/\s+/g, ' ').trim();
    for (const m of at) timed.push({ t: Math.max(0, m[1] * 60 + +m[2].replace(':', '.') - off), s });
    if (s) plain.push(s);
  }
  return { timed: timed.sort((a, b) => a.t - b.t), plain };
}
export function lineAt(lines, t) { const l = lines?.findLast(x => x.t <= t); return l && t < (l.end ? l.end + 0.6 : l.t + 12) ? l.s : ''; }

// init({ sound, changed }): sound(song) gives { ctx, buffer } ready to play, changed() after saving
export function init({ sound, changed }) {
  const box = $('words'); let song = null, list = [], lines = [], src = null, ctx = null, began = 0, asked = 0;
  const say = s => { $('wSay').textContent = s; };
  const stop = () => { try { src?.stop(); } catch { } if (src) src.onended = null; src = null; };
  const time = () => ctx.currentTime - began - (ctx.outputLatency || ctx.baseLatency || 0);
  const stage = on => { $('wEdit').hidden = on; $('wTap').hidden = !on; };
  function from(buffer, at) { stop(); src = ctx.createBufferSource(); src.buffer = buffer; src.connect(ctx.destination); began = ctx.currentTime + 0.1 - at; src.start(ctx.currentTime + 0.1, at); src.onended = finish; }
  function draw() { $('wNow').textContent = lines.length ? list[lines.length - 1] : 'The song is starting'; $('wNext').textContent = list[lines.length] || ''; $('wCount').textContent = `Line ${Math.min(list.length, lines.length + 1)} of ${list.length}`; $('wBack').disabled = !lines.length; }
  function tap() { if (!src || lines.length >= list.length) return; lines.push({ t: Math.max(0, time() - 0.1), s: list[lines.length] }); draw(); if (lines.length === list.length) finish(); }
  function finish() {
    stop(); stage(false); if (!lines.length) return say('No lines were timed. Try again when you are ready.');
    const ok = keep(song.title, { text: $('wText').value, lines }); changed();
    say(!ok ? 'This browser has no room to save the words.' : lines.length < list.length ? `The first ${lines.length} of ${list.length} lines are timed and saved.` : 'All lines are timed and saved. They will show while the song plays.');
  }
  function save() {
    const text = $('wText').value, { timed, plain } = parse(text), old = wordsOf(song);
    if (!plain.length) { keep(song.title, null); return []; }
    if (old === song.ready && old?.text === text) return plain; // nothing changed
    const fits = old?.lines.length && parse(old.text).plain.join('\n') === plain.join('\n'); // only spacing changed: the times still fit
    keep(song.title, { text, lines: timed.length ? timed : fits ? old.lines : [] }); return plain;
  }
  $('wOpen').onclick = async () => { stopPreview(); song = $('wOpen').song; await look(song); const w = wordsOf(song); $('wText').value = w?.text || song.tags?.words || ''; $('wTitle').textContent = `Words for ${song.title}`; stage(false); say(w?.lines.length ? 'These words are timed and ready.' : !w && song.tags?.words ? 'These words came with your file. Check them, then time them.' : ''); box.showModal(); };
  $('wFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; $('wText').value = await f.text(); say(parse($('wText').value).timed.length ? 'This file already has times. Press Done.' : 'Now time the words.'); };
  $('wStart').onclick = async () => {
    const { timed, plain } = parse($('wText').value); if (!plain.length) return say('Type or paste the words first.');
    if (timed.length) { save(); changed(); return say('These words already have times, so they are ready.'); }
    const mine = ++asked; say('Getting the song ready'); $('wStart').disabled = true;
    try { const r = await sound(song); if (mine !== asked || !box.open) return; ctx = r.ctx; list = plain; lines = []; say(''); stage(true); from(r.buffer, 0); draw(); $('wHit').focus(); }
    catch { say('That song could not be played.'); } finally { $('wStart').disabled = false; }
  };
  $('wHit').onpointerdown = e => { e.preventDefault(); tap(); };
  $('wHit').onclick = e => { if (!e.pointerType && !e.detail) tap(); }; // keyboard and the hand pointer
  $('wBack').onclick = () => { if (!src || !lines.length) return; lines.pop(); const b = src.buffer; from(b, Math.max(0, (lines.at(-1)?.t ?? 0) - (lines.length ? 1 : 0))); draw(); $('wHit').focus(); };
  $('wStop').onclick = finish; $('wClose').onclick = () => box.close();
  box.addEventListener('keydown', e => { e.stopPropagation(); if (!$('wTap').hidden && e.key === ' ' && e.target !== $('wBack') && e.target !== $('wStop')) { e.preventDefault(); if (!e.repeat) tap(); } });
  box.addEventListener('keyup', e => { if (!$('wTap').hidden && e.key === ' ' && e.target === $('wHit')) e.preventDefault(); });
  box.addEventListener('close', () => { asked++; if (!$('wTap').hidden) { finish(); } else save(); changed(); });
  const songPicked = s => { $('wOpen').song = s; $('wOpen').hidden = s.id !== 'file'; $('wOpen').textContent = wordsOf(s) ? 'Words' : 'Add words'; if (s.id === 'file' && !s.tags) look(s).then(() => { if ($('wOpen').song === s) songPicked(s); }); };
  return { songPicked };
}
