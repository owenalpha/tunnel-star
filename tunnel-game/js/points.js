// Points from playing, and the looks they unlock. Kept in this browser. Everything not in SHOP is free.
export const SHOP = {
  'shape:diamond': 200, 'shape:flower': 300, 'shape:arch': 400, 'shape:cat': 600,
  'color:lavender': 200, 'color:peach': 200, 'color:mint': 300, 'color:midnight': 500, 'color:rainbow': 1000,
  'kind:fox': 400, 'kind:frog': 400, 'kind:panda': 500, 'kind:shark': 700, 'kind:unicorn': 900, 'kind:dragon': 1200,
  'colour:gold': 200, 'colour:violet': 200, 'colour:crimson': 200, 'colour:jade': 200, 'colour:rainbow': 800,
};
// One song played perfectly is worth about 200 points, a bit more on higher levels, and in step with its length.
export const worth = (share, level, seconds) => Math.round(Math.max(0, Math.min(1, share)) * (180 + 20 * level) * Math.min(3, seconds / 90) / 5) * 5;
export function purse(store, changed = () => { }) {
  let have = Math.max(0, Math.round(+store.get('points', 0)) || 0), own = store.get('owned', []); own = new Set(Array.isArray(own) ? own : []);
  const save = () => { store.set('points', have); store.set('owned', [...own]); changed(have); };
  return {
    get have() { return have; },
    price: id => SHOP[id] && !own.has(id) ? SHOP[id] : 0, // 0: free or already unlocked
    earn(n) { have += n; save(); },
    buy(id) { const p = this.price(id); if (!p || p > have) return false; have -= p; own.add(id); save(); return true; },
    get affordable() { return Object.keys(SHOP).filter(id => this.price(id) && SHOP[id] <= have); },
  };
}
