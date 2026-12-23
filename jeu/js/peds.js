import { THREE, Batch, rgb, clamp, damp, wrap, pick, dist } from './util.js';
import { world, pushOut, groundY, SEA, BX, Z0, Z1 } from './world.js';
import { cars } from './vehicles.js';
import { G, crime } from './state.js';
import { sfx } from './audio.js';

const skins = ['#f0c7a2', '#d9a27a', '#a8714b', '#6f4630', '#e6b48c'], tops = ['#d8d4ca', '#9c4433', '#2d6664', '#b98a3c', '#31536f', '#b98a80', '#2b3437', '#66794e'], legs = ['#33464b', '#c9b48c', '#46647c', '#efe6d2', '#5b4a3c'], hairs = ['#231a16', '#5a3a22', '#c79a55', '#8d8780', '#3a2430'];
let mat, scene; const cache = new Map();
const caps = (b, r, l, x, y, z, c, sx = 1, sz = 1, tp = 1) => { const g = new THREE.CapsuleGeometry(r, l, 6, 16); if (tp !== 1) { const p = g.attributes.position, H = l / 2 + r; for (let i = 0; i < p.count; i++) { const k = 1 + (tp - 1) * (.5 - p.getY(i) / H / 2); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); } g.scale(sx, 1, sz); g.translate(x, y, z); b.geo(g, rgb(c)); };
function geos(o) {
  const k = JSON.stringify(o); if (cache.has(k)) return cache.get(k);
  const B = new Batch(), U = new Batch(), F = new Batch(), T = new Batch(), S = new Batch();
  caps(B, .165, .3, 0, 1.22, 0, o.top, 1.3, .82, .74); caps(B, .15, .06, 0, .97, 0, o.leg, 1.15, .85); caps(B, .06, .08, 0, 1.52, 0, o.skin); const h = new THREE.SphereGeometry(.125, 16, 12); h.scale(.88, 1.12, 1); h.translate(0, 1.68, .01); B.geo(h, rgb(o.skin));
  const hr = new THREE.SphereGeometry(.138, 16, 10, 0, 6.29, 0, 1.75); hr.scale(.92, 1.08, 1.04); hr.rotateX(-.42); hr.translate(0, 1.695, -.012); B.geo(hr, rgb(o.hair)); const no = new THREE.ConeGeometry(.018, .05, 6); no.rotateX(1.3); no.translate(0, 1.67, .135); B.geo(no, rgb(o.skin));
  if (o.long) caps(B, .1, .2, 0, 1.56, -.09, o.hair, 1, .5); if (o.glass) B.box(-.1, 1.69, .1, .1, 1.725, .135, rgb('#10181b'));
  if (o.cop) { const c = new THREE.CylinderGeometry(.155, .13, .08, 16); c.translate(0, 1.8, 0); B.geo(c, rgb('#123f45')); B.box(-.1, 1.76, .08, .1, 1.775, .22, rgb('#10181b')); B.box(-.2, 1.1, -.15, .2, 1.4, .15, rgb('#157a76')); B.box(-.205, 1.2, -.155, .205, 1.24, .155, rgb('#f0b13f')); }
  if (o.bag) { B.box(-.17, 1.1, -.29, .17, 1.45, -.12, rgb('#a5432e')); B.box(-.172, 1.3, -.292, .172, 1.33, -.12, rgb('#fff3dc')); }
  caps(U, .055, .2, 0, -.14, 0, o.top, 1, 1, .8); caps(F, .044, .19, 0, -.13, 0, o.sleeve ? o.top : o.skin, 1, 1, .68); const ha = new THREE.SphereGeometry(.052, 8, 8); ha.translate(0, -.27, 0); F.geo(ha, rgb(o.skin));
  caps(T, .082, .3, 0, -.21, 0, o.leg, 1, 1, .72); caps(S, .058, .32, 0, -.2, 0, o.short ? o.skin : o.leg, 1, 1, .66); S.box(-.055, -.47, -.08, .055, -.385, .17, rgb(o.shoe || '#f3efe6'));
  const r = [B, U, F, T, S].map(b => b.build()); cache.set(k, r); return r;
}
export const LOOKS = Array.from({ length: 14 }, (_, i) => ({ skin: skins[i % 5], top: tops[(i * 3 + 1) % 8], leg: legs[(i * 2) % 5], hair: hairs[(i * 4 + 1) % 5], long: i % 3 === 0, short: i % 2 === 0, glass: i % 4 === 1 }));
export const COP = { skin: skins[1], top: '#1d5a60', leg: '#123a40', hair: hairs[0], cop: 1, sleeve: 1, shoe: '#10181b' };
export const HERO = { skin: skins[1], top: '#c08a34', leg: '#1f2f36', hair: hairs[0], bag: 1, long: 1, shoe: '#c9c3b6' };
export class Rig {
  constructor(o) {
    const [b, u, f, t, s] = geos(o), g = this.g = new THREE.Group(); g.rotation.order = 'YXZ'; const mk = (geo, p, x = 0, y = 0) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.position.set(x, y, 0); p.add(m); return m; };
    this.torso = mk(b, g); this.arm = [-1, 1].map(k => { const a = mk(u, this.torso, k * .25, 1.42); a.fore = mk(f, a, 0, -.28); return a; }); this.leg = [-1, 1].map(k => { const a = mk(t, g, k * .095, .9); a.shin = mk(s, a, 0, -.43); return a; });
    this.ph = Math.random() * 6; this.aim = 0; scene.add(g);
  }
  gun(kind) {
    if (this.gk === kind) return; this.gk = kind; this.gm && this.arm[0].fore.remove(this.gm); this.gm = null; if (!kind || kind === 'poings') return; const L = { pistolet: .2, rafale: .36, pompe: .72, carabine: .85 }[kind] || .2, b = new Batch(), k = rgb('#20282b');
    b.box(-.022, -L - .22, -.02, .022, -.24, .045, k); b.box(-.018, -.33, -.13, .018, -.26, 0, rgb(L > .5 ? '#7c4a2a' : '#39454a')); if (L > .5) b.box(-.02, -.26, -.03, .02, .1, .03, rgb('#7c4a2a')); this.gm = new THREE.Mesh(b.build(), mat); this.arm[0].fore.add(this.gm);
  }
  pose(dt, sp, o = {}) {
    this.ph += dt * (2.6 + sp * 1.55) * (sp > .2 ? 1 : .35); const a = clamp(sp / 5, 0, 1), sw = sp > .2 ? .35 + a * .55 : 0, s = Math.sin(this.ph * 1.5), c = Math.cos(this.ph * 1.5); this.aim = damp(this.aim, o.aim ? 1 : 0, 14, dt);
    this.leg.forEach((l, i) => { const k = i ? 1 : -1; l.rotation.x = o.air ? (i ? -.7 : .35) : -s * k * sw; l.shin.rotation.x = o.air ? .9 : Math.max(0, c * k) * (sp > .2 ? .5 + a : 0) + .05; });
    this.arm.forEach((r, i) => { const k = i ? 1 : -1; r.rotation.x = o.hands ? -2.7 : s * k * sw * .9; r.rotation.z = k * (o.hands ? .25 : .1); r.fore.rotation.x = -.15 - a * 1.1; });
    if (this.aim > .01) { const r = this.arm[0], q = this.aim, p = o.pitch || 0; r.rotation.x += (-1.52 - p - r.rotation.x) * q; r.rotation.z *= 1 - q; r.fore.rotation.x *= 1 - q; if (this.gk && this.gk !== 'pistolet') { const l = this.arm[1]; l.rotation.x += (-1.35 - p - l.rotation.x) * q; l.rotation.z += (-.62 - l.rotation.z) * q; l.fore.rotation.x *= 1 - q * .6; } }
    if (o.punch) { this.arm[0].rotation.x = -1.5; this.arm[0].fore.rotation.x = -.1; }
    this.torso.rotation.x = a * .13; this.torso.position.y = sp > .2 ? Math.abs(c) * .03 * (1 + a) : Math.sin(this.ph) * .004;
  }
  remove() { scene.remove(this.g); }
}
export function initPeds(s) { scene = s; mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }); }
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
