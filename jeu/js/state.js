// État partagé de la partie
export const G = { t: 0, playing: false, wanted: 0, heat: 0, hide: 0, seen: false, lkp: { x: 0, z: 0 }, money: 250, levels: { vol: 0, livraison: 0, fuite: 0 }, done: 0, player: null, stats: { fuites: 0 }, msg: () => {}, big: () => {}, panicAt: null };
const TH = [0, 1, 3, 7, 13, 21];
export function crime(n, x, z) {
  G.heat += n; const old = G.wanted; while (G.wanted < 5 && G.heat >= TH[G.wanted + 1]) G.wanted++;
  if (G.wanted) { G.hide = 0; G.lkp.x = G.player.x; G.lkp.z = G.player.z; } if (G.wanted > old) G.onStar?.();
}
export function setWanted(n) { const old = G.wanted; G.wanted = n; G.heat = TH[n]; G.hide = 0; if (n) { G.lkp.x = G.player.x; G.lkp.z = G.player.z; } if (n > old) G.onStar?.(); }
const KEY = 'costabrisa.v1';
export function save() {
  const p = G.player; try { localStorage.setItem(KEY, JSON.stringify({ money: G.money, levels: G.levels, done: G.done, stats: G.stats, x: p.x, z: p.z, hp: p.hp, armor: p.armor, ammo: p.ammo, own: p.own, weapon: p.weapon, at: Date.now() })); return true; } catch { return false; }
}
export function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
export function wipe() { try { localStorage.removeItem(KEY); } catch { /* stockage indisponible */ } }
export const prefs = (() => { const d = { sens: 1, vol: .6, hq: true, dof: true, tod: 'nuit', v: 2 }; try { const o = JSON.parse(localStorage.getItem(KEY + '.prefs')) || {}; if (o.v !== 2) { delete o.tod; o.v = 2; } return { ...d, ...o }; } catch { return d; } })();
export function savePrefs() { try { localStorage.setItem(KEY + '.prefs', JSON.stringify(prefs)); } catch { /* idem */ } }
