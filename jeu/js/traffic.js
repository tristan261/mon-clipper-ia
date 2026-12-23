import { clamp, dist, pick, wrap } from './util.js';
import { nodes, edges, lightState, RH, LANE, world, isRoad } from './world.js';
import { Car, cars, driveTo } from './vehicles.js';
import { peds, Ped, LOOKS } from './peds.js';
import { G } from './state.js';

const lane = (a, b, end) => { const l = dist(a.x, a.z, b.x, b.z), dx = (b.x - a.x) / l, dz = (b.z - a.z) / l, u = end ? l - RH - 1.5 : RH + 1.5; return [a.x + dx * u - dz * LANE, a.z + dz * u + dx * LANE]; };
function extend(ai) {
  const a = nodes[ai.a], b = nodes[ai.b], opt = b.adj.filter(n => n !== a.id), c = nodes[pick(opt.length ? opt : b.adj)], p = lane(a, b, true), q = lane(b, c, false);
  const hz = Math.abs(b.z - a.z) < 1, straight = Math.abs((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x)) < 1;
  ai.wp.push({ p, stop: b, axis: hz ? 'x' : 'z', sp: 10.5 });
  if (!straight) { const m = hz ? [q[0], p[1]] : [p[0], q[1]]; for (const t of [.25, .5, .75]) { const u = 1 - t; ai.wp.push({ p: [u * u * p[0] + 2 * u * t * m[0] + t * t * q[0], u * u * p[1] + 2 * u * t * m[1] + t * t * q[1]], sp: 5.5 }); } }
  ai.wp.push({ p: q, sp: straight ? 10.5 : 5.5 }); ai.a = b.id; ai.b = c.id;
}
export function makeTraffic(car, a, b) { car.driver = 'npc'; car.asleep = false; car.ai = { kind: 'traffic', a, b, wp: [], prev: [car.x, car.z], wait: 0 }; extend(car.ai); }
function obstacle(c) { // distance libre devant la voiture
  const s = Math.sin(c.h), k = Math.cos(c.h), half = c.T.L / 2; let best = 99;
  const test = (x, z, r, l) => { const dx = x - c.x, dz = z - c.z, f = dx * s + dz * k, d = Math.abs(-dx * k + dz * s); if (f > 0 && f < 30 && d < r) best = Math.min(best, f - half - l); };
  for (const o of cars) if (o !== c && Math.abs(o.x - c.x) < 30 && Math.abs(o.z - c.z) < 30) { const al = Math.abs(Math.cos(o.h - c.h)); test(o.x, o.z, 1.15 + (al * o.T.W + (1 - al) * o.T.L) / 2, (al * o.T.L + (1 - al) * o.T.W) / 2); }
  for (const p of peds) if (!p.dead) test(p.x, p.z, 1.5, .5); const P = G.player; if (!P.car) test(P.x, P.z, 1.5, .5); return best;
}
export function trafficAI(c, dt) {
  const ai = c.ai; if (ai.wp.length < 3) extend(ai); let w = ai.wp[0]; const l = dist(...ai.prev, ...w.p) || 1, dx = (w.p[0] - ai.prev[0]) / l, dz = (w.p[1] - ai.prev[1]) / l, u = (c.x - ai.prev[0]) * dx + (c.z - ai.prev[1]) * dz, left = l - u;
  if (left < (w.stop ? 1.5 : 1)) { ai.prev = w.p; ai.wp.shift(); return; }
  let look = u + 5.5 + c.speed * .35, tx, tz; if (look <= l) { tx = ai.prev[0] + dx * look; tz = ai.prev[1] + dz * look; } else { const n = ai.wp[1].p, k = clamp((look - l) / (dist(...w.p, ...n) || 1), 0, 1); tx = w.p[0] + (n[0] - w.p[0]) * k; tz = w.p[1] + (n[1] - w.p[1]) * k; }
  let sp = ai.flee > 0 ? 19 : w.stop ? 10.5 : w.sp; if (ai.flee > 0) ai.flee -= dt; const nx = ai.wp[1]; if (nx.sp < 8 && left < 16) sp = Math.min(sp, 5.5 + left * .4);
  let halt = false; if (w.stop && !(ai.flee > 0) && lightState(w.stop, w.axis, G.t) < 2 && left > 2.5) { const d = left - 4.2; if (d < 26) { sp = Math.min(sp, d < .4 ? 0 : Math.sqrt(9 * d)); halt = d < 3; } }
  const o = obstacle(c); if (ai.ignore > 0) ai.ignore -= dt; else if (o < 14) { const d = o - 2.2; sp = Math.min(sp, d < .3 ? 0 : Math.sqrt(8 * d)); }
  if (c.speed < .5 && !halt) { ai.wait += dt; if (ai.wait > 9) { ai.ignore = 2.5; ai.wait = 0; } } else ai.wait = 0;
  if (c.crash > 6) { ai.flee = 6; } c.crash = 0; driveTo(c, tx, tz, sp, dt);
  if (dist(c.x, c.z, tx, tz) > 40) { c.lost = true; }
}
export function manageTraffic(nT, nP, unseen) {
  const P = G.player; let t = 0, k = 0;
  for (const c of [...cars]) { if (c.isPlayer || c.keep) continue; const d = dist(c.x, c.z, P.x, P.z); if (c.ai?.kind === 'traffic') { if (d > 230 || (c.lost || c.dead) && d > 90) c.remove(); else t++; } else if (!c.ai) { if (d > 175 || c.dead && d > 100) { if (c.slot) c.slot.car = null; c.remove(); } else k++; } }
  for (let i = 0; i < 3 && t < nT; i++) {
    const e = pick(edges), f = Math.random() < .5, a = nodes[f ? e.a : e.b], b = nodes[f ? e.b : e.a], p = lane(a, b, false), q = lane(a, b, true), u = .1 + Math.random() * .7, x = p[0] + (q[0] - p[0]) * u, z = p[1] + (q[1] - p[1]) * u, d = dist(x, z, P.x, P.z);
    if (d < 55 || d > 205 || d < 130 && !unseen(x, z) || cars.some(c => dist(c.x, c.z, x, z) < 11)) continue; const r = Math.random();
    const c = new Car(r < .3 ? 'brisote' : r < .48 ? 'colibri' : r < .65 ? 'tamarin' : r < .77 ? 'taxi' : r < .9 ? 'fourgon' : 'varga', x, z, Math.atan2(b.x - a.x, b.z - a.z)); makeTraffic(c, a.id, b.id); c.vx = Math.sin(c.h) * 8; c.vz = Math.cos(c.h) * 8; t++;
  }
  world.slots ||= [...world.lotSlots.filter((_, i) => i % 5 !== 2 && i % 7 !== 3), ...world.curbSlots];
  for (const s of world.slots) { if (k >= nP) break; if (s.car && !s.car.gone) continue; const d = dist(s.x, s.z, P.x, P.z); if (d > 135 || d < 30 && !s.first && s.used || cars.some(c => Math.abs(c.x - s.x) + Math.abs(c.z - s.z) < 5)) continue; if (d < 70 && s.used) continue; s.used = true; s.car = new Car(pick(['brisote', 'colibri', 'tamarin', 'varga', 'colibri', 'brisote', 'fourgon']), s.x, s.z, s.h); s.car.slot = s; k++; }
}
export function eject(c, dx = 0) { const s = Math.sin(c.h), k = Math.cos(c.h), p = new Ped(c.x + k * 2, c.z - s * 2, pick(LOOKS)); p.assign(); p.flee = 9; return p; }
export { isRoad, wrap };
