// Menus by hand: a raised hand moves a pointer, and keeping it on a button for a second and a half presses it.
export const HOLD = 1500;
const LOST = 450, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Where a raised hand points, from 0 to 1 across the screen, or null. Each hand has its own comfortable area in front of its shoulder,
// measured in body size, so it works from any distance and nobody has to stretch.
export function aim(lm, aspect, hand) {
  const seen = (i, v = 0.5) => (lm[i]?.visibility ?? 1) > v, pt = i => [(1 - lm[i].x) * aspect, lm[i].y], w = hand === 'L' ? 15 : 16;
  if (!seen(11) || !seen(12) || !seen(w)) return null;
  const a = pt(11), b = pt(12), sx = (a[0] + b[0]) / 2, sy = (a[1] + b[1]) / 2, wide = Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.35;
  const size = Math.max(wide, seen(23) && seen(24) ? (lm[23].y + lm[24].y) / 2 - sy : 0); if (size < 0.03) return null;
  const [x, y] = pt(w), dx = (x - sx) / size, dy = (y - sy) / size; if (dy > 0.72) return null; // the arm hangs down
  const side = hand === 'L' ? -1 : 1; return { x: clamp((dx - side * 0.35) / 1.4 + 0.5, 0, 1), y: clamp((dy + 0.6) / 1.2, 0, 1), size };
}
export class HandPointer {
  constructor({ root, press = () => { } }) {
    this.root = root; this.press = press; this.on = false; this.hand = null; this.seen = -1e9; this.people = 0; this.at = null; this.goal = null; this.target = null; this.held = 0; this.used = null; this.pause = 0;
    const el = this.el = document.createElement('div'); el.id = 'hand'; el.popover = 'manual'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<svg viewBox="-60 -60 120 120"><circle r="46"/><circle r="46" pathLength="100" class="ring"/><path d="M-13 28C-24 16-28 6-27 1c1-4 6-4 8 0l5 8v-29c0-6 8-6 8 0v18-24c0-6 8-6 8 0v24-20c0-6 8-6 8 0v22-13c0-6 8-6 8 0V14c0 9-5 15-10 18z"/></svg>';
    document.body.append(el); this.ring = el.querySelector('.ring');
  }
  set(on) { this.on = on; this.hand = this.at = this.goal = null; this.seen = -1e9; this.lose(); if (!on) this.show(false); }
  feed(people, aspect, now) { // people: a list of landmark lists
    this.people = people.length; let best = null;
    for (const [i, lm] of people.entries()) for (const h of ['L', 'R']) {
      const a = aim(lm, aspect, h); if (!a) continue;
      const x = (lm[11].x + lm[12].x) / 2, same = this.hand && now - this.seen < LOST && this.hand.h === h && Math.abs(this.hand.x - x) < 0.12, rank = (same ? 10 : 0) - a.y; // stay with one hand until it goes down
      if (!best || rank > best.rank) best = { ...a, rank, who: { h, x } };
    }
    if (!best) return; if (now - this.seen > LOST) this.at = null; this.hand = best.who; this.seen = now; this.goal = best;
  }
  show(on, over) { // a pop-up sits above dialogs only if it was opened after them
    if (this.over !== over && this.shown) { this.el.hidePopover(); this.shown = false; } this.over = over;
    if (on !== !!this.shown) { on ? this.el.showPopover() : this.el.hidePopover(); this.shown = on; }
  }
  lose() { this.change(null); }
  change(el) {
    if (el === this.target) return; const say = (n, kind) => n?.dispatchEvent(new PointerEvent(kind, { pointerType: 'mouse' }));
    this.target?.classList.remove('aim'); say(this.target, 'pointerleave'); this.target = el; this.held = 0; if (el !== this.used) this.used = null; el?.classList.add('aim'); say(el, 'pointerenter');
  }
  find(root, x, y) { // the nearest button, holding on to the present one so that a shaky hand does not jump about
    let best = null, near = innerHeight * 0.1, mine = Infinity;
    for (const el of root.querySelectorAll('button, label, [role=option]')) {
      if (el.disabled || el.closest('[hidden]') || el.querySelector('input:disabled, input[type=file], input[type=range]') || el.dataset.mouse !== undefined || el.tagName === 'LABEL' && !el.querySelector('input')) continue;
      const r = el.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
      const hit = document.elementFromPoint(r.x + r.width / 2, clamp(r.y + r.height / 2, 1, innerHeight - 1)); if (!hit || !(el.contains(hit) || hit.contains(el))) continue;
      const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); if (el === this.target) mine = d; if (d < near) { near = d; best = el; }
    }
    return mine < near + innerHeight * 0.03 ? this.target : best;
  }
  update(now, dt) {
    const root = this.on && this.root(); if (!root || now - this.seen > LOST || !this.goal) { this.lose(); this.show(false); return; }
    const gx = this.goal.x * innerWidth, gy = this.goal.y * innerHeight;
    if (!this.at) this.at = [gx, gy]; else { const far = Math.hypot(gx - this.at[0], gy - this.at[1]) / innerHeight, k = 1 - Math.exp(-dt * (2.5 + Math.min(16, far * 60))); this.at[0] += (gx - this.at[0]) * k; this.at[1] += (gy - this.at[1]) * k; } // slow and steady when near, quick when far
    const [x, y] = this.at; this.show(true, root.closest('dialog')); this.el.style.transform = `translate(${x}px,${y}px)`;
    const edge = y < innerHeight * 0.08 ? -1 : y > innerHeight * 0.92 ? 1 : 0; if (edge) root.scrollBy(0, edge * innerHeight * 0.6 * dt); // reach the rest of a long list
    if (this.target && !this.target.isConnected) this.target = null;
    this.change(this.find(root, x, y)); const t = this.target;
    if (t && t !== this.used && !t.querySelector('input[type=radio]:checked')) {
      this.held += dt * 1000; if (this.held >= HOLD) { this.used = t; this.held = 0; this.press(t); t.click(); }
    } else this.held = 0;
    this.ring.style.strokeDashoffset = 100 - 100 * Math.min(1, this.held / HOLD);
  }
}
