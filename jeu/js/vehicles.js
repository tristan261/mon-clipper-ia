import { THREE, Batch, rgb, clamp, damp, wrap, pick, dist } from './util.js';
import { collide, groundY, SEA, world, X0, Z0, Z1, XMAX } from './world.js';
import { puff, sparks, explosion } from './fx.js';
import { sfx } from './audio.js';

// Modèles originaux. st : [z, largeur, bas, haut] de l'arrière vers l'avant ; cab : idem pour l'habitacle
export const TYPES = {
  brisote: { name: 'Brisote', L: 4.7, W: 1.86, max: 36, acc: 9, value: 900, st: [[-2.35, .8, .42, .78], [-2.25, .92, .32, .95], [-1.7, .99, .26, 1.0], [-.6, 1, .24, .94], [.9, 1, .24, .93], [1.7, .97, .26, .85], [2.18, .9, .3, .72], [2.35, .76, .38, .62]], cab: [[-1.95, .86, .85, .97], [-1.2, .84, .85, 1.38], [-.3, .84, .85, 1.45], [.35, .84, .85, 1.41], [1.2, .86, .85, .95]], ax: 1.42 },
  varga: { name: 'Varga GT', L: 4.4, W: 1.94, max: 50, acc: 15, value: 2600, open: 1, st: [[-2.2, .84, .42, .84], [-2.1, .94, .3, .95], [-1.4, 1, .22, .95], [-.4, .97, .2, .82], [.8, .99, .2, .82], [1.5, .97, .22, .76], [2.05, .88, .24, .56], [2.2, .7, .28, .45]], cab: [[-1.75, .72, .72, .93], [-.9, .78, .72, 1.16], [-.25, .78, .72, 1.21], [.2, .78, .72, 1.17], [1.15, .82, .72, .84]], ax: 1.33 },
  tamarin: { name: 'Tamarin 4', L: 4.8, W: 2.02, max: 33, acc: 8.5, value: 1300, rack: 1, st: [[-2.4, .9, .5, .95], [-2.3, .97, .4, 1.12], [-1.5, 1, .36, 1.13], [0, 1, .36, 1.1], [1.1, 1, .36, 1.1], [1.8, .97, .38, 1.04], [2.25, .92, .42, .94], [2.4, .82, .5, .8]], cab: [[-2.25, .88, 1, 1.13], [-1.95, .86, 1, 1.72], [-.6, .86, 1, 1.79], [.3, .86, 1, 1.74], [1.05, .88, 1, 1.12]], ax: 1.48 },
  colibri: { name: 'Colibri', L: 3.7, W: 1.7, max: 31, acc: 8, value: 500, st: [[-1.85, .84, .4, .85], [-1.75, .95, .32, .98], [-1, 1, .26, .98], [.2, 1, .25, .94], [.95, .99, .26, .92], [1.45, .95, .28, .82], [1.75, .87, .32, .68], [1.85, .74, .4, .58]], cab: [[-1.7, .82, .85, .99], [-1.4, .84, .85, 1.46], [-.4, .86, .85, 1.52], [.2, .86, .85, 1.47], [.95, .87, .85, .95]], ax: 1.15 },
  fourgon: { name: 'Pélican', L: 5.4, W: 2.1, max: 28, acc: 6.5, value: 1100, van: 1, st: [[-2.7, .94, .45, 2.2], [-2.62, 1, .36, 2.35], [-1, 1, .34, 2.38], [.5, 1, .34, 2.36], [.75, 1, .34, 1.22], [1.9, .99, .36, 1.12], [2.5, .95, .4, .95], [2.7, .85, .46, .75]], cab: [[.45, .92, 1, 2.26], [.8, .92, 1, 2.2], [1.85, .94, 1, 1.12]], ax: 1.7 },
};
for (const T of Object.values(TYPES)) T.seat = [T.W * .2, T.van ? .72 : T.rack ? .82 : T.open ? .5 : .56, T.van ? .72 : -.22];
TYPES.varga.seat = [.37, .6, -.27]; TYPES.taxi = { ...TYPES.brisote, name: 'Taxi Azur', taxi: 1, value: 700 };
TYPES.garde = { ...TYPES.brisote, name: 'Brisote de la Garde', max: 42, acc: 12.5, police: 1, value: 1500 };
export const PAINTS = ['#dedbd3', '#14191c', '#8e2119', '#155a60', '#b9822a', '#7c8589', '#1b3654', '#3a3d3f', '#39493a', '#a9b2b3'];

let Q = 1; // 1 : voiture proche, 0 : voiture lointaine
const geoCache = {}, black = rgb('#14181a'), noirMat = [.004, .004, .005], chrome = rgb('#aab2b3');
function loft(b, st, W, col, taper = 0, n = 4.5, T = null) {
  if (!st.raw && st.length > 5) { // carrosserie lissée entre les sections
    const q = st; st = []; for (let i = 0; i < q.length - 1; i++) { const [a, c, d, e] = [q[Math.max(0, i - 1)], q[i], q[i + 1], q[Math.min(q.length - 1, i + 2)]]; const D = Q ? 6 : 2; for (let k = 0; k < D; k++) { const t = k / D, u = t * t, w3 = u * t; st.push(c.map((_, j) => { const sd = (x, y) => x * y <= 0 ? 0 : Math.sign(x) * Math.min(Math.abs(x), Math.abs(y)), z = d[0] - c[0]; if (!j) return c[0] + z * t; const s0 = (d[j] - c[j]) / z, sp = (c[j] - a[j]) / ((c[0] - a[0]) || 1e9), sn = (e[j] - d[j]) / ((e[0] - d[0]) || 1e9), m0 = sd(s0, sp) * z, m1 = sd(s0, sn) * z; return (2 * w3 - 3 * u + 1) * c[j] + (w3 - 2 * u + t) * m0 + (3 * u - 2 * w3) * d[j] + (w3 - u) * m1; })); } } st.push(q[q.length - 1]); }
  const K = Q ? 40 : 14, ring = st.map(([z, w, y0, y1]) => Array.from({ length: K }, (_, k) => { const a = k / K * Math.PI * 2 + .098, c = Math.cos(a), s = Math.sin(a), yy = Math.sign(s) * Math.abs(s) ** (2 / n) * .5 + .5; const fx = Math.sign(c) * Math.abs(c) ** (2 / n); let X = fx * W / 2 * w * (1 - taper * yy * Math.min(1, (y1 - y0) / .5)), Y = y0 + (y1 - y0) * yy;
    if (T) { const a = Math.exp(-(((Math.abs(z) - T.ax) / .46) ** 2)), side = Math.abs(fx) ** 3; X *= 1 + side * (.022 * a - .028 * (1 - a) * Math.exp(-(((yy - .36) / .2) ** 2))); if (!T.van && yy > .5) Y += (T.open ? .075 : .03) * a * Math.min(1, Math.abs(fx) * 1.3) ** 3 * (yy - .5) * 2 - (T.open ? .012 : .008) * (1 - Math.abs(fx)) * (z > .7 ? 1 : 0); }
    return [X, Y, z]; }));
  const g = new THREE.BufferGeometry(), p = [], ix = []; ring.forEach(r => r.forEach(v => p.push(...v)));
  for (let s = 0; s < st.length - 1; s++) for (let k = 0; k < K; k++) { const a = s * K + k, c = s * K + (k + 1) % K, d = a + K, e = c + K; ix.push(a, c, d, c, e, d); }
  for (const [s, f] of [[0, 1], [st.length - 1, 0]]) { const o = p.length / 3; ring[s].forEach(v => p.push(...v)); for (let k = 1; k < K - 1; k++) f ? ix.push(o, o + k + 1, o + k) : ix.push(o, o + k, o + k + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); b.geo(g, col);
}
// Habitacle : sièges, tableau de bord, volant (et baquet ouvert pour le cabriolet)
function habitacle(T, trim, paint, glass, w) {
  const c = T.cab, n = c.length, z0 = T.van ? .5 : T.open ? -1.12 : c[1][0] - .2, z1 = T.open ? .72 : c[n - 1][0] - .12, y = T.open ? .875 : c[0][3] + .0, k = w * (T.open ? .74 : .8), cuir = rgb(T.open ? '#7a4326' : '#2b2826'), noir = rgb('#121314'), [sx, , sz] = T.seat, rb = (x, yy, z, a, h, d, col, rx = 0) => { const g = new THREE.SphereGeometry(1, Q ? 20 : 8, Q ? 14 : 6), P = g.attributes.position, f = v => Math.sign(v) * Math.abs(v) ** .42; for (let i = 0; i < P.count; i++) P.setXYZ(i, f(P.getX(i)) * a / 2, f(P.getY(i)) * h / 2, f(P.getZ(i)) * d / 2); g.rotateX(rx); g.translate(x, yy, z); g.computeVertexNormals(); trim.geo(g, col); };
  trim.box(-k, y - .12, z0, k, y, z1, noir);
  for (const s of [-1, 1]) { rb(s * sx, y + .04, sz - .3, .5, T.open ? .5 : .62, .15, cuir, -.2); rb(s * sx, y + (T.open ? .3 : .4), sz - .39, .26, .17, .1, cuir, -.15); if (T.open) for (const e of [-1, 1]) rb(s * sx + e * .22, y + .02, sz - .24, .08, .42, .2, noir, -.2); }
  rb(0, y + .02, z1 - .1, k * 2, .2, .4, noir); rb(sx, y + .1, z1 - .16, .36, .13, .24, noir); const v = new THREE.TorusGeometry(.17, .017, 10, 30); v.rotateX(-.35); v.translate(sx, y + .06, sz + .47); trim.geo(v, noir); trim.beam([sx, y + .04, sz + .47], [sx, y - .02, z1 - .1], .05, .05, noir);
  if (!T.open) return;
  for (const s of [-1, 1]) { rb(s * (k + .03), y, (z0 + z1) / 2, .1, .07, z1 - z0 + .06, cuir); trim.beam([s * sx - .16, y, z0 + .1], [s * sx - .16, y + .4, z0 + .06], .035, .035, chrome); trim.beam([s * sx + .16, y, z0 + .1], [s * sx + .16, y + .4, z0 + .06], .035, .035, chrome); trim.beam([s * sx - .175, y + .4, z0 + .06], [s * sx + .175, y + .4, z0 + .06], .035, .035, chrome); }
  rb(0, y + .005, z0 - .02, k * 2 + .12, .09, .12, cuir);
  // pare-brise bombé
  const N = 14, at = (i, t) => { const a = (i / N - .5) * 2, W1 = w * (.86 - t * .1); return [a * W1, y - .03 + t * .43, z1 + .12 - t * .5 - a * a * (.2 - t * .04)]; }; for (let i = 0; i < N; i++) { glass.quad(at(i + 1, 0), at(i, 0), at(i, 1), at(i + 1, 1), [1, 1, 1]); trim.beam(at(i, 1), at(i + 1, 1), .035, .035, noir); } for (const i of [0, N]) paint.beam(at(i, 0), at(i, 1), .05, .06, [1, 1, 1]); rb(0, y + .35, z1 - .3, .2, .055, .03, noir);
}
const oeuf = (b, x, y, z, a, h, d, col) => { const g = new THREE.SphereGeometry(1, Q ? 22 : 8, Q ? 14 : 6); g.scale(a, h, d); g.translate(x, y, z); b.geo(g, col); };
function build(type) {
  const key = type + Q; if (geoCache[key]) return geoCache[key]; const T = TYPES[type], paint = new Batch(), glass = new Batch(), trim = new Batch(), brake = new Batch(), W = T.W, w = W / 2, L = T.L / 2, one = [1, 1, 1];
  loft(paint, T.st, W, one, 0, T.van ? 4.5 : 3.6, T); const c = T.cab, n = c.length; if (!T.open) loft(glass, c, W, one, .17); if (Q || T.open) habitacle(T, trim, paint, glass, w);
  const r0 = T.van ? 0 : 1, r1 = n - 2, yR = i => c[i][3], ww = i => w * c[i][1] * .84;
  if (!T.van && !T.open) loft(paint, c.slice(r0, r1 + 1).map(([z, q, , y1]) => [z, q * .85, y1 - .06, y1 + .025]), W, one);
  for (const s of [-1, 1]) {
    if (!T.open) paint.beam([s * w * c[n - 1][1] * .95, c[n - 1][3] - .03, c[n - 1][0]], [s * ww(r1), yR(r1) - .02, c[r1][0]], .07, .06, one);
    if (!T.van && !T.open) { paint.beam([s * w * c[0][1] * .95, c[0][3] - .02, c[0][0]], [s * ww(1), yR(1) - .02, c[1][0]], .13, .07, one); paint.beam([s * w * .97 * c[2][1], c[2][2] + .06, c[2][0] - .05], [s * ww(2), yR(2) - .02, c[2][0] - .02], .05, .1, one); }
    // jupe, poignées, rétroviseurs
    trim.box(s * w - .03, .22, -L * .5, s * w + .015, .34, L * .5, black);
    for (const z of T.van ? [.9] : [-.55, .45]) trim.box(s * w * .985 - .02, T.st[3][3] - .2, z, s * w * .985 + .03, T.st[3][3] - .16, z + .18, chrome);
    const mz = c[n - 1][0] - .38; oeuf(paint, s * (w * .93 + .13), c[n - 1][3] + .1, mz + .06, .11, .07, .08, one); trim.beam([s * w * .88, c[n - 1][3] + .02, mz + .05], [s * (w * .93 + .08), c[n - 1][3] + .07, mz + .06], .03, .03, black);
    // optiques
    const F = T.st.at(-2), Fz = F[0], fy = (F[2] + F[3]) / 2 + .08; const hl = (b, x, y, z, a, h, d, col) => b.box(x - a / 2, y - h / 2, z - d / 2, x + a / 2, y + h / 2, z + d / 2, col);
    oeuf(trim, s * w * F[1] * .7, fy, Fz - .02, w * .25, .046, .15, black); for (const e of [-1, 1]) oeuf(trim, s * w * F[1] * .7 + e * w * .105, fy, Fz + .006, w * .095, .024, .145, [2.2, 2.15, 1.9]);
    const A = T.st[1]; if (T.van) hl(brake, s * w * .7, 1, A[0] - .02, w * .42, .4, .2, one); else { oeuf(trim, s * w * .68, A[3] - .15, A[0] + .03, w * .27, .075, .17, black); oeuf(brake, s * w * .68, A[3] - .145, A[0] - .005, w * .235, .045, .16, one); } if (T.van) hl(trim, s * w * .7, .75, A[0] - .02, w * .42, .04, .19, [1.2, .6, .1]);
    for (const z of [-T.ax, T.ax]) { const a = new THREE.CylinderGeometry(.425, .425, w * .36, Q ? 32 : 12, 1, true); a.scale(-1, 1, 1); a.rotateZ(Math.PI / 2); a.translate(s * w * .8, .36, z); const ix = a.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } a.computeVertexNormals(); const both = a.clone(), jx = both.index.array; for (let i = 0; i < jx.length; i += 3) { const t = jx[i]; jx[i] = jx[i + 1]; jx[i + 1] = t; } trim.geo(a, noirMat); trim.geo(both, noirMat); const d = new THREE.CircleGeometry(.425, Q ? 32 : 12); d.rotateY(s * Math.PI / 2); d.translate(s * w * .625, .36, z); trim.geo(d, noirMat); }
  }
  oeuf(trim, 0, T.st[0][2] + .02, -L + .1, w * T.st[0][1] * .92, .07, .15, black); for (const [y, a, h] of [[.4, .62, .075], ...(T.open ? [] : [[T.st.at(-1)[3] - .1, .3, .045]])]) oeuf(trim, 0, y, L - .06, w * a, h, .1, noirMat); if (Q) for (let k = -4; k < 5; k++) trim.box(k * w * .12 - .004, .4 - .055 * Math.sqrt(1 - (k / 5.4) ** 2), L - .02, k * w * .12 + .004, .4 + .055 * Math.sqrt(1 - (k / 5.4) ** 2), L + .036 - Math.abs(k) ** 2 * .0028, chrome); oeuf(trim, 0, T.st.at(-1)[2] - .02, L - .17, w * T.st.at(-1)[1], .03, .2, black);
  trim.box(-.27, .53, -L - .02, .27, .67, -L + .1, rgb('#f4f0df')); trim.box(-.2, .57, -L - .025, .2, .63, -L + .1, rgb('#1c7f86'));
  for (const s of [-1, 1]) trim.box(s * w * .5 - .06, .25, -L - .05, s * w * .5 + .06, .31, -L + .1, chrome);
  if (T.spoil) { paint.box(-w * .85, 1.1, -L + .02, w * .85, 1.14, -L + .4, one); for (const s of [-1, 1]) paint.box(s * w * .6 - .03, .9, -L + .12, s * w * .6 + .03, 1.12, -L + .3, one); }
  if (T.rack) for (const s of [-1, 1]) trim.box(s * .62 - .03, 1.8, -1.8, s * .62 + .03, 1.86, .3, chrome);
  if (T.taxi) { trim.box(-.32, 1.47, -.32, .32, 1.66, -.1, [2, 1.5, .5]); for (const s of [-1, 1]) for (let k = 0; k < 16; k++) trim.box(s * w * .995 - .008, .66 + (k % 2) * .07, -1 + k * .13, s * w * .995 + .008, .73 + (k % 2) * .07, -.87 + k * .13, black); }
  if (T.police) { for (const s of [-1, 1]) { trim.box(s * w * .995 - .01, .58, -1.05, s * w * .995 + .01, .76, 1.05, rgb('#157a76')); trim.box(s * w * .995 - .01, .52, -1.05, s * w * .995 + .01, .56, 1.05, rgb('#f0a03a')); } trim.box(-.6, 1.47, -.38, .6, 1.52, -.12, black); }
  const wheel = new Batch(), N = Q ? 40 : 14, tour = (pts, col) => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), N); g.rotateZ(-Math.PI / 2); wheel.geo(g, col); const m = g.clone(); m.rotateY(Math.PI); wheel.geo(m, col); };
  tour([[.245, .108], [.262, .124], [.29, .128], [.318, .118], [.334, .098], [.34, .07], [.34, 0]].reverse(), rgb('#141516')); if (Q) for (const x of [-.045, .045]) { const g = new THREE.TorusGeometry(.3385, .004, 4, N); g.rotateY(Math.PI / 2); g.translate(x, 0, 0); wheel.geo(g, noirMat); }
  tour([[.2, .05], [.232, .1], [.25, .122], [.243, .126]].reverse(), rgb('#c2c7c9')); const dq = new THREE.CylinderGeometry(.165, .165, .1, N); dq.rotateZ(Math.PI / 2); wheel.geo(dq, rgb('#6f7679')); const fond = new THREE.CylinderGeometry(.235, .235, .06, N); fond.rotateZ(Math.PI / 2); wheel.geo(fond, noirMat);
  for (const e of [-1, 1]) { const n = T.van ? 8 : 5; for (let k = 0; k < n; k++) for (const o of T.van ? [0] : [-.13, .13]) { const a = k / n * Math.PI * 2, at = (r, t) => [e * (r < .1 ? .118 : .108), Math.sin(a + t) * r, Math.cos(a + t) * r]; wheel.beam(at(.045, o * 2.2), at(.236, o), .022, .03, rgb('#c2c7c9')); } const c = new THREE.CylinderGeometry(.05, .056, .02, 20); c.rotateZ(Math.PI / 2); c.translate(e * .122, 0, 0); wheel.geo(c, rgb('#8d9497')); }
  return geoCache[key] = { paint: paint.build(), glass: glass.build(), trim: trim.build(), brake: brake.build(), wheel: wheel.build() };
}
const mats = {}; let beamG; export const night = { k: 0 };
function initMats() {
  const bt = new THREE.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.globalCompositeOperation = 'lighter'; for (const x of [44, 84]) { const q = g.createRadialGradient(x, 100, 0, x, 82, 62); q.addColorStop(0, '#fff1d6'); q.addColorStop(.4, '#5c5344'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } return c; })()); mats.beam = new THREE.MeshBasicMaterial({ map: bt, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  mats.glass = new THREE.MeshStandardMaterial({ color: '#33474b', roughness: .03, metalness: .75, envMapIntensity: 1.5, transparent: true, opacity: .4, side: 2 }); mats.trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: 0 }); mats.trim.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nfloat lm=dot(vColor.rgb,vec3(.33)),me=smoothstep(.1,.2,lm)*(1.-smoothstep(.72,.8,lm))*step(max(max(vColor.r,vColor.g),vColor.b)-min(min(vColor.r,vColor.g),vColor.b),.09);metalnessFactor=me*.92;roughnessFactor=mix(roughnessFactor,.22,me);'); };
  mats.b0 = new THREE.MeshStandardMaterial({ color: '#a51210', roughness: .2, emissive: '#5a0604' }); mats.b1 = new THREE.MeshStandardMaterial({ color: '#ff2a1c', emissive: '#ff2010', emissiveIntensity: 2.4 });
  mats.burnt = new THREE.MeshStandardMaterial({ color: '#191817', roughness: 1 }); mats.paint = {}; mats.l1 = new THREE.MeshBasicMaterial({ color: '#2fb8ff', toneMapped: false }); mats.l2 = new THREE.MeshBasicMaterial({ color: '#ff9a2f', toneMapped: false }); mats.l0 = new THREE.MeshStandardMaterial({ color: '#33464b', roughness: .2 });
}
// Peinture vernie : passages de roue découpés, jeux de portes, capot et coffre, bas de caisse
const paintMat = (c, T) => mats.paint[c + T.name] ||= (() => { const m = new THREE.MeshPhysicalMaterial({ color: c, roughness: .34, metalness: .55, clearcoat: 1, clearcoatRoughness: .025, envMapIntensity: 1.3 }), cb = T.cab, d = T.van ? [1.25, .3, .3] : T.open ? [.78, -.42, -.42] : [.86, -.2, -1.12], u = { uA: { value: new THREE.Vector4(T.ax, T.W / 2, T.van ? 1.02 : T.st[4][3], cb.at(-1)[0]) }, uD: { value: new THREE.Vector4(...d, cb[0][0]) } }; m.onBeforeCompile = coupe(u); return m; })();
const coupe = u => sh => { Object.assign(sh.uniforms, u); sh.vertexShader = 'varying vec3 vL,vLn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position;vLn=normal;'); sh.fragmentShader = 'varying vec3 vL,vLn;uniform vec4 uA,uD;float jeu(float d,float w){float f=fwidth(d)*.8;return 1.-smoothstep(w,w+f,abs(d));}\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
float rw=length(vec2(abs(abs(vL.z)-uA.x),vL.y-.36)),cote=smoothstep(.55,.75,abs(vLn.x)),haut=smoothstep(.6,.8,vLn.y),ln=0.;if(rw<.415&&abs(vL.x)>uA.y*.6&&vL.y<1.)discard;
if(vL.y>.3&&vL.y<uA.z+.03){ln=max(ln,max(max(jeu(vL.z-uD.x,.004),jeu(vL.z-uD.y,.004)),jeu(vL.z-uD.z,.004))*cote);if(vL.z<uD.x&&vL.z>uD.z)ln=max(ln,jeu(vL.y-.34,.004)*cote);}
if(vL.y<uA.z+.12){if(vL.z>uA.w-.05)ln=max(ln,jeu(abs(vL.x)-uA.y*.7,.004)*haut);if(vL.z<uD.w)ln=max(ln,max(jeu(abs(vL.x)-uA.y*.74,.004),0.)*haut);}
float bas=1.-smoothstep(.285,.29,vL.y);bas=max(bas,(1.-smoothstep(.43,.436,rw))*step(uA.y*.6,abs(vL.x))*step(vL.y,1.));diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.93*ln),vec3(.012),bas);`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.62,bas);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-bas;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.-max(bas,ln);\n#endif'); };

export const cars = []; let scene;
export function initVehicles(s) { scene = s; initMats(); }
export class Car {
  constructor(type, x, z, h, color) {
    const T = this.T = TYPES[type]; this.type = type; this.x = x; this.z = z; this.h = h; this.vx = this.vz = this.spin = 0; this.y = groundY(x, z); this.hp = 100; this.steer = 0; this.throttle = 0; this.hand = false; this.st = 0; this.roll = this.pitch = 0; this.r = T.W / 2; this.mass = T.van ? 1.6 : T.rack ? 1.3 : 1; this.wr = 0; this.driver = null; this.ai = null; this.asleep = true; this.age = 0;
    this.color = color || (T.taxi ? '#f0b13f' : T.police ? '#f5f3ec' : pick(PAINTS)); Q = 1; const G = this.G0 = build(type); Q = 0; this.G1 = build(type); Q = 1; const g = this.g = new THREE.Group(); this.body = new THREE.Group(); g.add(this.body); g.rotation.order = 'YXZ';
    const mk = (geo, m, sh) => { const o = new THREE.Mesh(geo, m); o.castShadow = sh; o.receiveShadow = sh; this.body.add(o); return o; };
    this.paint = mk(G.paint, paintMat(this.color, T), true); this.glass = mk(G.glass, mats.glass, true); this.trim = mk(G.trim, mats.trim, false); this.brake = mk(G.brake, mats.b0, false);
    if (T.police) { const l = new THREE.BoxGeometry(.52, .13, .22); this.lb = [-1, 1].map(s => { const o = mk(l, mats.l0, false); o.position.set(s * .3, 1.585, -.25); return o; }); }
    this.beam = new THREE.Mesh(beamG ||= new THREE.PlaneGeometry(5.2, 13).rotateX(-Math.PI / 2).translate(0, .06, 0), mats.beam); this.beam.position.z = T.L / 2 + 5.6; this.beam.renderOrder = 2; g.add(this.beam); this.wheels = []; for (const z of [T.ax, -T.ax]) for (const s of [-1, 1]) { const o = new THREE.Mesh(G.wheel, mats.trim); o.position.set(s * (T.W / 2 - .09), .34, z); o.rotation.order = 'YXZ'; g.add(o); this.wheels.push(o); }
    scene.add(g); cars.push(this); this.sync(0);
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get fwd() { return this.vx * Math.sin(this.h) + this.vz * Math.cos(this.h); }
  lod(d) { const f = d > 48; if (f === this.far) return; this.far = f; const G = f ? this.G1 : this.G0; for (const k of ['paint', 'glass', 'trim', 'brake']) this[k].geometry = G[k]; for (const w of this.wheels) w.geometry = G.wheel; }
  setColor(c) { this.color = c; this.paint.material = paintMat(c, this.T); }
  remove() { scene.remove(this.g); const i = cars.indexOf(this); if (i >= 0) cars.splice(i, 1); this.gone = true; }
  damage(d, by) { if (this.dead) return; this.hp -= d; this.asleep = false; if (by) this.lastBy = by; if (this.hp <= 0) { this.dead = true; this.hp = 0; explosion(this.x, 1, this.z); sfx.boom(); this.body.children.forEach(o => o.material = mats.burnt); this.wheels.forEach(o => o.material = mats.burnt); Car.onExplode?.(this); } }
  circles() { const o = this.T.L / 2 - this.r, s = Math.sin(this.h), c = Math.cos(this.h); return [-o, 0, o].map(k => [this.x + s * k, this.z + c * k, k]); }
  update(dt) {
    this.age += dt; const T = this.T; if (this.asleep && !this.driver) return;
    let s = Math.sin(this.h), c = Math.cos(this.h), vf = this.vx * s + this.vz * c, vr = -this.vx * c + this.vz * s; const th = this.dead || !this.driver ? 0 : this.throttle, y = groundY(this.x, this.z), wet = y < SEA + .1; const vf0 = vf;
    const mx = T.max * (this.x > world.BX0 ? .6 : 1) * (this.boost || 1);
    if (th > 0) vf += (vf < -.5 ? 18 : T.acc * Math.max(0, 1 - (vf / mx) ** 2)) * th * dt; else if (th < 0) vf += (vf > .5 ? 19 : vf > -9 ? 7 : 0) * th * dt;
    vf -= vf * (wet ? 1.6 : .06) * dt; const roll = (this.driver ? (th ? 0 : 1.6) : 4) * dt; vf = Math.abs(vf) < roll ? 0 : vf - Math.sign(vf) * roll; if (this.hand && this.driver) { const k = 9 * dt; vf = Math.abs(vf) < k ? 0 : vf - Math.sign(vf) * k; }
    this.st = damp(this.st, this.driver ? this.steer : 0, 9, dt); const lim = .62 / (1 + Math.abs(vf) * .075); let yaw = vf / (T.ax * 2) * Math.tan(this.st * lim); const g = (this.hand ? 26 : 19) / Math.max(4, Math.abs(vf)); yaw = clamp(yaw, -g, g);
    vr *= Math.exp(-(this.hand ? 1.7 : 7.5) * dt); this.vx = s * vf - c * vr; this.vz = c * vf + s * vr; this.h = wrap(this.h - yaw * dt + this.spin * dt); this.spin *= Math.exp(-4 * dt);
    this.slip = Math.abs(vr); if (this.slip > 4 || (this.hand && Math.abs(vf) > 6)) { if (Math.random() < dt * 25) { puff(this.x - s * T.ax, .2, this.z - c * T.ax, { life: .8, a: .28, s0: .5, s1: 2, vy: .6 }); if (this.isPlayer) sfx.skid(1); } }
    this.x += this.vx * dt; this.z += this.vz * dt;
    const o = T.L / 2 - this.r; s = Math.sin(this.h); c = Math.cos(this.h);
    for (const k of [-o, 0, o]) collide(this.x + s * k, this.z + c * k, this.r, (nx, nz, d, ob) => {
      const vn = this.vx * nx + this.vz * nz;
      if (ob.gate && vn < -7) { ob.on = false; ob.gate.broken = true; ob.gate.pivot.visible = false; sparks(ob.gate.x, 1, this.z, 12); sfx.crash(.4); this.vx *= .92; this.vz *= .92; Car.onProp?.(this); return; }
      if (ob.prop && vn < -5) { ob.on = false; world.breakProp(ob.prop, this.vx, this.vz); sparks(ob.x, 1, ob.z); sfx.crash(.4); this.vx *= .85; this.vz *= .85; this.damage(3); Car.onProp?.(this); return; }
      this.x += nx * d; this.z += nz * d;
      if (vn < 0) { this.vx -= nx * vn * 1.25; this.vz -= nz * vn * 1.25; this.vx *= .985; this.vz *= .985; const lx = s * k, lz = c * k; this.spin += clamp((lz * nx - lx * nz) * -vn * .09, -1.5, 1.5);
        if (vn < -5) { this.damage((-vn - 5) * 1.5, this.isPlayer ? 'player' : null); sparks(this.x - nx * this.r, .7, this.z - nz * this.r, 6); if (this.near) sfx.crash(-vn / 28); this.crash = Math.max(this.crash || 0, -vn); } }
    });
    this.x = clamp(this.x, X0 + 1, XMAX); this.z = clamp(this.z, Z0 + 1, Z1 - 1);
    if (y < SEA - 1) { this.sunk = (this.sunk || 0) + dt; this.vx *= Math.exp(-2 * dt); this.vz *= Math.exp(-2 * dt); }
    this.pitch = damp(this.pitch, clamp((vf - vf0) / Math.max(dt, .001) * -.004, -.05, .06), 8, dt); this.roll = damp(this.roll, clamp(yaw * vf * .005, -.07, .07), 7, dt); this.wr += vf * dt / .34;
    if (!this.driver && this.speed < .05 && Math.abs(this.spin) < .02) { this.asleep = true; this.vx = this.vz = 0; this.throttle = 0; }
    if (this.hp < 35 && Math.random() < dt * 14) puff(this.x + s * T.ax, 1, this.z + c * T.ax, { life: 1.6, a: .5, s0: .4, s1: 2, c: this.hp < 15 ? [.1, .1, .1] : [.6, .6, .6], vy: 1.8 });
    this.sync(dt);
  }
  sync(dt, t = 0) {
    this.y = damp(this.y, groundY(this.x, this.z), 14, dt || 1); const g = this.g; g.position.set(this.x, this.y, this.z); g.rotation.y = this.h; const e = 1.5, s = Math.sin(this.h), c = Math.cos(this.h); g.rotation.x = Math.atan2(groundY(this.x - s * e, this.z - c * e) - groundY(this.x + s * e, this.z + c * e), 2 * e) * (this.x > world.BX0 ? 1 : .3);
    this.body.rotation.set(this.pitch, 0, this.roll); this.wheels.forEach((w, i) => { w.rotation.y = i < 2 ? -this.st * .5 : 0; w.rotation.x = this.wr; });
    this.beam.visible = night.k > .05 && !!this.driver && !this.dead; mats.beam.color.setScalar(night.k * .55);
    if (!this.dead) this.brake.material = this.driver && (this.throttle < 0 && this.fwd > .5 || this.hand || (this.throttle === 0 && this.speed < 2)) ? mats.b1 : mats.b0;
  }
  flash(t) { if (!this.lb || this.dead) return; const on = this.siren, p = Math.floor(t * 7) % 2; this.lb[0].material = on && p ? mats.l1 : mats.l0; this.lb[1].material = on && !p ? mats.l2 : mats.l0; }
}
export function carCollisions() {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j]; if (a.asleep && b.asleep) continue; const R = (a.T.L + b.T.L) / 2; if (Math.abs(a.x - b.x) > R || Math.abs(a.z - b.z) > R) continue;
    let hit = null; for (const p of a.circles()) for (const q of b.circles()) { const dx = q[0] - p[0], dz = q[1] - p[1], d = Math.hypot(dx, dz), o = a.r + b.r - d; if (o > 0 && d > .001 && (!hit || o > hit.o)) hit = { o, nx: dx / d, nz: dz / d, p, q }; }
    if (!hit) continue; const { o, nx, nz, p, q } = hit, ma = a.mass, mb = b.mass, w = mb / (ma + mb); a.x -= nx * o * w; a.z -= nz * o * w; b.x += nx * o * (1 - w); b.z += nz * o * (1 - w); a.asleep = b.asleep = false;
    const rv = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (rv <= 0) continue; const J = rv * 1.3 / (1 / ma + 1 / mb); a.vx -= nx * J / ma; a.vz -= nz * J / ma; b.vx += nx * J / mb; b.vz += nz * J / mb;
    const tq = (c, k, s) => { const lx = Math.sin(c.h) * k, lz = Math.cos(c.h) * k; c.spin += clamp(s * (lz * nx - lx * nz) * rv * .1, -2, 2); }; tq(a, p[2], -1); tq(b, q[2], 1);
    if (rv > 3) { const d = (rv - 3) * 1.1; a.damage(a.isPlayer ? d * .8 : d, b.isPlayer ? 'player' : null); b.damage(b.isPlayer ? d * .8 : d, a.isPlayer ? 'player' : null); sparks((p[0] + q[0]) / 2, .8, (p[1] + q[1]) / 2, 7); if (a.near || b.near) sfx.crash(rv / 24); a.crash = Math.max(a.crash || 0, rv); b.crash = Math.max(b.crash || 0, rv); Car.onCrash?.(a, b, rv); }
  }
}
// Conduite automatique vers un point
export function driveTo(c, tx, tz, sp, dt) {
  const a = wrap(Math.atan2(tx - c.x, tz - c.z) - c.h), vf = c.fwd;
  if (c.rev > 0) { c.rev -= dt; c.throttle = -1; c.steer = a > 0 ? 1 : -1; c.hand = false; return; }
  c.steer = clamp(-a * 2.2, -1, 1); const e = sp - vf; c.throttle = e > 0 ? clamp(e * .35, .1, 1) : e < -1 ? clamp(e * .25, -1, 0) : 0; if (sp < .3 && vf < .6) { c.throttle = 0; c.vx *= .8; c.vz *= .8; }
  c.stuck = sp > 2 && Math.abs(vf) < .7 ? (c.stuck || 0) + dt : 0; if (c.stuck > 1.6) { c.stuck = 0; c.rev = 1.3; }
}
export const nearestCar = (x, z, r, f = () => true) => { let b = null, bd = r; for (const c of cars) { if (!f(c)) continue; let d = 1e9; for (const p of c.circles()) d = Math.min(d, dist(x, z, p[0], p[1]) - c.r); if (d < bd) { bd = d; b = c; } } return b; };
