import { THREE, Batch, rgb, clamp, damp, wrap, pick, dist } from './util.js';
import { world, pushOut, groundY, SEA, BX, Z0, Z1 } from './world.js';
import { cars } from './vehicles.js';
import { G, crime } from './state.js';
import { sfx } from './audio.js';
import { human } from './body.js';

let mat, scene, capG;
function casquette() { const H = new Batch(), k = rgb('#123f45'), c = new THREE.CylinderGeometry(.1, .094, .062, 32); c.translate(0, .031, 0); H.geo(c, k); const t = new THREE.CylinderGeometry(.122, .104, .032, 32); t.translate(0, .075, 0); H.geo(t, k); const p = new THREE.CylinderGeometry(.075, .078, .008, 24, 1, false, -1.35, 2.7); p.translate(0, .006, .07); H.geo(p, rgb('#0d1416')); H.box(-.014, .02, .096, .014, .052, .106, rgb('#d9a441')); return H.build(); }
export const LOOKS = Array.from({ length: 10 }, (_, i) => ({ id: 'p' + i })), COP = { id: 'garde', cop: 1 }, HERO = { id: 'solano' };
export class Rig {
  constructor(o) {
    const H = human(o.id), { m, B } = H, g = this.g = new THREE.Group(); this.H = H; g.rotation.order = 'YXZ'; g.add(m); this.B = B; this.torso = B[1]; this.head = B[2]; this.arm = [B[3], B[5]]; this.arm[0].fore = B[4]; this.arm[1].fore = B[6]; this.leg = [B[7], B[9]]; this.leg[0].shin = B[8]; this.leg[1].shin = B[10];
    if (o.cop) { const e = new THREE.Mesh(capG ||= casquette(), mat), [y, z, r, d] = H.hat; e.scale.set((r + .016) / .094, 1.05, (d + .012) / .094); e.position.set(0, y - H.neck[1] - .004, z - H.neck[2]); e.castShadow = true; this.head.add(e); }
    this.ph = Math.random() * 6; this.aim = 0; scene.add(g);
  }
  // Détail selon la distance
  lod(d) { const m = this.H.m, k = d < 9 ? 0 : d < 32 ? 1 : 2; if (this.lk !== k) { this.lk = k; m.geometry = this.H.lods[k]; } m.castShadow = d < 45; }
  // Assis au volant
  sit(steer = 0) { this.B[0].position.y = this.H.hy; this.B[0].rotation.set(-.16, 0, 0); this.torso.rotation.set(-.04, 0, 0); this.head.rotation.set(.16, steer * .25, 0); this.leg.forEach((l, i) => { l.rotation.set(-1.42, 0, (i ? 1 : -1) * .05); l.shin.rotation.x = .75; }); this.arm.forEach((r, i) => { const k = i ? 1 : -1; r.rotation.set(-.82 - k * steer * .18, 0, k * .02); r.fore.rotation.set(-.72, 0, -k * .22); }); }
  gun(kind) {
    if (this.gk === kind) return; this.gk = kind; this.gm && this.arm[0].fore.remove(this.gm); this.gm = null; if (!kind || kind === 'poings') return; const L = { pistolet: .2, rafale: .36, pompe: .72, carabine: .85 }[kind] || .2, b = new Batch(), k = rgb('#20282b');
    b.box(-.022, -L - .3, -.02, .022, -.32, .045, k); b.box(-.018, -.37, -.11, .018, -.315, .02, rgb(L > .5 ? '#7c4a2a' : '#39454a')); if (L > .5) b.box(-.02, -.26, -.03, .02, .1, .03, rgb('#7c4a2a')); this.gm = new THREE.Mesh(b.build(), mat); this.gm.position.y = .34 - this.H.hand; this.arm[0].fore.add(this.gm);
  }
  pose(dt, sp, o = {}) {
    this.ph += dt * (2.6 + sp * 1.55) * (sp > .2 ? 1 : .35); const a = clamp(sp / 5, 0, 1), sw = sp > .2 ? .35 + a * .55 : 0, s = Math.sin(this.ph * 1.5), c = Math.cos(this.ph * 1.5); this.aim = damp(this.aim, o.aim ? 1 : 0, 14, dt);
    this.leg.forEach((l, i) => { const k = i ? 1 : -1; l.rotation.z = 0; l.rotation.x = o.air ? (i ? -.7 : .35) : -s * k * sw; l.shin.rotation.x = o.air ? .9 : Math.max(0, c * k) * (sp > .2 ? .5 + a : 0) + .05; });
    this.arm.forEach((r, i) => { const k = i ? 1 : -1; r.rotation.x = o.hands ? -2.7 : s * k * sw * .9; r.rotation.z = k * (o.hands ? .25 : this.H.h > 1.86 ? .17 : .1); r.fore.rotation.z = 0; r.fore.rotation.x = -.2 - a * 1.15 - (sp < .2 ? Math.sin(this.ph + i) * .02 : 0); });
    if (this.aim > .01) { const r = this.arm[0], q = this.aim, p = o.pitch || 0; r.rotation.x += (-1.52 - p - r.rotation.x) * q; r.rotation.z *= 1 - q; r.fore.rotation.x *= 1 - q; if (this.gk && this.gk !== 'pistolet') { const l = this.arm[1]; l.rotation.x += (-1.35 - p - l.rotation.x) * q; l.rotation.z += (-.62 - l.rotation.z) * q; l.fore.rotation.x *= 1 - q * .6; } }
    if (o.punch) { this.arm[0].rotation.x = -1.5; this.arm[0].fore.rotation.x = -.1; }
    this.torso.rotation.x = a * .13 + (sp < .2 ? Math.sin(this.ph) * .008 : 0); this.B[0].position.y = this.H.hy + (sp > .2 ? Math.abs(c) * .03 * (1 + a) - .012 : Math.sin(this.ph) * .003); this.B[0].rotation.x = 0; this.torso.rotation.y = -s * sw * .16; this.B[0].rotation.y = s * sw * .1; this.head.rotation.set(-a * .1 - this.aim * (o.pitch || 0) * .5, s * sw * .1 + (sp < .2 ? Math.sin(this.ph * .4) * .16 * (1 - this.aim) : 0), 0);
  }
  remove() { scene.remove(this.g); }
}
export function initPeds(s) { scene = s; mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, side: THREE.DoubleSide }); mat.shadowSide = THREE.FrontSide; }
export const peds = [];
export class Ped {
  constructor(x, z, look, o = {}) { Object.assign(this, { x, z, h: Math.random() * 6.28, hp: 30, y: groundY(x, z), sp: 0, flee: 0, rig: new Rig(look), walk: 1.2 + Math.random() * .5 }, o); peds.push(this); this.place(); }
  place() { const g = this.rig.g; g.position.set(this.x, this.y, this.z); g.rotation.y = this.h; }
  hurt(d, dx = 0, dz = 0, byPlayer) {
    if (this.dead) return; this.hp -= d; this.flee = 10; if (this.hp <= 0) { this.dead = 14; this.kx = dx; this.kz = dz; this.h = Math.atan2(-dx, -dz); if (byPlayer) { crime(this.cop ? 2.2 : 1.1); if (!this.cop) { const m = 5 + Math.floor(Math.random() * 30); G.money += m; } } }
    else if (byPlayer) crime(this.cop ? 1 : .5);
  }
  move(a, sp, dt) { this.h += wrap(a - this.h) * Math.min(1, dt * 9); this.sp = damp(this.sp, sp, 8, dt); this.x += Math.sin(this.h) * this.sp * dt; this.z += Math.cos(this.h) * this.sp * dt; }
  update(dt) {
    if (this.dead) { this.dead -= dt; this.fall = Math.min(1, (this.fall || 0) + dt * 3.2); const k = Math.exp(-3 * dt); this.kx *= k; this.kz *= k; this.x += this.kx * dt; this.z += this.kz * dt; pushOut(this, .3); this.y = groundY(this.x, this.z) + .16 * this.fall; this.place(); this.rig.g.rotation.x = -1.5 * this.fall; this.rig.pose(dt * .1, 0); if (this.dead <= 0) this.remove(); return; }
    const P = G.player; let hands = false;
    if (!this.cop) {
      if (G.panicAt && dist(this.x, this.z, G.panicAt.x, G.panicAt.z) < G.panicAt.r) { this.flee = 7 + Math.random() * 4; this.fx = G.panicAt.x; this.fz = G.panicAt.z; }
      if (this.flee > 0) { this.flee -= dt; this.move(Math.atan2(this.x - (this.fx ?? P.x), this.z - (this.fz ?? P.z)) + Math.sin(G.t + this.walk * 9) * .5, 5.2, dt); hands = this.walk > 1.45; this.lost = true; }
      else { if (this.lost) { this.lost = false; this.assign(); } const [tx, tz] = this.path[this.pi]; if (dist(this.x, this.z, tx, tz) < 1.4) this.pi = (this.pi + this.dir + this.path.length) % this.path.length; this.move(Math.atan2(tx - this.x, tz - this.z), this.walk, dt); }
    } else this.ai?.(this, dt);
    pushOut(this, .3);
    for (const c of cars) { if (Math.abs(c.x - this.x) > 5 || Math.abs(c.z - this.z) > 5 || c === this.ownCar && c.speed < 2) continue; for (const [cx, cz] of c.circles()) { const dx = this.x - cx, dz = this.z - cz, d = Math.hypot(dx, dz), o = c.r + .28 - d; if (o > 0 && d > .001) { this.x += dx / d * o; this.z += dz / d * o; if (c.speed > 4.5) { sfx.hit(); this.hurt(c.speed * 4, c.vx * .8, c.vz * .8, c.isPlayer); c.vx *= .96; c.vz *= .96; break; } } } }
    this.y = damp(this.y, Math.max(groundY(this.x, this.z), SEA - 1), 12, dt); this.place(); this.rig.g.rotation.x = 0; this.rig.pose(dt, this.sp, { hands, aim: this.aiming });
  }
  assign() {
    if (this.x > BX - 14) { this.path = [[BX - 5, Z0 + 20], [BX - 5, Z1 - 20], [BX + 24 + this.walk * 12, Z1 - 30], [BX + 24 + this.walk * 12, Z0 + 30]]; }
    else { let b = null, bd = 1e9; for (const k of world.blocks) { const d = Math.max(k.x0 - this.x, this.x - k.x1, k.z0 - this.z, this.z - k.z1); if (d < bd) { bd = d; b = k; } } const o = 2.7 + this.walk * .8 - .9; this.path = [[b.x0 + o, b.z0 + o], [b.x1 - o, b.z0 + o], [b.x1 - o, b.z1 - o], [b.x0 + o, b.z1 - o]]; }
    let bi = 0, bd = 1e9; this.path.forEach((p, i) => { const q = this.path[(i + 1) % 4], hz = Math.abs(p[1] - q[1]) < 1, d = hz ? Math.abs(this.z - p[1]) : Math.abs(this.x - p[0]); if (d < bd) { bd = d; bi = i; } }); this.dir = Math.random() < .5 ? 1 : -1; this.pi = this.dir > 0 ? (bi + 1) % 4 : bi;
  }
  remove() { this.rig.remove(); const i = peds.indexOf(this); if (i >= 0) peds.splice(i, 1); this.gone = true; }
}
export function spawnPeds(n, cam) {
  const P = G.player; let c = 0; for (const p of [...peds]) { if (p.cop) continue; const d = dist(p.x, p.z, P.x, P.z); if (d > 135) p.remove(); else { c++; p.rig.g.visible = d < 125; } }
  for (let k = 0; k < 3 && c < n; k++) {
    const a = Math.random() * 6.28, r = 40 + Math.random() * 75, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r; if (r < 75 && cam(x, z)) continue; let px, pz;
    if (x > BX - 12) { if (x > BX + 45 || z < Z0 + 20 || z > Z1 - 20) continue; px = Math.random() < .5 ? BX - 5 : clamp(x, BX + 5, BX + 42); pz = z; }
    else { const b = world.blocks.find(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1); if (!b) continue; const o = 3, d = [x - b.x0, b.x1 - x, z - b.z0, b.z1 - z], m = d.indexOf(Math.min(...d)); px = m === 0 ? b.x0 + o : m === 1 ? b.x1 - o : x; pz = m === 2 ? b.z0 + o : m === 3 ? b.z1 - o : z; }
    const p = new Ped(px, pz, pick(LOOKS)); p.assign(); c++;
  }
}
