// "Plex" tab in "Your songs": sign in to one's own Plex server, look through its music and add songs to the game.
//
//   init({ addTab, addSong, hasSong })   once, after library.init
//   addTab({ id, name, draw(el) })       draw gets an empty element each time the tab opens
//   addSong(file, { title, artist, album, from }) -> { saved, choose() }
//   hasSong(name, size) -> { choose() }, true or false, or a promise of it; may be left out
//
// Works only where the game is served from this computer (localhost): a web page may not reach a server at home.
// The sign-in is kept in this browser under tunnel.plex and is sent only to plex.tv and to the player's own server.
// Nothing contacts Plex until the player presses "Sign in to Plex". Songs go straight from the server to this browser.
//
// Requests carry their X-Plex values in the address, not in headers, so the browser needs no extra permission round trip
// that a media server might refuse. Never log an address: it holds the token.
const KEY = 'tunnel.plex', NAME = 'Tunnel Star', PLEX = 'https://plex.tv/api/v2', PAGE = 60, MOST = 500, LONGEST = 30 * 60e3;
const PLAYS = new Set(['mp3', 'aac', 'flac', 'vorbis', 'opus', 'pcm']); // what browsers can turn into sound; not Apple Lossless or WMA
const VIEWS = [['recent', 'New'], ['artists', 'Artists'], ['albums', 'Albums'], ['playlists', 'Playlists']];
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const list = v => Array.isArray(v) ? v : [];
export const works = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

/* ---------- pure parts, also used by the test ---------- */
const clean = s => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim();
export function trackOf(m) { // the parts of a Plex track that the game needs
  const media = list(m.Media)[0] || {}, part = list(media.Part)[0] || {}, artist = m.originalTitle || m.grandparentTitle || '';
  const ext = (/\.([a-z0-9]{2,5})$/i.exec(part.file || '')?.[1] || { mp4: 'm4a', '': 'mp3' }[part.container || ''] || part.container).toLowerCase();
  const codec = String(media.audioCodec || '').toLowerCase(), ms = +m.duration || +media.duration || 0;
  const why = !part.key ? 'No file on the server' : codec && !PLAYS.has(codec) && !codec.startsWith('pcm') ? `Browsers can't play this kind of file (${codec.toUpperCase()})` : ms > LONGEST ? 'Too long to dance to' : '';
  return { id: String(m.ratingKey), title: m.title || 'Song', artist, album: m.parentTitle || '', ms, size: +part.size || 0, part: part.key, name: `${clean(artist ? `${artist} - ${m.title}` : m.title) || 'Song'}.${ext}`, why };
}
// Addresses to try, in groups: encrypted at home, plain at home, over the internet, and Plex's slow relay last.
// Plain http only when plex.tv sees this computer and the server behind the same connection, so the sign-in never goes to a stranger's network.
export function routes(server) {
  const c = list(server.connections), https = c.filter(x => String(x.uri).startsWith('https:')), host = a => a.includes(':') ? `[${a}]` : a;
  const plain = server.publicAddressMatches && !server.httpsRequired ? [...new Set(c.filter(x => x.local && !x.relay).map(x => `http://${host(x.address)}:${x.port}`))] : [];
  return [https.filter(x => x.local && !x.relay).map(x => x.uri), plain, https.filter(x => !x.local && !x.relay).map(x => x.uri), https.filter(x => x.relay).map(x => x.uri)].filter(g => g.length);
}
export const ownServers = all => list(all).filter(r => String(r.provides).split(',').includes('server') && (r.owned || r.home) && r.accessToken);

/* ---------- talking to Plex ---------- */
let mem = {}; try { mem = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { }
const store = v => { mem = { ...mem, ...v }; try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { } };
class Trouble extends Error { constructor(text, status = 0) { super(text); this.status = status; } }
const me = () => { if (!mem.id) store({ id: crypto.randomUUID() }); return { 'X-Plex-Client-Identifier': mem.id, 'X-Plex-Product': NAME }; };
async function ask(base, path, values = {}, { token, method = 'GET', wait = 15000 } = {}) {
  const u = new URL(base + path); for (const [k, v] of Object.entries({ ...values, ...me(), ...(token && { 'X-Plex-Token': token }) })) u.searchParams.set(k, v);
  let r; try { r = await fetch(u, { method, headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(wait), referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'no-store' }); }
  catch { throw new Trouble('No answer'); } // the browser's own words may hold the address
  if (!r.ok) throw new Trouble(`Plex answered with error ${r.status}`, r.status);
  try { return await r.json(); } catch { throw new Trouble('Plex sent something the game does not understand'); }
}

let servers = null, home = null, libs = []; // home: { base, token, id }
async function reach(server) {
  for (const group of routes(server)) {
    try { // ask who is there before sending the sign-in
      return await Promise.any(group.map(async base => { const a = await ask(base, '/identity', {}, { wait: 5000 }); if (a.MediaContainer?.machineIdentifier !== server.clientIdentifier) throw new Trouble('Another server'); return base; }));
    } catch { }
  }
  throw new Trouble(`${server.name} does not answer. Check that the server is on, and that this computer is on the same network.`);
}
async function connect() {
  if (home) return;
  if (!servers) servers = ownServers(await ask(PLEX, '/resources', { includeHttps: 1, includeRelay: 1, includeIPv6: 1 }, { token: mem.token }).catch(e => { throw e.status === 401 ? e : new Trouble(e.status ? e.message : 'plex.tv does not answer. Check the internet connection.'); }));
  if (!servers.length) throw new Trouble('This Plex account has no server of its own.');
  const s = servers.find(x => x.clientIdentifier === mem.server) || servers[0], base = await reach(s), at = { base, token: s.accessToken, id: s.clientIdentifier };
  const all = list((await ask(base, '/library/sections', {}, { token: at.token })).MediaContainer?.Directory).filter(d => d.type === 'artist');
  if (!all.length) throw new Trouble(`${s.name} has no music library.`);
  libs = all; home = at; store({ server: s.clientIdentifier, lib: all.some(l => l.key === mem.lib) ? mem.lib : all[0].key });
}
const get = async (path, values) => (await ask(home.base, path, values, { token: home.token })).MediaContainer || {};
async function page(path, values, start, size = PAGE) {
  const c = await get(path, { ...values, 'X-Plex-Container-Start': start, 'X-Plex-Container-Size': size }), items = list(c.Metadata); return { items, total: +(c.totalSize ?? start + items.length) };
}
async function whole(path) { // every song of an album, artist or playlist
  const all = []; for (;;) { const p = await page(path, {}, all.length, 200); all.push(...p.items); if (!p.items.length || all.length >= p.total || all.length >= MOST) return { songs: all.filter(m => m.type === 'track').map(trackOf), more: all.length < p.total }; }
}
const cover = path => { const u = new URL(home.base + '/photo/:/transcode'); for (const [k, v] of Object.entries({ width: 320, height: 320, minSize: 1, upscale: 1, url: path, 'X-Plex-Token': home.token })) u.searchParams.set(k, v); return u.href; };

/* ---------- the tab ---------- */
export function init({ addTab, addSong, hasSong }) {
  if (!works()) return;
  let root = null, body = null, note = null, bar = null, turn = 0, view = 'recent', words = '', path = [], pin = null, typing = 0;
  const state = new Map(), queue = []; let busy = null, sum = { done: 0, all: 0, bad: 0 }; // state: song id -> { at } while waiting or loading, { choose } when added, { bad }
  const big = (text, run) => { const b = el('button', { type: 'button', className: 'big', textContent: text }); b.onclick = run; return b; };
  const plain = (text, run) => { const b = el('button', { type: 'button', textContent: text }); b.onclick = run; return b; };
  const say = (text, ...more) => { if (note) { note.replaceChildren(text, ...more); note.hidden = !text; } };
  const box = (title, text, ...more) => el('div', { className: 'plexBox' }, el('h3', { textContent: title }), el('p', { textContent: text }), el('div', { className: 'row' }, ...more));

  function forget() { stopAll(); home = servers = null; libs = []; path = []; words = ''; pin = null; state.clear(); store({ token: null, server: null, lib: null }); }
  function signOut() {
    const token = mem.token; forget(); show();
    if (token) fetch(PLEX + '/users/signout', { method: 'DELETE', headers: { 'X-Plex-Token': token, 'X-Plex-Client-Identifier': mem.id }, referrerPolicy: 'no-referrer', credentials: 'omit' }).catch(() => { }); // so that the token is of no use to anyone
  }
  async function signIn() {
    const w = window.open('about:blank', '_blank', 'width=620,height=760'); // now, or the browser takes it for an unwanted pop-up
    const mine = pin = {}; waiting();
    try {
      const p = await ask(PLEX, '/pins', { strong: true }, { method: 'POST' }); if (pin !== mine) return w?.close();
      mine.url = 'https://app.plex.tv/auth#?' + new URLSearchParams({ clientID: mem.id, code: p.code, 'context[device][product]': NAME });
      if (w) { w.opener = null; w.location.replace(mine.url); } waiting();
      const end = Date.now() + (+p.expiresIn || 900) * 1000; let fails = 0;
      while (pin === mine && Date.now() < end) { // whether the Plex window is still open can't be known, so ask until there is an answer
        await new Promise(r => setTimeout(r, 1500)); if (pin !== mine) return;
        let a; try { a = await ask(PLEX, `/pins/${p.id}`, { code: p.code }); fails = 0; } catch (e) { if (e.status === 404) break; if (++fails > 20) throw e; continue; }
        if (a.authToken && pin === mine) { store({ token: a.authToken }); pin = null; return show(); }
      }
      if (pin === mine) { pin = null; show(); say('That sign-in ran out of time. Try again.'); }
    } catch (e) { if (pin !== mine) return; pin = null; w?.close(); show(); say(e.status ? `${e.message}. Try again in a moment.` : 'plex.tv does not answer. Check the internet connection and try again.'); }
  }
  function waiting() {
    if (!body) return; bar.replaceChildren(); say('');
    const again = pin.url ? el('a', { href: pin.url, target: '_blank', rel: 'noopener noreferrer', textContent: 'Open the Plex page' }) : '';
    body.replaceChildren(box('Finish on the Plex page', 'Sign in on the page that opened, then come back here. If no page opened, use the link.', again, plain('Cancel', () => { pin = null; show(); })));
  }

  async function show() {
    if (!root) return; const mine = ++turn; say(''); bar.replaceChildren();
    if (pin) return waiting();
    if (!mem.token) return body.replaceChildren(box('Dance to your own Plex music', "Sign in on Plex's own page, look through the music on your server and add songs to the game. The sign-in stays in this browser. Your password never reaches the game.", big('Sign in to Plex', signIn)));
    if (!home) body.replaceChildren(el('p', { className: 'plexWait', textContent: 'Finding your Plex server' }));
    try { await connect(); if (mine !== turn) return; tools(); await fill(mine); } catch (e) { if (mine === turn) trouble(e); }
  }
  function trouble(e) {
    if (e.status === 401 && !home) { forget(); show(); return say('Plex asks you to sign in again.'); }
    const text = e instanceof Trouble ? e.status === 401 ? 'Your Plex server did not accept the sign-in. Sign out and in again.' : e.status || e.message !== 'No answer' ? e.message : 'Your Plex server stopped answering.' : 'Something went wrong here.';
    if (!(e instanceof Trouble)) console.error('Plex tab:', e?.name);
    bar.replaceChildren(); body.replaceChildren(box('No music from Plex right now', text, big('Try again', () => { home = servers = null; show(); }), ...(servers?.length > 1 ? [pickServer()] : []), plain('Sign out of Plex', signOut)));
  }
  const pick = (name, options, now, run) => { const s = el('select', {}, ...options.map(([v, t]) => new Option(t, v, false, v === now))); s.setAttribute('aria-label', name); s.onchange = () => run(s.value); return s; };
  const pickServer = () => pick('Plex server', servers.map(s => [s.clientIdentifier, s.name]), mem.server, v => { store({ server: v, lib: null }); home = null; path = []; show(); });
  function tools() {
    const find = el('input', { type: 'search', placeholder: 'Search your Plex music', value: words }); find.setAttribute('aria-label', 'Search your Plex music');
    find.oninput = () => { clearTimeout(typing); typing = setTimeout(() => { words = find.value.trim(); path = []; go(); }, 300); };
    const tabs = el('div', { className: 'tabs' });
    for (const [id, name] of VIEWS) { const r = el('input', { type: 'radio', name: 'plexView', value: id, checked: id === view }); r.onclick = () => { view = id; words = find.value = ''; path = []; go(); }; tabs.append(el('label', {}, r, el('span', { textContent: name }))); }
    bar.replaceChildren(tabs, find, ...(servers.length > 1 ? [pickServer()] : []), ...(libs.length > 1 ? [pick('Music library', libs.map(l => [l.key, l.title]), mem.lib, v => { store({ lib: v }); path = []; go(); })] : []), plain('Sign out of Plex', signOut));
  }
  async function go() { const mine = ++turn; say(''); try { await fill(mine); } catch (e) { if (mine === turn) trouble(e); } }

  async function fill(mine) {
    const still = () => mine === turn, wait = setTimeout(() => still() && body.replaceChildren(el('p', { className: 'plexWait', textContent: 'Looking in your Plex music' })), 250), put = (...n) => { clearTimeout(wait); if (still()) { body.replaceChildren(...n); progress(); } };
    try {
      const at = path.at(-1);
      if (at) return put(...await inside(at));
      if (words) {
        const hubs = list((await get('/hubs/search', { query: words, sectionId: mem.lib, limit: 24 })).Hub), of = t => hubs.filter(h => h.type === t).flatMap(h => list(h.Metadata)).filter(m => String(m.librarySectionID ?? mem.lib) === String(mem.lib));
        const songs = await check(of('track').map(trackOf)), albums = of('album'), artists = of('artist');
        if (!songs.length && !albums.length && !artists.length) return put(el('p', { className: 'plexWait', textContent: `Nothing in your Plex music for "${words}".` }));
        return put(...(songs.length ? [el('h3', { textContent: 'Songs' }), rows(songs)] : []), ...(artists.length ? [el('h3', { textContent: 'Artists' }), grid(artists)] : []), ...(albums.length ? [el('h3', { textContent: 'Albums' }), grid(albums)] : []));
      }
      const [from, values] = { recent: [0, { type: 9, sort: 'addedAt:desc' }], artists: [0, { type: 8, sort: 'titleSort:asc' }], albums: [0, { type: 9, sort: 'titleSort:asc' }], playlists: ['/playlists', { playlistType: 'audio' }] }[view], where = from || `/library/sections/${encodeURIComponent(mem.lib)}/all`;
      const first = await page(where, values, 0); if (!first.items.length) return put(el('p', { className: 'plexWait', textContent: view === 'playlists' ? 'No music playlists on this server.' : 'This library is empty.' }));
      const g = grid(first.items); let have = first.items.length; put(g);
      if (have < first.total && still()) {
        const more = plain('Show more', async () => {
          more.disabled = true;
          try { const p = await page(where, values, have); if (!still()) return; g.append(...p.items.map(card)); have += p.items.length; if (!p.items.length || have >= p.total) more.remove(); } catch (e) { if (still()) trouble(e); }
          more.disabled = false;
        }); more.className = 'plexMore'; body.append(more);
      }
    } finally { clearTimeout(wait); }
  }
  const grid = items => el('div', { className: 'plexGrid' }, ...items.map(card));
  function card(m) {
    const n = +m.leafCount, sub = m.type === 'album' ? m.parentTitle : m.type === 'playlist' && n ? `${n} ${n === 1 ? 'song' : 'songs'}` : '', art = el('span', { className: 'plexArt', textContent: (m.title || '?').trim().slice(0, 1).toUpperCase() }), pic = m.thumb || m.composite;
    if (pic) { const i = el('img', { alt: '', loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer' }); i.onerror = () => i.remove(); i.src = cover(pic); art.append(i); }
    const b = el('button', { type: 'button', className: 'plexCard' }, art, el('strong', { textContent: m.title || '' }), ...(sub ? [el('span', { textContent: sub })] : []));
    b.onclick = () => { path.push({ id: String(m.ratingKey), type: m.type, title: m.title || '', sub: sub || '' }); go().then(() => { const d = root?.closest('dialog'); if (d) d.scrollTop = 0; body?.querySelector('.plexBack')?.focus(); }); };
    return b;
  }
  async function inside(at) {
    const id = encodeURIComponent(at.id), artist = at.type === 'artist';
    const [found, albums] = await Promise.all([whole(at.type === 'playlist' ? `/playlists/${id}/items` : `/library/metadata/${id}/${artist ? 'allLeaves' : 'children'}`), artist ? page(`/library/metadata/${id}/children`, {}, 0, 200).then(p => p.items) : []]);
    await check(found.songs);
    const back = plain('Back', () => { path.pop(); go(); }); back.className = 'plexBack';
    const can = found.songs.filter(s => !s.why && !added(s)), mb = can.reduce((n, s) => n + s.size, 0) / 1e6;
    const all = can.length > 1 ? [big(`Add ${can.length === found.songs.length ? 'all ' : ''}${can.length} songs${mb >= 1 ? ` (${mb >= 1000 ? (mb / 1000).toFixed(1) + ' GB' : Math.round(mb) + ' MB'})` : ''}`, e => { e.currentTarget.remove(); add(can); })] : [];
    return [el('div', { className: 'plexHead' }, back, el('div', {}, el('h3', { textContent: at.title }), ...(at.sub ? [el('span', { textContent: at.sub })] : [])), ...all),
      ...(found.more ? [el('p', { textContent: `Only the first ${MOST} songs are shown. Use search to find others.` })] : []), ...(albums.length > 1 ? [el('h3', { textContent: 'Albums' }), grid(albums), el('h3', { textContent: 'Songs' })] : []),
      found.songs.length ? rows(found.songs, at.type !== 'album') : el('p', { className: 'plexWait', textContent: 'No songs here.' })];
  }
  const time = ms => ms ? `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}` : '';
  function rows(songs, wide = true) {
    return el('ul', { className: 'plexSongs' }, ...songs.map(s => {
      const b = el('button', { type: 'button' }); b.dataset.song = s.id; b.song = s; paint(b);
      return el('li', { className: s.why ? 'no' : '' }, el('div', {}, el('strong', { textContent: s.title }), el('span', { textContent: s.why || [s.artist, wide && s.album, time(s.ms)].filter(Boolean).join(', ') })), b);
    }));
  }

  /* ---------- adding songs ---------- */
  const added = s => state.get(s.id)?.kept ? state.get(s.id) : null;
  async function check(songs) { // which songs does the game have by now? Some may have been removed since
    if (hasSong) await Promise.all(songs.map(async s => {
      let h = false; try { h = await hasSong(s.name, s.size); } catch { } const now = state.get(s.id);
      if (h) { if (!now || now.bad || now.kept) state.set(s.id, { kept: true, choose: h.choose ? () => h.choose() : now?.choose }); } else if (now?.kept) state.delete(s.id);
    }));
    return songs;
  }
  function paint(b) {
    const s = b.song, now = state.get(s.id), have = added(s); b.className = have ? 'big' : ''; b.disabled = !!s.why || (have ? !have.choose : !!now && !now.bad);
    b.textContent = have ? have.choose ? 'Choose' : 'Added' : now?.bad ? 'Try again' : now ? now.at === undefined ? 'Waiting' : `${now.at}%` : 'Add'; b.setAttribute('aria-label', `${b.textContent}: ${s.title}`);
    b.onclick = () => have?.choose ? have.choose() : add([s]);
  }
  const repaint = id => root?.querySelectorAll(`[data-song="${CSS.escape(id)}"]`).forEach(paint);
  function add(songs) {
    const fresh = songs.filter(s => !s.why && !added(s) && (!state.has(s.id) || state.get(s.id).bad)); if (!fresh.length) return;
    if (!busy && !queue.length) sum = { done: 0, all: 0, bad: 0 };
    for (const s of fresh) { state.set(s.id, {}); queue.push(s); repaint(s.id); } sum.all += fresh.length; progress(); if (!busy) work();
  }
  function stopAll() { for (const s of queue.splice(0)) { state.delete(s.id); repaint(s.id); } busy?.abort(); }
  function progress(end = '') {
    if (busy) return say(`Adding ${Math.min(sum.done + sum.bad + 1, sum.all)} of ${sum.all}. `, plain('Stop', stopAll));
    if (end) say(end);
  }
  async function work() {
    let full = false;
    while (queue.length && !full) {
      const s = queue.shift(), stop = busy = new AbortController(), at = home; state.set(s.id, { at: 0 }); repaint(s.id); progress();
      try {
        const file = await load(s, at, stop.signal, n => { state.set(s.id, { at: n }); repaint(s.id); });
        const r = await addSong(file, { title: s.title, artist: s.artist, album: s.album, from: 'Plex' });
        if (stop.signal.aborted && !r?.saved) state.delete(s.id); else if (!r?.saved) { full = true; state.set(s.id, { bad: true }); } else { sum.done++; state.set(s.id, { kept: true, choose: r.choose }); }
      } catch { if (stop.signal.aborted) state.delete(s.id); else { sum.bad++; state.set(s.id, { bad: true }); } }
      repaint(s.id); if (stop.signal.aborted) break;
    }
    const rest = queue.splice(0); for (const s of rest) { state.delete(s.id); repaint(s.id); } busy = null;
    const n = `${sum.done} ${sum.done === 1 ? 'song' : 'songs'} added to My music.`;
    progress(full ? `${sum.done ? n + ' ' : ''}This browser has no room for more songs. Remove some in My music, then try again.` : sum.bad ? `${sum.done ? n + ' ' : ''}${sum.bad} could not be loaded from your server. Press Try again next to ${sum.bad === 1 ? 'it' : 'them'}.` : sum.done ? n : 'Stopped.');
  }
  async function load(s, at, signal, tell) {
    if (!at || !String(s.part).startsWith('/library/parts/')) throw new Trouble('No file');
    const u = new URL(at.base + s.part); u.searchParams.set('download', 1); u.searchParams.set('X-Plex-Token', at.token);
    const r = await fetch(u, { signal, referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'no-store' }); if (!r.ok) throw new Trouble('Not loaded', r.status);
    const total = +r.headers.get('content-length') || s.size, parts = [], from = r.body.getReader(); let n = 0, last = 0;
    for (;;) { const { done, value } = await from.read(); if (done) break; parts.push(value); n += value.length; const p = total ? Math.min(99, Math.floor(n / total * 100)) : 0; if (p >= last + 3) tell(last = p); }
    if (!n) throw new Trouble('Empty file');
    const ext = s.name.split('.').pop(); return new File(parts, s.name, { type: { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav' }[ext] || 'application/octet-stream' });
  }

  addTab({ id: 'plex', name: 'Plex', draw(into) {
    note = el('p', { className: 'plexNote', hidden: true }); note.setAttribute('role', 'status'); bar = el('div', { className: 'plexBar' }); body = el('div', { className: 'plexBody' });
    root = el('div', { className: 'plex' }, bar, note, body); root.addEventListener('keydown', e => { if (e.key !== 'Escape') e.stopPropagation(); }); into.replaceChildren(root); show();
  } });
}
