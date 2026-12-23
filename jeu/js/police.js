import { THREE, Batch, rgb, clamp, dist, pick, wrap } from './util.js';
import { nodes, edges, route, visible, addBox, removeBox, raycast, RH } from './world.js';
import { Car, cars, driveTo } from './vehicles.js';
import { Ped, peds, COP } from './peds.js';
import { G, setWanted } from './state.js';
import { tracer } from './fx.js';
import { sfx } from './audio.js';

export const units = []; let blocks = [], spawnT = 0, blockT = 6, scene, barGeo, barMat; export const police = { hurtPlayer() {}, bust() {}, bustT: 0, blocks: () => blocks };
export function initPolice(s) { scene = s; const b = new Batch(); for (let k = 0; k < 6; k++) b.box(-1.2 + k * .4, .62, -.04, -.8 + k * .4, .95, .04, rgb(k % 2 ? '#e4644b' : '#fff3dc')); for (const x of [-1, 1]) b.box(x - .05, 0, -.3, x + .05, .62, .3, rgb('#f0b13f')); barGeo = b.build(); barMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 }); }
function officer(x, z, u) {
  const p = new Ped(x, z, COP, { cop: true, hp: 55, ownCar: u.car, unit: u, cool: .6 + Math.random() }); p.rig.gun('pistolet'); p.ai = officerAI; u.crew.push(p); return p;
}
function officerAI(p, dt) {
  const P = G.player, d = dist(p.x, p.z, P.x, P.z), u = p.unit; p.aiming = false;
  if (!G.wanted || u.recall) { const c = u.car, dc = dist(p.x, p.z, c.x, c.z); p.move(Math.atan2(c.x - p.x, c.z - p.z), dc > 2.4 ? 5 : 0, dt); return; }
  const see = d < 60 && visible(p.x, p.z, P.x, P.z), a = Math.atan2(P.x - p.x, P.z - p.z), shoot = G.wanted >= 2 && see && d < 38 && !P.down; const want = G.wanted === 1 || P.car && P.car.speed < 2 ? 1.5 : u.block ? 60 : 9;
  p.move(a, d > want ? (u.block ? 0 : 5.4) : 0, dt); if (shoot) { p.aiming = true; p.h += wrap(a - p.h) * Math.min(1, dt * 12); p.cool -= dt; if (p.cool <= 0) { p.cool = 1.5 - G.wanted * .15 + Math.random() * .5; fire(p.x, p.y + 1.4, p.z, d); } }
}
function fire(x, y, z, d) {
  const P = G.player, sp = P.car ? P.car.speed : P.sp, hit = Math.random() < clamp(.62 - d / 75 - sp / 45, .06, .6), s = hit ? .1 : 1.6; const to = { x: P.x + (Math.random() - .5) * s, y: P.y + 1.1 + (Math.random() - .5) * s, z: P.z + (Math.random() - .5) * s };
  tracer({ x, y, z }, to); sfx.shot(1, clamp(1 - d / 70, .1, .6)); if (!hit) return; if (P.car) { P.car.damage(2.2, 'police'); police.hurtPlayer(2.5); } else police.hurtPlayer(6);
}
function spawnUnit(unseen) {
  const P = G.player; for (let k = 0; k < 14; k++) { const e = pick(edges), a = nodes[e.a], b = nodes[e.b], t = .2 + Math.random() * .6, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, d = dist(x, z, P.x, P.z); if (d < 85 || d > 190 || d < 130 && !unseen(x, z) || cars.some(c => dist(c.x, c.z, x, z) < 9)) continue;
    const hz = a.z === b.z, to = hz ? Math.sign(P.x - x) || 1 : Math.sign(P.z - z) || 1, h = hz ? to * Math.PI / 2 : to > 0 ? 0 : Math.PI, c = new Car('garde', x, z, h); const u = { car: c, crew: [], out: false, t: Math.random() * .5, path: [] }; c.driver = 'garde'; c.ai = { kind: 'garde', u }; c.siren = true; c.asleep = false; c.vx = Math.sin(h) * 14; c.vz = Math.cos(h) * 14; units.push(u); return u; }
}
function dropUnit(u, all) { const i = units.indexOf(u); if (i >= 0) units.splice(i, 1); u.car.ai = null; u.car.driver = u.car.isPlayer ? u.car.driver : null; u.car.siren = false; for (const p of u.crew) if (!p.dead && all) p.remove(); }
function unitAI(u, dt) {
  const c = u.car, P = G.player, d = dist(c.x, c.z, P.x, P.z), pv = P.car ? P.car.speed : 0; u.crew = u.crew.filter(p => !p.gone && !p.dead);
  if (u.out) {
    c.throttle = 0; c.hand = true; if (!u.crew.length) { dropUnit(u); return; }
    u.recall = !G.wanted || d > 42 || P.car && pv > 7 && d > 9; if (u.recall) { u.rt = (u.rt || 0) + dt; if (u.crew.every(p => dist(p.x, p.z, c.x, c.z) < 3.4) || u.rt > 6) { u.crew.forEach(p => p.remove()); u.crew = []; u.out = u.recall = false; u.rt = 0; c.hand = false; } } else u.rt = 0; return;
  }
  c.hand = false; if (!G.wanted) { u.leave = true; }
  const see = d < 70 && visible(c.x, c.z, P.x, P.z), goal = see || d < 15 ? P : G.lkp; let tx, tz, sp;
  if (see && !u.leave && d < 13 && (P.car ? pv < 3 : true) && c.speed < 9) { driveTo(c, P.x, P.z, 0, dt); if (c.speed < 2.5) { u.out = true; const s = Math.sin(c.h), k = Math.cos(c.h); officer(c.x + k * 1.9, c.z - s * 1.9, u); officer(c.x - k * 1.9, c.z + s * 1.9, u); } return; }
  if (u.leave) { if (d > 120) { u.car.remove(); dropUnit(u, true); return; } if (!u.far || u.t > 9) { u.far = nodes.reduce((b, n) => dist(n.x, n.z, P.x, P.z) > dist(b.x, b.z, P.x, P.z) ? n : b); c.siren = false; } }
  const gx = u.leave ? u.far.x : goal.x, gz = u.leave ? u.far.z : goal.z; u.t -= dt; if (u.t <= 0) { u.t = .6; u.path = route(c.x, c.z, gx, gz).pts.slice(1); }
  if (see && d < 38 && !u.leave) { const lead = P.car ? clamp(d / 30, 0, .8) : 0; tx = P.x + (P.car?.vx || 0) * lead; tz = P.z + (P.car?.vz || 0) * lead; sp = P.car ? clamp(pv + 4 + d * .35, 8, 40) : clamp(d * .75 - 5, 3, 24); }
  else { while (u.path.length > 1 && dist(c.x, c.z, ...u.path[0]) < 9 + c.speed * .3) u.path.shift(); const p = u.path[0] || [gx, gz]; tx = p[0]; tz = p[1]; const dn = dist(c.x, c.z, tx, tz); sp = u.leave ? 13 : 32; const n = u.path[1]; if (n) { const turn = Math.abs(wrap(Math.atan2(n[0] - tx, n[1] - tz) - Math.atan2(tx - c.x, tz - c.z))); if (turn > .5) sp = Math.min(sp, 10 + dn * .4); } if (dn < 7 && u.path.length <= 1) sp = 5; }
  if (Math.abs(wrap(Math.atan2(tx - c.x, tz - c.z) - c.h)) > .8) sp = Math.min(sp, 8); driveTo(c, tx, tz, sp, dt);
  if (G.wanted >= 4 && see && d < 32) { u.cool = (u.cool ?? 1) - dt; if (u.cool <= 0) { u.cool = 1.3 + Math.random(); fire(c.x, 1.3, c.z, d); } }
}
export function roadblock(force) {
  const P = G.player, sp = P.car?.speed || 0; if (!force && (sp < 8 || blocks.length > 1)) return; const hx = sp > 2 ? P.car.vx / sp : Math.sin(P.h), hz = sp > 2 ? P.car.vz / sp : Math.cos(P.h); let best, bs = 1e9;
  for (const e of edges) { const a = nodes[e.a], b = nodes[e.b], x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz), al = (dx * hx + dz * hz) / d; if (d < 85 || d > 190 || al < .8 || blocks.some(q => dist(q.x, q.z, x, z) < 60)) continue; const s = d + (1 - al) * 400; if (s < bs) { bs = s; best = { e, x, z, hz: a.z === b.z }; } }
  if (!best) return; const B = { ...best, cars: [], bars: [], units: [] };
  for (const s of [-1, 1]) {
    const x = B.x + (B.hz ? s * .8 : s * 2.55), z = B.z + (B.hz ? s * 2.55 : s * .8); for (const c of cars.filter(c => !c.isPlayer && dist(c.x, c.z, x, z) < 9)) c.remove();
    const c = new Car('garde', x, z, (B.hz ? 0 : Math.PI / 2) + s * .12); c.siren = true; c.ai = { kind: 'block' }; const u = { car: c, crew: [], out: true, block: true }; B.cars.push(c); B.units.push(u); officer(B.x + (B.hz ? Math.sign(hx) * 4 : s * 4), B.z + (B.hz ? s * 4 : Math.sign(hz) * 4), u);
    const bx = B.x + (B.hz ? 0 : s * 6.7), bz = B.z + (B.hz ? s * 6.7 : 0), m = new THREE.Mesh(barGeo, barMat); m.castShadow = true; m.position.set(bx, 0, bz); m.rotation.y = B.hz ? Math.PI / 2 : 0; scene.add(m); const box = B.hz ? addBox(bx - .2, bx + .2, bz - 1.2, bz + 1.2, 1) : addBox(bx - 1.2, bx + 1.2, bz - .2, bz + .2, 1); box.gate = { pivot: m, x: bx, z: bz }; B.bars.push([m, box]);
  }
  blocks.push(B); G.msg('Barrage de la Garde droit devant !'); return B;
}
function dropBlock(B) { for (const c of B.cars) if (!c.isPlayer && !c.gone) c.remove(); for (const u of B.units) for (const p of u.crew) if (!p.dead && !p.gone) p.remove(); for (const [m, b] of B.bars) { scene.remove(m); removeBox(b); } blocks = blocks.filter(x => x !== B); }
export function resetPolice() { for (const u of [...units]) { if (!u.car.isPlayer) u.car.remove(); dropUnit(u, true); } for (const b of [...blocks]) dropBlock(b); setWanted(0); G.heat = 0; police.bustT = 0; }
export function updatePolice(dt, unseen) {
  const P = G.player, W = G.wanted; for (const u of [...units]) { if (u.car.gone || u.car.dead || u.car.isPlayer || u.car.sunk > 2) { dropUnit(u); continue; } if (dist(u.car.x, u.car.z, P.x, P.z) > 260) { u.car.remove(); dropUnit(u, true); continue; } unitAI(u, dt); }
  for (const B of [...blocks]) if (dist(B.x, B.z, P.x, P.z) > 230 || !W && dist(B.x, B.z, P.x, P.z) > 90) dropBlock(B); else for (const u of B.units) u.recall = !W;
  if (!W) { police.bustT = 0; return; }
  spawnT -= dt; if (spawnT <= 0 && units.length < [0, 1, 2, 4, 5, 7][W]) { spawnT = spawnUnit(unseen) ? 2.6 - W * .3 : .4; }
  if (W >= 3) { blockT -= dt; if (blockT <= 0) { blockT = roadblock() ? 17 - W * 2 : 1; } }
  let seen = false, bust = false; const chk = (x, z, r) => { const d = dist(x, z, P.x, P.z); if (d < 12 || d < r && visible(x, z, P.x, P.z)) seen = true; return d; };
  for (const u of units) chk(u.car.x, u.car.z, 75); for (const p of peds) if (p.cop && !p.dead) { const d = chk(p.x, p.z, 60); if (!P.down && !p.unit.block && d < (P.car ? 3.4 : 2.1) && (P.car ? P.car.speed < 1.5 : P.sp < 2.5 && !P.air)) bust = true; }
  G.seen = seen; if (seen) { G.hide = 0; G.lkp.x = P.x; G.lkp.z = P.z; } else G.hide += dt; police.need = 7 + W * 4; if (G.hide > police.need) { setWanted(0); G.stats.fuites++; G.msg('Poursuite semée. La Garde abandonne.'); sfx.win(); }
  police.bustT = bust ? police.bustT + dt : Math.max(0, police.bustT - dt * 2); if (police.bustT > (P.car ? 2.6 : 1.6)) { police.bustT = 0; police.bust(); }
}
