// Runs body detection off the main thread. Camera frames come in, only body
// points and clothing colour counts go out. Frames are never stored or sent.

// MediaPipe reports usage metrics to Google by default. Refuse anything that is
// not this page's own files, so nothing at all leaves the device.
const realFetch = self.fetch.bind(self), HERE = new URL('.', self.location.href).href;
let blocked = 0;
self.fetch = (r, o) => {
  const url = new URL(r?.url ?? r, HERE).href;
  if (url.startsWith(HERE) || url.startsWith('blob:') || url.startsWith('data:')) return realFetch(r, o);
  blocked++; return Promise.reject(new TypeError('blocked: outside this page'));
};
self.XMLHttpRequest = undefined; self.WebSocket = undefined;
try { if (navigator.sendBeacon) Object.defineProperty(navigator, 'sendBeacon', { value: () => { blocked++; return false; } }); } catch {}

let task = null, scout = null, crop = null, cctx = null, quiet = 0, side = 0, found = 0, small = null, sctx = null, lastTs = 0;

async function bytes(path, part) {
  const r = await realFetch(new URL(path, HERE));
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  const rd = r.body.getReader(), out = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; postMessage({ type: 'progress', part, bytes: n }); }
  const all = new Uint8Array(n); let o = 0; for (const c of out) { all.set(c, o); o += c.length; }
  return all;
}

async function open(model) {
  const { PoseLandmarker } = await import('./vendor/vision_bundle.mjs');
  // The model travels as base64 text in a .json file, because the host does not serve its own format.
  const [text, wasm] = await Promise.all([bytes(`vendor/pose_${model}.json`, 'model'), bytes('vendor/vision_wasm_module_internal.wasm', 'engine')]);
  const raw = atob(JSON.parse(new TextDecoder().decode(text)).data), buf = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
  const files = {
    wasmLoaderPath: new URL('vendor/vision_wasm_module_internal.js', HERE).href,
    wasmBinaryPath: URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })),
  };
  // MediaPipe uses up its loader each time, and imports are cached, so every
  // tracker needs its own address for the same file.
  let copy = 0;
  const make = (delegate, runningMode = 'VIDEO', numPoses = 2) => PoseLandmarker.createFromOptions({ ...files, wasmLoaderPath: `${files.wasmLoaderPath}?${++copy}` }, {
    baseOptions: { modelAssetBuffer: buf.slice(), delegate }, runningMode, numPoses,
    // GUESSES. A little below the 0.5 defaults so a half hidden player is kept longer.
    minPoseDetectionConfidence: 0.45, minPosePresenceConfidence: 0.45, minTrackingConfidence: 0.45,
  });
  let delegate = 'GPU';
  try { task = await make('GPU'); } catch (e) { delegate = 'CPU'; task = await make('CPU'); }
  try { scout = await make(delegate, 'IMAGE', 1); } catch (e) { scout = null; postMessage({ type: 'note', message: `No closer look: ${e?.message ?? e}` }); }
  postMessage({ type: 'ready', delegate });
}

// Colour counts of the shirt (12 bins) and the legs (12 bins): 9 hues, then dark, grey, light.
function colours(img, lm) {
  const { width: W, height: H, data } = img, h = new Float32Array(24);
  const quad = (a, b, c, d, base) => {
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
      const u = 0.2 + 0.6 * i / 8, v = 0.12 + 0.7 * j / 8;
      const x = (a.x * (1 - u) + b.x * u) * (1 - v) + (c.x * (1 - u) + d.x * u) * v;
      const y = (a.y * (1 - u) + b.y * u) * (1 - v) + (c.y * (1 - u) + d.y * u) * v;
      const px = Math.floor(x * W), py = Math.floor(y * H);
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      const k = (py * W + px) * 4, r = data[k] / 255, g = data[k + 1] / 255, bl = data[k + 2] / 255;
      const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), s = mx ? (mx - mn) / mx : 0;
      const tint = Math.min(1, Math.max(0, (s - 0.15) / 0.25)) * Math.min(1, mx / 0.25);
      if (tint > 0) {
        const D = mx - mn || 1; let hue = mx === r ? (g - bl) / D : mx === g ? 2 + (bl - r) / D : 4 + (r - g) / D;
        hue = ((hue + 6) % 6) * 1.5; const lo = Math.floor(hue), f = hue - lo;
        h[base + lo % 9] += tint * (1 - f); h[base + (lo + 1) % 9] += tint * f;
      }
      h[base + (mx < 0.28 ? 9 : mx < 0.65 ? 10 : 11)] += 1 - tint;
    }
  };
  quad(lm[12], lm[11], lm[24], lm[23], 0); quad(lm[24], lm[23], lm[26], lm[25], 12);
  let s = 0; for (const v of h) s += v; return s ? h.map(v => v / s) : null;
}

// The detector sees the whole picture shrunk to a small square, so a child next
// to an adult can be too tiny to notice. When someone is missing, look again at
// just the empty part of the picture, where they appear larger.
function lookCloser(bitmap, known) {
  if (!scout || quiet-- > 0) return null;
  const W = bitmap.width, H = bitmap.height; let x0, x1;
  if (known) {
    const xs = [0, 11, 12, 15, 16, 23, 24, 27, 28].map(i => known[i].x), lo = Math.min(...xs) - 0.02, hi = Math.max(...xs) + 0.02;
    [x0, x1] = lo > 1 - hi ? [0, lo] : [hi, 1];
  } else { side = 1 - side; [x0, x1] = side ? [0, 0.55] : [0.45, 1]; }
  if (x1 - x0 < 0.2) return null;
  const sx = Math.max(0, x0 * W), sw = Math.min(W, x1 * W) - sx, k = Math.min(1, 480 / H);
  const w = Math.round(sw * k), h = Math.round(H * k);
  if (!crop || crop.width !== w || crop.height !== h) { crop = new OffscreenCanvas(w, h); cctx = crop.getContext('2d'); }
  cctx.drawImage(bitmap, sx, 0, sw, H, 0, 0, w, h);
  const r = scout.detect(crop), lm = r.landmarks[0];
  const out = lm && { lm: lm.map(p => ({ ...p, x: (sx + p.x * sw) / W })), world: r.worldLandmarks[0] };
  r.close?.(); quiet = out ? 0 : 3;         // GUESS found nobody: wait 3 frames before looking again
  if (out) found++;
  return out;
}

onmessage = async ({ data }) => {
  try {
    if (data.type === 'open') return await open(data.model);
    if (data.type !== 'frame' || !task) return;
    const { bitmap, t } = data, ts = Math.max(lastTs + 1, Math.round(t * 1000)), t0 = performance.now();
    lastTs = ts;
    const res = task.detectForVideo(bitmap, ts);
    const aspect = bitmap.width / bitmap.height;
    let dets = [];
    const bodies = res.landmarks.map((lm, i) => ({ lm, world: res.worldLandmarks[i] }));
    if (bodies.length < 2 && data.want === 2) { const extra = lookCloser(bitmap, bodies[0]?.lm); if (extra) bodies.push(extra); }
    if (bodies.length) {
      const h = 180, w = Math.round(h * aspect);
      if (!small || small.width !== w) { small = new OffscreenCanvas(w, h); sctx = small.getContext('2d', { willReadFrequently: true }); }
      sctx.drawImage(bitmap, 0, 0, w, h);
      const img = sctx.getImageData(0, 0, w, h);
      dets = bodies.map(({ lm, world }) => ({
        app: colours(img, lm),
        lm: lm.map(p => ({ x: (1 - p.x) * aspect, y: p.y, z: p.z, v: p.visibility ?? 1 })),        // mirrored
        world: world.map(p => ({ x: p.x, y: p.y, z: p.z })),
      }));
    }
    bitmap.close(); res.close?.();
    postMessage({ type: 'poses', dets, t, aspect, ms: performance.now() - t0, blocked, found });
  } catch (e) { data.bitmap?.close(); postMessage({ type: 'error', message: String(e?.message ?? e) }); }
};
