import { clamp, dist } from './util.js';
import { world, route, MS, MX, MZ } from './world.js';
import { G } from './state.js';
import { M } from './missions.js';
import { units, police } from './police.js';
import { peds } from './peds.js';

export const $ = id => document.getElementById(id);
const star = '<svg viewBox="0 0 24 24"><path d="M12 1.8l3 6.9 7.4.7-5.6 4.9 1.7 7.3L12 17.7l-6.5 3.9 1.7-7.3L1.6 9.4 9 8.7z"/></svg>';
let mm, gps = null, gt = 0; export const hud = { waypoint: null };
export function initHud() { $('stars').innerHTML = star.repeat(5); mm = $('mini').getContext('2d'); }
let mt = 0, bt = 0;
G.msg = t => { $('msg').textContent = t; $('msg').classList.add('on'); mt = 4; };
G.big = (a, b, c) => { $('bigT').textContent = a; $('bigS').textContent = b; $('big').className = 'on ' + c; bt = 3.4; };
const target = () => M.target || hud.waypoint;
function drawRoute(g, w, col) { if (!gps) return; g.lineJoin = g.lineCap = 'round'; g.beginPath(); gps.pts.forEach((p, i) => { const x = (p[0] - MX) * MS, y = (p[1] - MZ) * MS; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.strokeStyle = 'rgba(70,0,35,.55)'; g.lineWidth = w * 1.5; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
function blips(fn) {
  const P = world.places; for (const k of ['armurerie', 'garage']) fn(P[k].x, P[k].z, P[k].col, P[k].icon, false); if (!M.cur) for (const k of ['vol', 'livraison', 'fuite']) fn(P[k].x, P[k].z, P[k].col, P[k].icon, true);
  const t = target(); if (t) fn(t.x, t.z, '#ff4fa0', '', true); if (G.wanted) { for (const u of units) fn(u.car.x, u.car.z, Math.floor(G.t * 4) % 2 ? '#4cc3ff' : '#ffab4a', null); for (const p of peds) if (p.cop && !p.dead) fn(p.x, p.z, '#4cc3ff', null); }
}
export function drawMini(dt) {
  const c = mm.canvas, W = c.width, H = c.height, P = G.player, h = P.car ? P.car.h : G.camYaw, z = P.car ? clamp(1.35 - P.car.speed * .013, .8, 1.35) : 1.5, cx = W / 2, cy = H * .62;
  gt -= dt; const t = target(); if (!t) gps = null; else if (gt <= 0 || !gps) { gt = .35; gps = route(P.x, P.z, t.x, t.z); }
  const rot = -Math.PI / 2 - Math.atan2(Math.cos(h), Math.sin(h)), k = z * W / 330; mm.setTransform(1, 0, 0, 1, 0, 0); mm.fillStyle = '#17616b'; mm.fillRect(0, 0, W, H);
  mm.translate(cx, cy); mm.rotate(rot); mm.scale(k, k); mm.translate(-(P.x - MX) * MS, -(P.z - MZ) * MS); mm.drawImage(world.mapCanvas, 0, 0); drawRoute(mm, 9 / k * W / 330, '#ff4fa0'); mm.setTransform(1, 0, 0, 1, 0, 0);
  const s = W / 330, co = Math.cos(rot), si = Math.sin(rot);
  blips((x, z2, col, icon, edge) => { const dx = (x - P.x) * MS * k, dy = (z2 - P.z) * MS * k; let bx = cx + dx * co - dy * si, by = cy + dx * si + dy * co; const m = 13 * s, out = bx < m || bx > W - m || by < m || by > H - m; if (out) { if (!edge) return; bx = clamp(bx, m, W - m); by = clamp(by, m, H - m); } dot(mm, bx, by, icon === null ? 4.5 * s : icon === '' ? 8 * s : 10 * s, col, icon); });
  mm.save(); mm.translate(cx, cy); mm.fillStyle = '#fff3dc'; mm.strokeStyle = '#0a3338'; mm.lineWidth = 2.5 * s; mm.beginPath(); mm.moveTo(0, -11 * s); mm.lineTo(8 * s, 9 * s); mm.lineTo(0, 5 * s); mm.lineTo(-8 * s, 9 * s); mm.closePath(); mm.fill(); mm.stroke(); mm.restore();
  const na = rot - Math.PI / 2, nx = clamp(cx + Math.cos(na) * 400 * s, 13 * s, W - 13 * s), ny = clamp(cy + Math.sin(na) * 400 * s, 13 * s, H - 13 * s); dot(mm, nx, ny, 9 * s, '#0a3338', 'N', '#fff3dc');
  $('gps').textContent = gps ? (gps.len > 950 ? (gps.len / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(gps.len / 10) * 10 + ' m') : ''; $('gps').hidden = !gps;
  if (hud.waypoint && dist(P.x, P.z, hud.waypoint.x, hud.waypoint.z) < 12) hud.waypoint = null;
}
function dot(g, x, y, r, c, t, tc = '#0a3338') { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); if (t !== null) { g.lineWidth = r * .22; g.strokeStyle = '#0a3338'; g.stroke(); } if (t) { g.fillStyle = tc; g.font = `700 ${r * 1.45}px "Barlow Condensed","Arial Narrow",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y + r * .08); } }
export function drawBigMap() {
  const c = $('map'), g = c.getContext('2d'), mc = world.mapCanvas; if (c.width !== mc.width) { c.width = mc.width; c.height = mc.height; } g.drawImage(mc, 0, 0); const t = target(), P = G.player; gps = t ? route(P.x, P.z, t.x, t.z) : null; drawRoute(g, 12, '#ff4fa0'); blips((x, z, col, i) => dot(g, (x - MX) * MS, (z - MZ) * MS, i === null ? 10 : 22, col, i)); dot(g, (P.x - MX) * MS, (P.z - MZ) * MS, 15, '#fff3dc', '');
}
export function mapClick(e) { const r = $('map').getBoundingClientRect(), x = (e.clientX - r.left) / r.width * world.mapCanvas.width / MS + MX, z = (e.clientY - r.top) / r.height * world.mapCanvas.height / MS + MZ; hud.waypoint = hud.waypoint && dist(hud.waypoint.x, hud.waypoint.z, x, z) < 25 ? null : { x, z }; drawBigMap(); }
let sm = -1; const set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
export function updateHud(dt, weapon) {
  const P = G.player; if ((mt -= dt) < 0) $('msg').classList.remove('on'); if ((bt -= dt) < 0) $('big').classList.remove('on');
  sm = sm < 0 || Math.abs(sm - G.money) < 2 ? G.money : sm + (G.money - sm) * Math.min(1, dt * 6); set('money', Math.round(sm).toLocaleString('fr-FR') + ' $');
  const blink = G.wanted && !G.seen && Math.floor(G.t * 3) % 2; [...$('stars').children].forEach((s, i) => s.setAttribute('class', i < G.wanted ? (blink ? 'dim' : 'on') : '')); $('stars').setAttribute('aria-label', `Indice de recherche : ${G.wanted} sur 5`);
  $('esc').hidden = !G.wanted || G.seen; $('escB').style.width = clamp(100 - G.hide / (police.need || 9) * 100, 0, 100) + '%';
  $('hp').style.width = P.hp + '%'; $('ar').style.width = P.armor + '%'; set('wName', weapon.name); set('wAmmo', weapon.id === 'poings' ? '' : P.reload > 0 ? 'Recharge' : `${P.mag[weapon.id]} / ${P.ammo[weapon.id]}`);
  $('speed').hidden = !P.car; if (P.car) { set('kmh', String(Math.round(P.car.speed * 3.6))); set('cName', P.car.T.name); $('cHp').style.width = P.car.hp + '%'; }
  $('mis').hidden = !M.cur; if (M.cur) { set('misT', M.cur.title); set('misI', M.info); const tm = M.cur.kind === 'livraison'; $('misC').hidden = !tm; if (tm) { const s = Math.max(0, Math.ceil(M.cur.time)); set('misC', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); $('misC').classList.toggle('low', s < 15); } }
  $('bust').hidden = !(police.bustT > .15); $('bustB').style.width = police.bustT / (P.car ? 2.6 : 1.6) * 100 + '%';
}
