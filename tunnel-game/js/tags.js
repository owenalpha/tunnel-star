// Reads the title and the words that a music file carries in its ID3 tag. Nothing leaves the device.
const text = (b, enc) => { if (enc === 1 && b[0] === 0xfe && b[1] === 0xff) enc = 2; return new TextDecoder(['windows-1252', 'utf-16le', 'utf-16be', 'utf-8'][enc] || 'utf-8').decode(b).replace(/^\ufeff/, ''); };
const plain = b => { const o = []; for (let i = 0; i < b.length; i++) { o.push(b[i]); if (b[i] === 255 && b[i + 1] === 0) i++; } return Uint8Array.from(o); }; // undo ID3 "unsynchronisation"
const big = (b, i, n, bits) => { let v = 0; for (let k = 0; k < n; k++) v = v * 2 ** bits + b[i + k]; return v; };
export async function readTags(file, most = 30e6) { // { title, artist, words }, empty when there are none; most: how much of the tag to read
  const out = { title: '', artist: '', words: '' };
  try {
    const h = new Uint8Array(await file.slice(0, 10).arrayBuffer()); if (h[0] !== 73 || h[1] !== 68 || h[2] !== 51 || h[3] < 2) return out;
    const ver = h[3], all = h[5] & 128; let b = new Uint8Array(await file.slice(10, 10 + Math.min(big(h, 6, 4, 7), most)).arrayBuffer()), i = 0;
    if (all && ver < 4) b = plain(b);
    if (h[5] & 64 && ver > 2) i = ver === 4 ? big(b, 0, 4, 7) : 4 + big(b, 0, 4, 8);
    const id = ver === 2 ? 3 : 4, head = ver === 2 ? 6 : 10;
    while (i + head < b.length && b[i]) {
      const name = String.fromCharCode(...b.subarray(i, i + id)), size = big(b, i + id, id, ver === 4 ? 7 : 8); let d = b.subarray(i + head, i + head + size);
      if (ver === 4 && b[i + 9] & 1) d = d.subarray(4); if (ver === 4 && (b[i + 9] & 2 || all)) d = plain(d);
      if (name === 'TIT2' || name === 'TT2') out.title = text(d.subarray(1), d[0]).split('\0')[0].trim();
      if (name === 'TPE1' || name === 'TP1') out.artist = text(d.subarray(1), d[0]).split('\0')[0].trim();
      if (name === 'USLT' || name === 'ULT') { // encoding, language, a description, then the words
        const wide = d[0] === 1 || d[0] === 2; let j = 4; while (j < d.length && (d[j] || (wide && d[j + 1]))) j += wide ? 2 : 1;
        out.words ||= text(d.subarray(j + (wide ? 2 : 1)), d[0]).replace(/\0+$/, '').replace(/\r\n?/g, '\n').trim();
      }
      i += head + size;
    }
  } catch { } // a damaged tag is no reason to stop
  return out;
}
