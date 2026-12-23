// Corps humains originaux : volumes fondus (champ de distance), convertis en maillage puis reliés à un squelette.
import { THREE, rgb, rng, clamp } from './util.js';
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const A = .35, SA = Math.sin(A), CA = Math.cos(A), SH = .2, SY = 1.42; // bras écartés au repos
const cap = (r, a, b, ra, rb, o = {}) => ({ r, a, b, ra, rb: rb ?? ra, k: .035, sx: 1, sy: 1, sz: 1, ...o });
const armPt = (s, l) => [s * (SH + SA * l), SY - CA * l, 0];
function bodyPrims(o) {
  const f = o.fem, L = [], hip = f ? .088 : .072, sh = f ? .135 : .16, jk = o.jacket ? .012 : 0;
  L.push(cap('leg', [-hip, .955, -.005], [hip, .955, -.005], f ? .122 : .118, undefined, { sz: .84, k: .05 }), cap('top', [-.035, 1.09, 0], [.035, 1.09, 0], (f ? .1 : .115) + jk, undefined, { sz: .8, k: .08 }), cap('top', [-.075, 1.27, .002], [.075, 1.27, .002], (f ? .112 : .128) + jk, undefined, { sz: .84, k: .07 }), cap('top', [-sh, 1.415, -.008], [sh, 1.415, -.008], .058 + jk, undefined, { k: .06 }), cap('top', [-.05, 1.0, 0], [.05, 1.0, 0], .117 + jk, undefined, { sz: .84, k: .03 }), cap('skin', [0, 1.42, -.012], [0, 1.57, .002], f ? .055 : .064, f ? .045 : .054, { k: .04 }), cap('top', [-.085, 1.435, -.02], [-.03, 1.485, -.02], .04, .034, { k: .05 }), cap('top', [.085, 1.435, -.02], [.03, 1.485, -.02], .04, .034, { k: .05 }));
  if (f) for (const s of [-1, 1]) L.push(cap('top', [s * .062, 1.275, .068], [s * .062, 1.29, .062], .05 + jk, undefined, { k: .05 }));
  if (jk) L.push(cap('trim', [-.045, 1.47, -.01], [.045, 1.47, -.01], .052, undefined, { k: .02 }), cap('trim', [-.07, .955, 0], [.07, .955, 0], .124, undefined, { sz: .84, sy: 1.0, k: .01, y0: .93, y1: .975 }));
  for (const s of [-1, 1]) {
    const w = f ? .88 : 1, sl = o.sleeve ? .5 : .15; L.push(cap('skin', armPt(s, .02), armPt(s, .28), .049 * w, .04 * w, { k: .03 }), cap('skin', armPt(s, .28), armPt(s, .53), .042 * w, .027 * w, { k: .03 }), cap('top', armPt(s, -.01), armPt(s, Math.min(sl, .28)), .062 * w + jk, .052 * w + jk, { k: .035 }));
    if (o.sleeve) L.push(cap('top', armPt(s, .28), armPt(s, .5), .051 * w + jk, .037 * w + jk, { k: .03 }), cap(jk ? 'trim' : 'top', armPt(s, .49), armPt(s, .515), .036 + jk * .5, undefined, { k: .008 }));
    const hx = s * .095; L.push(cap('leg', [hx, .9, 0], [s * .098, .49, .006], f ? .092 : .088, .06, { k: .03 }), cap(o.short ? 'skin' : 'leg', [s * .098, .47, .004], [s * .098, .1, -.012], o.short ? .049 : .058, o.short ? .034 : .05, { k: .025 }), cap(o.short ? 'skin' : 'leg', [s * .1, .38, -.02], [s * .1, .3, -.02], o.short ? .047 : .055, undefined, { k: .05 }));
    if (o.short) L.push(cap('leg', [hx, .85, 0], [s * .098, .54, .004], .096, .078, { k: .02 }));
    L.push(cap('shoe', [s * .1, .055, -.05], [s * .104, .04, .125], .05, .04, { k: .025 }), cap('sole', [s * .1, .012, -.055], [s * .104, .012, .13], .047, .043, { sy: .42, k: .008 }));
  }
  return L;
}
function headPrims(o) {
  const f = o.fem, L = [cap('skin', [0, 1.713, -.012], [0, 1.705, .012], .079, .076, { sx: .93, sy: 1.18, k: .03 }), cap('skin', [0, 1.648, .032], [0, 1.622, .05], f ? .046 : .053, f ? .026 : .036, { k: .045 }), cap('skin', [-.03, 1.627, .012], [.03, 1.627, .012], f ? .026 : .033, undefined, { k: .05 }), cap('skin', [0, 1.5, -.01], [0, 1.62, -.004], f ? .045 : .053, f ? .044 : .051, { k: .03 }), cap('skin', [-.03, 1.712, .066], [.03, 1.712, .066], f ? .01 : .013, undefined, { k: .02 }), cap('skin', [0, 1.7, .082], [0, 1.664, .102], .007, .0115, { k: .016 }), cap('skin', [-.011, 1.66, .089], [.011, 1.66, .089], .0085, undefined, { k: .01 }), cap('lip', [-.018, 1.6365, .0775], [.018, 1.6365, .0775], .0058, undefined, { sy: .8, k: .008 }), cap('lip', [-.012, 1.628, .0795], [.012, 1.628, .0795], .0068, undefined, { sy: .8, k: .008 })];
  for (const s of [-1, 1]) L.push(cap('skin', [s * .043, 1.668, .046], [s * .034, 1.66, .06], .021, undefined, { k: .03 }), cap('skin', [s * .076, 1.698, -.008], [s * .073, 1.668, .002], .013, .009, { sx: .55, k: .008 }), { sub: true, a: [s * .031, 1.691, .099], ra: .0165, k: .014 }, cap('skin', [s * .0185, 1.6965, .0775], [s * .032, 1.7015, .0815], .0052, undefined, { k: .005 }), cap('skin', [s * .032, 1.7015, .0815], [s * .0455, 1.6965, .073], .0052, undefined, { k: .005 }), cap('skin', [s * .0185, 1.688, .077], [s * .032, 1.6815, .0795], .0045, undefined, { k: .006 }), cap('skin', [s * .032, 1.6815, .0795], [s * .0455, 1.688, .072], .0045, undefined, { k: .006 }));
  const H = { k: .02 }; L.push(cap('hair', [0, 1.735, -.026], [0, 1.742, .002], .085, .081, { sx: .97, sy: 1.02, ...H }), cap('hair', [0, 1.69, -.05], [0, 1.66, -.052], .058, .046, H));
  if (o.long) { for (const s of [-1, 1]) L.push(cap('hair', [s * .066, 1.73, -.012], [s * .072, 1.6, -.008], .024, .02, { k: .035 })); L.push(cap('hair', [0, 1.7, -.055], [0, 1.585, -.05], .062, .05, { k: .04 }), cap('hair', [-.03, 1.782, .05], [.045, 1.76, .062], .02, .014, { k: .03 })); } else L.push(cap('hair', [-.03, 1.785, .045], [.035, 1.79, .05], .02, undefined, { k: .03 }));
  if (o.bun) L.push(cap('hair', [0, 1.79, -.09], [0, 1.795, -.09], .036, undefined, { k: .012 })); if (o.beard) L.push(cap('hair', [-.032, 1.62, .034], [.032, 1.62, .034], .035, undefined, { k: .02 })); return L;
}
function handPrims(s, fine) {
  const L = [], u = [s * SA, -CA, 0], at = (l, z, n) => { const p = armPt(s, l); return [p[0] + s * CA * n, p[1] + SA * n, z]; }; void u; L.push(cap('skin', armPt(s, .47), armPt(s, .54), .029, .025, { k: .02 }), cap('skin', at(.56, -.014, 0), at(.6, -.018, 0), .02, .0175, { k: .025 }), cap('skin', at(.56, .014, 0), at(.6, .02, 0), .02, .0175, { k: .025 }));
  for (let i = 0; i < 4; i++) { const z = .028 - i * .0185, l = [.06, .068, .062, .048][i], r = fine ? .0088 : .0115; L.push(cap('skin', at(.612, z, 0), at(.612 + l * .55, z, -.006), r, r * .95, { k: .006 }), cap('skin', at(.612 + l * .55, z, -.006), at(.612 + l, z * .95, -.024), r * .95, r * .8, { k: .004 })); }
  L.push(cap('skin', at(.55, .024, 0), at(.592, .052, -.01), .0125, .0105, { k: .015 }), cap('skin', at(.592, .052, -.01), at(.624, .056, -.018), .0105, .009, { k: .005 })); return L;
}
function field(L, x, y, z, out) {
  let d = 9, best = 9, reg = 'skin'; for (const q of L) {
    if (q.sub) { const e = q.ra - Math.hypot(x - q.a[0], y - q.a[1], z - q.a[2]), h = Math.max(q.k - Math.abs(d - e), 0) / q.k; d = Math.max(d, e) + h * h * q.k * .25; continue; }
    if (q.y0 && (y < q.y0 || y > q.y1)) continue; const bx = q.b[0] - q.a[0], by = q.b[1] - q.a[1], bz = q.b[2] - q.a[2], px = x - q.a[0], py = y - q.a[1], pz = z - q.a[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-9), 0, 1), e = (Math.hypot((px - bx * t) / q.sx, (py - by * t) / q.sy, (pz - bz * t) / q.sz) - (q.ra + (q.rb - q.ra) * t)) * Math.min(q.sx, q.sy, q.sz) ** .5; if (e < best) { best = e; reg = q.r; } d = smin(d, e, q.k);
  }
  if (out) out.r = reg; if (reg === 'top' || reg === 'leg') d += (Math.sin(y * 74 + x * 31 + Math.sin(z * 40) * 2) * Math.sin(y * 29 - x * 47 + z * 38)) * .0022; else if (reg === 'hair') d += Math.sin(Math.atan2(x, z + .02) * 30 + y * 30) * .001; return d;
}
// Surface nets
function mesh(L, lo, hi, h, M) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / h) + 1), [X, Y, Z] = n, F = new Float32Array(X * Y * Z), id = new Int32Array(X * Y * Z).fill(-1), at = (i, j, k) => i + X * (j + Y * k), o = {}; for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) F[at(i, j, k)] = field(L, lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8);
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { c[q] = F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; } if (!m || m === 255) continue; let sx = 0, sy = 0, sz = 0, w = 0; for (const [a, b] of E) if ((c[a] < 0) !== (c[b] < 0)) { const t = c[a] / (c[a] - c[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; w++; }
    const x = lo[0] + (i + sx / w) * h, y = lo[1] + (j + sy / w) * h, z = lo[2] + (k + sz / w) * h, e = h * .6; field(L, x, y, z, o); let nx = field(L, x + e, y, z) - field(L, x - e, y, z), ny = field(L, x, y + e, z) - field(L, x, y - e, z), nz = field(L, x, y, z + e) - field(L, x, y, z - e); const l = Math.hypot(nx, ny, nz) || 1; id[at(i, j, k)] = M.p.length / 3; M.p.push(x, y, z); M.n.push(nx / l, ny / l, nz / l); M.r.push(o.r);
  }
  const quad = (a, b, d, e, f) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; f ? M.i.push(a, b, d, a, d, e) : M.i.push(a, d, b, a, e, d); };
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const s = F[at(i, j, k)] < 0; if (s !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], s); if (s !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], s); if (s !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], s); }
}
// Os : 0 bassin, 1 buste, 2 tête, 3/4 bras et avant-bras droits, 5/6 gauches, 7/8 jambe droite, 9/10 gauche
const shapes = {}; function shape(o) {
  const key = [o.fem, o.jacket, o.sleeve, o.short, o.long, o.bun, o.beard, o.hero].map(v => v ? 1 : 0).join(''); if (shapes[key]) return shapes[key]; const M = { p: [], n: [], r: [], i: [] }, H = o.hero;
  mesh(bodyPrims(o), [-.46, -.03, -.19], [.46, 1.56, .2], H ? .0125 : .021, M); const nb = M.p.length / 3; mesh(headPrims(o), [-.13, 1.5, -.155], [.13, 1.86, .135], H ? .0045 : .0092, M); const nh = M.p.length / 3; for (const s of [-1, 1]) { const a = armPt(s, .47), b = armPt(s, .7); mesh(handPrims(s, H), [Math.min(a[0], b[0]) - .06, b[1] - .03, -.07], [Math.max(a[0], b[0]) + .06, a[1] + .04, .09], H ? .005 : .0105, M); }
  const add = (g, r, off, f) => { const b = M.p.length / 3, P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) { M.p.push(P.getX(i) + off[0], P.getY(i) + off[1], P.getZ(i) + off[2]); M.n.push(N.getX(i), N.getY(i), N.getZ(i)); M.r.push(f ? f(P.getX(i), P.getY(i), P.getZ(i)) : r); } for (let i = 0; i < g.index.count; i++) M.i.push(b + g.index.getX(i)); };
  const e0 = M.p.length / 3; for (const s of [-1, 1]) add(new THREE.SphereGeometry(.0132, H ? 28 : 12, H ? 24 : 10), 0, [s * .031, 1.691, .0725], (x, y, z) => { const a = Math.hypot(x, y); return z > 0 && a < .0028 ? 'pupil' : z > 0 && a < .0066 ? 'iris' : 'eye'; });
  const n = M.p.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    const x = M.p[v * 3], y = M.p[v * 3 + 1], s = x < 0 ? 0 : 1, W = [], hand = v >= nh && v < e0, ax = Math.abs(x);
    if (v >= nb && !hand) { const h = ss(1.535, 1.6, y); W.push([2, h], [1, 1 - h]); }
    else if (hand) W.push([4 + s * 2, 1]);
    else { const l = (ax - SH) * SA + (SY - y) * CA, aw = y > 1.2 || ax > .235 ? ss(.135, .235, ax) : 0; if (aw > 0) { const fo = ss(.225, .335, l); W.push([3 + s * 2, aw * (1 - fo)], [4 + s * 2, aw * fo], [1, 1 - aw]); } else if (y > .97) { const h = ss(.97, 1.14, y); W.push([1, h], [0, 1 - h]); } else { const lg = ss(.985, .83, y), sh = ss(.53, .41, y); W.push([7 + s * 2, lg * (1 - sh)], [8 + s * 2, lg * sh], [0, 1 - lg]); } }
    W.sort((a, b) => b[1] - a[1]); let t = 0; W.forEach(w => t += w[1]); W.forEach((w, i) => { si[v * 4 + i] = w[0]; sw[v * 4 + i] = w[1] / t; });
  }
  return shapes[key] = { M, n, nb, g: { position: new THREE.Float32BufferAttribute(M.p, 3), normal: new THREE.Float32BufferAttribute(M.n, 3), skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4) }, index: new THREE.BufferAttribute(new Uint32Array(M.i), 1) };
}
export function humanGeometry(o) {
  const S = shape(o), R = rng(5), c = new Float32Array(S.n * 3), C = {}, col = { skin: o.skin, top: o.top, leg: o.short ? o.leg : o.leg, shoe: o.shoe || '#d6d2c8', sole: '#d9d5ca', hair: o.hair, trim: o.trim || o.leg, eye: '#b9b0a6', iris: o.iris || '#4a3222', pupil: '#060505' }; for (const k in col) C[k] = rgb(col[k]); C.lip = C.skin.map((v, i) => v * [.88, .66, .64][i]);
  for (let v = 0; v < S.n; v++) {
    const r = S.M.r[v], x = S.M.p[v * 3], y = S.M.p[v * 3 + 1], z = S.M.p[v * 3 + 2]; let q = C[r], m = 1 + (R() - .5) * (r === 'hair' ? .5 : r === 'skin' ? .04 : .12);
    if (v >= S.nb && r === 'skin') { const ax = Math.abs(x), by = 1.7185 - (ax - .034) ** 2 * 9 + (ax - .034) * .05; if (z > .05 && ax > .014 && ax < .053 && Math.abs(y - by) < (o.fem ? .0036 : .0052)) q = C.hair; else if (z > .055 && ax > .015 && ax < .048 && Math.abs(y - 1.6995 + (ax - .031) ** 2 * 14) < .0028) q = C.hair.map((h, i) => h * .5 + C.skin[i] * .2); else if (!o.fem && y < 1.655 && y > 1.585 && z > -.01) m *= .8; else if (z > .05 && ax > .028 && ax < .062 && y > 1.648 && y < 1.68) q = C.skin.map((h, i) => h * [1.03, .95, .94][i]); }
    if (o.jacket && r === 'top' && z > .05 && Math.abs(x) < .005) q = C.trim; for (let i = 0; i < 3; i++) c[v * 3 + i] = q[i] * m;
  }
  const g = new THREE.BufferGeometry(); for (const k in S.g) g.setAttribute(k, S.g[k]); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(S.index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7); return g;
}
export function human(geo, mat) {
  const B = Array.from({ length: 11 }, () => new THREE.Bone()), at = (i, p, x, y) => { B[i].position.set(x, y, 0); p != null && B[p].add(B[i]); }; at(0, null, 0, .95); at(1, 0, 0, 0); at(2, 1, 0, .59); at(3, 1, -SH, SY - .95); at(4, 3, 0, -.28); at(5, 1, SH, SY - .95); at(6, 5, 0, -.28); at(7, 0, -.095, -.05); at(8, 7, 0, -.43); at(9, 0, .095, -.05); at(10, 9, 0, -.43); B[3].rotation.z = -A; B[5].rotation.z = A;
  const m = new THREE.SkinnedMesh(geo, mat); m.add(B[0]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(B)); m.castShadow = m.receiveShadow = true; m.boundingSphere = geo.boundingSphere.clone(); return { m, B };
}
