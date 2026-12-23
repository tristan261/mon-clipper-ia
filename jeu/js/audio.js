// Tous les sons sont synthétisés : aucun fichier audio.
let ac, master, eng, engG, engF, sir, sirG, surf, noiseB; let vol = .6;
export const setVolume = v => { vol = v; if (master) master.gain.value = v; };
export function initAudio() {
  if (ac) { ac.resume?.(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = vol; master.connect(ac.destination);
    noiseB = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    engG = ac.createGain(); engG.gain.value = 0; engF = ac.createBiquadFilter(); engF.type = 'lowpass'; engF.connect(engG).connect(master);
    eng = [1, .5, 1.51].map((m, i) => { const o = ac.createOscillator(); o.type = i === 1 ? 'square' : 'sawtooth'; const g = ac.createGain(); g.gain.value = [.5, .35, .2][i]; o.connect(g).connect(engF); o.start(); return { o, m }; });
    sir = ac.createOscillator(); sir.type = 'triangle'; sirG = ac.createGain(); sirG.gain.value = 0; sir.connect(sirG).connect(master); sir.start();
    const n = ac.createBufferSource(); n.buffer = noiseB; n.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; surf = ac.createGain(); surf.gain.value = 0; n.connect(f).connect(surf).connect(master); n.start();
  } catch { ac = null; }
}
export function updateAudio(s, t) {
  if (!ac) return; const T = ac.currentTime, to = (p, v) => p.setTargetAtTime(v, T, .06);
  const f = 38 + (Math.abs(s.speed) % 13) * 7 + Math.abs(s.speed) * 1.4 + s.throttle * 12;
  for (const e of eng) to(e.o.frequency, f * e.m); to(engF.frequency, 260 + f * 5 + s.throttle * 500); to(engG.gain, s.driving ? .09 + s.throttle * .07 : 0);
  to(sir.frequency, 720 + 330 * Math.sin(t * (s.siren > .6 ? 9 : 4))); to(sirG.gain, s.siren * .07); to(surf.gain, .03 + s.sea * (.13 + .06 * Math.sin(t * .8)));
}
function burst(dur, freq, gain, type = 'lowpass') { if (!ac) return; const n = ac.createBufferSource(); n.buffer = noiseB; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; const g = ac.createGain(), T = ac.currentTime; g.gain.setValueAtTime(gain, T); g.gain.exponentialRampToValueAtTime(.001, T + dur); n.connect(f).connect(g).connect(master); n.start(T, Math.random()); n.stop(T + dur); }
function tone(fs, step, type = 'triangle', gain = .16) { if (!ac) return; fs.forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), T = ac.currentTime + i * step; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(gain, T + .01); g.gain.exponentialRampToValueAtTime(.001, T + step * 2.2); o.connect(g).connect(master); o.start(T); o.stop(T + step * 2.4); }); }
export const sfx = {
  shot: (k = 1, v = 1) => { burst(.16 * k, 1700 / k, .55 * v); burst(.05, 5000, .25 * v, 'highpass'); }, crash: v => burst(.35, 700, Math.min(.8, v)), boom: () => burst(1.4, 260, 1.3), hit: () => burst(.09, 420, .5),
  door: () => burst(.08, 300, .5), click: () => tone([900], .03, 'square', .05), coin: () => tone([660, 880, 1320], .08), star: () => tone([520, 390], .12, 'square', .07), win: () => tone([392, 523, 659, 784], .13), fail: () => tone([330, 262, 196], .2),
  skid: v => burst(.1, 1500, .05 * v, 'bandpass'),
};
