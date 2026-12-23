import { THREE, canvas, tex, rng } from './util.js';
const R = rng(77);
function speckle(g, w, h, n, cols, s0, s1, a = 1) {
  g.globalAlpha = a;
  for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; const s = s0 + R() * (s1 - s0); g.fillRect(R() * w, R() * h, s, s); }
  g.globalAlpha = 1;
}
// Façade 4 x 4 fenêtres : couleur + carte rugosité (V) / métal (B), pour que seules les vitres reflètent le ciel.
function facade(kind) {
  const N = 512, C = N / 4;
  const pal = {
    tour: { wall: '#eef0ee', glass: ['#46708a', '#5b8aa2', '#38617c', '#6d9bb0'], m: [6, 14, 116, 88] },
    verre: { wall: '#6f8791', glass: ['#3b6f85', '#4a8296', '#336479', '#5a92a5'], m: [3, 5, 122, 116] },
    deco: { wall: '#ffffff', glass: ['#36545f', '#47666f', '#2d4852', '#5c7a80'], m: [30, 30, 68, 72] },
    maison: { wall: '#ffffff', glass: ['#3c5a63', '#4d6c72', '#2f4c55', '#64838a'], m: [38, 36, 52, 58] },
  }[kind];
  const map = canvas(N, N, g => {
    g.fillStyle = pal.wall; g.fillRect(0, 0, N, N);
    speckle(g, N, N, 5000, ['#d9d4ca', '#ffffff', '#cfcabf'], 1, 3, .35);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * C, y = j * C, [mx, my, w, h] = pal.m;
      if (kind === 'deco') { g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(x + 20, y + 30, 88, 8); g.fillStyle = '#fff'; g.fillRect(x + 18, y + 20, 92, 9);
        g.fillStyle = 'rgba(40,120,120,.55)'; g.fillRect(x, y + 118, C, 4); }
      if (kind === 'maison') { g.fillStyle = '#f7f3ea'; g.fillRect(x + mx - 6, y + my - 6, w + 12, h + 12);
        g.fillStyle = 'rgba(38,92,92,.85)'; g.fillRect(x + mx - 24, y + my, 16, h); g.fillRect(x + mx + w + 8, y + my, 16, h); }
      const gr = g.createLinearGradient(x, y + my, x + w * .5, y + my + h), c = pal.glass[Math.floor(R() * 4)];
      gr.addColorStop(0, '#a6c9d2'); gr.addColorStop(.35, c); gr.addColorStop(1, '#2c4652'); g.fillStyle = gr; g.fillRect(x + mx, y + my, w, h);
      if (R() < .5) { g.fillStyle = 'rgba(248,240,222,.5)'; const k = .2 + R() * .3; g.fillRect(x + mx, y + my, w * k, h); }
      g.fillStyle = kind === 'verre' ? '#90a5ac' : '#f3f3ef'; g.fillRect(x + mx + w / 2 - 2, y + my, 4, h);
      if (kind === 'tour') { g.fillStyle = 'rgba(20,40,50,.32)'; g.fillRect(x, y, C, 14); g.fillStyle = '#fafaf6'; g.fillRect(x, y + 104, C, 24); }
    }
  });
  const rm = canvas(N, N, g => {
    g.fillStyle = 'rgb(0,215,0)'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const [mx, my, w, h] = pal.m; g.fillStyle = `rgb(0,${18 + R() * 26},205)`; g.fillRect(i * C + mx, j * C + my, w, h); }
  });
  const RM = tex(rm, false);
  return { map: tex(map), roughnessMap: RM, metalnessMap: RM };
}
function ground(base, cols, n, extra) {
  return tex(canvas(512, 512, g => { g.fillStyle = base; g.fillRect(0, 0, 512, 512); speckle(g, 512, 512, n, cols, 1, 3, .5); extra?.(g); }));
}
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
export function makeTextures() {
  return {
    tour: facade('tour'), verre: facade('verre'), deco: facade('deco'), maison: facade('maison'),
    asphalte: ground('#5b5a58', ['#6f6d69', '#474746', '#7d7a74', '#3d3d3e'], 26000, g => {
      g.strokeStyle = 'rgba(30,30,32,.45)'; g.lineWidth = 1.4;
      for (let k = 0; k < 5; k++) { let x = R() * 512, y = R() * 512; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < 14; i++) g.lineTo(x += (R() - .5) * 34, y += R() * 18); g.stroke(); }
    }),
    trottoir: ground('#cfc6b6', ['#bdb3a2', '#ded6c8', '#aaa191'], 14000, g => { g.strokeStyle = 'rgba(105,95,80,.5)'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.strokeRect(-2, i * 128, 516, 128); g.strokeRect(i * 128, -2, 128, 516); } }),
    sable: ground('#e9d3a4', ['#f4e3bd', '#d9be8b', '#fff0cf', '#c9ad7c'], 22000, g => { g.strokeStyle = 'rgba(190,155,100,.2)'; g.lineWidth = 5; for (let y = 0; y < 512; y += 32) { g.beginPath(); for (let x = 0; x <= 512; x += 16) g.lineTo(x, y + Math.sin(x / 512 * 12.566) * 6); g.stroke(); } }),
    pelouse: ground('#64883f', ['#7fa04c', '#4c6f30', '#90ac58', '#567a36'], 30000),
    feuillage: ground('#4f7a3a', ['#6f9a48', '#35592a', '#8bb257', '#2c4a25'], 16000, g => speckle(g, 512, 512, 3500, ['#7fa94f', '#2f5227', '#5d8a40'], 5, 13, .8)),
    palme: (() => { const t = tex(canvas(128, 512, g => {
      g.clearRect(0, 0, 128, 512); g.strokeStyle = '#8f9a4e'; g.lineWidth = 6; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 512); g.stroke();
      for (let y = 12; y < 500; y += 7) { const l = 62 * Math.sin(Math.PI * Math.min(1, .16 + y / 560)); g.strokeStyle = ['#5e8a3c', '#4a7432', '#76a048'][y % 3]; g.lineWidth = 5.5;
        for (const s of [-1, 1]) { g.beginPath(); g.moveTo(64, y); g.lineTo(64 + s * l, y - 24); g.stroke(); } }
    })); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; })(),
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
