import { THREE, Batch, rgb, clamp, damp, wrap, pick, dist } from './util.js';
import { world, pushOut, groundY, SEA, BX, Z0, Z1 } from './world.js';
import { cars } from './vehicles.js';
import { G, crime } from './state.js';
import { sfx } from './audio.js';
import { human, humanGeometry } from './body.js';

const skins = ['#f0c7a2', '#d9a27a', '#a8714b', '#6f4630', '#e6b48c'], tops = ['#d8d4ca', '#9c4433', '#2d6664', '#b98a3c', '#31536f', '#b98a80', '#2b3437', '#66794e'], legs = ['#33464b', '#c9b48c', '#46647c', '#efe6d2', '#5b4a3c'], hairs = ['#231a16', '#5a3a22', '#c79a55', '#8d8780', '#3a2430'];
let mat, scene; const cache = new Map(), extra = new Map();
const geoOf = o => { if (!cache.has(o)) cache.set(o, humanGeometry(o)); return cache.get(o); };
// Accessoires rigides : casquette, gilet, sac, lunettes
function gear(o) {
  if (extra.has(o)) return extra.get(o); const H = new Batch(), T = new Batch();
  if (o.cop) { const c = new THREE.CylinderGeometry(.1, .092, .062, 28); c.translate(0, 1.79, -.012); H.geo(c, rgb('#123f45')); const t = new THREE.CylinderGeometry(.118, .104, .03, 28); t.translate(0, 1.832, -.012); H.geo(t, rgb('#123f45')); const p = new THREE.CylinderGeometry(.075, .078, .008, 24, 1, false, -1.35, 2.7); p.translate(0, 1.768, .056); H.geo(p, rgb('#0d1416')); H.box(-.014, 1.782, .086, .014, 1.812, .094, rgb('#d9a441')); T.box(-.135, .94, -.112, .135, .985, .112, rgb('#0d1416')); T.box(-.185, .85, -.04, -.14, .98, .04, rgb('#0d1416')); T.box(.05, 1.3, .112, .095, 1.35, .13, rgb('#d9a441')); }
  if (o.glass) { for (const s of [-1, 1]) { const g = new THREE.SphereGeometry(.021, 16, 10); g.scale(1, .78, .3); g.translate(s * .031, 1.692, .098); H.geo(g, rgb('#0b0f12')); H.box(s * .06 - .012, 1.696, .02, s * .06 + .014, 1.7, .09, rgb('#0b0f12')); } H.box(-.012, 1.695, .1, .012, 1.699, .104, rgb('#0b0f12')); }
  if (o.bag) { const g = new THREE.CapsuleGeometry(.085, .16, 6, 18); g.scale(1.35, 1, .62); g.translate(0, 1.24, -.175); T.geo(g, rgb('#a5432e')); T.box(-.075, 1.14, -.245, .075, 1.25, -.2, rgb('#8c3524')); T.box(-.07, 1.246, -.25, .07, 1.254, -.2, rgb('#d8c9a6')); for (const s of [-1, 1]) { const q = [[.085, 1.42, -.13], [.09, 1.5, -.05], [.093, 1.5, .02], [.095, 1.43, .088], [.1, 1.32, .142], [.118, 1.2, .125], [.155, 1.13, .04], [.13, 1.14, -.1]].map(([a, b, c]) => [s * a, b, c]); for (let i = 1; i < q.length; i++) T.beam(q[i - 1], q[i], .034, .02, rgb('#7c2f20')); } }
  const r = [H.p.length ? H.build().translate(0, -1.54, 0) : null, T.p.length ? T.build().translate(0, -.95, 0) : null]; extra.set(o, r); return r;
}
export const LOOKS = Array.from({ length: 12 }, (_, i) => ({ fem: i % 2, skin: skins[i % 5], top: tops[(i * 3 + 1) % 8], leg: legs[(i * 2) % 5], hair: hairs[(i * 4 + 1) % 5], long: i % 2, short: i % 4 < 2, glass: i % 4 === 1, sleeve: i % 4 > 1 }));
export const COP = { skin: skins[1], top: '#1d5a60', leg: '#122c31', hair: hairs[0], cop: 1, sleeve: 1, shoe: '#10181b' };
export const HERO = { hero: 1, fem: 1, jacket: 1, sleeve: 1, long: 1, bag: 1, skin: '#c4906e', top: '#b57a26', trim: '#5c3420', leg: '#27323a', hair: '#3a2015', iris: '#4c6b4a', shoe: '#d0c8b8' };
export class Rig {
  constructor(o) {
    const { m, B } = human(geoOf(o), mat), g = this.g = new THREE.Group(); g.rotation.order = 'YXZ'; g.add(m); this.B = B; this.torso = B[1]; this.head = B[2]; this.arm = [B[3], B[5]]; this.arm[0].fore = B[4]; this.arm[1].fore = B[6]; this.leg = [B[7], B[9]]; this.leg[0].shin = B[8]; this.leg[1].shin = B[10];
    gear(o).forEach((q, i) => { if (q) { const e = new THREE.Mesh(q, mat); e.castShadow = true; (i ? this.torso : this.head).add(e); } }); this.ph = Math.random() * 6; this.aim = 0; scene.add(g);
  }
  gun(kind) {
    if (this.gk === kind) return; this.gk = kind; this.gm && this.arm[0].fore.remove(this.gm); this.gm = null; if (!kind || kind === 'poings') return; const L = { pistolet: .2, rafale: .36, pompe: .72, carabine: .85 }[kind] || .2, b = new Batch(), k = rgb('#20282b');
    b.box(-.022, -L - .3, -.02, .022, -.32, .045, k); b.box(-.018, -.37, -.11, .018, -.315, .02, rgb(L > .5 ? '#7c4a2a' : '#39454a')); if (L > .5) b.box(-.02, -.26, -.03, .02, .1, .03, rgb('#7c4a2a')); this.gm = new THREE.Mesh(b.build(), mat); this.arm[0].fore.add(this.gm);
  }
  pose(dt, sp, o = {}) {
    this.ph += dt * (2.6 + sp * 1.55) * (sp > .2 ? 1 : .35); const a = clamp(sp / 5, 0, 1), sw = sp > .2 ? .35 + a * .55 : 0, s = Math.sin(this.ph * 1.5), c = Math.cos(this.ph * 1.5); this.aim = damp(this.aim, o.aim ? 1 : 0, 14, dt);
    this.leg.forEach((l, i) => { const k = i ? 1 : -1; l.rotation.x = o.air ? (i ? -.7 : .35) : -s * k * sw; l.shin.rotation.x = o.air ? .9 : Math.max(0, c * k) * (sp > .2 ? .5 + a : 0) + .05; });
    this.arm.forEach((r, i) => { const k = i ? 1 : -1; r.rotation.x = o.hands ? -2.7 : s * k * sw * .9; r.rotation.z = k * (o.hands ? .25 : .13); r.fore.rotation.x = -.2 - a * 1.15 - (sp < .2 ? Math.sin(this.ph + i) * .02 : 0); });
    if (this.aim > .01) { const r = this.arm[0], q = this.aim, p = o.pitch || 0; r.rotation.x += (-1.52 - p - r.rotation.x) * q; r.rotation.z *= 1 - q; r.fore.rotation.x *= 1 - q; if (this.gk && this.gk !== 'pistolet') { const l = this.arm[1]; l.rotation.x += (-1.35 - p - l.rotation.x) * q; l.rotation.z += (-.62 - l.rotation.z) * q; l.fore.rotation.x *= 1 - q * .6; } }
    if (o.punch) { this.arm[0].rotation.x = -1.5; this.arm[0].fore.rotation.x = -.1; }
    this.torso.rotation.x = a * .13; this.B[0].position.y = .95 + (sp > .2 ? Math.abs(c) * .03 * (1 + a) - .012 : Math.sin(this.ph) * .003); this.torso.rotation.y = -s * sw * .16; this.B[0].rotation.y = s * sw * .1; this.head.rotation.set(-a * .1 - this.aim * (o.pitch || 0) * .5, s * sw * .1 + (sp < .2 ? Math.sin(this.ph * .4) * .16 * (1 - this.aim) : 0), 0);
  }
  remove() { scene.remove(this.g); }
}
export function initPeds(s) { scene = s; mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, side: THREE.DoubleSide }); mat.shadowSide = THREE.FrontSide; for (const o of [HERO, COP, ...LOOKS]) geoOf(o); }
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
