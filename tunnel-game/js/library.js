// Song history and favorites. Everything stays in this browser: the list in localStorage,
// copies of the player's own music files in IndexedDB. Nothing is uploaded.
//
//   init({ songs, levels, pickSong, pickLevel, chosen })   once, before the first pickSong
//   init also takes preview(row, key, find), which may play a little of the song while the mouse is on its row
//   addTab({ id, name, draw(el) })   another tab in the panel; draw fills an empty element each time the tab opens
//   addSong(file, { title, artist, album, from })   saves a song from elsewhere under My music, gives { saved, choose() }
//   songPicked(song)      from pickSong, so the title screen heart follows the chosen song
//   songStarted(info)     when a level starts: { song, source, levels: [n] or [n, n] }
//   songEnded(result)     when it ends: the same plus results: [{ score, stars }, ...], one per player
//
// `song` must be the game's own object, { id, title, by, src } or { id: 'file', title, by, file },
// because the file is saved from it. Demos are ignored. Fills #libraryTitle and #libraryResults.
import { createFolders } from './folders.js';
const LIST = 'tunnel.library', DB = 'tunnel-songs';
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
export const keyOf = s => s.file ? `file:${s.file.name}|${s.file.size}` : s.id;

/* ---------- saved files ---------- */
let opened;
const db = () => opened ||= new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('files');
  r.onsuccess = () => ok(r.result); r.onerror = () => { opened = null; no(r.error); };
});
async function files(kind, run) {
  const t = (await db()).transaction('files', kind), q = run(t.objectStore('files'));
  return new Promise((ok, no) => { t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || q.error); });
}

/* ---------- words ---------- */
function ago(at, now = new Date()) {
  const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()), then = new Date(at), n = Math.round((day(now) - day(then)) / 864e5);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 7 ? `${n} days ago` : then.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: then.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5.5 16.2 2 12.7 2 8.3 2 5.2 4.3 3 7.1 3c2 0 3.8 1.1 4.9 2.900C13.1 4.1 14.9 3 16.9 3 19.7 3 22 5.2 22 8.300c0 4.4-3.5 7.9-10 12.700z"/></svg>';

function createLibrary({ songs, levels, onPlay, preview }) {
  let list = [], tab = 'recent', removed = null, hearts = new Map();
  try { const v = JSON.parse(localStorage.getItem(LIST)); if (Array.isArray(v)) list = v.filter(e => e && typeof e.key === 'string'); } catch { }
  const save = () => { try { localStorage.setItem(LIST, JSON.stringify(list.filter(e => e !== removed))); } catch { } };
  const find = key => list.find(e => e.key === key && e !== removed);
  const builtIn = e => songs.find(s => s.id === e.key);

  function entry(song) {
    const key = song.key || keyOf(song); let e = find(key);
    if (!e) {
      if (removed?.key === key) commitRemoval();
      e = { key, title: song.title, fav: false, plays: 0, last: 0, levels: [], best: {} }; list.push(e);
    }
    return e;
  }
  async function keep(key, file, makeRoom = true) { // save a copy; when space runs out, let go of the longest unplayed non-favorites
    try { if ((await files('readonly', s => s.getKey(key))) !== undefined) return true; } catch { return false; }
    const spare = list.filter(e => e.key.startsWith('file:') && !e.fav && e.key !== key).sort((a, b) => a.last - b.last);
    for (;;) {
      try { await files('readwrite', s => s.put(file, key)); navigator.storage?.persist?.().catch(() => { }); return true; }
      catch (err) {
        const e = makeRoom && err?.name === 'QuotaExceededError' && spare.shift(); if (!e) return false;
        try { await files('readwrite', s => s.delete(e.key)); } catch { return false; }
      }
    }
  }
  function commitRemoval() {
    if (!removed) return; const e = removed; list = list.filter(x => x !== e); removed = null; save();
    if (e.key.startsWith('file:')) files('readwrite', s => s.delete(e.key)).catch(() => { });
  }

  /* ---------- what the game reports ---------- */
  function played(song, picked) {
    const e = entry(song); e.plays++; e.last = Date.now(); e.levels = [...picked]; save();
    if (song.file && !music.inPlace(e.key)) keep(e.key, song.file);
  }
  function finished(song, picked, results) { // two players each count toward the level they danced
    const e = entry(song);
    results.forEach((r, i) => {
      const k = picked[i] ?? picked[0], old = e.best[k];
      if (!old || r.stars > old.stars || (r.stars === old.stars && r.score > old.score)) e.best[k] = { stars: r.stars, score: r.score };
    });
    save();
  }
  function setFav(song, on) { const e = entry(song); e.fav = on; save(); if (on && song.file && !music.inPlace(e.key)) keep(e.key, song.file); paintHearts(); }
  function paintHearts() {
    for (const [b, song] of hearts) { const on = !!find(keyOf(song))?.fav; b.setAttribute('aria-pressed', on); b.lastChild.textContent = on ? 'Favorite' : 'Add to favorites'; }
  }
  function heart(button, song) {
    if (!hearts.has(button)) { button.classList.add('heart'); button.innerHTML = HEART + '<span></span>'; button.onclick = () => { const s = hearts.get(button); setFav(s, !find(keyOf(s))?.fav); }; }
    hearts.set(button, song); paintHearts();
  }

  /* ---------- panel ---------- */
  const rows = el('ul', { id: 'libRows' }), note = el('p', { id: 'libNote', hidden: true }), tabs = el('div', { className: 'tabs' });
  note.setAttribute('role', 'status');
  const extra = new Map(); let search = '', limit = 60;
  function addTab(id, name) {
    const r = el('input', { type: 'radio', name: 'libTab', value: id, checked: id === tab }); r.onchange = () => { tab = id; limit = 60; say(''); draw(); };
    tabs.append(el('label', {}, r, el('span', { textContent: name })));
  }
  for (const [id, name] of [['recent', 'Recent'], ['fav', 'Favorites'], ['most', 'Most played'], ['music', 'My music']]) addTab(id, name);
  const find1 = el('input', { type: 'search', id: 'libFind', placeholder: 'Search my music', autocomplete: 'off' }); find1.setAttribute('aria-label', 'Search my music'); find1.oninput = () => { search = find1.value; limit = 60; drawMusic(); };
  const addBtn = el('button', { type: 'button', className: 'big', textContent: 'Add a folder' }), places = el('div', { id: 'libFolders' }), bar = el('div', { id: 'libMusic', hidden: true }, el('div', { className: 'row' }, addBtn, find1), places), other = el('div', { id: 'libOther', hidden: true });
  addBtn.onclick = () => addFolder();
  const close = el('button', { textContent: 'Back', type: 'button' });
  const panel = el('dialog', { id: 'library' }, el('header', {}, el('h2', { textContent: 'Your songs', id: 'libTitle' }), tabs, close), note, bar, rows, other,
    el('p', { className: 'small', textContent: 'This list and copies of the songs you play are kept in this browser only. Your music is never uploaded. Clearing the site data removes the list, not your own files.' }));
  panel.setAttribute('aria-labelledby', 'libTitle'); document.body.append(panel);
  close.onclick = () => panel.close(); panel.onclose = () => { commitRemoval(); tidy(); say(''); };
  function say(text, action, run) {
    note.replaceChildren(text); note.hidden = !text;
    if (action) { const b = el('button', { textContent: action, type: 'button' }); b.onclick = run; note.append(' ', b); }
  }

  let have = new Set(), drawing = 0;
  async function draw() {
    const mine = ++drawing; let keys = []; bar.hidden = tab !== 'music'; other.hidden = !extra.has(tab); rows.hidden = !other.hidden;
    if (extra.has(tab)) { other.replaceChildren(); extra.get(tab)(other); return; }
    try { keys = await files('readonly', s => s.getAllKeys()); } catch { }
    if (mine !== drawing) return; have = new Set(keys); await music.ready; if (mine !== drawing) return; if (tab === 'music') return drawMusic();
    const shown = list.filter(e => e !== removed && (tab === 'fav' ? e.fav : e.plays > 0) && (e.key.startsWith('file:') || builtIn(e)));
    shown.sort((a, b) => tab === 'most' ? b.plays - a.plays || b.last - a.last : b.last - a.last);
    rows.replaceChildren(...shown.map(row));
    if (!shown.length) rows.append(el('li', { className: 'none', textContent: tab === 'fav' ? 'No favorites yet. Press the heart on a song that everyone liked.' : 'Songs you play will show up here.' }));
  }
  const onHand = key => have.has(key) || music.here(key);
  async function getFile(key, may) { let f; try { f = await files('readonly', s => s.get(key)); } catch { } return f || music.file(key, may); }
  const ownSong = (key, title, file) => { const a = music.info(key)?.artist; return { id: 'file', title: music.info(key)?.title || title, by: `${a ? a + '. ' : ''}Your file. It stays on this device.`, file }; };
  async function addFolder(again) {
    let r; try { r = await music.add(s => say(s), again); } catch { r = undefined; }
    if (r === undefined) return say('That folder could not be opened. Try another one.'); if (r === null) return note.textContent.startsWith('Look') ? say('') : null;
    say(r.count ? `${r.name}: ${r.count.toLocaleString()} ${r.count === 1 ? 'song' : 'songs'}.` : `No music was found in ${r.name}.`); return r;
  }
  function drawMusic() {
    places.replaceChildren(...music.folders.map(f => {
      const again = el('button', { type: 'button', textContent: f.handle ? 'Look for new songs' : 'Open again' }), del = el('button', { type: 'button', className: 'remove', textContent: 'Remove' }); again.onclick = () => addFolder(f); again.setAttribute('aria-label', `${again.textContent}: ${f.name}`); del.setAttribute('aria-label', `Remove ${f.name} from the list`);
      del.onclick = async () => { const undo = await music.remove(f.id); if (f.from) dropped.push(...f.songs.map(s => s.key)); say(f.from ? `Removed the songs from ${f.name}.` : `Removed ${f.name} from the list. Your files are still on the computer.`, 'Undo', () => { undo(); say(''); }); };
      return el('div', {}, el('strong', { textContent: f.name }), el('span', { textContent: f.songs.length.toLocaleString() }), ...(f.from ? [] : [again]), del);
    }));
    const hits = music.search(search), out = hits.slice(0, limit).map(musicRow); find1.hidden = !music.folders.length;
    if (hits.length > limit) { const b = el('button', { type: 'button', textContent: `Show more (${(hits.length - limit).toLocaleString()} left)` }); b.onclick = () => { const at = limit; limit += 120; drawMusic(); rows.children[at]?.querySelector('.big')?.focus(); }; out.push(el('li', { className: 'more' }, b)); }
    if (!out.length) out.push(el('li', { className: 'none', textContent: music.folders.length ? 'No song matches that search.' : 'Add a folder of music and every song in it shows up here. If the browser asks about uploading, that only lets the game read the folder. Your music stays on this computer.' }));
    rows.replaceChildren(...out);
  }
  function musicRow(s) {
    const e = find(s.key), fav = el('button', { type: 'button', className: 'heart only', innerHTML: HEART }); fav.setAttribute('aria-label', `Favorite: ${s.title}`); fav.setAttribute('aria-pressed', !!e?.fav);
    fav.onclick = async () => { const on = !find(s.key)?.fav, x = find(s.key) || entry({ id: 'file', title: s.title, key: s.key }); x.fav = on; save(); fav.setAttribute('aria-pressed', on); paintHearts(); if (on && !music.inPlace(s.key)) { const f = await getFile(s.key); if (f) keep(s.key, f); } };
    const go = el('button', { type: 'button', className: 'big', textContent: 'Choose' }); go.setAttribute('aria-label', `Choose: ${s.title}`); go.onclick = () => chooseOwn(s.key, s.title, find(s.key)?.levels);
    const stars = Math.max(0, ...Object.values(e?.best || {}).map(b => b.stars || 0)), folder = s.path.split('/').slice(0, -1).pop() || music.folderOf(s.key)?.name;
    const li = el('li', { className: 'song' }, fav, el('div', { className: 'what' }, el('strong', { textContent: s.title }), el('span', { textContent: [s.artist, s.album || folder].filter(Boolean).join(', ') + (e?.plays ? `. Best: ${stars} of 3 stars` : '') })), el('div', { className: 'do' }, go));
    if (onHand(s.key)) preview?.(li, s.key, async () => { const file = await getFile(s.key, false); return file && { file }; });
    return li;
  }
  async function chooseOwn(key, title, picked) {
    let file = await getFile(key, true);
    if (!file) {
      const f = music.folderOf(key); if (!f) return say('That song is not saved here any more. Choose the file again.');
      if (f.from) return say(`${title} is not saved here any more. Get it from ${f.name} again.`);
      if (f.handle) return say(`${title} could not be read from ${f.name}. Allow the folder when the browser asks, or press Look for new songs if you moved it.`);
      return say(`This browser forgets folders between visits. Open ${f.name} again and the whole list works.`, `Open ${f.name}`, async () => { if (!await addFolder(f)) return; file = await getFile(key, true); if (file) done(); else say(`${title} is not in that folder any more.`); });
    }
    done(); function done() { panel.close(); onPlay(ownSong(key, title, file), picked?.length ? picked : null); }
  }
  function row(e) {
    const s = builtIn(e), own = !s, lost = own && !onHand(e.key) && !music.has(e.key), title = s?.title || e.title;
    let picked = (e.levels || []).filter(n => levels.some(l => l.id === n)); if (!picked.length) picked = [2];
    const fav = el('button', { type: 'button', className: 'heart only', innerHTML: HEART }); fav.setAttribute('aria-label', `Favorite: ${title}`); fav.setAttribute('aria-pressed', !!e.fav);
    fav.onclick = () => { e.fav = !e.fav; save(); fav.setAttribute('aria-pressed', e.fav); paintHearts(); }; // the row stays put until the next redraw, so a slip is easy to undo
    const chips = el('div', { className: 'chips' }); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Level');
    for (const l of levels) {
      const stars = e.best?.[l.id]?.stars || 0;
      const b = el('button', { type: 'button', title: l.name }, el('b', { textContent: l.id }), el('i', { textContent: '★'.repeat(stars) + '☆'.repeat(3 - stars) }));
      b.setAttribute('aria-label', `Level ${l.id}, ${l.name}, best ${stars} of 3 stars`); b.setAttribute('aria-pressed', picked.includes(l.id));
      b.onclick = () => { picked = e.levels = [l.id]; save(); for (const c of chips.children) c.setAttribute('aria-pressed', c === b); };
      chips.append(b);
    }
    const go = el('button', { type: 'button', className: 'big', textContent: lost ? 'Find file' : 'Choose' }); go.setAttribute('aria-label', `${go.textContent}: ${title}`);
    go.onclick = async () => {
      if (lost) return refind(e);
      if (own) return chooseOwn(e.key, e.title, picked);
      panel.close(); onPlay(s, picked);
    };
    const del = el('button', { type: 'button', className: 'remove', textContent: 'Remove' }); del.setAttribute('aria-label', `Remove ${title} from the list`);
    del.onclick = () => {
      commitRemoval(); removed = e; draw(); paintHearts();
      say(`Removed ${title}.`, 'Undo', () => { removed = null; say(''); draw(); paintHearts(); close.focus(); }); note.querySelector('button').focus();
    };
    const when = e.plays ? e.plays === 1 ? `Played once, ${ago(e.last)}` : `Played ${e.plays} times, last ${ago(e.last)}` : 'Not played yet';
    const li = el('li', {}, fav, el('div', { className: 'what' }, el('strong', { textContent: title }), el('span', { textContent: when + (own ? '. Your file' : '') }), ...(lost ? [el('span', { textContent: 'No saved copy here, so choose the file again to play it.' })] : [])), chips, el('div', { className: 'do' }, go, del));
    if (!lost) preview?.(li, e.key, async () => { if (s) return s; const file = await getFile(e.key, false); return file && { file }; });
    return li;
  }
  function refind(e) {
    const pick = el('input', { type: 'file', accept: 'audio/*,.mp3,.m4a,.wav,.ogg,.flac' });
    pick.onchange = async () => {
      const f = pick.files[0]; if (!f) return;
      if (String(f.size) !== e.key.slice(e.key.lastIndexOf('|') + 1)) return say(`That is not the same file as ${e.title}. To add a new song, go back and press Use my own song.`);
      const ok = await keep(e.key, f); say(ok ? `${e.title} is ready. Press Choose to pick it.` : 'This browser would not save the file. Go back and press Use my own song to play it.'); draw();
    };
    pick.click();
  }
  const music = createFolders({ changed: () => { if (panel.open && tab === 'music') { const at = panel.scrollTop; drawMusic(); panel.scrollTop = at; } } });
  let dropped = []; // saved songs whose list was removed: their copies go when the panel closes, unless the player pressed Undo
  function tidy() { for (const k of dropped) if (!music.has(k) && !find(k)) files('readwrite', s => s.delete(k)).catch(() => { }); dropped = []; }
  async function addSong(file, info) { const s = await music.saved(file, info), saved = await keep(s.key, file, false); if (!saved) music.drop(s.key); return { saved, choose: () => chooseOwn(s.key, s.title, find(s.key)?.levels) }; }
  const hasSong = async (name, size) => { await music.ready; const key = keyOf({ file: { name, size } }); try { return music.has(key) && (await files('readonly', s => s.getKey(key))) !== undefined && { choose: () => chooseOwn(key, music.info(key).title, find(key)?.levels) }; } catch { return false; } };
  return { hasSong, addTab(t) { extra.set(t.id, t.draw); addTab(t.id, t.name); }, addSong, open() { say(''); draw(); if (!panel.open) panel.showModal(); }, close: () => panel.close(), played, finished, heart };
}

let lib, titleHeart, resultHeart, resultNote;
export function init({ songs, levels, pickSong, pickLevel, chosen = () => { }, preview }) {
  lib = createLibrary({ songs, levels, preview, onPlay(song, picked) {
    pickSong(song); if (picked) { pickLevel(0, picked[0]); pickLevel(1, picked[1] ?? picked[0]); } chosen(song); // back to the title screen, where the player can change other things before starting
  } });
  const open = el('button', { type: 'button', id: 'libOpen', textContent: 'Your songs' }); open.onclick = () => lib.open();
  titleHeart = el('button', { type: 'button', id: 'libTitleHeart' }); resultHeart = el('button', { type: 'button', id: 'libResultHeart' });
  resultNote = el('span', { textContent: 'Did everyone like this song?' });
  document.getElementById('libraryTitle')?.append(open, titleHeart);
  document.getElementById('libraryResults')?.append(resultNote, resultHeart);
}
export const addTab = t => lib.addTab(t), addSong = (file, info) => lib.addSong(file, info), hasSong = (name, size) => lib.hasSong(name, size); // hasSong: a promise of { choose() } when a copy is saved, otherwise false
export function songPicked(song) { lib?.heart(titleHeart, song); }
export function songStarted({ song, source, levels }) { if (!lib || source === 'demo') return; lib.played(song, levels); }
export function songEnded({ song, source, levels, results }) {
  if (!lib) return; document.getElementById('libraryResults').hidden = source === 'demo'; if (source === 'demo') return;
  // In keyboard play the computer moves player 2, so its stars don't count.
  lib.finished(song, levels, source === 'keys' ? results.slice(0, 1) : results); lib.heart(resultHeart, song);
}
