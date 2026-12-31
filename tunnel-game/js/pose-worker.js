import { createPose } from './pose-core.js';
let pose, scout = null, crop, cctx, small, sctx, quiet = 0, side = 0;

// ---- two players only: clothing colours and a closer look ----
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
  return out;
}

onmessage = async ({ data }) => {
  try {
    if (data.model) {
      const r = await createPose(data.base, data.model, true, data.numPoses, data.delegate); pose = r.pose;
      if (data.numPoses > 1) try { scout = (await createPose(data.base, data.model, true, 1, data.delegate, 'IMAGE')).pose; } catch (e) { console.warn('No closer look', e); }
      return postMessage({ ready: true, ms: r.ms });
    }
    const f = data.frame, r = pose.detectForVideo(f, data.ts), lm = [...r.landmarks], world = [...r.worldLandmarks]; let app = null;
    if (data.two) {
      if (lm.length < 2) { const x = lookCloser(f, lm[0]); if (x) { lm.push(x.lm); world.push(x.world); } }
      if (lm.length) {
        const h = 180, w = Math.round(h * f.width / f.height);
        if (!small || small.width !== w) { small = new OffscreenCanvas(w, h); sctx = small.getContext('2d', { willReadFrequently: true }); }
        sctx.drawImage(f, 0, 0, w, h); const img = sctx.getImageData(0, 0, w, h); app = lm.map(l => colours(img, l));
      }
    }
    f.close(); postMessage({ ts: data.ts, lm, world, app });
  } catch (e) { data.frame?.close(); postMessage({ error: String(e && e.message || e) }); }
};
