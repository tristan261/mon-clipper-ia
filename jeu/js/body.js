// Personnages : corps, peaux, vêtements et coiffures MakeHuman (CC0) assemblés pour le jeu, reliés à un squelette de 11 os.
import { THREE } from './util.js';
export const IDS = ['maelle', 'garde', ...Array.from({ length: 10 }, (_, i) => 'p' + i)];
const dec = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer), D = {}, TL = new THREE.TextureLoader();
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], down = new THREE.Vector3(0, -1, 0);
async function charger(id) {
  const j = await (await fetch(`persos/${id}.json`)).json(), g = new THREE.BufferGeometry(), A = (k, T, n, norm) => new THREE.BufferAttribute(dec(j[k], T), n, norm);
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(dec(j.p, Int16Array), v => v / 16000), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(dec(j.nn, Int8Array), v => v / 127), 3)); g.setAttribute('uv', A('uv', Uint16Array, 2, true)); g.setAttribute('skinIndex', A('si', Uint8Array, 4)); g.setAttribute('skinWeight', A('sw', Uint8Array, 4, true)); g.setIndex(A('i', j.big ? Uint32Array : Uint16Array, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7);
  g.lods = [g, ...['i1', 'i2'].map(k => { const l = new THREE.BufferGeometry(); for (const n in g.attributes) l.setAttribute(n, g.attributes[n]); l.setIndex(A(k, j.big ? Uint32Array : Uint16Array, 1)); l.boundingSphere = g.boundingSphere; return l; })];
  const map = await TL.loadAsync(`persos/${id}.webp`); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const hero = id === 'maelle', m = new THREE.MeshStandardMaterial({ map, roughness: .66, side: 2, alphaTest: .3, alphaToCoverage: true }); m.shadowSide = THREE.FrontSide; if (hero) { m.normalMap = await TL.loadAsync(`persos/${id}_n.webp`); m.normalScale.set(.8, .8); }
  // Peau : lumière qui traverse légèrement (zones rasantes plus chaudes)
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(vMapUv.x<.5&&vMapUv.y>.3334){roughnessFactor=.5;float f=1.-abs(dot(normalize(vViewPosition),normal));totalEmissiveRadiance+=diffuseColor.rgb*vec3(.09,.03,.018)*(.35+f*f);}').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness;'); };
  D[id] = { g, m, j };
}
await Promise.all(IDS.map(charger));
export function human(id) {
  const { g, m: mat, j: { j: J, hat, h } } = D[id], B = Array.from({ length: 11 }, () => new THREE.Bone()), mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  const hip = mid(J['upperleg01.L'], J['upperleg01.R']), P = [hip, [0, J.spine04[1], J.spine04[2]], [0, J.neck02[1], J.neck02[2]], J['upperarm01.R'], J['lowerarm01.R'], J['upperarm01.L'], J['lowerarm01.L'], J['upperleg01.R'], J['lowerleg01.R'], J['upperleg01.L'], J['lowerleg01.L']];
  [null, 0, 1, 1, 3, 1, 5, 0, 7, 0, 9].forEach((p, i) => { if (p == null) B[i].position.set(...P[i]); else { B[p].add(B[i]); B[i].position.set(...sub(P[i], P[p])); } });
  const len = (a, b) => Math.hypot(...sub(a, b)), q = (a, b) => new THREE.Quaternion().setFromUnitVectors(down, new THREE.Vector3(...sub(b, a)).normalize());
  for (const [u, f, w] of [[3, 4, J['wrist.R']], [5, 6, J['wrist.L']]]) { const a = q(P[u], P[f]), b = q(P[f], w); B[u].quaternion.copy(a); B[f].position.set(0, -len(P[u], P[f]), 0); B[f].quaternion.copy(a.clone().invert().multiply(b)); }
  const m = new THREE.SkinnedMesh(g, mat); m.add(B[0]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(B)); m.castShadow = m.receiveShadow = true; m.boundingSphere = g.boundingSphere.clone(); for (const i of [3, 4, 5, 6]) B[i].rotation.set(0, 0, 0);
  return { m, B, lods: g.lods, hy: hip[1], h, hat, neck: P[2], hand: len(P[4], J['wrist.R']) + .07 };
}
