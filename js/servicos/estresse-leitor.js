// Saúde › Consciência Plena (v2.48.0): lê o print "Linha tempo estresse" do Samsung Health no próprio aparelho, pelas cores.
// Entrada: ImageData. Saída: { pct: [relaxado, baixo, moderado, alto], pontos: [{ h, v }], pico } ou { erro }.
// shortcut: conhece só o layout de dez/2026 no tema escuro; se o Samsung Health mudar, ajustar as medidas (base 1080 px de largura).
export const NIVEIS = ['Relaxado', 'Baixo', 'Moderado', 'Alto'];
export function lerEstresse({ width: W, height: H, data }) {
  const s = W / 1080, X0 = Math.round(74 * s), X1 = Math.round(1006 * s);
  const cor = (x, y) => { const i = (y * W + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  // 0 azul, 1 verde, 2 amarelo, 3 laranja; -1 = cinza/preto
  const nivel = (x, y) => {
    const [r, g, b] = cor(x, y), mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
    if (d < 90 || mx < 130) return -1;
    const t = mx === r ? ((g - b) / d) * 60 : mx === g ? 120 + ((b - r) / d) * 60 : 240 + ((r - g) / d) * 60;
    return t > 170 ? 0 : t > 75 ? 1 : t > 40 ? 2 : t >= 0 ? 3 : -1;
  };
  const cinza = (x, y, a, z) => { const c = cor(x, y), m = Math.max(...c); return m - Math.min(...c) < 14 && m >= a && m <= z; };
  // 1) as 4 barras de porcentagem: uma cor só, começando na esquerda, e o resto no cinza do trilho
  const linhas = [];
  for (let y = 0; y < H; y++) {
    const n = [0, 0, 0, 0]; let tri = 0;
    for (let x = X0 + 2; x < X1 - 2; x += 2) { const k = nivel(x, y); if (k >= 0) n[k]++; else if (cinza(x, y, 45, 75)) tri++; }
    const tot = (X1 - X0 - 4) / 2, k = n.indexOf(Math.max(...n)), outras = n.reduce((a, b) => a + b, 0) - n[k];
    linhas.push(n[k] + tri > tot * .94 && outras < tot * .01 ? { k: n[k] ? k : -1, tri: true } : null);
  }
  const barras = [];
  for (let y = 0; y < H; y++) if (linhas[y]) { const a = y; while (y < H && linhas[y]) y++; if (y - a > 35 * s) barras.push({ a, b: y - 1 }); }
  const q = barras.slice(-4);
  if (q.length < 4) return { erro: 'Não achei as 4 barras (Relaxado, Baixo, Moderado, Alto). O print precisa mostrar o gráfico e as barras inteiras.' };
  const pct = q.map(({ a, b }, i) => { const y = (a + b) >> 1; let n = 0; for (let x = X0; x <= X1; x++) if (nivel(x, y) === i) n++; return Math.round(n / (918 * s) * 100); });
  const soma = pct.reduce((a, b) => a + b, 0);
  if (soma < 94 || soma > 106) return { erro: 'As porcentagens lidas somam ' + soma + '%. Tente outro print, sem cortes.' };
  // 2) o eixo das horas: linha cinza fina, de ponta a ponta, acima da primeira barra
  let eixo = -1;
  for (let y = Math.round(q[0].a - 100 * s); y > q[0].a - 230 * s && y > 0; y--) { let n = 0; for (let x = X0; x <= X1; x++) if (cinza(x, y, 45, 110)) n++; if (n > (X1 - X0) * .95) { eixo = y; break; } }
  if (eixo < 0 || eixo - 301 * s < 0) return { erro: 'Achei as barras, mas não o gráfico da linha do tempo. Role a tela até ele aparecer inteiro.' };
  // 3) a curva: por coluna, topo e base do traço; nos picos vale a ponta, no resto o meio
  const alto = 301 * s, meio = 5 * s, col = [];
  for (let x = X0; x <= X1; x++) { let t = -1, b = -1; for (let y = Math.round(eixo - alto); y < eixo - 3 * s; y++) if (nivel(x, y) >= 0) { if (t < 0) t = y; b = y; } if (t >= 0) col.push({ x, t, b }); }
  if (col.length < 10) return { erro: 'O gráfico deste print está vazio.' };
  const j = Math.round(6 * s), pontos = [];
  for (let m = 0; m < 144; m++) { // de 10 em 10 minutos
    const xm = X0 + (m / 144) * (X1 - X0), perto = col.filter((c) => Math.abs(c.x - xm) <= (X1 - X0) / 288);
    if (!perto.length) continue;
    const ys = perto.map((c) => { const viz = col.filter((o) => Math.abs(o.x - c.x) <= j); return c.t <= Math.min(...viz.map((o) => o.t)) ? c.t + meio : c.b >= Math.max(...viz.map((o) => o.b)) ? c.b - meio : (c.t + c.b) / 2; });
    const md = ys.reduce((a, b) => a + b, 0) / ys.length;
    const y = ys.reduce((a, b) => (Math.abs(b - md) > Math.abs(a - md) ? b : a), md);
    pontos.push({ h: m / 6, v: Math.max(0, Math.min(100, Math.round((eixo - y) / alto * 100))) });
  }
  const topo = Math.min(...col.map((c) => c.t)), cume = col.filter((c) => c.t <= topo + 1 * s), px = cume[cume.length >> 1].x;
  return { pct, pontos, pico: (px - X0) / (X1 - X0) * 24 };
}
