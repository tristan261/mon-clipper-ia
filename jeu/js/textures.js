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
  const map = canvas(N, N, g => {
    g.fillStyle = wall; g.fillRect(0, 0, N, N); blobs(g, N, 60, ['120,108,90', '255,252,244', '96,98,96'], 60, 200, .1); speckle(g, N, N, 26000, ['#b9b2a5', '#ffffff', '#a39c90'], 1, 3, .22);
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
const N1 = 1024;
function sol(base, paint, height, k, rough) {
  const o = { map: tex(canvas(N1, N1, g => { g.fillStyle = base; g.fillRect(0, 0, N1, N1); paint(g); })), normalMap: relief(canvas(N1, N1, g => { g.fillStyle = '#808080'; g.fillRect(0, 0, N1, N1); height(g); }), k) };
  if (rough) o.roughnessMap = tex(canvas(512, 512, g => { g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 512, 512); rough(g); }), false); return o;
}
const fissures = (g, n, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; for (let k = 0; k < n; k++) { let x = 80 + R() * 860, y = R() * 500; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < 26; i++) g.lineTo(x += (R() - .5) * 30, y += R() * 17); g.stroke(); } };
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
    asphalte: sol('#4b4a48', g => { blobs(g, N1, 50, ['30,30,31', '110,106,98', '64,62,58'], 50, 220, .16); speckle(g, N1, N1, 90000, ['#6b6863', '#2f2f30', '#8b867d', '#3a3a3a', '#57544f'], 1, 3.4, .5); fissures(g, 4, 'rgba(18,18,19,.7)', 2.2); },
      g => { speckle(g, N1, N1, 90000, ['#5a5a5a', '#b0b0b0', '#8a8a8a', '#6c6c6c'], 2, 4.5, .55); fissures(g, 3, '#202020', 3); }, 1.5, g => blobs(g, 512, 26, ['70,70,70', '110,110,110'], 40, 130, .5)),
    trottoir: sol('#a9a297', g => { blobs(g, N1, 60, ['80,74,64', '205,198,184', '110,104,94'], 40, 180, .16); speckle(g, N1, N1, 60000, ['#8a8378', '#c8c1b4', '#746d63'], 1, 3, .4); for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(40,36,32,.3)'; g.beginPath(); g.ellipse(R() * N1, R() * N1, 3 + R() * 5, 3 + R() * 4, 0, 0, 7); g.fill(); } g.strokeStyle = 'rgba(48,42,35,.75)'; g.lineWidth = 5; for (let i = 0; i <= 4; i++) { g.strokeRect(-4, i * 256, N1 + 8, 256); g.strokeRect(i * 256, -4, 256, N1 + 8); } },
      g => { speckle(g, N1, N1, 50000, ['#747474', '#8c8c8c'], 1, 4, .7); g.strokeStyle = '#1c1c1c'; g.lineWidth = 7; for (let i = 0; i <= 4; i++) { g.strokeRect(-6, i * 256, N1 + 12, 256); g.strokeRect(i * 256, -6, 256, N1 + 12); } }, 1.6),
    sable: sol('#d9c296', g => { blobs(g, N1, 50, ['190,158,108', '246,230,194'], 60, 200, .18); speckle(g, N1, N1, 90000, ['#efdcb2', '#bfa474', '#fff0d0', '#a58b60'], 1, 2.6, .4); },
      g => { for (let y = 0; y < N1; y += 32) { g.lineWidth = 14; g.strokeStyle = 'rgba(200,200,200,.35)'; g.beginPath(); for (let x = 0; x <= N1; x += 16) g.lineTo(x, y + Math.sin(x / N1 * 12.566) * 13 + Math.sin(x / N1 * 37.7) * 5); g.stroke(); } blobs(g, N1, 80, ['40,40,40', '220,220,220'], 14, 50, .35); speckle(g, N1, N1, 40000, ['#6a6a6a', '#a0a0a0'], 1, 3, .5); }, 2.4),
    pelouse: sol('#4c6430', g => { blobs(g, N1, 60, ['120,122,58', '38,58,24', '92,112,46'], 50, 190, .22); g.lineWidth = 1.6; for (let i = 0; i < 60000; i++) { const x = R() * N1, y = R() * N1; g.strokeStyle = ['#6f8a3f', '#3b5224', '#889a4e', '#2f441d', '#5d7836'][i % 5]; g.globalAlpha = .55; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - .5) * 9, y - 4 - R() * 9); g.stroke(); } g.globalAlpha = 1; }, g => speckle(g, N1, N1, 70000, ['#404040', '#c4c4c4', '#8c8c8c'], 1, 5, .6), 2),
    feuille: carte(256, 256, g => { for (let i = 0; i < 95; i++) { const x = 128 + (R() - .5) * 200, y = 128 + (R() - .5) * 200; if (Math.hypot(x - 128, y - 128) > 104) continue; g.save(); g.translate(x, y); g.rotate(R() * 6.28); const l = 13 + R() * 11; g.fillStyle = ['#4d6a30', '#35501f', '#6a8540', '#29401a', '#587539'][i % 5]; g.beginPath(); g.ellipse(0, 0, l, l * .36, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(170,190,110,.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); } }),
    herbe: carte(256, 128, g => { for (let i = 0; i < 70; i++) { const x = 14 + R() * 228, h = 40 + R() * 78, b = (R() - .5) * 46; g.fillStyle = ['#5f7c36', '#3f5a25', '#7d9148', '#4c682c'][i % 4]; g.beginPath(); g.moveTo(x - 2.6, 128); g.quadraticCurveTo(x, 128 - h * .6, x + b, 128 - h); g.quadraticCurveTo(x + 2, 128 - h * .5, x + 2.6, 128); g.fill(); } }),
    palme: carte(256, 1024, g => {
      for (let y = 1010; y > 26; y -= 11) { const v = 1 - y / 1024, l = 118 * Math.sin(Math.PI * Math.min(1, .2 + v * .82)) ** .7; for (const s of [-1, 1]) { const dy = 34 + v * 46 + R() * 12, L = l * (.86 + R() * .14); g.fillStyle = ['#4d6a30', '#3a5524', '#65803c', '#2e471c', '#58743a'][Math.floor(R() * 5)]; g.beginPath(); g.moveTo(128, y - 4); g.quadraticCurveTo(128 + s * L * .55, y - dy * .72 - 5, 128 + s * L, y - dy); g.quadraticCurveTo(128 + s * L * .5, y - dy * .4 + 2, 128, y + 4); g.fill(); } }
      const q = g.createLinearGradient(0, 1024, 0, 0); q.addColorStop(0, '#9a8c55'); q.addColorStop(1, '#6f7f3f'); g.strokeStyle = q; g.lineWidth = 8; g.beginPath(); g.moveTo(128, 1024); g.lineTo(128, 10); g.stroke();
    }),
    eau: waterNormal(),
  };
}
// Images facultatives (par ex. générées avec Higgsfield) : textures/manifest.json => {"sable":"sable.jpg", ...}
export async function applyOverrides(T, onDone) {
  try {
    const m = await (await fetch('textures/manifest.json')).json();
    for (const [k, f] of Object.entries(m)) {
      const target = T[k]?.map || T[k]; if (!target?.isTexture || !/^[\w.-]+$/.test(f)) continue;
      new THREE.ImageLoader().load('textures/' + f, img => { target.dispose(); target.image = img; target.needsUpdate = true; onDone?.(k); });
    }
  } catch { /* textures procédurales conservées */ }
}
