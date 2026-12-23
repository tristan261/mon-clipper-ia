import { THREE, canvas, tex, rng } from './util.js';
const R = rng(77);
function speckle(g, w, h, n, cols, s0, s1, a = 1) {
  g.globalAlpha = a;
  for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; const s = s0 + R() * (s1 - s0); g.fillRect(R() * w, R() * h, s, s); }
  g.globalAlpha = 1;
}
// Relief : carte de normales calculée à partir d'une image de hauteur (raccordable)
function relief(c, k) {
  const N = c.width, d = c.getContext('2d').getImageData(0, 0, N, N), s = d.data, H = new Float32Array(N * N); for (let i = 0; i < N * N; i++) H[i] = s[i * 4] / 255;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const nx = (H[y * N + (x + N - 1) % N] - H[y * N + (x + 1) % N]) * k, ny = (H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]) * k, l = Math.hypot(nx, ny, 1), i = (y * N + x) * 4; s[i] = (nx / l * .5 + .5) * 255; s[i + 1] = (ny / l * .5 + .5) * 255; s[i + 2] = (1 / l * .5 + .5) * 255; s[i + 3] = 255; }
  c.getContext('2d').putImageData(d, 0, 0); return tex(c, false);
}
const blobs = (g, N, n, cols, r0, r1, a) => { for (let i = 0; i < n; i++) { const x = R() * N, y = R() * N, r = r0 + R() * (r1 - r0), c = cols[i % cols.length]; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (x + ox + r < 0 || x + ox - r > N || y + oy + r < 0 || y + oy - r > N) continue; const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r); } } };
// Façade 4 x 4 fenêtres : couleur, relief, et rugosité (V) / métal (B) pour que seules les vitres reflètent la ville
function facade(kind) {
  const N = 1024, C = 256, pal = { tour: [12, 34, 232, 160], verre: [5, 8, 246, 236], deco: [62, 62, 132, 142], maison: [78, 74, 100, 112] }[kind], wall = kind === 'tour' ? '#dcdad3' : kind === 'verre' ? '#4c5a60' : '#efebe3', [mx, my, w, h] = pal;
  const each = f => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) f(i * C, j * C); };
  const map = canvas(2048, 2048, g => { g.scale(2, 2);
    g.fillStyle = wall; g.fillRect(0, 0, N, N); if (kind !== 'verre') { g.globalCompositeOperation = 'multiply'; for (const a of [0, 1]) for (const b of [0, 1]) g.drawImage(I.platre.image, a * 512, b * 512, 512, 512); g.globalCompositeOperation = 'source-over'; } blobs(g, N, 60, ['120,108,90', '255,252,244', '96,98,96'], 60, 200, .1); speckle(g, N, N, 26000, ['#b9b2a5', '#ffffff', '#a39c90'], 1, 3, .22);
    each((x, y) => {
      if (kind === 'deco') { g.fillStyle = '#f8f5ee'; g.fillRect(x + 40, y + 42, 178, 16); g.fillStyle = 'rgba(30,25,20,.3)'; g.fillRect(x + 44, y + 58, 170, 9); g.fillStyle = 'rgba(48,118,116,.6)'; g.fillRect(x, y + 238, C, 6); }
      if (kind === 'maison') { g.fillStyle = '#e9e4d9'; g.fillRect(x + mx - 10, y + my - 10, w + 20, h + 20); for (const sx of [x + mx - 48, x + mx + w + 14]) { g.fillStyle = '#3d6464'; g.fillRect(sx, y + my - 4, 34, h + 8); g.fillStyle = 'rgba(0,0,0,.28)'; for (let k = 0; k < h; k += 7) g.fillRect(sx + 3, y + my + k, 28, 2); } }
      if (kind === 'tour') { g.fillStyle = '#e6e4dd'; g.fillRect(x, y + 206, C, 50); g.fillStyle = 'rgba(15,20,22,.55)'; g.fillRect(x, y, C, 34); }
      g.fillStyle = '#23292b'; g.fillRect(x + mx - 3, y + my - 3, w + 6, h + 6);
      const gr = g.createLinearGradient(x, y + my, x + w * .35, y + my + h); const t = R(); gr.addColorStop(0, t < .5 ? '#5f7f8d' : '#6e8b93'); gr.addColorStop(.45, '#34505d'); gr.addColorStop(1, '#1b2a31'); g.fillStyle = gr; g.fillRect(x + mx, y + my, w, h);
      const r = R(); if (r < .32) { g.fillStyle = `rgba(226,216,196,${.35 + R() * .3})`; const k = w * (.18 + R() * .22); g.fillRect(x + mx, y + my, k, h); g.fillRect(x + mx + w - k * .8, y + my, k * .8, h); g.fillStyle = 'rgba(60,50,40,.16)'; for (let q = 0; q < k; q += 6) g.fillRect(x + mx + q, y + my, 2, h); }
      else if (r < .55) { const k = h * (.25 + R() * .55); g.fillStyle = 'rgba(214,210,200,.6)'; g.fillRect(x + mx, y + my, w, k); g.fillStyle = 'rgba(40,40,40,.3)'; for (let q = 0; q < k; q += 6) g.fillRect(x + mx, y + my + q, w, 1.5); }
      else if (r < .63) { const q = g.createRadialGradient(x + mx + w * .6, y + my + h * .3, 2, x + mx + w * .6, y + my + h * .3, h * .7); q.addColorStop(0, 'rgba(255,206,130,.75)'); q.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = q; g.fillRect(x + mx, y + my, w, h); }
      g.fillStyle = kind === 'verre' ? '#7d8b90' : '#d9d8d2'; for (const f of kind === 'verre' ? [.5] : kind === 'tour' ? [.33, .66] : [.5]) g.fillRect(x + mx + w * f - 2.5, y + my, 5, h); if (kind !== 'tour' && kind !== 'verre') g.fillRect(x + mx, y + my + h * .5 - 2, w, 4);
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x + mx, y + my, w, 7); g.fillRect(x + mx, y + my, 5, h);
      if (kind !== 'verre') for (let k = 0; k < 7; k++) { const sx = x + mx + R() * w, l = 20 + R() * 70, q = g.createLinearGradient(0, y + my + h, 0, y + my + h + l); q.addColorStop(0, 'rgba(70,58,44,.26)'); q.addColorStop(1, 'rgba(70,58,44,0)'); g.fillStyle = q; g.fillRect(sx, y + my + h + 4, 3 + R() * 9, l); }
    });
  });
  const hm = canvas(N, N, g => { g.fillStyle = '#a8a8a8'; g.fillRect(0, 0, N, N); if (kind !== 'verre') speckle(g, N, N, 30000, ['#9c9c9c', '#b2b2b2'], 1, 4, .6); each((x, y) => { if (kind === 'deco') { g.fillStyle = '#f4f4f4'; g.fillRect(x + 40, y + 42, 178, 16); } if (kind === 'maison') { g.fillStyle = '#d0d0d0'; g.fillRect(x + mx - 48, y + my - 4, 34, h + 8); g.fillRect(x + mx + w + 14, y + my - 4, 34, h + 8); } if (kind === 'tour') { g.fillStyle = '#e6e6e6'; g.fillRect(x, y + 206, C, 50); } g.fillStyle = '#3a3a3a'; g.fillRect(x + mx, y + my, w, h); }); });
  const rm = canvas(512, 512, g => { g.scale(.5, .5); g.fillStyle = 'rgb(0,222,0)'; g.fillRect(0, 0, N, N); each((x, y) => { g.fillStyle = `rgb(0,${10 + R() * 26},${190 + R() * 30})`; g.fillRect(x + mx, y + my, w, h); }); });
  const em = canvas(512, 512, g => { g.scale(.5, .5); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); each((x, y) => { if (R() < .45) { const q = g.createLinearGradient(0, y + my, 0, y + my + h), c = ['255,190,110', '255,214,150', '190,220,235'][Math.floor(R() * 3)]; q.addColorStop(0, `rgba(${c},1)`); q.addColorStop(1, `rgba(${c},.35)`); g.fillStyle = q; g.fillRect(x + mx, y + my, w, h); } }); });
  const RM = tex(rm, false); return { emissiveMap: tex(em), emissive: new THREE.Color('#fff'), emissiveIntensity: 0, map: tex(map), normalMap: relief(hm, 2.2), roughnessMap: RM, metalnessMap: RM };
}
// Matériaux photographiés (Poly Haven, CC0)
const TL = new THREE.TextureLoader(), I = {}; export const CIEL = {};
await Promise.all([...['asphalte', 'trottoir', 'sable', 'pelouse', 'ecorce'].flatMap(k => ['', '_n', '_r'].map(e => k + e)), 'platre', 'platre_n'].map(async k => { const t = await TL.loadAsync(`textures/${k}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; if (!k.includes('_')) t.colorSpace = THREE.SRGBColorSpace; I[k] = t; }));
await Promise.all(['soir', 'jour'].map(async k => { const t = await TL.loadAsync(`textures/ciel_${k}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; CIEL[k] = t; }));
function photo(k, r) { const o = { map: I[k], normalMap: I[k + '_n'], roughnessMap: I[k + '_r'] }; for (const t of Object.values(o)) t.repeat.set(r, r); return o; }
export function waterNormal(N = 256) {
  const H = new Float32Array(N * N), waves = [];
  for (let i = 0; i < 26; i++) waves.push([Math.round((R() - .5) * 16), Math.round((R() - .5) * 16), R() * 6.28, .3 + R()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (const [a, b, p, k] of waves) s += k * Math.sin((a * x + b * y) / N * 6.28318 + p) / (1 + Math.hypot(a, b) * .25); H[y * N + x] = s; }
  const d = new Uint8Array(N * N * 4), at = (x, y) => H[((y + N) % N) * N + (x + N) % N];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const nx = (at(x - 1, y) - at(x + 1, y)) * 1.6, ny = (at(x, y - 1) - at(x, y + 1)) * 1.6, l = Math.hypot(nx, ny, 1), i = (y * N + x) * 4;
    d[i] = (nx / l * .5 + .5) * 255; d[i + 1] = (ny / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
// Texture découpée (feuilles) : le fond garde une teinte verte pour éviter les liserés
function carte(w, h, draw) { const c = canvas(w, h, draw), g = c.getContext('2d'), d = g.getImageData(0, 0, w, h), p = d.data, o = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, j = ((h - 1 - y) * w + x) * 4, a = p[i + 3]; o[j] = a > 8 ? p[i] : 70; o[j + 1] = a > 8 ? p[i + 1] : 96; o[j + 2] = a > 8 ? p[i + 2] : 44; o[j + 3] = a; }
  const t = new THREE.DataTexture(o, w, h); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }
export function makeTextures() {
  return {
    tour: facade('tour'), verre: facade('verre'), deco: facade('deco'), maison: facade('maison'),
    asphalte: photo('asphalte', 2), trottoir: photo('trottoir', 2), sable: photo('sable', 2), pelouse: photo('pelouse', 3), ecorce: photo('ecorce', 1),
    feuille: carte(256, 256, g => { for (let i = 0; i < 95; i++) { const x = 128 + (R() - .5) * 200, y = 128 + (R() - .5) * 200; if (Math.hypot(x - 128, y - 128) > 104) continue; g.save(); g.translate(x, y); g.rotate(R() * 6.28); const l = 13 + R() * 11; g.fillStyle = ['#4d6a30', '#35501f', '#6a8540', '#29401a', '#587539'][i % 5]; g.beginPath(); g.ellipse(0, 0, l, l * .36, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(170,190,110,.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); } }),
    herbe: carte(256, 128, g => { for (let i = 0; i < 70; i++) { const x = 14 + R() * 228, h = 40 + R() * 78, b = (R() - .5) * 46; g.fillStyle = ['#5f7c36', '#3f5a25', '#7d9148', '#4c682c'][i % 4]; g.beginPath(); g.moveTo(x - 2.6, 128); g.quadraticCurveTo(x, 128 - h * .6, x + b, 128 - h); g.quadraticCurveTo(x + 2, 128 - h * .5, x + 2.6, 128); g.fill(); } }),
    palme: carte(256, 1024, g => {
      for (let y = 1010; y > 26; y -= 11) { const v = 1 - y / 1024, l = 118 * Math.sin(Math.PI * Math.min(1, .2 + v * .82)) ** .7; for (const s of [-1, 1]) { const dy = 34 + v * 46 + R() * 12, L = l * (.86 + R() * .14); g.fillStyle = ['#4d6a30', '#3a5524', '#65803c', '#2e471c', '#58743a'][Math.floor(R() * 5)]; g.beginPath(); g.moveTo(128, y - 4); g.quadraticCurveTo(128 + s * L * .55, y - dy * .72 - 5, 128 + s * L, y - dy); g.quadraticCurveTo(128 + s * L * .5, y - dy * .4 + 2, 128, y + 4); g.fill(); } }
      const q = g.createLinearGradient(0, 1024, 0, 0); q.addColorStop(0, '#9a8c55'); q.addColorStop(1, '#6f7f3f'); g.strokeStyle = q; g.lineWidth = 8; g.beginPath(); g.moveTo(128, 1024); g.lineTo(128, 10); g.stroke();
    }),
    eau: waterNormal(),
  };
}
