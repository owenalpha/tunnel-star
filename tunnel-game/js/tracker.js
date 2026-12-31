// Camera to poses. Frames go to the detector on this device and nowhere else.
export class Tracker {
  constructor(video) { this.video = video; this.busy = false; this.onpose = () => {}; this.fps = 0; this.mode = ''; }
  async load(progress = () => {}, numPoses = 1) {
    if (this.loaded === numPoses) return;
    this.loaded = 0; this.busy = false; this.worker?.terminate(); this.worker = null; this.pose = null;
    const base = document.baseURI, res = await fetch(new URL('vendor/pose_landmarker_lite.task', base));
    if (!res.ok) throw new Error('The body tracking model did not load (' + res.status + ')');
    const total = 5777746, parts = []; let got = 0;
    for (const rd = res.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; progress(Math.min(1, got / total)); }
    const model = await new Blob(parts).arrayBuffer();
    // Try the graphics card first. If it fails or is slow, compare it with the processor.
    let best = null;
    for (const d of ['GPU', 'CPU']) {
      if (best && best.ms < 40) break;
      try { const r = await this.startWorker(base, model, numPoses, d); if (!best || r.ms < best.ms) { best?.w.terminate(); best = r; } else r.w.terminate(); }
      catch (e) { console.warn(d + ' tracking worker unavailable', e); }
    }
    if (best) { this.worker = best.w; this.mode = 'worker ' + best.d; }
    else {
      const { createPose } = await import('./pose-core.js');
      for (const d of ['GPU', 'CPU']) try { this.pose = (await createPose(base, model, false, numPoses, d)).pose; this.mode = 'page ' + d; break; } catch (e) { if (d === 'CPU') throw e; }
    }
    this.loaded = numPoses;
  }
  startWorker(base, model, numPoses, d) {
    return new Promise((ok, no) => {
      const w = new Worker(new URL('js/pose-worker.js', base), { type: 'module' });
      const fail = m => { clearTimeout(timer); w.terminate(); no(new Error(m)); }, timer = setTimeout(() => fail('timed out'), 45000);
      w.onerror = e => fail(e.message || 'worker failed');
      w.onmessage = ({ data }) => {
        if (data.ready) { clearTimeout(timer); ok({ w, ms: data.ms, d }); }
        else if (data.error) { if (this.worker === w) { this.busy = false; console.warn(data.error); } else fail(data.error); }
        else { this.busy = false; this.emit(data); }
      };
      w.postMessage({ base, model, numPoses, delegate: d });
    });
  }
  emit(r) {
    const now = performance.now(); if (this.last) this.fps = this.fps * 0.9 + 100 / Math.max(1, now - this.last); this.last = now;
    this.onpose({ ts: r.ts, lm: r.lm[0] || null, world: r.world[0] || null, all: r.lm, worlds: r.world, apps: r.app, aspect: this.video.videoWidth / this.video.videoHeight });
  }
  async camera(wide = false) {
    if (this.stream?.active && this.wide === wide) return;
    this.stop(); this.wide = wide;
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: wide ? 1280 : 640 }, height: { ideal: wide ? 720 : 480 }, frameRate: { ideal: 30 } } });
    this.video.srcObject = this.stream; await this.video.play();
    this.run = true; const mine = this.stream;
    const v = this.video, next = v.requestVideoFrameCallback ? f => v.requestVideoFrameCallback(f) : f => requestAnimationFrame(f);
    const step = async () => {
      if (!this.run || this.stream !== mine) return; next(step);
      if (this.busy || !this.loaded || !v.videoWidth) return;
      this.busy = true; const ts = performance.now();
      try {
        if (this.worker) { const frame = await createImageBitmap(v); this.worker.postMessage({ frame, ts, two: this.loaded > 1 }, [frame]); }
        else { const r = this.pose.detectForVideo(v, ts); this.busy = false; this.emit({ ts, lm: r.landmarks, world: r.worldLandmarks }); }
      } catch (e) { this.busy = false; console.warn('frame skipped', e); }
    };
    next(step);
  }
  stop() { this.run = false; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.video.srcObject = null; }
}
