// Loads MediaPipe from this page's own files. Runs in a worker or on the page.
import { FilesetResolver, PoseLandmarker } from '../vendor/vision_bundle.mjs';

// MediaPipe reports usage metrics to Google by default. This game sends nothing out.
const realFetch = self.fetch.bind(self);
self.fetch = (u, o) => /^https?:\/\/[^/]*googleapis\.com\//.test(String(u?.url || u)) ? Promise.resolve(new Response('{}')) : realFetch(u, o);

let copy = 0;
export async function createPose(base, model, inWorker, numPoses, delegate, runningMode = 'VIDEO') {
  const files = await FilesetResolver.forVisionTasks(new URL('vendor', base).href, inWorker);
  // MediaPipe's loader works once per address, so every detector gets its own.
  if (inWorker) files.wasmLoaderPath += '?' + ++copy;
  const pose = await PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: new Uint8Array(model), delegate },
    runningMode, numPoses, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  // Time a few empty frames, so the caller can compare graphics card and processor.
  const c = new OffscreenCanvas(256, 256); c.getContext('2d').fillRect(0, 0, 256, 256);
  let t; for (let i = 0; i < 6; i++) { if (i === 3) t = performance.now(); runningMode === 'VIDEO' ? pose.detectForVideo(c, i + 1) : pose.detect(c); }
  return { pose, ms: (performance.now() - t) / 3 };
}
