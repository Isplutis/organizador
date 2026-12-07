// Sons do jogo (v2.1): sintetizados na hora (Web Audio, sem arquivos). Só nos momentos importantes.
// Liga/desliga em Refúgio › Jornada (guardado no aparelho). Seguem o volume de mídia do aparelho.
let ctx = null;
export const somLigado = () => { try { return localStorage.getItem('somJogo') !== '0'; } catch { return true; } };
export const ligarSom = (v) => { try { localStorage.setItem('somJogo', v ? '1' : '0'); } catch { /* ok */ } };
function ac() { if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
function ruido(c, seg) { const b = c.createBuffer(1, Math.floor(c.sampleRate * seg), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; return s; }
function env(c, g, t0, a, sus, rel, v) { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + a); g.gain.setValueAtTime(v, t0 + a + sus); g.gain.linearRampToValueAtTime(0, t0 + a + sus + rel); }
const TOCAR = {
  radio(c, t) { const s = ruido(c, 1.6), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 1.2; env(c, g, t, .05, 1.1, .4, .12); s.connect(f).connect(g).connect(c.destination); s.start(t); },
  vento(c, t) { const s = ruido(c, 3), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(900, t + 1.5); f.frequency.linearRampToValueAtTime(250, t + 3); env(c, g, t, 1, .8, 1.2, .18); s.connect(f).connect(g).connect(c.destination); s.start(t); },
  fogueira(c, t) { for (let i = 0; i < 14; i++) { const s = ruido(c, .03), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1200; const ti = t + Math.random() * 1.8; env(c, g, ti, .002, .005, .02, .25 * Math.random() + .05); s.connect(f).connect(g).connect(c.destination); s.start(ti); } },
  bau(c, t) { [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = hz; env(c, g, t + i * .09, .01, .05, .5, .12); o.connect(g).connect(c.destination); o.start(t + i * .09); o.stop(t + i * .09 + .7); }); }
};
export function tocar(...tipos) { if (!somLigado()) return; try { const c = ac(); if (!c) return; tipos.forEach((k) => TOCAR[k]?.(c, c.currentTime + .05)); } catch { /* sem som */ } }
