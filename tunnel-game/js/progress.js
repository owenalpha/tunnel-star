// Moves progress from one copy of the game to another, such as from the web page to the version on the computer.
// Each copy keeps everything in its own browser storage, so the player copies a code here and pastes it there.
// Loading only ever adds: points from both copies count once each, and unlocks, favorites, songs and words are joined.
// The choices on the start page (avatar, tunnel, level, options) become the ones from the code. Music files do not travel.
import { SHOP } from './points.js';
const $ = id => document.getElementById(id), P = 'tunnel.', HEAD = 'TUNNEL1-';
const CHOICES = ['level', 'level2', 'moves', 'moves2', 'players', 'song', 'short', 'practice', 'names', 'ding', 'drums', 'avatar', 'avatar2', 'tunnelColor', 'tunnelShape', 'size', 'delay', 'picture'];
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(P + k)) ?? d; } catch { return d; } }, set = (k, v) => localStorage.setItem(P + k, JSON.stringify(v));
const list = v => Array.isArray(v) ? v : [], obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, num = v => Math.min(1e9, Math.max(0, Math.round(+v) || 0));
const cost = own => list(own).reduce((s, id) => s + (Object.hasOwn(SHOP, id) ? SHOP[id] : 0), 0), sum = o => Object.values(o).reduce((s, v) => s + num(v), 0);
const check = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(36); };

// Points earned in each copy, by copy: { id: points }. Joining takes the larger number per copy, so loading a code twice adds nothing.
function earned() {
  let me = get('copy', ''); if (typeof me !== 'string' || !me) { me = Math.random().toString(36).slice(2, 12); set('copy', me); }
  const by = { ...obj(get('earned', {})) }; delete by[me];
  by[me] = Math.max(0, num(get('points', 0)) + cost(get('owned', [])) - sum(by)); return by;
}
export function pack() {
  const by = earned(); set('earned', by);
  const data = { earned: by, owned: list(get('owned', [])), favTunnels: list(get('favTunnels', [])), library: list(get('library', [])), words: obj(get('words', {})), choices: Object.fromEntries(CHOICES.map(k => [k, get(k, null)]).filter(([, v]) => v !== null)) };
  const bytes = new TextEncoder().encode(JSON.stringify(data)); let s = ''; for (const b of bytes) s += String.fromCharCode(b);
  const code = btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return `${HEAD}${code}.${check(code)}`;
}
export function unpack(text) { // null when the code is not whole
  const m = /TUNNEL1-([\w-]+)\.([a-z0-9]+)/.exec(text.replace(/\s+/g, '')); if (!m || check(m[1]) !== m[2]) return null;
  try { return obj(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))))); } catch { return null; }
}
export function merge(d) {
  const by = earned(); for (const [k, v] of Object.entries(obj(d.earned))) if (/^[a-z0-9]{1,16}$/.test(k)) by[k] = Math.max(num(by[k]), num(v));
  const owned = [...new Set([...list(get('owned', [])), ...list(d.owned)])].filter(id => Object.hasOwn(SHOP, id));
  const same = f => JSON.stringify([f?.color, f?.shape, f?.looks]), favs = list(get('favTunnels', [])).slice();
  for (const f of list(d.favTunnels)) if (f && !favs.some(x => same(x) === same(f))) favs.push({ color: f.color, shape: f.shape, looks: f.looks, name: f.name });
  const songs = list(get('library', [])).slice();
  for (const e of list(d.library)) {
    if (!e || typeof e.key !== 'string' || typeof e.title !== 'string') continue;
    const best = {}; for (const [k, b] of Object.entries(obj(e.best))) if (/^[1-5]$/.test(k)) best[k] = { stars: Math.min(3, num(b?.stars)), score: num(b?.score) };
    const mine = songs.find(x => x.key === e.key); if (!mine) { songs.push({ key: e.key, title: e.title, fav: !!e.fav, plays: num(e.plays), last: Math.min(Date.now(), Math.max(0, +e.last || 0)), levels: list(e.levels).filter(n => n >= 1 && n <= 5).slice(0, 2), best }); continue; }
    if (e.last > mine.last) { mine.last = Math.min(Date.now(), e.last); mine.levels = list(e.levels).filter(n => n >= 1 && n <= 5).slice(0, 2); }
    mine.fav ||= !!e.fav; mine.plays = Math.max(num(mine.plays), num(e.plays)); mine.best = { ...obj(mine.best) };
    for (const [k, b] of Object.entries(best)) { const o = mine.best[k]; if (!o || b.stars > o.stars || (b.stars === o.stars && b.score > o.score)) mine.best[k] = b; }
  }
  const words = { ...obj(get('words', {})) };
  for (const [k, w] of Object.entries(obj(d.words))) if (typeof w?.text === 'string' && !words[k]?.lines?.length) words[k] = { text: w.text, lines: list(w.lines).filter(l => typeof l?.s === 'string' && l.t >= 0).map(l => ({ t: +l.t, s: l.s, ...(l.end > 0 && { end: +l.end }) })) };
  const out = { earned: by, owned, points: Math.max(0, sum(by) - cost(owned)), favTunnels: favs, library: songs, words }; for (const k of CHOICES) if (k in obj(d.choices)) out[k] = d.choices[k];
  const old = Object.keys(out).map(k => [k, localStorage.getItem(P + k)]);
  try { for (const k in out) set(k, out[k]); } catch (e) { for (const [k, v] of old) v === null ? localStorage.removeItem(P + k) : localStorage.setItem(P + k, v); throw e; } // all or nothing
  return { points: out.points, unlocked: owned.length, tunnels: favs.length, songs: songs.length };
}

export function init({ before }) { // before(): called when stored values are about to be replaced
  const box = $('move'), say = s => { $('mSay').textContent = s; };
  $('moveOpen').onclick = () => { $('mCode').value = pack(); $('mPaste').value = ''; say(''); box.showModal(); };
  $('mCopy').onclick = async () => {
    const f = $('mCode'); f.focus(); f.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { }
    if (!ok) try { await navigator.clipboard.writeText(f.value); ok = true; } catch { }
    say(ok ? 'Copied. Now open the other copy of the game, press Move progress there, and paste it.' : 'The code is selected. Press Ctrl and C (Command and C on a Mac) to copy it.');
  };
  $('mLoad').onclick = () => {
    if (!$('mPaste').value.trim()) return say('Paste the code from the other copy first.');
    const d = unpack($('mPaste').value); if (!d) return say('That code is not complete. Copy it again with the Copy button and paste all of it.');
    try { const r = merge(d); before(); try { sessionStorage.setItem(P + 'moved', JSON.stringify(r)); } catch { } say('Loaded. If the game does not start again by itself, reload the page.'); location.reload(); }
    catch { say('This browser has no room to save the progress. Nothing was changed.'); }
  };
  $('mClose').onclick = () => box.close(); box.addEventListener('keydown', e => e.stopPropagation());
  try { const r = JSON.parse(sessionStorage.getItem(P + 'moved')); sessionStorage.removeItem(P + 'moved'); if (r) return `Your progress is here: ${r.points.toLocaleString()} points. Looks unlocked: ${r.unlocked}. Favorite tunnels: ${r.tunnels}. Songs: ${r.songs}.`; } catch { }
  return '';
}
