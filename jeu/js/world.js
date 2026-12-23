import { THREE, Batch, rgb, rng, pick, clamp, dist, canvas, tex } from './util.js';
import { makeTextures } from './textures.js';

export const XS = [-330, -232, -140, -38, 62, 168, 270], ZS = [-300, -204, -110, 0, 98, 192, 290];
export const RH = 8, LANE = 3.4, NX = XS.length, NZ = ZS.length;
export const X0 = XS[0] - 50, Z0 = ZS[0] - 50, Z1 = ZS[NZ - 1] + 50, BX = XS[NX - 1] + RH + 10, SEA = -.9, XMAX = BX + 95;
const REMOVED = new Set(['4,3-5,3', '1,1-2,1']); // rues supprimées => grands îlots
// T tours, D art déco, L maisons, P parc, K parking, M place commerçante
const CELLS = ['TLPTDT', 'LTTKDD', 'LPTTPD', 'TLKTPD', 'LLTMTD', 'LTLPDT'];

export const nid = (i, j) => i * NZ + j;
export const nodes = []; export const edges = [];
for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) nodes.push({ id: nid(i, j), i, j, x: XS[i], z: ZS[j], adj: [] });
for (const n of nodes) for (const [di, dj] of [[1, 0], [0, 1]]) {
  const i = n.i + di, j = n.j + dj; if (i >= NX || j >= NZ || REMOVED.has(`${n.i},${n.j}-${i},${j}`)) continue;
  const m = nodes[nid(i, j)]; n.adj.push(m.id); m.adj.push(n.id); edges.push({ a: n.id, b: m.id, len: Math.abs(m.x - n.x) + Math.abs(m.z - n.z) });
}
const hasEdge = (a, b) => nodes[a].adj.includes(b);
// Plus courts chemins entre tous les carrefours (Floyd-Warshall)
const NN = nodes.length, D = Array.from({ length: NN }, (_, i) => Array.from({ length: NN }, (_, j) => i === j ? 0 : 1e9)), NEXT = D.map(r => r.map(() => -1));
for (const e of edges) { D[e.a][e.b] = D[e.b][e.a] = e.len; NEXT[e.a][e.b] = e.b; NEXT[e.b][e.a] = e.a; }
for (let k = 0; k < NN; k++) for (let i = 0; i < NN; i++) for (let j = 0; j < NN; j++) if (D[i][k] + D[k][j] < D[i][j]) { D[i][j] = D[i][k] + D[k][j]; NEXT[i][j] = NEXT[i][k]; }
export const nextHop = (a, b) => NEXT[a][b];
export function snapRoad(x, z) {
  let best = null, bd = 1e9;
  for (const e of edges) { const a = nodes[e.a], b = nodes[e.b], px = clamp(x, a.x, b.x), pz = clamp(z, a.z, b.z), d = dist(x, z, px, pz); if (d < bd) { bd = d; best = { e, x: px, z: pz, d }; } }
  return best;
}
export function route(x, z, tx, tz) {
  const A = snapRoad(x, z), B = snapRoad(tx, tz), out = [[x, z], [A.x, A.z]];
  if (A.e !== B.e) {
    let best = 1e9, s, t;
    for (const a of [A.e.a, A.e.b]) for (const b of [B.e.a, B.e.b]) { const d = dist(A.x, A.z, nodes[a].x, nodes[a].z) + D[a][b] + dist(B.x, B.z, nodes[b].x, nodes[b].z); if (d < best) { best = d; s = a; t = b; } }
    for (let n = s, g = 0; g++ < 60; n = NEXT[n][t]) { out.push([nodes[n].x, nodes[n].z]); if (n === t) break; }
  }
  out.push([B.x, B.z], [tx, tz]); let len = 0; for (let i = 1; i < out.length; i++) len += dist(...out[i - 1], ...out[i]);
  return { pts: out, len };
}
export function isRoad(x, z) {
  for (let i = 0; i < NX; i++) if (Math.abs(x - XS[i]) < RH) for (let j = 0; j < NZ; j++) {
    if (Math.abs(z - ZS[j]) < RH) return true; if (j < NZ - 1 && z > ZS[j] && z < ZS[j + 1] && hasEdge(nid(i, j), nid(i, j + 1))) return true; }
  for (let j = 0; j < NZ; j++) if (Math.abs(z - ZS[j]) < RH) for (let i = 0; i < NX - 1; i++) if (x > XS[i] && x < XS[i + 1] && hasEdge(nid(i, j), nid(i + 1, j))) return true;
  return false;
}
export function groundY(x, z) {
  if (x > BX) { const t = x - BX; return t < 50 ? .15 - .015 * t : -.6 - .06 * (t - 50); }
  return isRoad(x, z) ? 0 : .15;
}
export const inWater = (x, z) => groundY(x, z) < SEA - .5;

// --- collisions : boîtes alignées + cercles, rangés dans une grille ---
const HC = 24, hash = new Map(), key = (a, b) => a * 4096 + b;
export const boxes = [], circles = [];
export function addBox(x0, x1, z0, z1, h = 50, y0 = 0) {
  const b = { x0, x1, z0, z1, h, y0, on: true }; boxes.push(b);
  for (let i = Math.floor(x0 / HC); i <= Math.floor(x1 / HC); i++) for (let j = Math.floor(z0 / HC); j <= Math.floor(z1 / HC); j++) { const k = key(i + 2048, j + 2048); hash.has(k) || hash.set(k, { b: [], c: [] }); hash.get(k).b.push(b); }
  return b;
}
export function removeBox(b) { b.on = false; const i = boxes.indexOf(b); if (i >= 0) boxes.splice(i, 1); for (const c of hash.values()) { const k = c.b.indexOf(b); if (k >= 0) c.b.splice(k, 1); } }
export function addCircle(x, z, r, prop) { const c = { x, z, r, prop, on: true }; circles.push(c); const k = key(Math.floor(x / HC) + 2048, Math.floor(z / HC) + 2048); hash.has(k) || hash.set(k, { b: [], c: [] }); hash.get(k).c.push(c); return c; }
// Repousse un disque hors des obstacles ; appelle hit(nx, nz, profondeur, obstacle)
export function collide(x, z, r, hit) {
  const ci = Math.floor(x / HC), cj = Math.floor(z / HC), seen = new Set();
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
    const c = hash.get(key(i + 2048, j + 2048)); if (!c) continue;
    for (const b of c.b) {
      if (!b.on || seen.has(b)) continue; seen.add(b);
      const px = clamp(x, b.x0, b.x1), pz = clamp(z, b.z0, b.z1); let dx = x - px, dz = z - pz, d = dx * dx + dz * dz;
      if (d >= r * r) continue;
      if (d > 1e-8) { d = Math.sqrt(d); hit(dx / d, dz / d, r - d, b); }
      else { const l = x - b.x0, R = b.x1 - x, t = z - b.z0, u = b.z1 - z, m = Math.min(l, R, t, u); m === l ? hit(-1, 0, l + r, b) : m === R ? hit(1, 0, R + r, b) : m === t ? hit(0, -1, t + r, b) : hit(0, 1, u + r, b); }
    }
    for (const k of c.c) { if (!k.on) continue; const dx = x - k.x, dz = z - k.z, d = Math.hypot(dx, dz); if (d < r + k.r && d > 1e-6) hit(dx / d, dz / d, r + k.r - d, k); }
  }
}
export function pushOut(p, r) { for (let n = 0; n < 2; n++) collide(p.x, p.z, r, (nx, nz, d) => { p.x += nx * d; p.z += nz * d; }); }
// Distance au premier bâtiment le long d'un rayon 3D
export function raycast(o, d, max) {
  let best = max;
  for (const b of boxes) {
    if (!b.on) continue; let t0 = 0, t1 = best, ok = true;
    for (const [p, v, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.h], [o.z, d.z, b.z0, b.z1]]) {
      if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) { ok = false; break; } continue; }
      let a = (lo - p) / v, c = (hi - p) / v; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) { ok = false; break; }
    }
    if (ok) best = t0;
  }
  if (d.y < 0) { const t = (.05 - o.y) / d.y; if (t > 0 && t < best) best = t; }
  return best;
}
const _o = new THREE.Vector3(), _d = new THREE.Vector3();
export function visible(ax, az, bx, bz, y = 1.4) { const l = dist(ax, az, bx, bz); if (l < .1) return true; _o.set(ax, y, az); _d.set((bx - ax) / l, 0, (bz - az) / l); return raycast(_o, _d, l) >= l - .01; }

// --- feux tricolores : 'x' = circulation est-ouest ---
export const lightState = (n, axis, t) => { const p = (t + (n.i * 3 + n.j * 5)) % 16; return axis === 'x' ? (p < 6 ? 2 : p < 7.5 ? 1 : 0) : (p >= 8 && p < 14 ? 2 : p >= 14 && p < 15.5 ? 1 : 0); };

export const world = { gates: [], lotSlots: [], curbSlots: [], blocks: [], places: {}, BX0: BX };

world.uN = { value: 0 }; world.nuit = 0;
export function buildWorld(scene) {
  const T = makeTextures(), R = rng(2024), S = o => new THREE.MeshStandardMaterial(o), vc = { vertexColors: true };
  const M = {
    tour: S({ ...vc, ...T.tour, roughness: 1, metalness: 1, envMapIntensity: 1.35 }), verre: S({ ...vc, ...T.verre, roughness: 1, metalness: 1, envMapIntensity: 1.5 }),
    deco: S({ ...vc, ...T.deco, roughness: 1, metalness: 1, envMapIntensity: 1.3 }), maison: S({ ...vc, ...T.maison, roughness: 1, metalness: 1, envMapIntensity: 1.3 }),
    asphalte: S({ ...T.asphalte, roughness: .82, ...vc }), trottoir: S({ ...T.trottoir, roughness: .88, ...vc }),
    sable: S({ ...T.sable, roughness: 1, ...vc }), pelouse: S({ ...T.pelouse, roughness: 1, ...vc }),
    usure: S({ map: tex(canvas(64, 64, g => { const q = g.createLinearGradient(0, 0, 64, 0); q.addColorStop(0, 'rgba(12,12,13,0)'); q.addColorStop(.5, 'rgba(12,12,13,1)'); q.addColorStop(1, 'rgba(12,12,13,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); })), transparent: true, opacity: .34, roughness: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    uni: S({ ...vc, roughness: .75 }), neon: new THREE.MeshBasicMaterial({ ...vc }), lueur: new THREE.MeshBasicMaterial({ ...vc, map: tex(canvas(128, 128, g => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, '#fff'); q.addColorStop(.35, 'rgb(105,105,105)'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); })), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), peinture: S({ ...vc, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    metal: S({ ...vc, roughness: .3, metalness: .7 }), panneau: S({ color: '#14324a', roughness: .12, metalness: .8 }),
  };
  // Variation à grande échelle : casse la répétition des textures et salit le bas des murs
  for (const k of ['asphalte', 'trottoir', 'sable', 'pelouse', 'tour', 'verre', 'deco', 'maison', 'uni']) M[k].onBeforeCompile = sh => {
    sh.uniforms.uN = world.uN; const fac = ['tour', 'verre', 'deco', 'maison'].includes(k); sh.vertexShader = 'varying vec3 vW;varying vec3 vNg;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vNg=normalMatrix*normal;');
    sh.fragmentShader = `varying vec3 vW;${fac ? 'varying vec3 vNg;' : ''}uniform float uN;float mh(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}float mn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mh(i),mh(i+vec2(1,0)),f.x),mix(mh(i+vec2(0,1)),mh(i+vec2(1,1)),f.x),f.y);}\n` + `
// Pièces simulées derrière les vitres : on suit le regard jusqu'au mur, au sol ou au meuble qu'il touche
vec3 rayon(vec2 q,float n){float ln=floor(q.y/.42),lg=.1+.1*mh(vec2(ln,n)),ps=floor(q.x/lg)+ln*31.,et=fract(q.y/.42),g=mh(vec2(ps,n)),big=mh(vec2(floor(q.x/.7),ln+n));if(q.y>2.5)return vec3(.3,.26,.22);if(fract(q.x/1.4)<.03||et<.07)return vec3(.42,.36,.3);vec3 pr=mix(.5+.5*cos(6.283*(big+vec3(0.,.33,.67))),vec3(.8,.74,.64),.3+.5*g);return et<.3+.5*g&&fract(q.x/lg)>.1?pr*(.55+.4*g)*(.7+.3*smoothstep(.0,.3,et)):vec3(.045,.04,.036);}
vec4 piece(vec3 w,vec3 N,vec2 cell){N=abs(N.x)>abs(N.z)?vec3(sign(N.x),0.,0.):vec3(0.,0.,sign(N.z));vec3 V=normalize(w-cameraPosition),T=normalize(vec3(N.z,0.,-N.x));float H=3.3,L=3.3;vec2 p=vec2(dot(w,T),w.y-.85);vec2 id=floor(p/vec2(L,H)),f=fract(p/vec2(L,H));vec3 o=vec3(f*vec2(L,H),0.),d=vec3(dot(V,T),V.y,max(-dot(V,N),.03));float e=mh(id+cell*7.3),D=3.4+e*1.4;
vec3 t=vec3(((d.x>0.?L:0.)-o.x)/(abs(d.x)<1e-4?1e-4:d.x),((d.y>0.?H:0.)-o.y)/(abs(d.y)<1e-4?1e-4:d.y),D/d.z);float k=min(t.x,min(t.y,t.z));vec3 q=o+d*k,c;float r2=mh(id*1.7+3.1);vec3 wall=mix(vec3(.62,.56,.47),mix(vec3(.38,.5,.52),vec3(.66,.47,.38),step(.5,r2)),step(.45,e));
if(k==t.z){c=wall;vec2 b=abs(q.xy-vec2(L*(.3+.4*r2),1.75))-vec2(.55,.38);if(max(b.x,b.y)<0.)c=mix(vec3(.08),vec3(r2,.35,e),step(max(b.x,b.y),-.05));if(id.y<.5&&id.y>-1.&&r2>.2)c=rayon(q.xy,id.x);else if(q.y<.95&&abs(q.x-L*(.65-.3*r2))<.85)c=mix(vec3(.2,.13,.09),vec3(.42,.3,.24),e);}else if(k==t.y)c=d.y>0.?vec3(.6,.58,.54)+step(abs(fract(q.x/1.65)-.5),.045)*step(.4,q.z)*step(q.z,D-.5)*vec3(5.,4.6,3.9):vec3(.3,.2,.13)*(.8+.3*step(.5,fract(q.x*3.)));else c=id.y<.5&&id.y>-1.&&e>.3?rayon(q.zy,id.x+7.):wall*.7;
c*=mix(1.,.36,q.z/D);float lp=length(q-vec3(L*.5,H-.25,D*.5));return vec4(c*(1.+.9/(1.+lp*lp)),step(id.y<.5?.28:.56,mh(id+cell*3.9+9.)));}
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{vec2 q=vW.xz+vW.y*vec2(.7,.3);float m=mn(q*.09)*.5+mn(q*.31)*.3+mn(q*1.3)*.2;diffuseColor.rgb*=mix(.74,1.2,m);${['tour', 'deco', 'maison', 'uni'].includes(k) ? 'diffuseColor.rgb*=mix(vec3(.72,.69,.64),vec3(1.),smoothstep(.1,2.2+mn(q*.8)*2.,vW.y));' : ''}}`).replace('#include <emissivemap_fragment>', fac ? `#include <emissivemap_fragment>
totalEmissiveRadiance=vec3(0.);{vec3 N0=normalize((vec4(vNg,0.)*viewMatrix).xyz);float gl=smoothstep(.35,.6,metalnessFactor),dc=length(vW-cameraPosition);if(gl>0.&&abs(N0.y)<.5){vec4 pc=piece(vW+N0*.02,N0,floor((vW.xz-N0.xz*1.7)/29.)+.5);float cu=smoothstep(.2,.45,dot(diffuseColor.rgb,vec3(.33)));vec3 lit=mix(vec3(1.,.72,.42),vec3(.95,.9,.8),mh(floor(vW.yy/3.3)));
diffuseColor.rgb=mix(diffuseColor.rgb,mix(pc.rgb*pc.rgb*.3,diffuseColor.rgb*.55,cu),gl);metalnessFactor=mix(metalnessFactor,.12,gl);roughnessFactor=mix(roughnessFactor,.04,gl);totalEmissiveRadiance=mix(pc.rgb,diffuseColor.rgb*1.3,cu)*lit*pc.a*gl*uN*.36;}}` : '#include <emissivemap_fragment>');
  };
  const B = {}; for (const k in M) B[k] = new Batch();
  const W = [1, 1, 1], palms = [], bushes = [], tufts = [], lamps = [], slabs = [];
  const roofC = rgb('#c9c2b4'), white = rgb('#f5f1e8');

  B.asphalte.top(XS[0] - RH, ZS[0] - RH, XS[NX - 1] + RH, ZS[NZ - 1] + RH, 0, W, 12);
  const slab = (x0, z0, x1, z1) => B.trottoir.box(x0, -.6, z0, x1, .15, z1, W);

  // Marquages
  const cream = rgb('#efe9da'), yellow = rgb('#e9b23c');
  for (const e of edges) {
    const a = nodes[e.a], b = nodes[e.b], hz = a.z === b.z, s = (hz ? a.x : a.z) + RH, t = (hz ? b.x : b.z) - RH, c = hz ? a.z : a.x;
    const strip = (u0, u1, v0, v1, col) => hz ? B.peinture.top(u0, c + v0, u1, c + v1, .012, col) : B.peinture.top(c + v0, u0, c + v1, u1, .012, col);
    const wear = (v, wd) => { const A = hz ? [[s - 6, .008, c + v + wd], [t + 6, .008, c + v + wd], [t + 6, .008, c + v - wd], [s - 6, .008, c + v - wd]] : [[c + v - wd, .008, t + 6], [c + v + wd, .008, t + 6], [c + v + wd, .008, s - 6], [c + v - wd, .008, s - 6]]; hz ? B.usure.quad(A[1], A[2], A[3], A[0], W) : B.usure.quad(...A, W); };
    for (const v of [-4.2, -2.6, 2.6, 4.2]) wear(v, .42); wear(3.4, 1.1); wear(-3.4, 1.1);
    for (let k = 0; k < 3; k++) { const u = s + 10 + R() * (t - s - 20), v = R() < .5 ? -1.3 : 1.3, g = new THREE.CylinderGeometry(.42, .42, .02, 20); g.translate(hz ? u : c + v, .006, hz ? c + v : u); B.metal.geo(g, rgb('#4a4743')); }
    for (const v of [-7.75, 7.75]) { const u = s + 14 + R() * 20; hz ? B.metal.box(u, -.1, c + v - .22, u + 1, .012, c + v + .22, rgb('#2b2a28')) : B.metal.box(c + v - .22, -.1, u, c + v + .22, .012, u + 1, rgb('#2b2a28')); }
    for (let u = s + 7; u < t - 8; u += 7) strip(u, u + 3.4, -.1, .1, yellow);
    for (const v of [-5.75, 5.75]) strip(s + 7, t - 7, v - .06, v + .06, cream);
    for (const [u, sg] of [[s + 1, 1], [t - 4, -1]]) { for (let v = -7; v < 7; v += 1.6) strip(u, u + 3, v, v + .8, cream); const v0 = (sg > 0) === hz ? -5.6 : .2; sg > 0 ? strip(u + 4, u + 4.4, v0, v0 + 5.4, cream) : strip(u - 1.4, u - 1, v0, v0 + 5.4, cream); }
    for (let u = s + 16; u < t - 16; u += 7.5) for (const v of [-1, 1]) if (R() < .3) world.curbSlots.push(hz ? { x: u, z: c + v * 6.8, h: v > 0 ? Math.PI / 2 : -Math.PI / 2 } : { x: c + v * 6.8, z: u, h: v > 0 ? Math.PI : 0 });
  }
  // Rues supprimées : on les recouvre
  for (const r of REMOVED) { const [a, b] = r.split('-').map(s => s.split(',').map(Number)); const hz = a[1] === b[1]; const x0 = XS[a[0]], x1 = XS[b[0]], z0 = ZS[a[1]], z1 = ZS[b[1]];
    hz ? (slab(x0 + RH, z0 - RH, x1 - RH, z1 + RH), B.pelouse.top(x0 + RH + 5, z0 - RH - 5, x1 - RH - 5, z1 + RH + 5, .17, W, 9)) : slab(x0 - RH, z0 + RH, x1 + RH, z1 - RH); }

  const uvf = (l, h) => [0, 0, Math.max(1, Math.round(l / 3.3)) / 4, Math.max(1, Math.round(h / 3.3)) / 4];
  function building(mat, x0, z0, x1, z1, h, col, y0 = .15, solid = true) {
    const ground = y0 < 1 && mat !== 'maison' ? 4 : 0;
    if (ground) { B.verre.sides(x0 + .5, y0, z0 + .5, x1 - .5, y0 + ground, z1 - .5, [.75, .75, .75], uvf); B.uni.box(x0 - .4, y0 + ground - .35, z0 - .4, x1 + .4, y0 + ground, z1 + .4, white); }
    B[mat].sides(x0, y0 + ground, z0, x1, h, z1, col, uvf); B.uni.top(x0, z0, x1, z1, h, roofC);
    for (const [a, b, c, d] of [[x0 - .15, z0 - .15, x1 + .15, z0 + .3], [x0 - .15, z1 - .3, x1 + .15, z1 + .15], [x0 - .15, z0, x0 + .3, z1], [x1 - .3, z0, x1 + .15, z1]]) B.uni.box(a, h - .4, b, c, h + .8, d, white);
    if (h > 9) { const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; B.uni.box(mx - 3, h, mz - 2, mx + 2, h + 2.8, mz + 2.5, roofC); B.metal.box(mx + 3, h, mz - 1, mx + 4.6, h + 1.4, mz + 1, [.7, .7, .7]); }
    if (solid) addBox(x0, x1, z0, z1, h);
  }
  function tower(x, z, w, d, h) {
    const kind = R(); const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    const tint = pick([[1, 1, 1], rgb('#fff1dc'), rgb('#e6f1f2'), rgb('#ffe9df')], R);
    if (kind < .55) { building('tour', x0, z0, x1, z1, h, tint); for (let y = 7.4; y < h - 2; y += 3.3) { slabs.push([x, y, z, w * .72, 1, d + 3], [x, y, z, w + 3, 1, d * .55]); } }
    else if (kind < .8) { building('verre', x0, z0, x1, z1, h * .72, W); building('verre', x0 + 4, z0 + 4, x1 - 4, z1 - 4, h, W, h * .72, false); }
    else { // tour ronde
      const r = Math.min(w, d) / 2, n = Math.round(6.283 * r / 3.3), g = new THREE.CylinderGeometry(r, r, h, 40, 1, true), U = g.attributes.uv;
      for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * Math.round(n / 4), U.getY(i) * Math.round(h / 13.2)); g.translate(x, h / 2, z); B.tour.geo(g, tint);
      for (const [rr, y, t] of [[r + .6, h, 1.2], [r + 1, 4.4, .5]]) { const c = new THREE.CylinderGeometry(rr, rr, t, 40); c.translate(x, y, z); B.uni.geo(c, white); }
      addBox(x - r * .8, x + r * .8, z - r * .8, z + r * .8, h); addBox(x - r, x + r, z - r * .45, z + r * .45, h); addBox(x - r * .45, x + r * .45, z - r, z + r, h);
    }
  }
  const NEON = ['#ff3f7f', '#24d6e8', '#ff8a2b', '#a45cff', '#39f0a8'].map(rgb), glow = world.lights = [], hdr = (c, k) => c.map(v => v * k), halo = (x, z, rx, rz, c, y = .19) => B.lueur.quad([x - rx, y, z + rz], [x + rx, y, z + rz], [x + rx, y, z - rz], [x - rx, y, z - rz], c); world.signs = [];
  const NAMES = ['HÔTEL MARÉE', 'BAR SIROCCO', 'LE PÉLICAN', 'LAGON CLUB', 'CINÉ CORAIL', 'MOTEL ALIZÉ', 'CHEZ OCÉANE', 'DANCING 88']; let nn = 0;
  function neonFront(x0, z0, x1, z1, h, face) { // tubes le long de la façade, enseigne et lueur au sol
    const c = pick(NEON, R), c2 = pick(NEON, R), H = hdr(c, 5), H2 = hdr(c2, 5), t = .055; if (face === 'e') { const x = x1 + .2; B.neon.box(x, 4.3, z0 + .3, x + t, 4.3 + t, z1 - .3, H); B.neon.box(x, h + .25, z0, x + t, h + .25 + t, z1, H2); for (const z of [z0 + .3, z1 - .3]) B.neon.box(x, 4.3, z, x + t, h + .25, z + t, H2); halo(x + 3, (z0 + z1) / 2, 7, (z1 - z0) * .62, hdr(c, .5)); glow.push({ x: x + 2, y: 4.6, z: (z0 + z1) / 2, c: new THREE.Color(...c), k: 1.3 }); }
    else { const s = face === 's' ? 1 : -1, z = s > 0 ? z1 + .2 : z0 - .2; B.neon.box(x0 + .3, 4.3, z, x1 - .3, 4.3 + t, z + t, H); B.neon.box(x0, h + .25, z, x1, h + .25 + t, z + t, H2); halo((x0 + x1) / 2, z + s * 3, (x1 - x0) * .62, 7, hdr(c, .4)); glow.push({ x: (x0 + x1) / 2, y: 4.6, z: z + s * 2, c: new THREE.Color(...c), k: 1.1 }); }
    if (nn % 2 === 0 || face === 'e') world.signs.push({ t: NAMES[nn % NAMES.length], c, x: face === 'e' ? x1 + 2.5 : (x0 + x1) / 2, y: 6.3, z: face === 'e' ? (z0 + z1) / 2 : face === 's' ? z1 + .5 : z0 - .5, s: face === 'e' ? .48 : 1, ry: face === 'e' ? 0 : face === 's' ? 0 : Math.PI }); nn++;
  }
  const palm = (x, z, h = 8 + R() * 5) => { palms.push([x, z, h, R() * 6.28]); addCircle(x, z, .28); };
  const bush = (x, z, s = 1) => bushes.push([x, z, s * (.8 + R() * .6)]);
  const hedge = (x0, z0, x1, z1) => { const l = dist(x0, z0, x1, z1), n = Math.ceil(l / 1.5); for (let i = 0; i <= n; i++) bush(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, .85); };
  const tints = ['#ffe3c4', '#ffd2bd', '#cfe9e0', '#fff4e2', '#f7cfc6', '#d8e6ee', '#ffe8a9'].map(rgb);
  const awn = ['#e4644b', '#1f8f8b', '#f0b13f', '#2f6d9b'].map(rgb);

  function parking(x0, z0, x1, z1) {
    B.asphalte.top(x0, z0, x1, z1, .165, [.92, .92, .95], 12);
    const gz = (z0 + z1) / 2, wall = (a, b, c, d) => { B.uni.box(a, .15, b, c, 1.25, d, rgb('#e8dcc6')); addBox(a, c, b, d, 1.25); };
    wall(x0, z0, x1, z0 + .4); wall(x0, z1 - .4, x1, z1);
    for (const [wx, s] of [[x0, -1], [x1 - .4, 1]]) {
      wall(wx, z0, wx + .4, gz - 7.5); wall(wx, gz + 7.5, wx + .4, z1);
      // îlot central, guérite et deux bras
      B.trottoir.box(wx - 2, .15, gz - .9, wx + 2.4, .35, gz + .9); B.uni.box(wx - .8, .35, gz - .65, wx + 1.2, 2.5, gz + .65, rgb('#f7efe0')); B.panneau.sides(wx - .82, 1.2, gz - .5, wx + 1.22, 2.1, gz + .5, W); B.uni.box(wx - 1.1, 2.5, gz - .95, wx + 1.5, 2.65, gz + .95, rgb('#e4644b')); addBox(wx - .8, wx + 1.2, gz - .65, gz + .65, 2.6);
      for (const side of [-1, 1]) world.gates.push({ x: wx + .2, z: gz + side * .95, side, open: 0, broken: false });
      asphaltRamp(s > 0 ? wx : wx - 5.2, gz - 7.3, s > 0 ? wx + 5.6 : wx + .4, gz + 7.3);
    }
    for (let row = 0; row < 2; row++) for (let x = x0 + 12; x < x1 - 13; x += 3) {
      const z = row ? z1 - 4 : z0 + 4; B.peinture.top(x - .06, z - 2.6, x + .06, z + 2.6, .175, cream);
      if (x + 3 < x1 - 12) { world.lotSlots.push({ x: x + 1.5, z, h: row ? Math.PI : 0 }); }
    }
    for (const z of [z0 + 4, z1 - 4]) { B.panneau.box(x0 + 11, 3.5, z - 2.8, x1 - 12, 3.62, z + 2.8); for (let x = x0 + 12; x < x1 - 12; x += 12) { const w = z < gz ? z - 3 : z + 3; B.metal.box(x - .1, .15, w - .1, x + .1, 3.5, w + .1, white); addCircle(x, w, .15); } }
    for (let k = 0; k < 5; k++) { palm(x0 + 2.5, z0 + 5 + k * 3.4); palm(x1 - 2.5, z1 - 5 - k * 3.4); }
    hedge(x0 + 2, z0 + 1.5, x0 + 9, z0 + 1.5); hedge(x1 - 9, z1 - 1.5, x1 - 2, z1 - 1.5);
  }
  const asphaltRamp = (a, b, c, d) => B.asphalte.top(a, b, c, d, .17, [.92, .92, .95], 12);

  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const t = CELLS[j][i], x0 = XS[i] + RH, x1 = XS[i + 1] - RH, z0 = ZS[j] + RH, z1 = ZS[j + 1] - RH;
    slab(x0, z0, x1, z1); world.blocks.push({ i, j, t, x0, x1, z0, z1 });
    const a = x0 + 5, b = x1 - 5, c = z0 + 5, d = z1 - 5, w = b - a, h = d - c;
    // arbres et lampadaires le long des trottoirs
    for (let x = x0 + 9; x < x1 - 6; x += 15) for (const z of [z0 + 1.2, z1 - 1.2]) (Math.round((x - x0) / 15) % 2 ? lamps.push([x, z, z < (z0 + z1) / 2 ? Math.PI : 0]) : palm(x, z));
    for (let z = z0 + 14; z < z1 - 10; z += 15) for (const x of [x0 + 1.2, x1 - 1.2]) if (!(t === 'K' && Math.abs(z - (z0 + z1) / 2) < 10)) (Math.round((z - z0) / 15) % 2 ? palm(x, z) : lamps.push([x, z, x < (x0 + x1) / 2 ? -Math.PI / 2 : Math.PI / 2]));
    if (t === 'K') { parking(a, c, b, d); continue; }
    if (t === 'P') {
      for (let k = 0; k < 420; k++) { const x = a + R() * w, z = c + R() * h; if (Math.abs(x - (a + b) / 2) > 2 && Math.abs(z - (c + d) / 2) > 2) tufts.push([x, z]); }
      B.pelouse.top(a, c, b, d, .17, W, 9); const mx = (a + b) / 2, mz = (c + d) / 2;
      B.trottoir.top(mx - 1.6, c, mx + 1.6, d, .18, [1, .93, .8]); B.trottoir.top(a, mz - 1.6, b, mz + 1.6, .18, [1, .93, .8]);
      const f = new THREE.CylinderGeometry(6, 6.3, .7, 32); f.translate(mx, .5, mz); B.uni.geo(f, white); const f2 = new THREE.CylinderGeometry(5.5, 5.5, .1, 32); f2.translate(mx, .82, mz); B.panneau.geo(f2); addBox(mx - 5, mx + 5, mz - 5, mz + 5, .9);
      for (let k = 0; k < 20; k++) { const x = a + 3 + R() * (w - 6), z = c + 3 + R() * (h - 6); if (Math.abs(x - mx) > 4 && Math.abs(z - mz) > 4) { R() < .6 ? palm(x, z, 7 + R() * 7) : bush(x, z, 1.7); } }
      continue;
    }
    if (t === 'M') {
      const col = tints[0], mz = (c + d) / 2; for (const [u0, u1, k] of [[a, a + w * .3, 0], [a + w * .35, a + w * .65, 1], [a + w * .7, b, 2]]) {
        building('deco', u0, c, u1, c + 20, 9 + k * 3, tints[k + 1]); B.uni.box(u0 + 1, 3.3, c + 20, u1 - 1, 3.5, c + 22.5, awn[k]);
        building('maison', u0, d - 18, u1, d, 8.5, tints[k + 3]); B.uni.box(u0 + 1, 3, d - 20.2, u1 - 1, 3.2, d - 18, awn[(k + 2) % 4]);
      }
      for (let x = a + 6; x < b; x += 14) palm(x, mz); continue;
    }
    B.pelouse.top(a, c, b, d, .165, W, 9); if (t !== 'D') for (let k = 0; k < 170; k++) tufts.push([a + R() * w, c + R() * h]);
    const size = t === 'T' ? 44 : t === 'D' ? 27 : 21, nx = Math.max(1, Math.round(w / size)), nz = Math.max(1, Math.round(h / size)), lw = w / nx, lh = h / nz;
    for (let p = 0; p < nx; p++) for (let q = 0; q < nz; q++) {
      const cx = a + (p + .5) * lw, cz = c + (q + .5) * lh, inner = p > 0 && p < nx - 1 && q > 0 && q < nz - 1;
      if (t === 'T') { if ((p + q) % 2 && R() < .5) { // piscine et jardin
          B.trottoir.top(cx - 13, cz - 9, cx + 13, cz + 9, .18, [1, .97, .9]); B.panneau.box(cx - 8, .15, cz - 4, cx + 8, .2, cz + 4); for (let k = 0; k < 6; k++) palm(cx - 11 + k * 4.4, cz + (k % 2 ? 7.5 : -7.5)); building('maison', cx + 10, cz - 6, cx + 14, cz + 6, 4, tints[k2(R)]);
        } else tower(cx, cz, Math.min(lw - 11, 25 + R() * 6), Math.min(lh - 11, 22 + R() * 6), 38 + R() * 62);
        hedge(cx - lw / 2 + 2, cz - lh / 2 + 1.5, cx + lw / 2 - 2, cz - lh / 2 + 1.5); continue; }
      if (inner) { palm(cx, cz); palm(cx + 5, cz + 3); bush(cx - 4, cz, 1.6); continue; }
      const ww = lw - (t === 'D' ? 2.4 : 5), dd = lh - (t === 'D' ? 2.4 : 5), hh = t === 'D' ? 11 + Math.floor(R() * 4) * 3.3 : 4 + Math.floor(R() * 2) * 3.3 + 3, col = pick(tints, R);
      building(t === 'D' ? 'deco' : 'maison', cx - ww / 2, cz - dd / 2, cx + ww / 2, cz + dd / 2, hh, col);
      if (t === 'D') { const y = hh + 3 + R() * 3; B.uni.box(cx - .9, 4, cz - dd / 2 - .8, cx + .9, y, cz - dd / 2, white); B.uni.box(cx - .9, 4, cz + dd / 2, cx + .9, y, cz + dd / 2 + .8, white); if (i === 5 && p === nx - 1) neonFront(cx - ww / 2, cz - dd / 2, cx + ww / 2, cz + dd / 2, hh, 'e'); else if (q === nz - 1 && R() < .6) neonFront(cx - ww / 2, cz - dd / 2, cx + ww / 2, cz + dd / 2, hh, 's'); else if (q === 0 && R() < .6) neonFront(cx - ww / 2, cz - dd / 2, cx + ww / 2, cz + dd / 2, hh, 'n'); const s = pick(awn, R); B.uni.box(cx - ww / 2 + 1, 3.5, cz - dd / 2 - 1.1, cx + ww / 2 - 1, 3.7, cz + dd / 2 + 1.1, s); }
      else { bush(cx - ww / 2 - .8, cz - dd / 2 - .8); bush(cx + ww / 2 + .8, cz + dd / 2 + .8); }
    }
  }
  // Ceinture extérieure
  slab(X0, Z0, XS[0] - RH, Z1); slab(XS[0] - RH, Z0, BX, ZS[0] - RH); slab(XS[0] - RH, ZS[NZ - 1] + RH, BX, Z1); slab(XS[NX - 1] + RH, ZS[0] - RH, BX, ZS[NZ - 1] + RH);
  const ring = (x0, z0, x1, z1) => { const n = Math.floor(Math.max(x1 - x0, z1 - z0) / 34), v = z1 - z0 > x1 - x0; B.pelouse.top(x0, z0, x1, z1, .165, W, 9);
    for (let k = 0; k < n; k++) { const u = (k + .5) / n, cx = v ? (x0 + x1) / 2 : x0 + u * (x1 - x0), cz = v ? z0 + u * (z1 - z0) : (z0 + z1) / 2; R() < .28 ? tower(cx, cz, 23, 23, 34 + R() * 45) : building(R() < .5 ? 'deco' : 'maison', cx - 10, cz - 10, cx + 10, cz + 10, 7.3 + Math.floor(R() * 4) * 3.3, pick(tints, R)); v ? palm(cx - 14, cz + 15) : palm(cx + 15, cz - 14); } };
  ring(X0 + 4, Z0 + 4, XS[0] - RH - 5, Z1 - 4); ring(XS[0] + 10, Z0 + 4, XS[NX - 1] - 10, ZS[0] - RH - 5); ring(XS[0] + 10, ZS[NZ - 1] + RH + 5, XS[NX - 1] - 10, Z1 - 4);
  for (const [a, b, c, d] of [[X0 - .8, X0, Z0, Z1], [X0, XMAX, Z0 - .8, Z0], [X0, XMAX, Z1, Z1 + .8]]) { B.uni.box(a, -3, c, Math.min(b, BX + 30), 1.1, d, rgb('#e8dcc6')); addBox(a, b, c, d, 1.1); }

  // Plage, promenade et jetée
  const beach = new Batch(); for (const [t0, t1] of [[0, 25], [25, 50], [50, 75], [75, 120]]) { const g = t => t < 50 ? .15 - .015 * t : -.6 - .06 * (t - 50), wet = t0 >= 50 ? [.72, .68, .6] : W;
    beach.quad([BX + t0, g(t0), Z1], [BX + t1, g(t1), Z1], [BX + t1, g(t1), Z0], [BX + t0, g(t0), Z0], wet, [t0 / 9, 0, t1 / 9, (Z1 - Z0) / 9]); }
  for (let z = Z0 + 12; z < Z1 - 8; z += 11) { palm(BX - 1.5, z); if (R() < .5) palm(BX + 8 + R() * 12, z + 4); if (Math.round(z / 11) % 3 === 0) lamps.push([BX - 8.5, z + 5, -Math.PI / 2]); }
  const um = ['#e4644b', '#1f8f8b', '#f0b13f', '#ffffff', '#2f6d9b'].map(rgb);
  for (let z = Z0 + 20; z < Z1 - 20; z += 9) for (const t of [18, 28, 38]) if (R() < .55) { const x = BX + t + R() * 4, y = .15 - .015 * t, c = pick(um, R); B.metal.box(x - .03, y, z - .03, x + .03, y + 2.3, z + .03, white);
    const g = new THREE.ConeGeometry(1.5, .55, 10); g.translate(x, y + 2.35, z); B.uni.geo(g, c); B.uni.box(x + .6, y + .05, z - 1, x + 1.4, y + .3, z + 1, pick(um, R)); addCircle(x, z, .1); }
  for (const z of [-150, 50, 215]) { const x = BX + 34; B.uni.box(x - 1.8, 1.6, z - 1.8, x + 1.8, 1.8, z + 1.8, white); B.uni.box(x - 1.3, 1.8, z - 1.3, x + 1.3, 3.9, z + 1.3, rgb('#58b8ac')); B.uni.box(x - 1.9, 3.9, z - 1.9, x + 1.9, 4.1, z + 1.9, rgb('#e4644b')); for (const p of [-1.4, 1.4]) for (const q of [-1.4, 1.4]) B.uni.box(x + p - .1, -.6, z + q - .1, x + p + .1, 1.6, z + q + .1, white); addBox(x - 1.5, x + 1.5, z - 1.5, z + 1.5, 4); }
  // Collines et immeubles lointains, de l'autre côté de la baie
  for (let k = 0; k < 46; k++) { const a = Math.PI * (.55 + k / 46 * 1.02), r = 640 + R() * 120, x = Math.sin(a) * -r * .3 + Math.cos(a) * r, z = Math.sin(a) * -r * (k % 2 ? 1 : -1) * .9, h = 30 + R() * 90, w = 16 + R() * 14; if (Math.abs(z) > 420 || x < -480) B.tour.sides(x - w, -2, z - w, x + w, h, z + w, [.85, .9, .95], uvf); }

  // Lieux nommés : point d'interaction sur le trottoir + enseigne
  const P = world.places, m = 3.6 + RH;
  P.armurerie = { x: (XS[3] + XS[4]) / 2, z: ZS[4] + m, name: 'Comptoir Vega', col: '#f0b13f', icon: 'A' };
  P.garage = { x: XS[2] + m, z: (ZS[4] + ZS[5]) / 2, name: 'Atelier Pinceau', col: '#58d0c0', icon: 'G' };
  P.vol = { x: XS[1] + m, z: ZS[2] + 40, name: 'Ines Karou', col: '#ff8a5c', icon: 'V' };
  P.livraison = { x: (XS[4] + XS[5]) / 2 + 9, z: ZS[1] + m, name: 'Baptiste Olivar', col: '#ffd76a', icon: 'L' };
  P.fuite = { x: XS[6] - m, z: ZS[4] + 46, name: 'Sable', col: '#b9a2ff', icon: 'F' };
  P.hopital = { x: XS[2] - m, z: ZS[3] - 40, name: 'Clinique du Port', col: '#fff', icon: '+' };
  P.commissariat = { x: XS[4] - m, z: ZS[2] - 45, name: 'Garde urbaine', col: '#8ec5ff', icon: 'P' };
  P.depart = { x: XS[6] - m, z: 62, name: 'Départ' };
  const sign = (text, x, y, z, ry, bg) => { const t = tex(canvas(1024, 192, g => { g.fillStyle = bg; g.fillRect(0, 0, 1024, 192); g.fillStyle = '#fff3dc'; g.font = '700 118px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 100, 960); })); const s = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), new THREE.MeshStandardMaterial({ map: t, roughness: .5, side: 2 })); s.position.set(x, y, z); s.rotation.y = ry; scene.add(s); };
  sign('COMPTOIR VEGA', P.armurerie.x, 5.4, ZS[4] + RH + 4.7, Math.PI, '#b9412c'); sign('ATELIER PINCEAU', XS[2] + RH + 4.7, 5.4, P.garage.z, -Math.PI / 2, '#157a76');

  for (const [x, z, a] of lamps) { const lx = x + Math.sin(a) * 1.85, lz = z + Math.cos(a) * 1.85; halo(lx, lz, 6.5, 6.5, [.5, .31, .13], .2); B.neon.box(lx - .13, 6.44, lz - .3, lx + .13, 6.475, lz + .3, [4.5, 3, 1.5]); glow.push({ x: lx, y: 6.2, z: lz, c: new THREE.Color('#ffb566'), k: 1 }); }
  const signM = world.signs.map(o => { const t = tex(canvas(1024, 256, g => { const h = '#' + new THREE.Color(...o.c).getHexString(); g.font = '400 128px Shrikhand, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.shadowColor = h; g.strokeStyle = h; g.lineWidth = 9; for (const b of [46, 20]) { g.shadowBlur = b; g.strokeText(o.t, 512, 132, 900); } g.shadowBlur = 0; g.lineWidth = 3; g.strokeStyle = '#fff6ee'; g.strokeText(o.t, 512, 132, 900); })); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }); for (const a of [0, Math.PI]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(9.6 * o.s, 2.4 * o.s), m); q.position.set(o.x, o.y, o.z); q.rotation.y = o.ry + a; scene.add(q); } return m; });
  // Faisceaux des lampadaires dans l'air humide
  const cg = new THREE.CylinderGeometry(.16, 3.1, 6.2, 28, 1, true); cg.translate(0, 3.35, 0); const cm = world.faisceaux = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying float h,f;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vec3 n=normalize(vec3(position.x,0.,position.z)),v=cameraPosition-w.xyz;f=abs(dot(n.xz,normalize(v.xz)));h=clamp((position.y-.25)/6.2,0.,1.);gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: 'varying float h,f;uniform float k;void main(){float a=pow(f,2.2)*(.05*h*h+.5*pow(h,9.))*k;gl_FragColor=vec4(vec3(1.,.66,.34)*a,1.);}' }); const ci = new THREE.InstancedMesh(cg, cm, lamps.length), cmx = new THREE.Matrix4(); lamps.forEach(([x, z, a], i) => ci.setMatrixAt(i, cmx.makeTranslation(x + Math.sin(a) * 1.85, 0, z + Math.cos(a) * 1.85))); ci.frustumCulled = false; ci.renderOrder = 3; scene.add(ci);
  world.night = k => { world.uN.value = k; cm.uniforms.k.value = world.nuit; ci.visible = world.nuit > .02; M.neon.color.setScalar(.12 + k * .88); M.lueur.color.setScalar(k * .8 * (.35 + .65 * world.nuit)); for (const m of signM) m.color.setScalar(.7 + k * 3.2); };
  // Assemblage
  M.sable.side = THREE.DoubleSide;
  for (const k in B) if (B[k].p.length) { const me = new THREE.Mesh(B[k].build(), M[k]); me.receiveShadow = true; me.castShadow = !['asphalte', 'peinture', 'pelouse', 'usure', 'neon', 'lueur'].includes(k); scene.add(me); }
  const be = new THREE.Mesh(beach.build(), M.sable); be.receiveShadow = true; scene.add(be);
  const mat4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  // Décor répété, rangé par quartiers : seuls ceux que la caméra voit sont dessinés
  world.cells = [];
  const cells = (geo, mat, list, f, o = {}) => { const C = 110, by = {}; for (const a of list) (by[Math.floor(a[0] / C) + '/' + Math.floor(a[o.z ?? 1] / C)] ||= []).push(a); for (const k in by) { const im = new THREE.InstancedMesh(geo, mat, by[k].length); by[k].forEach((a, i) => { f(a, i); im.setMatrixAt(i, mat4.compose(v, q.setFromEuler(e), s)); }); im.castShadow = o.shadow ?? true; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); world.cells.push({ im, near: geo, far: o.far, max: o.max || 1e9, c: im.boundingSphere }); } };
  world.cull = p => { for (const { im, near, far, max, c } of world.cells) { const d = Math.hypot(p.x - c.center.x, p.z - c.center.z) - c.radius; im.visible = d < max; if (far) im.geometry = d > 45 ? far : near; } };
  const inst = (geo, mat, list, f, shadow = true) => { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((o, i) => { f(o, i); im.setMatrixAt(i, mat4.compose(v, q.setFromEuler(e), s)); }); im.castShadow = im.receiveShadow = shadow; im.frustumCulled = false; scene.add(im); return im; };
  cells(new THREE.BoxGeometry(1, .28, 1), S({ color: '#fbf8f0', roughness: .8 }), slabs, o => { v.set(o[0], o[1], o[2]); e.set(0, 0, 0); s.set(o[3], o[4], o[5]); }, { z: 2 });
  // Palmiers
  const tr = new THREE.CylinderGeometry(.17, .3, 1, 8, 8), tp = tr.attributes.position; for (let i = 0; i < tp.count; i++) { const y = tp.getY(i) + .5; tp.setXYZ(i, tp.getX(i) + y * y * .9, y, tp.getZ(i)); } tr.computeVertexNormals();
  const bark = tex(canvas(32, 256, g => { g.fillStyle = '#8d7a62'; g.fillRect(0, 0, 32, 256); for (let y = 0; y < 256; y += 9) { g.fillStyle = y % 2 ? '#6d5b47' : '#a8957a'; g.fillRect(0, y, 32, 4); } }));
  cells(tr, S({ ...T.ecorce, roughness: 1 }), palms, o => { v.set(o[0], .1, o[1]); e.set(0, o[3], 0); s.set(1, o[2], 1); });
  const palme = (n, N) => { const fr = new Batch(); for (let j = 0; j < n; j++) { const k = Math.floor(j * 30 / n); const a = k * 2.399, up = 1.15 - k * .083, L = 3.1 + (k % 4) * .3, dead = k > 24; let prev = null;
    for (let i = 0; i <= N; i++) { const t = i / N, r = L * t * Math.cos(up * .75), y = L * (Math.sin(up) * t * .75 - t * t * .62), w = .66 * (dead ? .7 : 1) * (n < 30 ? 1.35 : 1), c = [Math.cos(a), Math.sin(a)], pts = [[r * c[0] - w * c[1], y - .3, r * c[1] + w * c[0]], [r * c[0], y, r * c[1]], [r * c[0] + w * c[1], y - .3, r * c[1] - w * c[0]]];
      if (prev) { const t0 = (i - 1) / N, sh = (.5 + .5 * t) * (1 - k * .012), col = dead ? [1.5 * sh, .95 * sh, .8 * sh] : [sh, sh, sh]; fr.quad(prev[0], prev[1], pts[1], pts[0], col, [0, t0, .5, t]); fr.quad(prev[1], prev[2], pts[2], pts[1], col, [.5, t0, 1, t]); // uv : u en travers, v le long
      } prev = pts; } } return fr.build(); };
  const leaf = S({ map: T.palme, alphaTest: .35, alphaToCoverage: true, side: 2, roughness: .62, vertexColors: true });
  world.wind = { value: 0 };
  leaf.onBeforeCompile = sh => { sh.uniforms.uT = world.wind; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat wd=length(position.xz);transformed.y+=sin(uT*1.6+instanceMatrix[3][0]*.3+position.x*.8)*.045*wd;transformed.x+=sin(uT*1.1+instanceMatrix[3][2]*.2)*.03*wd;'); };
  cells(palme(30, 5), leaf, palms, o => { v.set(o[0] + Math.cos(o[3]) * .9, o[2] + .05, o[1] - Math.sin(o[3]) * .9); e.set(0, o[3] * 2, 0); s.setScalar(.95 + o[2] * .025); }, { far: palme(15, 3) });
  // Buissons : amas de feuilles, éclairés comme un volume
  const bb = new Batch(), vn = new THREE.Vector3(), vu = new THREE.Vector3(), vr = new THREE.Vector3();
  for (let k = 0; k < 46; k++) { const y = 1 - k / 46 * 1.45, r = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.399; vn.set(Math.cos(a) * r, y, Math.sin(a) * r).normalize(); vr.set(Math.sin(k * 5.1), Math.sin(k * 3.3) * .6, Math.cos(k * 4.7)).cross(vn).normalize(); vu.crossVectors(vn, vr); const n = [vn.x, vn.y * .8 + .25, vn.z], q = .5, z = .62 + (k % 3) * .1, P4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const l = i * j * .12; return [vn.x * (z + l) + (vr.x * i + vu.x * j) * q, vn.y * (z + l) * .8 + (vr.y * i + vu.y * j) * q, vn.z * (z + l) + (vr.z * i + vu.z * j) * q]; }), sh = .5 + .5 * clamp(vn.y + .45, 0, 1), c = [sh, sh, sh]; bb.tri(P4[0], P4[1], P4[2], c, [0, 0, 1, 0, 1, 1], [n, n, n]); bb.tri(P4[0], P4[2], P4[3], c, [0, 0, 1, 1, 0, 1], [n, n, n]); }
  cells(bb.build(), S({ map: T.feuille, alphaTest: .4, alphaToCoverage: true, side: 2, roughness: .8, vertexColors: true }), bushes, o => { v.set(o[0], .5 * o[2], o[1]); e.set(0, o[0] * 3, 0); s.setScalar(o[2] * 1.05); }, { shadow: false, max: 170 });
  const gb = new Batch(), up3 = [[0, 1, 0], [0, 1, 0], [0, 1, 0]]; for (const a of [0, 1.05, 2.1]) { const x = Math.cos(a) * .42, z = Math.sin(a) * .42, A = [-x, 0, -z], C = [x, 0, z], D2 = [x, .36, z], E = [-x, .36, -z]; gb.tri(A, C, D2, W, [0, 0, 1, 0, 1, 1], up3); gb.tri(A, D2, E, W, [0, 0, 1, 1, 0, 1], up3); gb.tri(C, A, E, W, [1, 0, 0, 0, 0, 1], up3); gb.tri(C, E, D2, W, [1, 0, 0, 1, 1, 1], up3); }
  cells(gb.build(), S({ map: T.herbe, alphaTest: .35, alphaToCoverage: true, roughness: 1, vertexColors: true }), tufts, o => { v.set(o[0], .16, o[1]); e.set(0, o[0] * 7, 0); s.setScalar(.7 + (o[1] * 13 % 1 + 1) % 1 * .6); }, { shadow: false, max: 70 });
  // Lampadaires cassables
  const lb = new Batch(); lb.box(-.07, 0, -.07, .07, 6.4, .07, rgb('#3e5257')); lb.beam([0, 6.3, 0], [0, 6.6, 1.9], .09, .09, rgb('#3e5257')); lb.box(-.16, 6.48, 1.4, .16, 6.6, 2.3, rgb('#e9e4d4'));
  const lm = inst(lb.build(), M.metal, lamps, o => { v.set(o[0], .1, o[1]); e.set(0, o[2], 0); s.set(1, 1, 1); });
  world.breakProp = (p, dx, dz) => { mat4.compose(v.set(p.x, .15, p.z), q.setFromAxisAngle(new THREE.Vector3(dz, 0, -dx).normalize(), 1.5), s.set(1, 1, 1)); lm.setMatrixAt(p.idx, mat4); lm.instanceMatrix.needsUpdate = true; };
  lamps.forEach((o, i) => { const p = { x: o[0], z: o[1], idx: i }; addCircle(o[0], o[1], .12, p); });
  // Feux
  const poles = [], heads = []; for (const n of nodes) for (const [sx, sz, ax] of [[-1, 1, 'z'], [1, -1, 'z'], [1, 1, 'x'], [-1, -1, 'x']]) { if (n.adj.length < 3) continue; const x = n.x + sx * (RH + .7), z = n.z + sz * (RH + .7); poles.push([x, z, ax === 'z' ? -sx * Math.PI / 2 : sz > 0 ? Math.PI : 0]); heads.push({ n, ax, x: ax === 'z' ? x - sx * 4 : x, z: ax === 'x' ? z - sz * 4 : z }); }
  const pb = new Batch(); pb.box(-.08, 0, -.08, .08, 5.6, .08, rgb('#3e5257')); pb.box(-.06, 5.4, 0, .06, 5.52, 4.2, rgb('#3e5257')); pb.box(-.2, 4.8, 3.8, .2, 5.9, 4.2, rgb('#23363b'));
  inst(pb.build(), M.metal, poles, o => { v.set(o[0], .1, o[1]); e.set(0, o[2], 0); s.set(1, 1, 1); }); poles.forEach(o => addCircle(o[0], o[1], .12));
  const hm = inst(new THREE.SphereGeometry(.27, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), heads, o => { v.set(o.x, 5.4, o.z); e.set(0, 0, 0); s.set(1, 1, 1); }, false);
  const lc = ['#ff3b2f', '#ffb020', '#25d07a'].map(c => new THREE.Color(c)); heads.forEach((_, i) => hm.setColorAt(i, lc[0]));
  world.updateLights = t => { heads.forEach((o, i) => hm.setColorAt(i, lc[lightState(o.n, o.ax, t)])); hm.instanceColor.needsUpdate = true; };
  // Barrières de parking
  for (const g of world.gates) {
    const b = new Batch(); for (let k = 0; k < 6; k++) b.box(-.06, -.07, k * 1.05, .06, .07, (k + 1) * 1.05, k % 2 ? rgb('#e4644b') : white); b.box(-.18, -1, -.2, .18, .2, .15, rgb('#f0b13f'));
    g.pivot = new THREE.Group(); g.pivot.position.set(g.x, 1.15, g.z); g.pivot.rotation.y = g.side > 0 ? 0 : Math.PI; g.arm = new THREE.Mesh(b.build(), M.uni); g.arm.castShadow = true; g.pivot.add(g.arm); scene.add(g.pivot);
    g.box = addBox(g.x - .15, g.x + .15, Math.min(g.z, g.z + g.side * 6.3), Math.max(g.z, g.z + g.side * 6.3), 1.3); g.box.gate = g;
  }
  // Mer
  const nA = T.eau; nA.repeat.set(60, 60);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), S({ color: '#1b9aa3', roughness: .12, metalness: .12, normalMap: nA, normalScale: new THREE.Vector2(.55, .55), transparent: true, opacity: .9, envMapIntensity: 1.1 })); sea.rotation.x = -Math.PI / 2; sea.position.set(300, SEA, 0); scene.add(sea);
  const deep = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshBasicMaterial({ color: '#0e5563' })); deep.rotation.x = -Math.PI / 2; deep.position.y = -4.6; scene.add(deep);
  const foamT = tex(canvas(256, 64, g => { for (let x = 0; x < 256; x += 3) { const y = 32 + Math.sin(x / 256 * 12.566) * 9 + Math.sin(x / 256 * 31.4) * 4; g.fillStyle = `rgba(255,255,255,${.5 + R() * .5})`; g.fillRect(x, y, 4, 3 + R() * 7); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y, 4, 22); } })); foamT.repeat.set((Z1 - Z0) / 28, 1);
  const foam = [0, 1].map(k => { const f = new THREE.Mesh(new THREE.PlaneGeometry(Z1 - Z0, 5), new THREE.MeshBasicMaterial({ map: foamT, transparent: true, depthWrite: false })); f.rotation.set(-Math.PI / 2, 0, Math.PI / 2); f.position.y = SEA + .03 + k * .01; scene.add(f); return f; });
  world.update = (dt, t, cars) => {
    world.wind.value = t; nA.offset.set(t * .006, t * .011);
    foam.forEach((f, k) => { const p = (t * .13 + k * .5) % 1; f.position.x = BX + 68 - p * 13; f.material.opacity = Math.sin(p * Math.PI) * .85; });
    for (const g of world.gates) { if (g.broken) continue; let near = false; for (const c of cars) if (Math.abs(c.x - g.x) < 10 && Math.abs(c.z - g.z - g.side * 3) < 5 && Math.hypot(c.vx, c.vz) > .3) near = true;
      g.open = clamp(g.open + (near ? dt * 1.1 : -dt * .7), 0, 1); g.arm.rotation.x = -g.open * 1.4; g.box.on = g.open < .6; }
  };
  world.mapCanvas = drawMap();
  return world;
}
const k2 = R => Math.floor(R() * 7);

// Plan de la ville (2 px / m) partagé par la mini-carte et la grande carte
export const MS = 2, MX = X0 - 60, MZ = Z0 - 60;
function drawMap() {
  return canvas((XMAX + 60 - MX) * MS, (Z1 + 60 - MZ) * MS, (g, W, H) => {
    const r = (x0, z0, x1, z1, c) => { g.fillStyle = c; g.fillRect((x0 - MX) * MS, (z0 - MZ) * MS, (x1 - x0) * MS, (z1 - z0) * MS); };
    g.fillStyle = '#17616b'; g.fillRect(0, 0, W, H); r(X0, Z0, BX, Z1, '#24474c'); r(BX, Z0, BX + 55, Z1, '#cdb684');
    for (const b of world.blocks) if (b.t === 'P') r(b.x0, b.z0, b.x1, b.z1, '#3c6b4a'); else if (b.t === 'K') r(b.x0 + 5, b.z0 + 5, b.x1 - 5, b.z1 - 5, '#51737a');
    for (const b of boxes) if (b.h > 3) r(b.x0, b.z0, b.x1, b.z1, '#35606a');
    for (const e of edges) { const a = nodes[e.a], b = nodes[e.b]; r(a.x - RH, a.z - RH, b.x + RH, b.z + RH, '#a9c4c0'); }
  });
}
