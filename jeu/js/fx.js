import { THREE } from './util.js';
// Particules (fumée, étincelles, poussière) et traçantes de tir
const N = 500; let i = 0; const P = [];
let geo, pos, col, siz; const tracers = [];
export function initFx(scene) {
  geo = new THREE.BufferGeometry(); pos = new Float32Array(N * 3); col = new Float32Array(N * 4); siz = new Float32Array(N);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('col', new THREE.BufferAttribute(col, 4)); geo.setAttribute('siz', new THREE.BufferAttribute(siz, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute vec4 col;attribute float siz;varying vec4 c;void main(){c=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=siz*500./max(1.,-p.z);}', fragmentShader: 'varying vec4 c;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;gl_FragColor=vec4(c.rgb,c.a*(1.-d*d));}' });
  const o = new THREE.Points(geo, m); o.frustumCulled = false; scene.add(o);
  for (let k = 0; k < N; k++) P.push({ life: 0 });
  const tm = new THREE.MeshBasicMaterial({ color: '#ffe7a8', transparent: true, opacity: .8 });
  for (let k = 0; k < 24; k++) { const t = new THREE.Mesh(new THREE.BoxGeometry(.03, .03, 1), tm); t.visible = false; t.life = 0; scene.add(t); tracers.push(t); }
}
export function puff(x, y, z, o = {}) { const p = P[i++ % N]; const s = o.spread ?? 1; Object.assign(p, { x, y, z, vx: (Math.random() - .5) * s + (o.vx || 0), vy: (o.vy ?? 1) + (Math.random() - .5) * s * .5, vz: (Math.random() - .5) * s + (o.vz || 0), life: o.life ?? 1, max: o.life ?? 1, s0: o.s0 ?? .4, s1: o.s1 ?? 1.6, c: o.c || [.8, .78, .75], a: o.a ?? .4, g: o.g || 0 }); }
export const sparks = (x, y, z, n = 8) => { for (let k = 0; k < n; k++) puff(x, y, z, { spread: 7, vy: 2, life: .35, s0: .1, s1: .03, c: [1, .75, .3], a: 1, g: 12 }); };
export function explosion(x, y, z) { for (let k = 0; k < 26; k++) puff(x, y, z, { spread: 9, vy: 3, life: .7, s0: 1.2, s1: 3, c: [1, .5 + Math.random() * .3, .15], a: .9 }); for (let k = 0; k < 24; k++) puff(x, y + 1, z, { spread: 5, vy: 3.5, life: 2.4, s0: 1.5, s1: 5, c: [.12, .12, .13], a: .6 }); }
let ti = 0; const a = new THREE.Vector3();
export function tracer(p, q) { const t = tracers[ti++ % 24]; a.set(q.x, q.y, q.z); t.position.set((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); t.lookAt(a); t.scale.z = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); t.visible = true; t.life = .05; }
export function updateFx(dt) {
  P.forEach((p, k) => {
    if (p.life <= 0) { siz[k] = 0; return; } p.life -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const t = Math.max(0, p.life / p.max);
    pos.set([p.x, p.y, p.z], k * 3); col.set([...p.c, p.a * t], k * 4); siz[k] = p.s1 + (p.s0 - p.s1) * t;
  });
  for (const n of ['position', 'col', 'siz']) geo.attributes[n].needsUpdate = true;
  for (const t of tracers) if (t.visible && (t.life -= dt) <= 0) t.visible = false;
}
