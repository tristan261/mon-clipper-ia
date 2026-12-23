import * as THREE from '../vendor/three.module.min.js';
export { THREE };
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };
export const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export function rng(seed) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];

// Accumule des triangles colorés dans une seule géométrie (un seul appel de rendu par matériau).
export class Batch {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; }
  tri(a, b, c, col, uv, ns) {
    let n;
    if (!ns) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const l = Math.hypot(...n) || 1; n = n.map(v => v / l); ns = [n, n, n];
    }
    this.p.push(...a, ...b, ...c); this.n.push(...ns[0], ...ns[1], ...ns[2]);
    this.uv.push(...(uv || [0, 0, 0, 0, 0, 0])); this.c.push(...col, ...col, ...col);
  }
  // a,b,c,d dans le sens trigonométrique vu de l'extérieur ; uv = [u0,v0,u1,v1]
  quad(a, b, c, d, col = [1, 1, 1], uv = [0, 0, 1, 1]) {
    const [u0, v0, u1, v1] = uv;
    this.tri(a, b, c, col, [u0, v0, u1, v0, u1, v1]); this.tri(a, c, d, col, [u0, v0, u1, v1, u0, v1]);
  }
  sides(x0, y0, z0, x1, y1, z1, col, uvf = (l, h) => [0, 0, l / 4, h / 4]) {
    const X = uvf(x1 - x0, y1 - y0), Z = uvf(z1 - z0, y1 - y0);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, X);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col, X);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col, Z);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col, Z);
  }
  top(x0, z0, x1, z1, y, col = [1, 1, 1], s = 8) {
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col, [x0 / s, -z1 / s, x1 / s, -z0 / s]);
  }
  box(x0, y0, z0, x1, y1, z1, col = [1, 1, 1], uvf) {
    this.sides(x0, y0, z0, x1, y1, z1, col, uvf); this.top(x0, z0, x1, z1, y1, col);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col);
  }
  geo(g, col = [1, 1, 1], m) {
    g = g.index ? g.toNonIndexed() : g.clone(); if (m) g.applyMatrix4(m);
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv?.array;
    for (let i = 0; i < P.length; i++) { this.p.push(P[i]); this.n.push(N[i]); }
    for (let i = 0; i < P.length / 3; i++) { this.c.push(...col); this.uv.push(U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0); }
    return this;
  }
  beam(a, b, w, h, col) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Matrix4().lookAt(B, A, new THREE.Vector3(0, 1, 0));
    m.setPosition(A.clone().add(B).multiplyScalar(.5));
    return this.geo(new THREE.BoxGeometry(w, h, A.distanceTo(B)), col, m);
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3));
    g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('color', f(this.c, 3)); g.computeBoundingSphere(); return g;
  }
}
export const rgb = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
export function tex(c, srgb = true) {
  const t = c.isTexture ? c : new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
