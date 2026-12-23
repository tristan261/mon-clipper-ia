import { pick, dist } from './util.js';
import { world, route, XS, ZS, RH, BX, visible } from './world.js';
import { Car, cars, TYPES } from './vehicles.js';
import { G, setWanted, crime, save } from './state.js';
import { sfx } from './audio.js';

export const M = { cur: null, target: null, info: '' };
const side = RH + 3.6;
const DROPS = [[XS[0] + side, ZS[1] + 48], [XS[5] - side, ZS[0] + 50], [XS[3] + side, ZS[5] + 45], [XS[1] + 50, ZS[5] - side], [XS[5] + 48, ZS[3] - side], [XS[2] + side, ZS[1] + 40], [XS[6] - side, ZS[1] + 47], [XS[4] + side, ZS[4] + 44], [XS[0] + 47, ZS[4] + side], [XS[5] + 50, ZS[6] - side], [XS[3] - 50, ZS[2] - side], [BX - 5, 30]].map(([x, z]) => ({ x, z }));
const HIDE = [{ x: XS[0] + side, z: ZS[5] + 40, n: 'la villa jaune' }, { x: BX - 5, z: -230, n: 'la cabane de la plage nord' }, { x: XS[5] + side, z: ZS[5] + 44, n: "l'hôtel Marée" }];
const VOL = ['colibri', 'tamarin', 'varga', 'fourgon', 'varga'], COUL = ['#1c7f86', '#c8402f', '#e6a93a', '#23507c', '#1d2b33'], NOMC = ['bleu lagon', 'rouge', 'jaune', 'bleu nuit', 'noir'];
export const GIVERS = {
  vol: { place: 'vol', title: n => `Commande spéciale n° ${n + 1}`, pay: n => 600 + n * 250, brief: 'Ines tient un garage et une longue liste de clients pressés.' },
  livraison: { place: 'livraison', title: n => `Tournée express n° ${n + 1}`, pay: n => 400 + n * 150, brief: 'Baptiste livre partout en ville, à condition de ne jamais traîner.' },
  fuite: { place: 'fuite', title: n => `Diversion n° ${n + 1}`, pay: n => 900 + n * 400, brief: "Sable a besoin que la Garde regarde ailleurs. C'est toi, l'ailleurs." },
};
function finish(ok, why) {
  const c = M.cur; if (!c) return; M.cur = null; M.target = null; M.info = ''; if (c.car && !c.car.gone) c.car.keep = false;
  if (ok) { G.levels[c.kind]++; G.done++; G.money += c.pay; sfx.win(); G.big('Mission réussie', `+ ${c.pay} $`, 'ok'); save(); } else { sfx.fail(); G.big('Mission échouée', why, 'ko'); }
}
export const failMission = w => finish(false, w);
export function startMission(kind) {
  if (M.cur) return; const n = G.levels[kind], g = GIVERS[kind], P = G.player, c = M.cur = { kind, n, pay: g.pay(n), title: g.title(n), step: 0 }; sfx.coin(); G.big(c.title, g.brief, 'go');
  if (kind === 'vol') {
    const far = [...world.lotSlots, ...world.curbSlots].filter(s => { const d = dist(s.x, s.z, P.x, P.z); return d > 170 && d < 420 && (!s.car || s.car.gone); }), s = pick(far), k = n % 5;
    for (const o of cars.filter(o => !o.isPlayer && dist(o.x, o.z, s.x, s.z) < 5)) o.remove(); c.car = new Car(VOL[k], s.x, s.z, s.h, COUL[k]); c.car.keep = true; c.desc = `${TYPES[VOL[k]].name} ${NOMC[k]}`;
  } else if (kind === 'livraison') {
    let p = P; const pool = [...DROPS]; c.drops = []; c.time = 14; for (let i = 0; i < Math.min(3 + n, 7); i++) { const near = pool.filter(d => dist(d.x, d.z, p.x, p.z) > 110), d = pick(near.length ? near : pool); pool.splice(pool.indexOf(d), 1); c.drops.push(d); c.time += route(p.x, p.z, d.x, d.z).len / Math.min(16, 11.5 + n * .5) + 6; p = d; }
    c.time = c.max = Math.round(c.time);
  } else { c.hide = HIDE[n % 3]; setWanted(Math.min(5, 2 + n)); c.stars = G.wanted; }
}
export function updateMission(dt) {
  const c = M.cur, P = G.player; if (!c) return; const at = (p, r = 6) => dist(P.x, P.z, p.x, p.z) < r;
  if (c.kind === 'vol') {
    if (c.car.dead || c.car.gone || c.car.sunk > 3) return finish(false, 'Le véhicule est détruit.');
    if (c.step === 0) { M.target = c.car; M.info = `Vole la ${c.desc}`; if (P.car === c.car) { c.step = 1; crime(c.n ? 3.2 : 1.1); G.msg("L'alarme hurle. Ramène-la chez Ines !"); } }
    else { const g = world.places.vol; if (P.car !== c.car) { M.target = c.car; M.info = `Remonte dans la ${c.desc}`; } else if (G.wanted) { M.target = null; M.info = 'Sème la Garde avant de livrer'; } else { M.target = g; M.info = `Ramène la ${c.desc} chez Ines (état ${Math.ceil(c.car.hp)} %)`; if (at(g, 7.5) && P.car.speed < 5) { c.pay = Math.round(c.pay * (.6 + .4 * c.car.hp / 100)); G.leaveCar?.(); const v = c.car; finish(true); v.remove(); } } }
  } else if (c.kind === 'livraison') {
    c.time -= dt; if (c.time <= 0) return finish(false, 'Trop tard, les clients sont partis.'); M.target = c.drops[c.step]; M.info = `Livraison ${c.step + 1} / ${c.drops.length}`; M.time = c.time;
    if (at(M.target)) { c.step++; sfx.coin(); if (c.step >= c.drops.length) { c.pay += Math.round(c.time) * 6; finish(true); } else G.msg('Colis remis. Au suivant !'); }
  } else {
    if (c.step === 0) { M.target = null; M.info = 'Sème la Garde urbaine'; if (!G.wanted) { c.step = 1; G.msg(`Va te cacher dans ${c.hide.n}.`); } }
    else { if (G.wanted) { c.step = 0; return; } M.target = c.hide; M.info = `Rejoins ${c.hide.n}`; if (at(c.hide)) finish(true); }
  }
}
void visible;
