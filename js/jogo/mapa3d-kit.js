// Mapa 3D (v2.12.0): peças de cenário e o marco de cada um dos 100 postos.
// Usa o THREE global (lib/three/three.min.js, carregado só no Mapa). Cada marco monta um grupo em volta de (0,0,0), chão em y=0.
let T = null, cache = {};
export function iniciarKit(THREE) { T = THREE; cache = {}; }
const mat = (c, basic) => { const k = c + (basic ? 'b' : ''); return cache[k] || (cache[k] = basic ? new T.MeshBasicMaterial({ color: c }) : new T.MeshLambertMaterial({ color: c })); };
// primitivas: caixa, cilindro, cone, esfera (rot = [x,y,z])
export const bx = (g, w, h, d, c, x = 0, y = 0, z = 0, r) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y + h / 2, z); if (r) m.rotation.set(...r); g.add(m); return m; };
export const cl = (g, r1, r2, h, c, x = 0, y = 0, z = 0, r, seg = 7) => { const m = new T.Mesh(new T.CylinderGeometry(r1, r2, h, seg), mat(c)); m.position.set(x, y + h / 2, z); if (r) m.rotation.set(...r); g.add(m); return m; };
export const cn = (g, r, h, c, x = 0, y = 0, z = 0, seg = 6, r3) => { const m = new T.Mesh(new T.ConeGeometry(r, h, seg), mat(c)); m.position.set(x, y + h / 2, z); if (r3) m.rotation.set(...r3); g.add(m); return m; };
export const sf = (g, r, c, x = 0, y = 0, z = 0, basic) => { const m = new T.Mesh(new T.SphereGeometry(r, 8, 6), mat(c, basic)); m.position.set(x, y, z); g.add(m); return m; };
export const luz = (g, c, x, y, z, w = 1, h = .7) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), mat(c, true)); m.position.set(x, y, z); g.add(m); return m; }; // janela acesa
let brilhoTex = null;
export function brilho(g, cor, esc, x = 0, y = 0, z = 0) {
  if (!brilhoTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const x2 = c.getContext('2d'), gr = x2.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,230,190,1)'); gr.addColorStop(.25, 'rgba(255,160,70,.55)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); x2.fillStyle = gr; x2.fillRect(0, 0, 64, 64); brilhoTex = new T.CanvasTexture(c); }
  const s = new T.Sprite(new T.SpriteMaterial({ map: brilhoTex, color: cor, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); s.scale.setScalar(esc); s.position.set(x, y, z); g.add(s); return s;
}

// cores-base
const MAD = 0x3a2c20, MAD2 = 0x241b14, PED = 0x5a5450, FER = 0x4a3f36, FERR = 0x7a3e22, CON = 0x6a6660, CON2 = 0x8a857c, ESC = 0x1c1712, AMB = 0xffb060, VID = 0x5a7a88, BRANCO = 0xb8b0a4, VERM = 0x8a2a22;

// ---------- peças reutilizáveis ----------
export const P = {
  carro(g, x, z, rot, cor = 0x6a3a22) { const c = new T.Group(); bx(c, 1.8, .8, 4, cor, 0, .3); bx(c, 1.6, .7, 2, 0x1a1a1a, 0, 1.1, -.3); c.position.set(x, 0, z); c.rotation.y = rot; g.add(c); return c; },
  caminhao(g, x, z, rot, cor = 0x5a5a52) { const c = new T.Group(); bx(c, 2.4, 2, 2.6, cor, 0, .4, 3.6); bx(c, 2.6, 2.8, 7, CON2, 0, .4, -1.6); c.position.set(x, 0, z); c.rotation.y = rot; g.add(c); return c; },
  predio(g, x, z, w, h, d, cor = CON, jan = true) { bx(g, w, h, d, cor, x, 0, z); if (jan) for (let y = 2; y < h - 1; y += 2.4) for (let i = -w / 2 + 1; i < w / 2 - .5; i += 1.6) luz(g, Math.random() < .08 ? AMB : 0x15161a, x + i, y, z + d / 2 + .02, .8, 1); },
  arvore(g, x, z, h = 5, cor = 0x2c3a20) { cl(g, .15, .3, h * .5, MAD2, x, 0, z); cn(g, h * .28, h * .75, cor, x, h * .35, z); },
  seca(g, x, z, h = 5) { cl(g, .12, .28, h, MAD2, x, 0, z); const b = cl(g, .06, .1, h * .4, MAD2, x + .4, h * .6, z); b.rotation.z = -.8; },
  poste(g, x, z, caido) { const p = cl(g, .12, .15, 7, MAD, x, caido ? .3 : 0, z); if (caido) p.rotation.z = 1.45; },
  cerca(g, x, z, n = 6, dx = 1.6) { for (let i = 0; i < n; i++) cl(g, .07, .09, 1.2, MAD, x + i * dx, 0, z, null, 4); bx(g, n * dx, .1, .1, MAD, x + (n - 1) * dx / 2, .9, z); },
  tenda(g, x, z, cor = 0x6a5a3a, rot = 0) { const t = cn(g, 1.8, 2.2, cor, x, 0, z, 4); t.rotation.y = rot + Math.PI / 4; },
  fogueira(g, x = 0, z = 0) { for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; cl(g, .3, .35, .35, PED, x + Math.cos(a) * 1.2, 0, z + Math.sin(a) * 1.2); } for (let i = 0; i < 3; i++) cl(g, .1, .1, 2, MAD2, x, .2, z, [1.3, i * 2, 0]); },
  sacos(g, x, z, n = 6) { for (let i = 0; i < n; i++) bx(g, 1, .45, .6, 0x6a6048, x + (i % 3) * 1.05, Math.floor(i / 3) * .45, z); },
  container(g, x, z, rot, cor = 0x7a3e22, y = 0) { const c = bx(g, 2.4, 2.6, 6, cor, x, y, z); c.rotation.y = rot; return c; },
  placa(g, x, z, cor = 0x2a5a3a, h = 5, w = 4) { cl(g, .12, .12, h, FER, x - w / 3, 0, z); cl(g, .12, .12, h, FER, x + w / 3, 0, z); bx(g, w, 1.6, .15, cor, x, h - 1.4, z); },
  barco(g, x, z, rot, cor = MAD2, esc = 1) { const b = new T.Group(); bx(b, 2.2 * esc, 1 * esc, 6 * esc, cor); bx(b, 1.4 * esc, 1.2 * esc, 1.8 * esc, 0x3c342c, 0, 1 * esc, -1 * esc); b.position.set(x, 0, z); b.rotation.y = rot; g.add(b); return b; },
  trilho(g, x, z, len, rot = 0) { const t = new T.Group(); for (let i = -len / 2; i < len / 2; i += 1.2) bx(t, 2.4, .15, .3, MAD2, 0, 0, i); bx(t, .12, .15, len, FER, -.7, .12); bx(t, .12, .15, len, FER, .7, .12); t.position.set(x, 0, z); t.rotation.y = rot; g.add(t); return t; },
  rocha(g, x, z, s = 1.5, cor = PED) { const m = new T.Mesh(new T.DodecahedronGeometry(s, 0), mat(cor)); m.position.set(x, s * .5, z); m.rotation.set(Math.random(), Math.random(), 0); g.add(m); return m; },
  vidro(g, x, z, s = 1) { const m = new T.Mesh(new T.OctahedronGeometry(s, 0), new T.MeshLambertMaterial({ color: 0x9ec8d0, transparent: true, opacity: .55 })); m.position.set(x, s * .6, z); m.scale.y = 2; m.rotation.set(.2, Math.random() * 3, .3); g.add(m); return m; },
  palmeira(g, x, z) { const t = cl(g, .18, .26, 5, 0x5a4a30, x, 0, z); t.rotation.z = .12; for (let i = 0; i < 6; i++) { const f = bx(g, .4, .08, 2.6, 0x3a5a2a, x + .6, 5, z); f.rotation.set(-.5, i, 0); } },
  gaivotas(g) { /* animadas no motor */ },
  tanque(g, x, z, r = 2, h = 4, cor = CON2) { cl(g, r, r, h, cor, x, 0, z, null, 12); cl(g, r * .9, r, .5, 0x5a5650, x, h, z, null, 12); },
  chamine(g, x, z, h = 22) { cl(g, .9, 1.4, h, 0x6a3a28, x, 0, z, null, 10); for (let y = 3; y < h; y += 4) cl(g, 1.25, 1.25, .3, 0x4a2a1c, x, y, z, null, 10); },
  grua(g, x, z, h = 16, rot = 0) { const c = new T.Group(); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cl(c, .15, .15, h, 0x8a6a2a, a, 0, b, null, 4); bx(c, 2.6, .6, 18, 0x9a7a2a, 0, h, 5); bx(c, 1.6, 1.4, 1.6, 0x5a4a2a, 0, h - 1.4, 0); cl(c, .04, .04, 8, 0x222222, 0, h - 8, 12); c.position.set(x, 0, z); c.rotation.y = rot; g.add(c); },
  torreTrelica(g, x, z, h = 20) { for (const [a, b] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) cl(g, .1, .1, h, 0x6a645a, x + a * .6, 0, z + b * .6, [b * .04, 0, -a * .04], 4); for (let y = 2; y < h; y += 3) bx(g, 2, .1, .1, 0x6a645a, x, y, z); brilho(g, 0xff4040, 3, x, h + .5, z); }
};

// ---------- os marcos (região → posto) ----------
// Cada função recebe o grupo do marco; o motor põe o grupo ao lado da estaca do posto.
const R1 = [
  (g) => { for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cl(g, .14, .2, 11, MAD, x, 0, z, [z * .05, 0, -x * .05], 5); bx(g, 3.6, 2.4, 3.6, 0x2a221b, 0, 10.8); luz(g, AMB, 0, 12.2, 1.81, 1.4, .8); cn(g, 3.2, 2, ESC, 0, 13.2, 0, 4).rotation.y = Math.PI / 4; brilho(g, 0xffa050, 6, 0, 12.2, 2.4); }, // A Torre
  (g) => { P.fogueira(g); bx(g, 2.4, .9, 1.6, PED, 3, 0, 1); bx(g, .6, .1, .3, 0x8a8070, 3, .9, 1); }, // Fogueira do Lago
  (g) => { const b = P.barco(g, 0, 0, .4); b.rotation.set(.18, .4, .25); b.position.y = -.6; cl(g, .08, .1, 5, MAD, -.2, 0, 1.2, [0, 0, .5]); }, // Barco Afundado
  (g) => { bx(g, 8, .4, 5, 0xc0b8a8, 0, 4.2); for (const x of [-3.5, 3.5]) cl(g, .25, .25, 4.2, 0xa8a090, x, 0, 0); bx(g, .8, 1.6, .6, VERM, -1, 0); bx(g, .8, 1.6, .6, VERM, 1, 0); bx(g, 4, 2.8, 3, 0x8a8278, 0, 0, -5); luz(g, 0x15161a, 0, 1.6, -3.48, 2, 1); }, // Posto de Gasolina
  (g) => { bx(g, 3, .5, 7, CON, 0, 2.5, -5); bx(g, 3, .5, 5, CON, 0, 1.6, 4, [-.35, 0, 0]); for (const z of [-7, -2]) cl(g, .5, .6, 2.5, CON2, 0, 0, z); for (let i = 0; i < 5; i++) P.rocha(g, (i % 2 - .5) * 2, 1 + i * .8, .6); }, // Ponte Quebrada
  (g) => { bx(g, 6, 4, 8, 0x1a1410); cn(g, 5, 2.6, ESC, 0, 4, 0, 4).rotation.y = Math.PI / 4; for (let i = 0; i < 4; i++) bx(g, .3, 3, .3, MAD2, -2.5 + i * 1.7, 0, 4.1); }, // Celeiro Queimado
  (g) => { P.torreTrelica(g, 0, 0, 24); bx(g, 2, 2, 2, 0x3a342c, 2.5); }, // Antena de Rádio
  (g) => { bx(g, 4, 4, 7, 0x8a8070); cn(g, 3.6, 2.6, ESC, 0, 4, 0, 4).rotation.y = Math.PI / 4; bx(g, 1.4, 5, 1.4, 0x8a8070, 0, 0, 4); cn(g, 1.1, 2.4, ESC, 0, 5, 4, 4); bx(g, .1, 1.2, .1, BRANCO, 0, 7.4, 4); bx(g, .7, .1, .1, BRANCO, 0, 8, 4); luz(g, AMB, 0, 1.4, 4.72, .8, 1.4); }, // A Capela
  (g) => { bx(g, 9, 8, 3, PED, 0, 0, 0); bx(g, 4, 4.6, 3.2, 0x0a0a0c, 0, 0, .1); cl(g, 2, 2, 3.2, 0x0a0a0c, 0, 4.4, .1, [Math.PI / 2, 0, 0], 12); }, // Túnel da Serra
  (g) => { for (const x of [-3, 3]) bx(g, 1.2, 7, 1.2, PED, x); bx(g, 7.4, 1.2, 1.4, PED, 0, 7); P.placa(g, 0, 3, 0x2a3a5a, 3.6, 3); } // Passagem do Norte
];
const R2 = [
  (g) => { for (let i = -1; i <= 1; i++) { bx(g, 1.6, 2.6, 2.4, 0xc0b8a8, i * 5); bx(g, 3, .15, .15, 0xd8c040, i * 5 + 2.3, 1.2); } bx(g, 18, .4, 4, 0x8a8278, 0, 3.2); }, // Pedágio
  (g) => { for (let i = 0; i < 9; i++) P.carro(g, (i % 3 - 1) * 3, Math.floor(i / 3) * 5.5 - 5, (Math.random() - .5) * .3, [0x6a3a22, 0x4a5058, 0x5a2a20, 0x3a4048, 0x6a5a3a][i % 5]); }, // Engarrafamento
  (g) => { bx(g, 10, .4, 6, 0xc0b8a8, 0, 4.2); for (const x of [-4.5, 4.5]) cl(g, .25, .25, 4.2, 0xa8a090, x, 0, 0); for (const x of [-2, 2]) bx(g, .8, 1.6, .6, 0x3a3a3a, x, 0, 0, [0, 0, x * .1]); bx(g, 5, 3, 3.6, 0x6a6258, 0, 0, -5.5); bx(g, 2, 1.6, .2, 0x0a0a0c, 0, .4, -3.68); }, // Posto Saqueado
  (g) => { const o = bx(g, 2.6, 2.6, 10, 0xd8a020); o.rotation.y = 1.2; for (let i = 0; i < 5; i++) { const j = luz(g, 0x1a1a1a, Math.cos(1.2) * (-3 + i * 1.6) + Math.sin(1.2) * 1.32, 1.9, -Math.sin(1.2) * (-3 + i * 1.6) + Math.cos(1.2) * 1.32, 1, .8); j.rotation.y = 1.2; } }, // Ônibus Escolar
  (g) => { for (const x of [-5, 5]) cl(g, .8, .9, 9, CON, x, 0, 0); bx(g, 14, 1, 5, CON2, -7, 9, 0, [0, 0, .12]); bx(g, 10, 1, 5, CON2, 8, 8, 0, [0, 0, -.25]); for (let i = 0; i < 4; i++) P.rocha(g, -1 + i, (i % 2) * 2 - 1, 1, CON); }, // Viaduto Partido
  (g) => { bx(g, 14, 3, 4, 0x6a5040); for (let i = 0; i < 6; i++) luz(g, i === 5 ? AMB : 0x15161a, -5.5 + i * 2.2, 1.6, 2.02, 1, .9); cl(g, .2, .2, 7, FER, 8, 0, 0); bx(g, 3.4, 1.6, .3, 0x8a2a30, 8, 6.4, 0); brilho(g, 0xff6060, 5, 8, 7.2, .4); }, // Motel
  (g) => { const c = P.caminhao(g, 0, 0, 0); c.rotation.z = 1.3; c.position.y = 1.2; const m = new T.Mesh(new T.CircleGeometry(7, 20), mat(0x0a0a0a)); m.rotation.x = -Math.PI / 2; m.position.y = .05; g.add(m); }, // Caminhão-Tanque
  (g) => { P.sacos(g, -4, 0, 6); P.sacos(g, 2, 0, 6); bx(g, 6, .2, .2, 0xd8c040, 0, 1.2, 2); bx(g, 3, 2, .1, 0xc8c0a0, 6, 1, 0); cl(g, .1, .1, 3, FER, 6, 0, -.1); }, // Barreira Militar
  (g) => { bx(g, 10, 3.4, 5, 0x5a5048); bx(g, 8, .2, 3, 0x3a342c, 0, 3.4, 4); bx(g, 7, 2.4, .2, 0xb8a888, 0, .6, 2.6); for (let i = 0; i < 2; i++) P.caminhao(g, -10 + i * 4, 6, .1); }, // Parada dos Caminhoneiros
  (g) => { P.placa(g, 0, 0, 0x2a5a3a, 6, 6); bx(g, 4, .3, 14, 0x2a2826, 0, 0, -8, [-.25, 0, 0]); } // Saída para a Cidade Afundada
];
const R3 = [
  (g) => { P.barco(g, 2, 2, .6, 0x5a4a3a); for (let i = 0; i < 4; i++) cl(g, .2, .2, 3, MAD, -2 + i * 1.3, -1, -2); bx(g, 6, .2, 2, MAD, -0.1, 1.6, -2); }, // Margem do Lago
  (g) => { for (const x of [-2, 2]) cl(g, .1, .1, 3, FER, x, -1); bx(g, 5, .2, 2, VID, 0, 2, 0); P.placa(g, 3.2, 0, 0x2a4a7a, 3.4, 1.2); }, // Ponto de Ônibus Submerso
  (g) => { P.predio(g, 0, 0, 8, 12, 8, 0x6a6a68); bx(g, 3, .2, 3, MAD, 0, 9.8, 4.6); P.barco(g, 4, 6, .3, 0x5a4a3a, .7); }, // Terceiro Andar
  (g) => { P.predio(g, 0, 0, 12, 9, 7, 0x8a7a68, false); for (let i = 0; i < 5; i++) cl(g, .5, .5, 7, 0xa89a88, -4.8 + i * 2.4, 0, 3.8); bx(g, 13, 1.2, 8, 0x7a6a58, 0, 9); for (let i = 0; i < 6; i++) bx(g, .8, .2, 1.1, [0x8a2a22, 0x2a4a6a, 0x6a6a2a][i % 3], -3 + i, 1.8, 5, [0, i, 0]); }, // Biblioteca Alagada
  (g) => { bx(g, 3, .5, 18, CON2, 0, 3); for (const z of [-7, 0, 7]) cl(g, .6, .7, 3, CON, 0, 0, z); }, // Ponte das Gaivotas
  (g) => { P.predio(g, -5, 0, 5, 18, 5, 0x5a5a5e); P.predio(g, 3, -3, 6, 24, 6, 0x6a6a6a); P.predio(g, 5, 6, 4, 14, 4, 0x585450); }, // Praça das Torres
  (g) => { bx(g, 10, .4, 8, MAD, 0, 2.2); P.tenda(g, -2, 0, 0xc8c0b0); P.tenda(g, 2, 1, 0xc8c0b0); bx(g, 1.6, .4, .4, VERM, -2, 4.6, 1.4); bx(g, .4, 1.6, .4, VERM, -2, 4, 1.4); }, // Hospital de Campanha
  (g) => { P.tanque(g, -3, 0, 2.4, 6); P.tanque(g, 3, -1, 2, 5); bx(g, 7, .5, .5, FER, 0, 3); bx(g, 4, 4, 4, CON, 0, 0, 5); }, // Estação de Bombeamento
  (g) => { P.predio(g, 0, 0, 12, 9, 9, 0x8a8478, false); const d = new T.Mesh(new T.SphereGeometry(3, 12, 8, 0, 6.3, 0, 1.6), mat(0x5a7a6a)); d.position.y = 9; g.add(d); bx(g, 3, .2, 2, 0xb8b0a4, 3, 9, 2); }, // Telhado da Prefeitura
  (g) => { for (let i = 0; i < 6; i++) cl(g, .2, .2, 3, MAD, -4 + i * 1.6, -1, 0); bx(g, 9, .2, 2, MAD, 0, 1.8, 0); P.barco(g, 0, 4, 1.4, 0x5a4a3a); } // Margem Norte
];
const R4 = [
  (g) => { for (let i = 0; i < 9; i++) P.arvore(g, (i % 3 - 1) * 3.5, Math.floor(i / 3) * 3.5 - 3.5, 7 + Math.random() * 4, 0x24361e); }, // Orla das Árvores
  (g) => { bx(g, 12, 5, 6, 0x5a6a48); cn(g, 7.5, 2.4, 0x3a4a30, 0, 5, 0, 4).rotation.y = Math.PI / 4; for (let i = 0; i < 5; i++) luz(g, 0x101410, -4.5 + i * 2.2, 2.6, 3.02, 1.2, 1.2); cl(g, .1, .1, 6, FER, 7, 0, 0); }, // Escola Coberta de Musgo
  (g) => { const c = new T.Group(); bx(c, 2.4, 1.1, .9, 0x6a5038, 0, 1.4); for (const [x, z] of [[-.9, -.3], [.9, -.3], [-.9, .3], [.9, .3]]) cl(c, .08, .08, 1.4, 0x5a4030, x, 0, z); bx(c, .5, 1.1, .5, 0x6a5038, 1.4, 2.2); for (const s of [-1, 1]) cl(c, .04, .04, 1.2, 0xc0a880, 1.4, 3.2, s * .25, [s * .5, 0, 0]); g.add(c); }, // Trilha dos Cervos
  (g) => { P.arvore(g, 0, 0, 14, 0x2a3c22); bx(g, 3.4, 2.2, 3, 0x5a4a30, 0, 6); cn(g, 2.8, 1.4, ESC, 0, 8.2, 0, 4).rotation.y = Math.PI / 4; for (let i = 0; i < 6; i++) bx(g, .8, .08, .3, MAD, 1.8, i, .8); }, // Casa na Árvore
  (g) => { const m = new T.Mesh(new T.CircleGeometry(7, 20), mat(0x3a3632)); m.rotation.x = -Math.PI / 2; m.position.y = .08; g.add(m); for (let i = 0; i < 6; i++) P.seca(g, Math.cos(i) * 5, Math.sin(i) * 5, 4); }, // Clareira das Cinzas
  (g) => { for (let i = 0; i < 7; i++) P.rocha(g, (i - 3) * 1.6, Math.sin(i) * 1.5, .9, 0x4a5a48); const m = new T.Mesh(new T.PlaneGeometry(3, 14), new T.MeshLambertMaterial({ color: 0x3a5a6a })); m.rotation.x = -Math.PI / 2; m.position.y = .15; g.add(m); }, // Riacho Escondido
  (g) => { for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cl(g, .16, .22, 15, MAD, x, 0, z, null, 5); bx(g, 3.4, 2, 3.4, 0x3a3428, 0, 14.2); cn(g, 2.8, 1.6, ESC, 0, 16.2, 0, 4).rotation.y = Math.PI / 4; luz(g, AMB, 0, 15.2, 1.71, 1.2, .7); }, // Torre de Vigia Florestal
  (g) => { for (const z of [-8, 8]) for (const x of [-1, 1]) cl(g, .15, .15, 4, MAD, x, 0, z); for (let i = -7; i <= 7; i++) bx(g, 2, .1, .5, MAD2, 0, 2.6 - Math.cos(i / 7 * 1.4) * .8, i); }, // Ponte de Cordas
  (g) => { P.tenda(g, -2, 0, 0x5a6a3a); P.tenda(g, 2, -1, 0x6a5a3a, .4); P.fogueira(g, 0, 3); bx(g, 1, .6, .8, 0x3a4a5a, 3, 0, 3); }, // Acampamento Abandonado
  (g) => { for (const x of [-4, 4]) P.arvore(g, x, 0, 12, 0x24361e); const a = new T.Mesh(new T.TorusGeometry(4, .4, 6, 16, Math.PI), mat(0x2c3a20)); a.position.y = 7; g.add(a); } // Saída da Mata
];
const R5 = [
  (g) => { for (let i = 0; i < 3; i++) { const a = new T.Group(); bx(a, 2.2, 2.4, 5, 0xd8d0c8, 0, .3); bx(a, 2.3, .4, 5.1, VERM, 0, 1.6); a.position.set(-4 + i * 4, 0, 0); a.rotation.y = .2 * i; g.add(a); } }, // Estacionamento das Ambulâncias
  (g) => { P.predio(g, 0, 0, 14, 6, 6, 0xa8a8a0); bx(g, 4, 3.4, .2, VID, 0, 0, 3.02); bx(g, 8, .3, 3, 0x8a8a84, 0, 3.6, 4); }, // Recepção
  (g) => { P.predio(g, 0, 0, 8, 5, 6, 0x9a9a92, false); bx(g, 2, .5, .2, 0x2a8a4a, 0, 3.6, 3.05); bx(g, .5, 2, .2, 0x2a8a4a, 0, 2.85, 3.05); for (let i = 0; i < 5; i++) bx(g, .5, .5, .5, BRANCO, -3 + i * 1.4, 0, 4.5); }, // Farmácia Central
  (g) => { P.predio(g, 0, 0, 10, 6, 6, 0xc8b0a0); bx(g, 3, .2, 1.4, 0xd8a020, 4, 1.4, 5, [0, 0, .5]); cl(g, .1, .1, 2, FER, 3, 0, 5); sf(g, .5, 0xb84a3a, -3, .5, 5); sf(g, .5, 0x3a6ab8, -2, .5, 5.6); }, // Ala Pediátrica
  (g) => { P.predio(g, 0, 0, 10, 5, 7, 0x8a948e, false); for (let i = 0; i < 3; i++) P.tanque(g, -3 + i * 3, 5, .8, 2, 0x9ec8d0); bx(g, 4, 2.4, .1, VID, 0, 1, 3.52); }, // Laboratório
  (g) => { P.predio(g, 0, 0, 7, 16, 6, 0x9a9890); for (let y = 0; y < 15; y += 2.6) { bx(g, 3, .2, 1.6, FER, 2, y, 3.8); bx(g, .1, 2.6, .1, FER, 3.4, y, 4.5); } }, // Escada de Emergência
  (g) => { P.predio(g, 0, 0, 12, 14, 12, 0x9a9a92, false); const c = new T.Mesh(new T.CircleGeometry(4.5, 24), mat(0x3a3a3a)); c.rotation.x = -Math.PI / 2; c.position.y = 14.05; g.add(c); bx(g, .5, .05, 3, 0xd8c040, -1, 14.1); bx(g, .5, .05, 3, 0xd8c040, 1, 14.1); bx(g, 2, .05, .5, 0xd8c040, 0, 14.1); }, // Heliponto
  (g) => { P.predio(g, 0, 0, 10, 6, 8, 0x6a7a6a, false); for (let i = 0; i < 6; i++) bx(g, 10.4, .2, .1, i % 2 ? 0xd8c040 : 0x1a1a1a, 0, 1 + i * .8, 4.06, [0, 0, (i % 2 - .5) * .1]); bx(g, 3, 3.6, .2, 0x4a2a22, 0, 0, 4.05); }, // Ala Selada
  (g) => { P.predio(g, 0, 0, 9, 4, 5, 0x8a8a84, false); bx(g, 3, 2.8, .2, FER, 0, 0, 2.6); for (let i = 0; i < 4; i++) bx(g, 1, 1.2, 1, [0x4a4a4a, 0x2a4a2a][i % 2], -3 + i * 2, 0, 5); }, // Saída de Serviço
  (g) => { for (const x of [-4, 4]) bx(g, 1.4, 5, 1.4, 0x9a9a92, x); bx(g, 7, .3, .2, FER, -.5, 1.5, 0, [0, .5, 0]); bx(g, 7, .3, .2, FER, -.5, 3, 0, [0, .5, 0]); P.cerca(g, 5, 0, 5, 2); } // Portão Norte
];
const R6 = [
  (g) => { bx(g, 4, 3, 3, 0x6a5a48); bx(g, 6, .2, .2, 0xd8c040, 5, 1.2, 0, [0, 0, .4]); P.cerca(g, -12, 2, 6, 1.8); }, // Portaria da Fábrica
  (g) => { const cs = [0x7a3e22, 0x2a4a6a, 0x5a6a3a, 0x8a6a2a]; for (let i = 0; i < 6; i++) P.container(g, (i % 3) * 3 - 3, Math.floor(i / 3) * 7 - 3, 0, cs[i % 4]); P.container(g, 0, 0, .2, 0x8a2a22, 2.6); }, // Pátio dos Contêineres
  (g) => { bx(g, 16, 7, 10, 0x5a4a3e); bx(g, 16.4, .6, 10.4, 0x7a3e22, 0, 7); for (let i = 0; i < 4; i++) luz(g, i === 2 ? AMB : 0x15161a, -6 + i * 4, 4, 5.02, 2.4, 1.4); }, // Galpão das Máquinas
  (g) => { P.chamine(g, 0, 0, 26); bx(g, 6, 4, 6, 0x5a4a3e, 4, 0, 3); }, // Chaminé Alta
  (g) => { bx(g, 8, 4, 6, 0x5a4a3e); luz(g, AMB, 0, 1.6, 3.02, 3, 1.6); brilho(g, 0xffa050, 6, 0, 1.6, 3.5); for (let i = 0; i < 3; i++) bx(g, 1, .8, .8, FER, -3 + i * 1.5, 0, 4.5); P.fogueira(g, 4, 5); }, // Oficina dos Sobreviventes
  (g) => { for (let i = 0; i < 14; i++) { const m = bx(g, 1 + Math.random() * 2, .6 + Math.random(), 1 + Math.random() * 2, [FERR, FER, 0x5a5a5a][i % 3], (Math.random() - .5) * 8, Math.random() * 3, (Math.random() - .5) * 8); m.rotation.set(Math.random(), Math.random(), Math.random()); } }, // Depósito de Sucata
  (g) => { for (let i = 0; i < 3; i++) P.tanque(g, -4 + i * 4, 0, 1.2, 3, 0x6a6a62); P.torreTrelica(g, 0, -5, 14); P.cerca(g, -6, 4, 7, 2); }, // Subestação Elétrica
  (g) => { P.trilho(g, -2, 0, 24); P.trilho(g, 2, 0, 24); for (let i = 0; i < 2; i++) bx(g, 2.6, 3, 8, [0x5a3a2a, 0x3a4a5a][i], -2 + i * 4, .3, -4 + i * 6); }, // Pátio Ferroviário
  (g) => { for (const x of [-7, 7]) for (const z of [-2, 2]) cl(g, .4, .4, 12, 0x9a7a2a, x, 0, z, null, 4); bx(g, 15, 1.2, 1, 0x9a7a2a, 0, 12, -2); bx(g, 15, 1.2, 1, 0x9a7a2a, 0, 12, 2); bx(g, 2, 1.4, 5, 0x5a4a2a, 2, 10.6); P.container(g, 2, 0, 0, 0x2a4a6a, 4); }, // Ponte Rolante
  (g) => { bx(g, 12, 9, 3, CON); bx(g, 6, 6, 3.2, 0x0a0a0c, 0, 0, .1); P.trilho(g, 0, 8, 14); } // Boca do Túnel
];
const R7 = [
  (g) => { bx(g, 12, 1.2, 4, CON2); bx(g, 12, .2, 4, 0xd8c040, 0, 1.2, 1.8); for (let i = 0; i < 4; i++) cl(g, .3, .3, 5, CON, -5 + i * 3.4, 1.2, -1.2); brilho(g, 0xb0c8ff, 5, 0, 5, 0); }, // Plataforma da Entrada
  (g) => { for (let i = 0; i < 5; i++) { bx(g, .5, 1.1, 2, 0x8a8a8a, -4 + i * 2); bx(g, .1, .1, 1, 0xc8c8c8, -3.4 + i * 2, .9, 0, [0, 0, i * .4]); } }, // Catracas
  (g) => { bx(g, 14, 6, 8, 0x3a3e44); bx(g, 10, 4, .2, 0x0a0a0c, 0, 0, 4.02); P.placa(g, 0, 5, 0x2a4a7a, 5, 4); brilho(g, 0xb0c8ff, 6, 0, 4, 4.5); }, // Primeira Estação
  (g) => { bx(g, 10, 8, 3, CON); cl(g, 3, 3, 3.2, 0x050507, 0, 3, .1, [Math.PI / 2, 0, 0], 16); for (let i = 0; i < 6; i++) brilho(g, 0x8aa0ff, 1.4, -4 + i * 1.6, 5 + Math.sin(i) * 1.5, 2.6); }, // Túnel dos Ecos
  (g) => { bx(g, 14, 6, 8, 0x40444a); bx(g, 10, 4, .2, 0x0a0a0c, 0, 0, 4.02); P.placa(g, 0, 5, 0x6a2a2a, 5, 4); P.carro(g, 6, 6, .5, 0x3a4048); }, // Segunda Estação
  (g) => { bx(g, 10, 6, 3, CON); cl(g, 2.6, 2.6, 3.2, 0x050507, 0, 2.6, .1, [Math.PI / 2, 0, 0], 16); const m = new T.Mesh(new T.CircleGeometry(5, 18), new T.MeshLambertMaterial({ color: 0x2a3a4a })); m.rotation.x = -Math.PI / 2; m.position.set(0, .2, 4); g.add(m); }, // Galeria Inundada
  (g) => { bx(g, 8, 4, 6, 0x3a3e44); for (let i = 0; i < 5; i++) luz(g, [0x40ff80, 0xff4040, AMB][i % 3], -3 + i * 1.5, 2, 3.02, .9, .5); brilho(g, 0x60ff90, 4, 0, 2, 3.5); }, // Sala de Controle
  (g) => { bx(g, 14, 6, 8, 0x44403a); bx(g, 10, 4, .2, 0x0a0a0c, 0, 0, 4.02); P.placa(g, 0, 5, 0x2a6a3a, 5, 4); P.sacos(g, 5, 6, 6); }, // Terceira Estação
  (g) => { bx(g, 3, .6, 14, 0x6a6a6a, 0, 3, 0, [.45, 0, 0]); for (const x of [-1.6, 1.6]) bx(g, .2, 1.2, 14, 0x2a2a2a, x, 3.6, 0, [.45, 0, 0]); }, // Escada Rolante Parada
  (g) => { bx(g, 12, 7, 3, CON); bx(g, 5, 5, 3.2, 0xfff0c0, 0, 0, .1); brilho(g, 0xfff0c0, 16, 0, 3, 2); } // Saída para o Sol
];
const R8 = [
  (g) => { for (let i = 0; i < 8; i++) P.vidro(g, (Math.random() - .5) * 10, (Math.random() - .5) * 10, .6 + Math.random()); P.placa(g, 0, 0, 0x8a6a2a, 3, 3); }, // Borda do Deserto
  (g) => { cl(g, 1.6, 1.6, 16, BRANCO, 0, 1.6, 0, [Math.PI / 2, 0, .2]); bx(g, 18, .4, 3, BRANCO, 0, 1.6, 0, [0, .2, .1]); bx(g, 5, .3, 2, BRANCO, -1, 2, -8, [0, .2, 0]); bx(g, .4, 3, 2.4, BRANCO, -1, 2, -8.4, [0, .2, 0]); }, // Carcaça do Avião
  (g) => { cl(g, 1.6, 1.6, 1.2, PED, 0, 0, 0, null, 12); cl(g, 1.2, 1.2, 1.3, 0x0a0a0a, 0, 0, 0, null, 12); for (const x of [-1.5, 1.5]) cl(g, .1, .1, 3, MAD, x, 1, 0); bx(g, 3.2, .15, .15, MAD, 0, 4); }, // Poço Seco
  (g) => { const v = new T.Mesh(new T.BoxGeometry(10, 5, 6), new T.MeshLambertMaterial({ color: 0x9ec8d0, transparent: true, opacity: .35 })); v.position.y = 2.5; g.add(v); cn(g, 6, 2.4, 0x8ab0b8, 0, 5, 0, 4).rotation.y = Math.PI / 4; for (let i = 0; i < 4; i++) P.arvore(g, -3 + i * 2, 0, 2.5, 0x3a5a2a); }, // Estufa de Vidro
  (g) => { for (let i = 0; i < 4; i++) { const t = new T.Mesh(new T.CylinderGeometry(2.5 - i * .3, .5, 12, 10, 1, true), new T.MeshLambertMaterial({ color: 0xc8a870, transparent: true, opacity: .25, side: T.DoubleSide })); t.position.y = 6; t.rotation.y = i; t.userData.gira = 1 + i * .3; g.add(t); } }, // Tempestade de Areia
  (g) => { const m = new T.Mesh(new T.CircleGeometry(5, 20), new T.MeshLambertMaterial({ color: 0x3a7a8a })); m.rotation.x = -Math.PI / 2; m.position.y = .15; g.add(m); for (let i = 0; i < 4; i++) P.palmeira(g, Math.cos(i * 1.6) * 6, Math.sin(i * 1.6) * 6); P.tanque(g, 7, 0, 1, 3); }, // Oásis Artificial
  (g) => { for (let i = 0; i < 10; i++) { const c = P.carro(g, (Math.random() - .5) * 12, (Math.random() - .5) * 12, Math.random() * 3, [0x6a3a22, 0x7a5a3a, 0x5a4a3a][i % 3]); if (i % 3 === 0) { c.position.y = 1.1; c.rotation.z = 3.14; } } }, // Cemitério de Carros
  (g) => { P.placa(g, 0, 0, 0x2a5a3a, 7, 7); bx(g, 3, .2, .2, BRANCO, 0, 6.2, .1); }, // Placa da Rodovia Costeira
  (g) => { for (let i = 0; i < 3; i++) { const d = new T.Mesh(new T.SphereGeometry(5, 12, 6, 0, 6.3, 0, 1.2), mat(0xc8a070)); d.scale.y = .4; d.position.set(-6 + i * 6, -1, (i % 2) * 4); g.add(d); } }, // Dunas do Litoral
  (g) => { bx(g, 4, .3, 3, MAD, 0, 2); for (const x of [-1.6, 1.6]) cl(g, .15, .15, 2, MAD, x, 0, 1); bx(g, 4, 1, .1, MAD, 0, 2.3, -1.5); } // Vista do Mar
];
const R9 = [
  (g) => { for (let i = 0; i < 8; i++) cl(g, .35, .35, 4, MAD, -6 + i * 1.7, -1.5, 0); bx(g, 14, .3, 4, MAD, 0, 2.4, 1.6); P.barco(g, 0, 6, 1.4, 0x5a5048); }, // Cais de Entrada
  (g) => { for (let i = 0; i < 4; i++) { P.barco(g, -6 + i * 4, 0, 1.57, [0x6a3a22, 0x2a4a6a, 0x5a6a3a, 0x8a6a2a][i], .8); P.tenda(g, -6 + i * 4, 0, 0xc8a050); } brilho(g, 0xffa050, 6, 0, 3, 0); }, // Mercado dos Barcos
  (g) => { bx(g, 14, 7, 8, 0x5a5048); cn(g, 9, 3, ESC, 0, 7, 0, 4).rotation.y = Math.PI / 4; bx(g, 4, 5, .2, 0x2a1a12, 0, 0, 4.02); luz(g, AMB, 0, 2.2, 4.1, 1.6, 2.4); }, // Armazém dos Rumores
  (g) => { const n = new T.Group(); bx(n, 7, 5, 30, 0x5a3a2a); bx(n, 5, 4, 6, BRANCO, 0, 5, -8); cl(n, .6, .6, 6, 0x8a2a22, 0, 9, -8); bx(n, 6, 3, 8, 0x4a4a4a, 0, 5, 6); n.rotation.set(0, .5, .25); n.position.y = -1.5; g.add(n); }, // Navio Encalhado
  (g) => { P.grua(g, 0, 0, 20, .6); P.container(g, 6, 4, .6, 0x2a4a6a); }, // Guindaste do Porto
  (g) => { bx(g, 9, 4, 7, 0x4a3a2a); cn(g, 6, 2.4, ESC, 0, 4, 0, 4).rotation.y = Math.PI / 4; for (let i = 0; i < 3; i++) luz(g, AMB, -3 + i * 3, 2, 3.52, 1.4, 1); brilho(g, 0xffa050, 7, 0, 2, 4); bx(g, 1.8, 1.2, .1, 0x6a2a22, 4.4, 4, 3.6); }, // Taberna do Cais
  (g) => { for (let i = 0; i < 9; i++) bx(g, .3, 4 - Math.abs(i - 4) * .5, .3, MAD, 0, 0, -8 + i * 2); bx(g, .4, .4, 18, MAD, 0, 0, 0); P.grua(g, 8, 0, 14, 1.57); }, // Estaleiro
  (g) => { cl(g, 1.6, 2.4, 14, BRANCO, 0, 0, 0, null, 12); for (let y = 2; y < 14; y += 4) cl(g, 2.2, 2.2, 1.2, VERM, 0, y, 0, null, 12); cl(g, 1.6, 1.6, 2, 0x2a2a2a, 0, 14, 0, null, 12); brilho(g, 0xfff0c0, 7, 0, 15, 0); }, // Farol do Porto
  (g) => { P.placa(g, 0, 0, 0x6a4a2a, 4, 4); for (let i = 0; i < 5; i++) P.rocha(g, -6 + i * 3, 4, 1.2); }, // Estrada da Serra
  (g) => { for (let i = 0; i < 6; i++) P.rocha(g, (Math.random() - .5) * 10, (Math.random() - .5) * 6, 1.5 + Math.random() * 2); P.tenda(g, 0, 0, 0x5a5a6a); P.fogueira(g, 3, 3); } // Pé da Serra
];
const R10 = [
  (g) => { P.placa(g, 0, 0, 0x5a5a5a, 3, 2.5); for (let i = 0; i < 4; i++) P.rocha(g, i * 2 - 3, 3, 1.4, 0x6a6a6a); }, // Primeira Curva
  (g) => { for (let i = 0; i < 12; i++) { const a = i / 12 * 3.6 - .3; P.rocha(g, Math.cos(a) * 4, Math.sin(a) * 4, 1.4, 0x6a6460); } cn(g, 5, 2.4, 0x4a4440, 0, 2.6, 0, 8); P.fogueira(g, 0, 0); brilho(g, 0xffa050, 6, 0, 1.2, 0); }, // Abrigo de Pedra
  (g) => { bx(g, 8, 18, 4, 0x5a5650, 0, 0, -3); const q = new T.Mesh(new T.PlaneGeometry(3, 18), new T.MeshLambertMaterial({ color: 0xc8d8e0, transparent: true, opacity: .7 })); q.position.set(0, 9, -.9); q.userData.agua = 1; g.add(q); const m = new T.Mesh(new T.CircleGeometry(4, 18), new T.MeshLambertMaterial({ color: 0x5a7a8a })); m.rotation.x = -Math.PI / 2; m.position.set(0, .15, 2); g.add(m); }, // Cachoeira Fria
  (g) => { bx(g, 3, 10, 18, 0x5a5650, -4); bx(g, 3, 10, 18, 0x5a5650, 4); for (let i = 0; i < 6; i++) cl(g, .08, .08, 1.2, MAD, 2.2, 0, -7 + i * 3, null, 4); }, // Trilha Estreita
  (g) => { bx(g, 6, .3, 6, PED, 0, 0); P.cerca(g, -3, 3, 5, 1.5); bx(g, .3, 1.4, .3, FER, 2.4, .3, 2.4); }, // Mirante das Nuvens
  (g) => { for (const z of [-9, 9]) for (const x of [-1, 1]) cl(g, .2, .2, 5, MAD, x, 0, z); for (let i = -8; i <= 8; i++) bx(g, 2.2, .12, .5, MAD2, 0, 3.4 - Math.cos(i / 8 * 1.4) * 1.2, i, [0, 0, Math.sin(i) * .06]); }, // Ponte do Vento
  (g) => { bx(g, 6, 3.4, 5, 0x5a5650); bx(g, 6.4, .4, 5.4, 0x3a3634, 0, 3.4); P.torreTrelica(g, 4, 0, 10); luz(g, AMB, 0, 1.8, 2.52, 1.4, .8); P.sacos(g, -3, 4, 6); }, // Posto Avançado
  (g) => { for (let i = 0; i < 10; i++) bx(g, 4, .6, 1.4, 0x6a6460, 0, i * .6, -i * 1.3); }, // Escadaria de Pedra
  (g) => { for (const x of [-4.5, 4.5]) bx(g, 2, 9, 2, 0x6a6460, x); bx(g, 11, 2, 2.4, 0x6a6460, 0, 9); bx(g, 7, 7, .3, FER, 0, 0, .1); brilho(g, 0xfff0c0, 6, 0, 11, 0); }, // Portão do Farol
  (g) => { cl(g, 2.6, 3.8, 26, BRANCO, 0, 0, 0, null, 14); for (let y = 4; y < 26; y += 6) cl(g, 3.6, 3.6, 1.6, VERM, 0, y, 0, null, 14); cl(g, 3, 3, 3, 0x2a2a2a, 0, 26, 0, null, 14); cn(g, 3.2, 2.4, VERM, 0, 29, 0, 14); brilho(g, 0xfff0c0, 14, 0, 27.5, 0); const f = new T.Mesh(new T.ConeGeometry(6, 70, 16, 1, true), new T.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: .12, side: T.DoubleSide, depthWrite: false })); f.rotation.z = Math.PI / 2; f.position.set(35, 27.5, 0); const piv = new T.Group(); piv.position.y = 0; piv.add(f); piv.userData.farol = 1; g.add(piv); } // O Farol (feixe girando)
];
export const MARCOS = [R1, R2, R3, R4, R5, R6, R7, R8, R9, R10];
