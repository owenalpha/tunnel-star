// The player's own music: whole folders, and single songs that another part of the game saved. Nothing is uploaded.
// Where the browser allows it (Chrome and Edge, in the version on the computer) a folder is remembered and read in place.
// Elsewhere the list is remembered, and the folder has to be opened again on the next visit. Songs that were played keep a copy.
import { readTags } from './tags.js';
const AUDIO = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm)$/i, open = new Map(); // key -> File, for this visit
export const fileKey = f => `file:${f.name}|${f.size}`;
let opened;
const db = () => opened ||= new Promise((ok, no) => {
  const r = indexedDB.open('tunnel-folders', 1); r.onupgradeneeded = () => r.result.createObjectStore('folders', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => { opened = null; no(r.error); };
});
async function store(kind, run) { const t = (await db()).transaction('folders', kind), q = run(t.objectStore('folders')); return new Promise((ok, no) => { t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || q.error); }); }
const put = f => store('readwrite', s => s.put(f)).catch(() => { });
const nameOf = file => file.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/^\d{1,3}(\s*[-.)]\s*|\s+)(?=\S)/, '').trim() || file;
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function createFolders({ changed }) {
  let folders = [], byKey = new Map(), found = new Map();
  const index = () => { byKey = new Map(); for (const f of folders) for (const s of f.songs) if (!byKey.has(s.key)) byKey.set(s.key, [f, s]); found.clear(); };
  const ready = store('readonly', s => s.getAll()).then(v => { folders = v; index(); }, () => { });
  const song = (file, path) => ({ key: fileKey(file), title: nameOf(file.name), artist: '', path });

  async function* walk(dir, at = '') { // skips hidden folders and anything that cannot be read
    let list = []; try { for await (const e of dir.values()) if (!e.name.startsWith('.')) list.push(e); } catch { return; }
    for (const e of list.sort((a, b) => order.compare(a.name, b.name))) if (e.kind === 'directory') yield* walk(e, at + e.name + '/'); else if (AUDIO.test(e.name)) yield [e, at + e.name];
  }
  async function scan(handle, tell) {
    const out = []; for await (const [h, path] of walk(handle)) { try { const f = await h.getFile(); out.push([f, path]); } catch { } if (out.length % 50 === 0) tell(`Found ${out.length} songs so far`); }
    return out;
  }
  function ask() { // the folder window that every browser has
    return new Promise(ok => {
      const i = Object.assign(document.createElement('input'), { type: 'file', multiple: true, webkitdirectory: true });
      i.onchange = () => { const l = [...i.files].filter(f => AUDIO.test(f.name) && !/(^|\/)\./.test(f.webkitRelativePath)); ok({ name: i.files[0]?.webkitRelativePath.split('/')[0] || 'Music', files: l.map(f => [f, f.webkitRelativePath.split('/').slice(1).join('/')]).sort((a, b) => order.compare(a[1], b[1])) }); };
      i.oncancel = () => ok(null); i.click();
    });
  }
  // Adds a folder, or reads it again. Gives { name, count }, or null when the player closed the window.
  async function add(tell = () => { }, again = null) {
    let handle = null, name, files; await ready;
    if (window.showDirectoryPicker && window.top === window && !(again && !again.handle)) {
      if (again) { if (!await allowed(again.handle, true)) return null; handle = again.handle; }
      else try { handle = await window.showDirectoryPicker({ id: 'music', startIn: 'music' }); } catch (e) { if (e.name === 'AbortError') return null; }
    }
    if (handle) { name = handle.name; tell('Looking for songs'); files = await scan(handle, tell); }
    else { const r = await ask(); if (!r) return null; name = r.name; files = r.files; }
    if (!files.length) return { name, count: 0 };
    let old = again; if (!old) for (const f of folders) if (f.from ? false : handle && f.handle ? await handle.isSameEntry(f.handle).catch(() => false) : !handle && !f.handle && f.name === name) old = f;
    const known = new Map(old?.songs.map(s => [s.key, s])), folder = { id: old?.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, ...(handle && { handle }), songs: files.map(([f, path]) => { const s = song(f, path), k = known.get(s.key); return k ? { ...k, path } : s; }) };
    if (!handle) for (const [f] of files) open.set(fileKey(f), f);
    folders = old ? folders.map(f => f.id === old.id ? folder : f) : [...folders, folder]; index(); await put(folder); changed();
    titles(folder, files); return { name, count: files.length };
  }
  async function titles(folder, files) { // the titles and artists inside the files replace the file names, a few files at a time
    const todo = files.map(([f], i) => [f, folder.songs[i]]).filter(([, s]) => !s.read); let n = 0;
    const one = async () => { for (let t; (t = todo.pop());) { const g = await readTags(t[0], 65536); t[1].read = 1; if (g.title) t[1].title = g.title; if (g.artist) t[1].artist = g.artist; if (++n % 200 === 0) { found.clear(); changed(); } } };
    if (!todo.length) return; await Promise.all([one(), one(), one(), one()]); if (folders.includes(folder)) { found.clear(); await put(folder); changed(); }
  }
  async function allowed(handle, may) { try { return await handle.queryPermission({ mode: 'read' }) === 'granted' || (may && await handle.requestPermission({ mode: 'read' }) === 'granted'); } catch { return false; } }

  return {
    ready, add, get folders() { return folders; }, has: key => byKey.has(key), info: key => byKey.get(key)?.[1],
    inPlace: key => !!byKey.get(key)?.[0].handle, here: key => open.has(key) || !!byKey.get(key)?.[0].handle, folderOf: key => byKey.get(key)?.[0],
    // The file of a song, or null. may: whether the browser may ask the player for permission now, which needs a click.
    async file(key, may) {
      if (open.has(key)) return open.get(key); const [f, s] = byKey.get(key) || []; if (!f?.handle || !await allowed(f.handle, may)) return null;
      try { let d = f.handle; const parts = s.path.split('/'), last = parts.pop(); for (const p of parts) d = await d.getDirectoryHandle(p); const file = await (await d.getFileHandle(last)).getFile(); return fileKey(file) === key ? file : null; } catch { return null; }
    },
    search(text) { // songs that hold every word, in folder order
      const words = plain(text).split(/\s+/).filter(Boolean), k = words.join(' '); if (found.has(k)) return found.get(k);
      const seen = new Set(), out = []; for (const f of folders) for (const s of f.songs) { if (seen.has(s.key)) continue; const hay = plain(`${s.title} ${s.artist} ${s.album || ''} ${s.path} ${f.name}`); if (words.every(w => hay.includes(w))) { seen.add(s.key); out.push(s); } }
      if (found.size > 30) found.clear(); found.set(k, out); return out;
    },
    drop(key) { for (const f of folders) if (f.from && f.songs.some(s => s.key === key)) { f.songs = f.songs.filter(s => s.key !== key); put(f); } index(); changed(); }, // a song that could not be saved
    async remove(id) { const f = folders.find(x => x.id === id); folders = folders.filter(x => x.id !== id); index(); await store('readwrite', s => s.delete(id)).catch(() => { }); changed(); return () => { folders = [...folders, f]; index(); put(f); changed(); }; },
    async saved(file, { title, artist = '', album = '', from }) { // one song from elsewhere, such as a music server
      await ready; const key = fileKey(file), id = 'from:' + from, f = folders.find(x => x.id === id) || { id, name: from, from, songs: [] };
      const s = { key, title: title || nameOf(file.name), artist, album, path: file.name, read: 1 }; f.songs = [...f.songs.filter(x => x.key !== key), s]; if (!folders.includes(f)) folders = [...folders, f]; open.set(key, file); index(); await put(f); changed(); return s;
    },
  };
}
