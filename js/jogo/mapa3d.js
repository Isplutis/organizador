// Mapa 3D (v2.12.0): a carta do batedor. Uma região por vez, com relevo, clima, vida e Névoa próprios, e o marco de cada posto.
// Carrega lib/three/three.min.js só quando o Mapa abre. Quem usa: js/jogo/mapa.js (criarMapa3D).
import { iniciarKit, MARCOS, P, brilho } from './mapa3d-kit.js';

let carregando = null;
export function carregarThree() {
  if (window.THREE) return Promise.resolve(window.THREE);
  return carregando || (carregando = new Promise((ok, erro) => {
    const s = document.createElement('script'); s.src = 'lib/three/three.min.js'; s.onload = () => ok(window.THREE); s.onerror = () => { carregando = null; erro(new Error('three')); }; document.head.appendChild(s);
  }));
}
export function temWebGL() { try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); } catch { return false; } }

// ---------- as 10 regiões ----------
// forma: relevo · nagua: nível da água (null = sem água) · pal: chão, mato, rocha, topo · esp: o que se espalha · part: partículas · nev: cor da Névoa
const REG = [
  { forma: 'vale', amp: 46, nagua: 1.6, lago: { posto: 2, dx: -20, dz: 4, r: 22 }, rio: true, pal: [[.20, .16, .12], [.14, .15, .10], [.09, .085, .08], [.55, .52, .48]], esp: [['arvore', 380, 0x2a2a1e, .55]], part: 'cinzas', estrada: 34, nev: 0x8a8a90 },
  { forma: 'plano', amp: 14, nagua: null, pal: [[.26, .21, .15], [.22, .19, .12], [.13, .11, .09], [.40, .34, .26]], esp: [['seca', 160], ['rocha', 90, 0x5a4a3a]], part: 'poeira', rodovia: true, nev: 0x9a8a78 },
  { forma: 'inundado', amp: 8, nagua: 3, corr: 'postos', pal: [[.16, .15, .13], [.12, .14, .11], [.10, .10, .10], [.30, .30, .30]], esp: [['predio', 110, 0x5a5a5e]], part: 'cinzas', nev: 0x7a8a96, gaivotas: true },
  { forma: 'colinas', amp: 30, nagua: 1, pal: [[.10, .12, .07], [.07, .11, .05], [.09, .09, .08], [.22, .26, .18]], esp: [['pinheiro', 900, 0x1e3018], ['rocha', 40, 0x4a5246]], part: 'vagalumes', nev: 0x6e7e6e },
  { forma: 'cidade', amp: 5, nagua: null, pal: [[.17, .17, .17], [.14, .15, .13], [.10, .10, .11], [.30, .30, .30]], esp: [['predio', 170, 0x8a8a84], ['seca', 50]], part: 'cinzas', luzes: 0xff3030, nev: 0x8a9a88 },
  { forma: 'plano', amp: 10, nagua: null, pal: [[.20, .13, .09], [.17, .12, .08], [.12, .08, .06], [.36, .22, .14]], esp: [['container', 220], ['chamine', 14], ['rocha', 50, 0x6a3a22]], part: 'faiscas', nev: 0x9a7a66 },
  { forma: 'plano', amp: 8, nagua: null, fundo: -4, escuro: .55, pal: [[.10, .10, .11], [.09, .09, .10], [.07, .07, .08], [.20, .20, .22]], esp: [['predio', 90, 0x3a3e44], ['rocha', 60, 0x3a3a40]], part: 'cinzas', luzes: 0xa8c0ff, semChuva: true, nev: 0x4a5266 },
  { forma: 'dunas', amp: 10, nagua: .4, mar: 'norte', pal: [[.42, .33, .21], [.38, .30, .19], [.30, .22, .15], [.55, .45, .30]], esp: [['cristal', 160], ['seca', 30]], part: 'areia', calor: true, nev: 0xc8b08a },
  { forma: 'costa', amp: 14, nagua: 1.6, mar: 'leste', pal: [[.18, .18, .18], [.14, .16, .13], [.10, .10, .10], [.34, .34, .33]], esp: [['navio', 7], ['container', 60], ['arvore', 120, 0x2a3024, .4]], part: 'cinzas', nev: 0x8a9298, gaivotas: true },
  { forma: 'serra', amp: 60, nagua: null, pal: [[.20, .20, .20], [.15, .17, .14], [.28, .28, .30], [.62, .64, .66]], esp: [['pinheiro', 300, 0x26302a], ['rocha', 140, 0x6a6a6a]], part: 'neve', sempreNeblina: true, nev: 0xc8ccd0 }
];
const HORAS = {
  amanhecer: { topo: 0x1c1a26, hor: 0xd88a5a, sol: 0xffc9a0, nevoa: 0x6e6878, luz: [-1, .28, .2], fog: 0x3a3236, agua: 0x3a4a5a },
  dia: { topo: 0x2c3a46, hor: 0xa8a49a, sol: 0xfff2dd, nevoa: 0x8a8a90, luz: [.3, 1, .4], fog: 0x6c6c68, agua: 0x40586a },
  entardecer: { topo: 0x15121a, hor: 0xe07a3a, sol: 0xff9a50, nevoa: 0x5e5a6e, luz: [1, .22, -.5], fog: 0x3a2a24, agua: 0x3c3a48 },
  noite: { topo: 0x05060a, hor: 0x1c2232, sol: 0x8fa6d8, nevoa: 0x2c3040, luz: [-.4, .7, -.6], fog: 0x0c0e14, agua: 0x141c2a }
};
const horaReal = () => { const h = new Date().getHours(); return h >= 5 && h < 8 ? 'amanhecer' : h >= 8 && h < 17 ? 'dia' : h >= 17 && h < 19 ? 'entardecer' : 'noite'; };

// ---------- ruído ----------
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function ruido(x, y) { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
const fbm = (x, z, s) => { let h = 0, f = .016, a = 1; for (let i = 0; i < 5; i++) { h += a * ruido(x * f + s, z * f + s * 1.7); f *= 2.05; a *= .5; } return h / 1.94; };
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const TAM = 360;
// coordenadas do lore (viewBox 354×620) → mundo
export const paraMundo = (v) => [(v.x / 354 - .5) * 190, (v.y / 620 - .5) * 236];

// ---------- o motor ----------
// opts: { aoTocar(i), aoAviso(texto) }  ·  dados: { regiao, atual (0-10; 10 = região toda feita), lore: [{x,y}], hora, clima, imgs: {bernardo,lavinia,lua} }
export async function criarMapa3D(alvoEl, opts = {}) {
  const T = await carregarThree(); iniciarKit(T);
  const cv = document.createElement('canvas'); cv.className = 'm3d-cv'; cv.setAttribute('aria-label', 'Mapa 3D da região. Arraste para girar, pince ou role para aproximar, toque num posto.'); alvoEl.prepend(cv);
  const R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  const DPR = () => Math.min(leve ? 1 : 1.75, devicePixelRatio || 1);
  let leve = false;
  const cam = new T.PerspectiveCamera(50, 1, .5, 1200);
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cena = null, M = null, raf = 0, morto = false;
  const NV = { frente: { value: 0 }, nevoaCor: { value: new T.Color() } }; // Névoa compartilhada por todos os materiais

  // céu
  const ceuMat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false,
    uniforms: { topo: { value: new T.Color() }, hor: { value: new T.Color() }, solDir: { value: new T.Vector3() }, sol: { value: new T.Color() }, nub: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 topo; uniform vec3 hor; uniform vec3 solDir; uniform vec3 sol; uniform float nub; varying vec3 vD;
      void main(){ float y=max(vD.y,0.); vec3 c=mix(hor,topo,pow(y,.45)); float s=max(dot(vD,normalize(solDir)),0.);
        c+=(sol*pow(s,600.)*2.5+sol*pow(s,12.)*.35)*(1.-nub*.85); c=mix(c,vec3(dot(c,vec3(.33)))*.8,nub*.6); gl_FragColor=vec4(c,1.); }` });
  const ceu = new T.Mesh(new T.SphereGeometry(900, 32, 16), ceuMat);

  // materiais com a Névoa (Lambert ganha o mesmo "véu" do terreno)
  const remendados = new Set();
  function remendar(m) {
    if (remendados.has(m) || !m.isMeshLambertMaterial) return; remendados.add(m);
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, NV);
      s.vertexShader = 'varying vec3 vMundo;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_INSTANCING
          vMundo = (modelMatrix * instanceMatrix * vec4(transformed,1.)).xyz;
        #else
          vMundo = (modelMatrix * vec4(transformed,1.)).xyz;
        #endif`);
      s.fragmentShader = 'uniform float frente; uniform vec3 nevoaCor; varying vec3 vMundo;\n' + s.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, nevoaCor, smoothstep(frente+6., frente-16., vMundo.z)*.93);');
    };
  }

  function montar(d) {
    desmontar();
    const C = REG[d.regiao] || REG[0], N = C.nagua ?? -99, seed = d.regiao * 13.7 + 3;
    cena = new T.Scene(); cena.add(ceu);
    M = { C, d, N, anim: [], postos: [], marcos: [], ativo: true };
    const pts = d.lore.map(paraMundo);

    // relevo natural
    const lago = C.lago ? (() => { const [x, z] = pts[C.lago.posto]; return { x: x + C.lago.dx, z: z + C.lago.dz, r: C.lago.r }; })() : null;
    const rioX = (z) => lago.x + (lago.z - z) * .1 + Math.sin(z * .045) * 10;
    function natural(x, z) {
      const n = fbm(x, z, seed), borda = sstep(80, 125, Math.abs(x));
      let y;
      switch (C.forma) {
        case 'vale': y = (n ** 2.5) * C.amp * 2.3 * (1 - .82 * Math.exp(-((x * .028) ** 2))) + borda * 32 + 2.2; break;
        case 'inundado': y = n * C.amp - 3 + borda * 10; break;
        case 'colinas': y = (n ** 1.4) * C.amp * 1.6 + borda * 24; break;
        case 'cidade': y = n * C.amp + 2 + borda * 12; break;
        case 'dunas': y = Math.sin(x * .07 + n * 4) * Math.sin(z * .045 + n * 2) * 4 + n * C.amp + 3 + borda * 8; break;
        case 'costa': y = n * C.amp + 4 + borda * 18 - Math.max(0, x - 28) * .32; break;
        case 'serra': y = (n ** 1.8) * C.amp * 1.8 + (TAM / 2 - z) * .16 + borda * 40; break;
        default: y = (n ** 2) * C.amp * 1.4 + 2 + borda * 18;
      }
      if (C.mar === 'norte') y -= Math.max(0, -95 - z) * .35;
      if (lago) { const dl = Math.hypot(x - lago.x, z - lago.z) / lago.r; if (dl < 1.4) y = Math.min(y, N - 1.6 + Math.max(0, dl - .85) * 6); }
      if (C.rio && lago && z < lago.z) { const dr = Math.abs(x - rioX(z)); if (dr < 6) y = Math.min(y, N - .6 + dr * .5); }
      return y;
    }
    // trilha: amostras do caminho e altura suavizada dele
    const curva = new T.CatmullRomCurve3(pts.map(([x, z]) => new T.Vector3(x, 0, z)));
    const AM = curva.getPoints(160);
    // o corredor da trilha passa um pouco das pontas, para a câmera não nascer dentro de um morro
    const ext = (a, b) => [a[0] + (a[0] - b[0]) / Math.hypot(a[0] - b[0], a[1] - b[1]) * 60, a[1] + (a[1] - b[1]) / Math.hypot(a[0] - b[0], a[1] - b[1]) * 60];
    const AC = new T.CatmullRomCurve3([ext(pts[0], pts[1]), ...pts, ext(pts[9], pts[8])].map(([x, z]) => new T.Vector3(x, 0, z))).getPoints(190);
    let hp = AC.map((v) => natural(v.x, v.z));
    hp = hp.map((_, i) => { let s = 0, k = 0; for (let j = Math.max(0, i - 5); j <= Math.min(hp.length - 1, i + 5); j++) { s += hp[j]; k++; } return s / k; });
    const teto = (z) => (C.forma === 'serra' ? 6 + (TAM / 2 - z) * .16 : C.forma === 'colinas' ? 9 : 6); // a trilha corre no fundo do vale
    if (C.forma === 'inundado') hp = hp.map(() => N + .8); else hp = hp.map((h, i) => Math.max(Math.min(h, teto(AC[i].z)), N + .5));
    const fundo = C.fundo || 0;
    function altura(x, z) {
      const y0 = natural(x, z);
      let dm = 1e9, h = 0;
      if (C.corr === 'postos') { pts.forEach(([px, pz]) => { const dd = Math.hypot(x - px, z - pz); if (dd < dm) { dm = dd; h = N + .8; } }); }
      else for (let i = 0; i < AC.length; i++) { const dd = (x - AC[i].x) ** 2 + (z - AC[i].z) ** 2; if (dd < dm) { dm = dd; h = hp[i]; } }
      dm = C.corr === 'postos' ? dm : Math.sqrt(dm);
      const w = C.corr === 'postos' ? sstep(10, 5, dm) : C.amp > 20 ? sstep(34, 8, dm) : sstep(16, 6, dm);
      return y0 + (h + (C.corr === 'postos' ? 0 : fundo) - y0) * w;
    }
    const noChao = (x, z) => Math.max(altura(x, z), N);
    M.altura = altura; M.noChao = noChao;

    // terreno
    const pal = C.pal.map((c) => new T.Vector3(...c));
    M.matT = new T.ShaderMaterial({
      uniforms: { solDir: { value: new T.Vector3() }, solCor: { value: new T.Color() }, fogCor: { value: new T.Color() }, t: { value: 0 }, chuva: { value: 0 }, fogNear: { value: 90 },
        chao: { value: pal[0] }, mato: { value: pal[1] }, rocha: { value: pal[2] }, topo: { value: pal[3] }, alto: { value: C.forma === 'serra' ? 55 : 30 }, ...NV },
      vertexShader: 'varying vec3 vP; varying vec3 vN; varying float vD; void main(){ vP=position; vN=normal; vec4 mv=modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: `uniform vec3 solDir; uniform vec3 solCor; uniform vec3 nevoaCor; uniform vec3 fogCor; uniform float frente; uniform float t; uniform float chuva; uniform float fogNear;
        uniform vec3 chao; uniform vec3 mato; uniform vec3 rocha; uniform vec3 topo; uniform float alto;
        varying vec3 vP; varying vec3 vN; varying float vD;
        float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
        void main(){
          vec3 n=normalize(vN); float inc=1.-n.y; float h=vP.y;
          vec3 base=mix(mix(chao,mato,smoothstep(.4,.7,h21(floor(vP.xz*.12)))*smoothstep(14.,3.,h)),rocha,smoothstep(.18,.45,inc));
          base=mix(base,topo,smoothstep(alto,alto+14.,h)*smoothstep(.5,.2,inc));
          base*=.92+.16*h21(floor(vP.xz*.6)); base*=1.-chuva*.25;
          float luz=max(dot(n,normalize(solDir)),0.), ceu=.35+.25*n.y;
          vec3 c=base*(ceu*vec3(.55,.55,.65)+luz*solCor*1.4*(1.-chuva*.5));
          float k=fract(h/4.); c+=vec3(.95,.63,.29)*smoothstep(.46,.495,abs(k-.5))*.07;
          float nv=smoothstep(frente+8.,frente-18.,vP.z); float mex=.5+.5*sin(vP.x*.07+t*.35)*sin(vP.z*.05-t*.25);
          c=mix(c,nevoaCor*(.7+.4*mex),nv*.85);
          c=mix(c,fogCor,smoothstep(fogNear,460.,vD));
          gl_FragColor=vec4(c,1.);
        }` });
    const seg = leve ? 110 : 180, gT = new T.PlaneGeometry(TAM, TAM, seg, seg); gT.rotateX(-Math.PI / 2);
    const pa = gT.attributes.position; for (let i = 0; i < pa.count; i++) pa.setY(i, altura(pa.getX(i), pa.getZ(i)));
    gT.computeVertexNormals(); cena.add(new T.Mesh(gT, M.matT));

    // água
    if (C.nagua != null) {
      M.matA = new T.ShaderMaterial({ transparent: true, uniforms: { t: { value: 0 }, cor: { value: new T.Color() }, solDir: { value: new T.Vector3() }, sol: { value: new T.Color() }, ...NV },
        vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `uniform float t; uniform vec3 cor; uniform vec3 solDir; uniform vec3 sol; uniform float frente; uniform vec3 nevoaCor; varying vec3 vP;
          void main(){ float o=sin(vP.x*.6+t*1.2)*sin(vP.z*.5-t*.9)*.5+.5; vec3 c=cor*(.8+.25*o); c+=sol*pow(o,16.)*.14*max(solDir.y+.3,.2);
            c=mix(c,nevoaCor*.8,smoothstep(frente+8.,frente-18.,vP.z)*.85); gl_FragColor=vec4(c,.88); }` });
      const ag = new T.Mesh(new T.PlaneGeometry(C.mar ? TAM * 3 : TAM, C.mar ? TAM * 3 : TAM, 1, 1).rotateX(-Math.PI / 2), M.matA); ag.position.y = N; cena.add(ag);
    }

    // vida espalhada (instanciada); longe da trilha e dos postos
    const dRota = (x, z) => { let m = 1e9; for (let i = 0; i < AM.length; i += 2) m = Math.min(m, (x - AM[i].x) ** 2 + (z - AM[i].z) ** 2); return Math.sqrt(m); };
    const longe = (x, z, m) => { for (let i = 0; i < AM.length; i += 2) if ((x - AM[i].x) ** 2 + (z - AM[i].z) ** 2 < m * m) return false; return true; };
    const o3 = new T.Object3D();
    function espalhar(geo, cor, n, cada, filtro = () => true, cores) {
      const im = new T.InstancedMesh(geo, cor.isMaterial ? cor : new T.MeshLambertMaterial({ color: cor }), n); let k = 0, tent = 0;
      while (k < n && tent < n * 20) { tent++; const x = (Math.random() - .5) * TAM * .94, z = (Math.random() - .5) * TAM * .94, y = altura(x, z);
        if (!filtro(x, z, y)) continue; cada(o3, x, y, z); o3.updateMatrix(); im.setMatrixAt(k, o3.matrix); if (cores) im.setColorAt(k, new T.Color(cores[k % cores.length])); k++; }
      im.count = k; cena.add(im); return im;
    }
    const seco = (x, z, y) => y > N + .6 && longe(x, z, 9);
    for (const [tipo, n0, cor, fr] of C.esp) {
      const n = leve ? Math.round(n0 * .5) : n0;
      if (tipo === 'arvore' || tipo === 'pinheiro') {
        const alto = tipo === 'pinheiro', regs = [];
        espalhar(new T.CylinderGeometry(.12, .28, 1, 5), 0x241b14, n, (o, x, y, z) => { const h = (alto ? 6 : 3) + Math.random() * (alto ? 7 : 4); o.position.set(x, y + h / 2, z); o.scale.set(1, h, 1); o.rotation.set((Math.random() - .5) * .2, Math.random() * 6, 0); regs.push([x, y, z, h]); }, (x, z, y) => seco(x, z, y) && y < (C.forma === 'serra' ? 70 : 32));
        let j = 0; espalhar(new T.ConeGeometry(1, 1, 6), cor, regs.length, (o) => { const [x, y, z, h] = regs[j++]; const sec = !alto && Math.random() < (fr || 0); o.position.set(x, y + h * (alto ? .62 : .85), z); o.rotation.set(0, 0, 0);
          o.scale.set(sec ? .01 : (alto ? 1.6 : 1.1) + Math.random(), sec ? .01 : (alto ? h * .8 : 2 + Math.random() * 2), sec ? .01 : (alto ? 1.6 : 1.1) + Math.random()); }, () => true);
      } else if (tipo === 'seca') espalhar(new T.CylinderGeometry(.1, .25, 1, 5), 0x2a2018, n, (o, x, y, z) => { const h = 3 + Math.random() * 4; o.position.set(x, y + h / 2, z); o.scale.set(1, h, 1); o.rotation.set((Math.random() - .5) * .3, 0, (Math.random() - .5) * .3); }, seco);
      else if (tipo === 'rocha') espalhar(new T.DodecahedronGeometry(1, 0), cor, n, (o, x, y, z) => { const s = .8 + Math.random() * 2.5; o.position.set(x, y + s * .3, z); o.scale.set(s, s * .7, s); o.rotation.set(Math.random(), Math.random() * 6, 0); }, (x, z, y) => y > N - .5 && longe(x, z, 7));
      else if (tipo === 'predio') {
        const inund = C.forma === 'inundado';
        const im = espalhar(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({ color: 0xffffff }), n, (o, x, y, z) => { const w = 5 + Math.random() * 7, h = ((inund ? 10 : 5) + Math.random() * (inund ? 22 : 12)) * (.25 + .75 * sstep(16, 60, dRota(x, z))); o.position.set(x, y + h / 2 - 1, z); o.scale.set(w, h, 5 + Math.random() * 7); o.rotation.set(0, Math.random() < .5 ? 0 : Math.PI / 2 + (Math.random() - .5) * .1, Math.random() < .1 ? .08 : 0); },
          (x, z, y) => longe(x, z, 14) && (inund || y > N), [cor, 0x6a6660, 0x58544e, 0x7a7670, 0x4a4844]);
        void im;
      } else if (tipo === 'container') espalhar(new T.BoxGeometry(2.4, 2.6, 6), new T.MeshLambertMaterial({ color: 0xffffff }), n, (o, x, y, z) => { const p = Math.random() < .25 ? 2.6 : 0; o.position.set(x, y + 1.3 + p, z); o.scale.set(1, 1, 1); o.rotation.set(0, Math.random() < .6 ? 0 : Math.random() * 3, 0); },
        (x, z, y) => y > N + .3 && longe(x, z, 9), [0x7a3e22, 0x2a4a6a, 0x5a6a3a, 0x8a6a2a, 0x6a2a22, 0x3a5a5a]);
      else if (tipo === 'chamine') espalhar(new T.CylinderGeometry(.9, 1.4, 1, 10), 0x5a3426, n, (o, x, y, z) => { const h = 16 + Math.random() * 14; o.position.set(x, y + h / 2, z); o.scale.set(1, h, 1); o.rotation.set(0, 0, 0); }, (x, z, y) => longe(x, z, 16));
      else if (tipo === 'cristal') espalhar(new T.OctahedronGeometry(1, 0), new T.MeshLambertMaterial({ color: 0x9ec8d0, transparent: true, opacity: .6 }), n, (o, x, y, z) => { const s = .6 + Math.random() * 1.8; o.position.set(x, y + s, z); o.scale.set(s, s * 2.2, s); o.rotation.set((Math.random() - .5) * .6, Math.random() * 3, (Math.random() - .5) * .6); }, (x, z, y) => y > N + .3 && longe(x, z, 7));
      else if (tipo === 'navio') espalhar(new T.BoxGeometry(7, 5, 30), 0x4a3a30, n, (o, x, y, z) => { o.position.set(x, N - 1, z); o.scale.set(1, 1, 1); o.rotation.set(0, Math.random() * 3, (Math.random() - .5) * .3); }, (x, z, y) => y < N - 2 && longe(x, z, 20));
    }
    // estrada antiga (Vale) ou rodovia ao lado da trilha (Rodovia Morta), com carros e postes
    if (C.estrada != null || C.rodovia) {
      const lado = C.rodovia ? 9 : C.estrada, cam2 = AM.map((v, i) => { const a = AM[Math.max(0, i - 1)], b = AM[Math.min(AM.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
        return C.rodovia ? new T.Vector3(v.x - dz / L * lado, 0, v.z + dx / L * lado) : new T.Vector3(lado + Math.sin(v.z * .03) * 6, 0, v.z); });
      const pos = [], w = C.rodovia ? 4.4 : 2.2;
      for (let i = 0; i < cam2.length - 1; i++) { const a = cam2[i], b = cam2[i + 1], ya = altura(a.x, a.z) + .15, yb = altura(b.x, b.z) + .15, dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L * w, nz = dx / L * w;
        pos.push(a.x + nx, ya, a.z + nz, b.x + nx, yb, b.z + nz, a.x - nx, ya, a.z - nz, a.x - nx, ya, a.z - nz, b.x + nx, yb, b.z + nz, b.x - nx, yb, b.z - nz); }
      const gE = new T.BufferGeometry(); gE.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); gE.computeVertexNormals();
      cena.add(new T.Mesh(gE, new T.MeshLambertMaterial({ color: 0x2a2826, side: T.DoubleSide })));
      const nc = C.rodovia ? (leve ? 40 : 90) : 6, cores = [0x6a3a22, 0x4a5058, 0x5a2a20, 0x3a4048, 0x6a5a3a, 0x7a7a70];
      for (let i = 0; i < nc; i++) { const v = cam2[Math.floor(Math.random() * (cam2.length - 1))], x = v.x + (Math.random() - .5) * w * 1.4, z = v.z + (Math.random() - .5) * 3; P.carro(cena, x, z, (Math.random() - .5) * .5 + (C.rodovia ? 0 : 0), cores[i % cores.length]).position.y = altura(x, z); }
      for (let i = 4; i < cam2.length; i += 9) { const v = cam2[i], x = v.x + w + 1.2, cai = Math.random() < .45; const g = new T.Group(); P.poste(g, 0, 0, cai); g.position.set(x, altura(x, v.z), v.z); cena.add(g); }
    }
    // luzes ao longo da trilha (Hospital: sirenes; Metrô: lâmpadas)
    if (C.luzes) for (let i = 6; i < AM.length; i += 14) { const v = AM[i]; const b = brilho(cena, C.luzes, 4, v.x + 4, noChao(v.x + 4, v.z) + 4, v.z); M.anim.push(['pisca', b, i]); }

    // posições dos postos, rota e Névoa
    M.pontos = pts.map(([x, z]) => new T.Vector3(x, noChao(x, z), z));
    M.amostras = AM.map((v) => new T.Vector3(v.x, noChao(v.x, v.z) + .35, v.z));
    const mad = new T.MeshLambertMaterial({ color: 0x3a2c20 });
    M.pontos.forEach((p, i) => {
      const g = new T.Group(); g.position.copy(p);
      if (altura(p.x, p.z) < N + .3) { const deck = new T.Mesh(new T.BoxGeometry(6, .4, 6), mad); deck.position.y = .2; g.add(deck); }
      const est = new T.Mesh(new T.CylinderGeometry(.18, .26, 4.5, 6), mad); est.position.y = 2.25; g.add(est);
      const lant = new T.Mesh(new T.BoxGeometry(.9, .9, .9), new T.MeshBasicMaterial({ color: 0x4a4650 })); lant.position.y = 4.8; g.add(lant);
      const br = brilho(g, 0xffa050, 6, 0, 4.8, 0);
      const toque = new T.Mesh(new T.SphereGeometry(6, 8, 6), new T.MeshBasicMaterial({ visible: false })); toque.position.y = 3; toque.userData = { i }; g.add(toque);
      cena.add(g); M.postos.push({ g, lant, br, toque });
      // marco do posto: ao lado da trilha, alternando o lado
      const a = M.pontos[Math.max(0, i - 1)], b = M.pontos[Math.min(9, i + 1)], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, s = i % 2 ? 1 : -1;
      const mx = p.x - dz / L * 9 * s, mz = p.z + dx / L * 9 * s, m = new T.Group();
      (MARCOS[d.regiao]?.[i] || (() => {}))(m);
      const aguaMarco = d.regiao === 0 && i === 2; // o barco fica na água
      m.position.set(mx, aguaMarco ? N : noChao(mx, mz), mz); m.rotation.y = Math.atan2(dx, dz) + (s > 0 ? Math.PI : 0);
      m.traverse((o) => { if (o.userData.gira || o.userData.farol || o.userData.agua) M.anim.push([o.userData.farol ? 'farol' : o.userData.gira ? 'gira' : 'agua', o]); });
      cena.add(m); M.marcos.push(m);
    });

    // o Refúgio (só no Vale): horta, varal, galpão, lenha, cerca e a fogueira
    if (d.regiao === 0) {
      const t0 = M.pontos[0], ac = new T.Group(); cena.add(ac);
      const ya = (x, z) => noChao(t0.x + x, t0.z + z), bx = (w, h, dd, cor, x, z, y = 0) => { const m2 = new T.Mesh(new T.BoxGeometry(w, h, dd), new T.MeshLambertMaterial({ color: cor })); m2.position.set(t0.x + x, ya(x, z) + y + h / 2, t0.z + z); ac.add(m2); return m2; };
      for (let k = 0; k < 3; k++) { bx(1.6, .3, 4, 0x3a2a1c, -9 + k * 2, -4); for (let j = 0; j < 5; j++) bx(.5, .5, .5, 0x4c6a34, -9 + k * 2, -5.5 + j * .8, .3); }
      bx(4, 2.6, 3, 0x2e2620, 9, -6); bx(4.6, .2, 3.6, 0x6a3a22, 9, -6, 2.6);
      for (let j = 0; j < 4; j++) bx(.7, .9, .05, [0xc9b48a, 0x8a5a3a, 0x6f7f8a, 0xb8a890][j], 8.6 + j * .9, 4, 1.3);
      bx(1.1, 1.3, 1.1, 0x3a4a52, 6, -2); for (let j = 0; j < 9; j++) bx(.15, 1.2, .15, 0x3a2c20, -12 + j * 2.4, 9);
      const fg = new T.Group(); P.fogueira(fg); fg.position.set(t0.x - 3, ya(-3, 3), t0.z + 3); cena.add(fg);
      M.chama = brilho(cena, 0xff8a30, 7, t0.x - 3, ya(-3, 3) + .8, t0.z + 3);
    }
    // o grupo (emblemas) no posto atual
    M.grupo = []; const ip = Math.min(9, d.atual);
    if (d.atual < 10 && d.imgs) [['bernardo', -2.4, 3], ['lavinia', 0, 3.8], ['lua', 2.2, 3]].forEach(([k, x, z]) => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const cx = c.getContext('2d'), im = new Image(), tex = new T.CanvasTexture(c);
      im.onload = () => { cx.save(); cx.beginPath(); cx.arc(64, 64, 54, 0, 7); cx.clip(); cx.drawImage(im, 10, 10, 108, 108); cx.restore(); cx.lineWidth = 6; cx.strokeStyle = '#F2A24A'; cx.beginPath(); cx.arc(64, 64, 55, 0, 7); cx.stroke(); tex.needsUpdate = true; };
      im.src = d.imgs[k]; const s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true })); s.scale.setScalar(k === 'lua' ? 2 : 2.6);
      const p = M.pontos[ip]; s.position.set(p.x + x, noChao(p.x + x, p.z + z) + (k === 'lua' ? 1.6 : 2.2), p.z + z); cena.add(s); M.grupo.push(s);
    });

    // Ocos (v2.23.1) · "Casca": gente de cinza endurecida, clara e rachada, sem rosto e com um buraco atravessando o peito.
    // A cabeça fica inclinada, como quem escuta, e vira devagar para a câmera. No Cerco, pó cinza cai em volta do posto.
    M.ocos = []; M.po = null;
    if (d.ocos && d.atual < 10) {
      const p = M.pontos[ip], raio = d.ocos >= 6 ? 7 : d.ocos >= 3 ? 11 : 16;
      const tc = document.createElement('canvas'); tc.width = tc.height = 64; const t2 = tc.getContext('2d'); t2.fillStyle = '#b8b4ac'; t2.fillRect(0, 0, 64, 64);
      t2.strokeStyle = '#3e3b37'; t2.lineWidth = 1.2; for (let n = 0; n < 9; n++) { let x = Math.random() * 64, y = Math.random() * 64; t2.beginPath(); t2.moveTo(x, y); for (let q = 0; q < 4; q++) { x += (Math.random() - .5) * 14; y += 4 + Math.random() * 8; t2.lineTo(x, y); } t2.stroke(); } // rachaduras
      const tx = new T.CanvasTexture(tc); tx.wrapS = tx.wrapT = T.RepeatWrapping; const mat = new T.MeshLambertMaterial({ map: tx });
      // tronco: ombros largos afinando na cintura, com um buraco oval de lado a lado
      const tf = new T.Shape(); tf.moveTo(-.36, 0); tf.lineTo(.36, 0); tf.quadraticCurveTo(.46, .7, .6, 1.22); tf.quadraticCurveTo(.6, 1.46, .34, 1.48); tf.lineTo(-.34, 1.48); tf.quadraticCurveTo(-.6, 1.46, -.6, 1.22); tf.quadraticCurveTo(-.46, .7, -.36, 0);
      const furo = new T.Path(); furo.absellipse(0, .78, .25, .33, 0, Math.PI * 2, false); tf.holes.push(furo);
      const gTronco = new T.ExtrudeGeometry(tf, { depth: .34, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 2, curveSegments: 14 });
      const peca = (geo, x, y, z, pai, rz = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.z = rz; pai.add(m); return m; };
      const gPerna = new T.CylinderGeometry(.16, .12, 2.2, 6), gBraco = new T.CylinderGeometry(.12, .09, 2.1, 6);
      for (let k = 0; k < d.ocos; k++) {
        const a = Math.PI * (.15 + k * 1.7 / Math.max(1, d.ocos)) + (k % 2) * .2, r = raio + (k % 3) * 1.6, x = p.x + Math.cos(a) * r, z = p.z - Math.sin(a) * r;
        const g = new T.Group();
        peca(gPerna, -.24, 1.1, 0, g, .03); peca(gPerna, .24, 1.1, 0, g, -.03);
        // tronco em moldura: o vazio no meio deixa ver o que está atrás
        peca(gTronco, 0, 2.2, -.17, g);
        peca(gBraco, -.7, 2.62, 0, g, -.1); peca(gBraco, .7, 2.6, 0, g, .12);
        peca(new T.CylinderGeometry(.12, .14, .4, 6), 0, 3.85, 0, g);
        const h = new T.Group(); h.position.set(0, 4.05, 0); g.add(h);
        const cab = peca(new T.SphereGeometry(.36, 10, 8), 0, .42, 0, h); cab.scale.set(1, 1.35, .95); // cabeça lisa, sem rosto
        g.scale.setScalar(1.2 + (k % 3) * .08); g.position.set(x, noChao(x, z), z); g.lookAt(p.x, g.position.y, p.z);
        g.userData = { k, h, inclina: k % 2 ? .38 : -.32 }; h.rotation.z = g.userData.inclina; cena.add(g); M.ocos.push(g);
      }
      if (d.ocos >= 6) { // Cerco: pó cinza caindo como neve suja
        const n = 160, pos = new Float32Array(n * 3);
        for (let q = 0; q < n; q++) { pos[q * 3] = p.x + (Math.random() - .5) * 30; pos[q * 3 + 1] = p.y + Math.random() * 14; pos[q * 3 + 2] = p.z + (Math.random() - .5) * 30; }
        M.po = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(pos, 3)), new T.PointsMaterial({ color: 0x9a948a, size: .25, transparent: true, opacity: .75 }));
        M.po.userData.base = p.y; cena.add(M.po);
      }
    }

    // Névoa viva (nuvens que seguem a frente)
    const tp = texPuff(); M.nevoas = [];
    for (let i = 0; i < (leve ? 40 : 70); i++) { const m = new T.Sprite(new T.SpriteMaterial({ map: tp, transparent: true, opacity: .5 + Math.random() * .3, depthWrite: false }));
      m.userData = { v: (Math.random() - .5) * 3, rz: Math.random(), x: (Math.random() - .5) * TAM * .9, dy: 4 + Math.random() * 9 }; m.scale.setScalar(28 + Math.random() * 34); M.nevoas.push(m); cena.add(m); }

    // partículas da região + chuva
    const NP = leve ? 250 : 500, pp = new Float32Array(NP * 3); for (let i = 0; i < NP; i++) pp.set([(Math.random() - .5) * 160, Math.random() * 60, (Math.random() - .5) * 160], i * 3);
    const PCOR = { cinzas: 0xd8cfc0, poeira: 0xc8a878, vagalumes: 0xb8ff70, faiscas: 0xffa040, areia: 0xe0c090, neve: 0xf0f4f8 };
    const brilhante = C.part === 'vagalumes' || C.part === 'faiscas';
    M.part = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(pp, 3)),
      new T.PointsMaterial({ color: PCOR[C.part], size: brilhante ? .45 : C.part === 'neve' ? .3 : .2, transparent: true, opacity: brilhante ? .9 : .55, depthWrite: false, blending: brilhante ? T.AdditiveBlending : T.NormalBlending }));
    cena.add(M.part);
    const NCH = leve ? 700 : 1400, ch = new Float32Array(NCH * 6);
    for (let i = 0; i < NCH; i++) { const x = (Math.random() - .5) * 140, y = Math.random() * 70, z = (Math.random() - .5) * 140; ch.set([x, y, z, x + .2, y - 1.6, z], i * 6); }
    M.chuva = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(ch, 3)), new T.LineBasicMaterial({ color: 0xa8b0c0, transparent: true, opacity: .35 })); cena.add(M.chuva);
    // pássaros / gaivotas
    M.passaros = []; for (let i = 0; i < (C.gaivotas ? 14 : 8); i++) { const g = new T.BufferGeometry().setFromPoints([new T.Vector3(-.8, .3, 0), new T.Vector3(0, 0, 0), new T.Vector3(.8, .3, 0)]);
      const l = new T.Line(g, new T.LineBasicMaterial({ color: C.gaivotas ? 0xd8d4cc : 0x14100a })); l.userData = { r: 20 + Math.random() * 30, a: Math.random() * 6, v: .15 + Math.random() * .15, y: 34 + Math.random() * 10, cx: (Math.random() - .5) * 80, cz: (Math.random() - .5) * 120 }; M.passaros.push(l); cena.add(l); }

    // luz
    M.sol = new T.DirectionalLight(0xffffff, 1.2); M.amb = new T.HemisphereLight(0x8890a0, 0x2a2018, .55); cena.add(M.sol, M.amb);
    cena.fog = new T.Fog(0x000000, 90, 460);
    cena.traverse((o) => { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => m && remendar(m)); });

    // estado
    M.frente = M.frenteAlvo = frenteDe(d.atual);
    pintar(d.atual); rota(d.atual); posNevoas(); luzes(d.hora, d.clima);
    vistaTrilha(ip); voo = null;
  }
  // v2.17.0: a carta segue a trilha — a câmera fica atrás do posto e olha para o próximo (no último, segue a direção de chegada)
  function vistaTrilha(i) {
    const P0 = M.pontos[i], prox = M.pontos[i + 1], ant = M.pontos[i - 1];
    const dx = prox ? prox.x - P0.x : ant ? P0.x - ant.x : 0, dz = prox ? prox.z - P0.z : ant ? P0.z - ant.z : -1;
    M.angIni = Math.atan2(-dx, -dz); // câmera do lado oposto ao próximo posto
    alvo.copy(P0); if (prox) alvo.lerp(prox, .3); alvo.y = M.noChao(alvo.x, alvo.z);
    ang = M.angIni; inc = .55; dist = 80;
  }
  const frenteDe = (a) => (a >= 10 ? -TAM : M.pontos[a].z - 10);
  function posNevoas() { M.nevoas.forEach((n) => { const z = M.frente - 2 - n.userData.rz * (M.frente + TAM / 2); n.position.set(n.userData.x, M.noChao(n.userData.x, z) + n.userData.dy, z); n.visible = M.frente > -TAM / 2; }); NV.frente.value = M.frente; }
  function pintar(a) {
    M.postos.forEach((o, i) => { const st = i < a ? 'feito' : i === a ? 'atual' : 'nevoa';
      o.lant.material.color.set(st === 'nevoa' ? 0x4a4650 : 0xFFC27A); o.br.visible = st !== 'nevoa'; o.br.scale.setScalar(st === 'atual' ? 9 : 6); o.toque.userData.st = st; M.marcos[i].visible = st !== 'nevoa'; });
  }
  let trilha = null, falta = null;
  function rota(a) {
    for (const o of [trilha, falta]) if (o) { cena.remove(o); o.geometry.dispose(); }
    const n = M.amostras.length - 1, iAt = a >= 10 ? n : Math.round(n * a / 9);
    trilha = iAt > 2 ? new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(M.amostras.slice(0, iAt + 1)), Math.max(8, iAt), .32, 6), new T.MeshBasicMaterial({ color: 0xFFB060 })) : null;
    falta = iAt < n ? new T.Line(new T.BufferGeometry().setFromPoints(M.amostras.slice(iAt)), new T.LineDashedMaterial({ color: 0x9a907e, dashSize: 1.2, gapSize: 1.6, transparent: true, opacity: .45 })) : null;
    if (falta) { falta.computeLineDistances(); cena.add(falta); } if (trilha) cena.add(trilha);
  }
  function luzes(hora, clima) {
    const C = M.C, H = HORAS[hora] || HORAS.dia, d = new T.Vector3(...H.luz).normalize(), cl = C.sempreNeblina ? 'neblina' : (C.semChuva && clima === 'chuva' ? 'limpo' : clima), nub = cl === 'limpo' ? 0 : 1, esc = C.escuro || 1;
    M.hora = hora; M.clima = cl;
    const tinge = (c) => new T.Color(c).multiplyScalar(esc);
    ceuMat.uniforms.topo.value.copy(tinge(H.topo)); ceuMat.uniforms.hor.value.copy(tinge(H.hor)); ceuMat.uniforms.solDir.value.copy(d); ceuMat.uniforms.sol.value.set(H.sol); ceuMat.uniforms.nub.value = nub;
    const U = M.matT.uniforms; U.solDir.value.copy(d); U.solCor.value.copy(tinge(H.sol)); U.fogCor.value.copy(tinge(H.fog)); U.chuva.value = cl === 'chuva' ? 1 : 0; U.fogNear.value = cl === 'neblina' ? 20 : C.escuro ? 50 : 90;
    NV.nevoaCor.value.set(H.nevoa).lerp(new T.Color(C.nev), .5).multiplyScalar(esc);
    if (M.matA) { M.matA.uniforms.cor.value.copy(tinge(H.agua)); M.matA.uniforms.solDir.value.copy(d); M.matA.uniforms.sol.value.set(H.sol); }
    M.sol.position.copy(d).multiplyScalar(100); M.sol.color.set(H.sol); M.sol.intensity = (cl === 'limpo' ? 1.2 : .6) * esc; M.amb.intensity = .55 * esc;
    cena.fog.color.copy(tinge(H.fog)); cena.fog.near = U.fogNear.value; cena.fog.far = 460;
    M.nevoas.forEach((n) => n.material.color.copy(NV.nevoaCor.value));
    M.chuva.visible = cl === 'chuva'; M.part.visible = !leve || C.part !== 'cinzas';
  }

  // ---------- câmera e gestos ----------
  const alvo = new T.Vector3(); let ang = 0, inc = .5, dist = 85, voo = null, intro = null;
  function posCam() { cam.position.set(alvo.x + dist * Math.sin(ang) * Math.cos(inc), alvo.y + dist * Math.sin(inc), alvo.z + dist * Math.cos(ang) * Math.cos(inc));
    const chao = M.noChao(cam.position.x, cam.position.z) + 6; if (cam.position.y < chao) cam.position.y = chao; cam.lookAt(alvo); ceu.position.copy(cam.position); }
  const toques = new Map(); let pinca0 = 0, moveu = 0, ini = null;
  const xy = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const ev = [];
  const on = (alvoE, t, f, o) => { alvoE.addEventListener(t, f, o); ev.push([alvoE, t, f, o]); };
  on(cv, 'pointerdown', (e) => { e.preventDefault(); if (intro) return fimIntro(); cv.setPointerCapture?.(e.pointerId); toques.set(e.pointerId, xy(e)); voo = null;
    if (toques.size === 1) { moveu = 0; ini = xy(e); } else moveu = 99; if (toques.size === 2) { const [p, q] = [...toques.values()]; pinca0 = Math.hypot(p[0] - q[0], p[1] - q[1]); } });
  on(cv, 'pointermove', (e) => { if (!toques.has(e.pointerId)) return; e.preventDefault(); const [px, py] = toques.get(e.pointerId), [nx, ny] = xy(e); toques.set(e.pointerId, [nx, ny]);
    if (toques.size === 1) { moveu = Math.max(moveu, Math.hypot(nx - ini[0], ny - ini[1])); ang -= (nx - px) * .005; inc = Math.min(1.3, Math.max(.12, inc + (ny - py) * .004)); }
    else if (toques.size === 2) { const [p, q] = [...toques.values()], dd = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pinca0 && dd) dist = Math.min(280, Math.max(22, dist * pinca0 / dd)); pinca0 = dd; } });
  const solta = (e) => { if (!toques.has(e.pointerId)) return; if (toques.size === 1 && moveu < 8 && e.type === 'pointerup') tocar(xy(e)); toques.delete(e.pointerId); if (toques.size < 2) pinca0 = 0; };
  on(cv, 'pointerup', solta); on(cv, 'pointercancel', solta);
  on(cv, 'wheel', (e) => { e.preventDefault(); dist = Math.min(280, Math.max(22, dist * (1 + e.deltaY * .001))); }, { passive: false });
  const ray = new T.Raycaster(), m2 = new T.Vector2();
  function tocar([x, y]) { m2.set(x / cv.clientWidth * 2 - 1, -y / cv.clientHeight * 2 + 1); ray.setFromCamera(m2, cam);
    const h = ray.intersectObjects(M.postos.map((o) => o.toque))[0]; if (!h) return; const i = h.object.userData.i; voar(M.pontos[i]); opts.aoTocar?.(i, h.object.userData.st); }
  const voar = (p, d1 = 48) => { voo = { de: alvo.clone(), para: p.clone(), d0: dist, d1, t: 0 }; };
  function fimIntro() { if (!intro) return; intro = null; opts.aoIntro?.(false); vistaTrilha(Math.min(9, M.d.atual)); }
  function passoIntro(dt) { intro.t = Math.min(1, intro.t + dt / 7); const k = intro.t * intro.t * (3 - 2 * intro.t), p = M.pontos[Math.min(9, M.d.atual)];
    alvo.set(p.x, p.y, -120 + (p.z + 120) * k); ang = M.angIni + Math.PI * (1 - k); inc = .75 - .25 * k; dist = 150 - 65 * k; if (intro.t === 1) fimIntro(); }

  // ---------- laço ----------
  function medir() { const w = cv.clientWidth || 300, h = cv.clientHeight || 300; R.setPixelRatio(DPR()); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  const ro = new ResizeObserver(medir); ro.observe(cv);
  let antes = performance.now(), ultHora = 0, visivel = true;
  const io = new IntersectionObserver(([e]) => { visivel = e.isIntersecting; }); io.observe(cv);
  function laco(agora) {
    if (morto) return; raf = requestAnimationFrame(laco); if (!visivel || document.hidden || !M) return;
    const dt = Math.min(.05, (agora - antes) / 1000), s = agora / 1000; antes = agora;
    if (intro) passoIntro(dt);
    else if (voo) { voo.t = Math.min(1, voo.t + dt / 1.3); const k = voo.t * voo.t * (3 - 2 * voo.t); alvo.lerpVectors(voo.de, voo.para, k); dist = voo.d0 + (voo.d1 - voo.d0) * k; if (voo.a1 != null) { ang = voo.a0 + voo.a1 * k; inc = voo.i0 + (voo.i1 - voo.i0) * k; } if (voo.t === 1) voo = null; }
    if (Math.abs(M.frente - M.frenteAlvo) > .05) { M.frente += (M.frenteAlvo - M.frente) * Math.min(1, dt * 1.1); posNevoas(); }
    M.matT.uniforms.t.value = s; if (M.matA) M.matA.uniforms.t.value = s;
    { // vida do cenário: roda mesmo com "reduzir movimento" (é lenta); só o sobrevoo respeita a preferência
      M.nevoas.forEach((n) => { n.userData.x += n.userData.v * dt; if (Math.abs(n.userData.x) > TAM / 2) n.userData.x *= -1; n.position.x = n.userData.x; });
      const C = M.C, p = M.part.geometry.attributes.position;
      if (M.part.visible) { for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i);
        if (C.part === 'faiscas' || C.part === 'vagalumes') { y += dt * (C.part === 'faiscas' ? 3 : .4 * Math.sin(s + i)); x += Math.sin(s * .7 + i) * dt * .6; if (y > 60) y = 0; }
        else if (C.part === 'poeira' || C.part === 'areia') { x += dt * (C.part === 'areia' ? 18 : 5); y -= dt * .3; if (x > 80) x = -80; if (y < 0) y = C.part === 'areia' ? 6 : 40; }
        else if (C.part === 'neve') { y -= dt * 3; x += dt * 6; if (y < 0) y = 60; if (x > 80) x = -80; }
        else { y -= dt * 1.2; if (y < 0) y = 60; }
        p.setX(i, x); p.setY(i, y); } p.needsUpdate = true; }
      if (M.chuva.visible) { const q = M.chuva.geometry.attributes.position; for (let i = 0; i < q.count; i += 2) { let y = q.getY(i) - dt * 40; if (y < 0) y += 70; q.setY(i, y); q.setY(i + 1, y - 1.6); } q.needsUpdate = true; }
      if (M.chama) M.chama.scale.setScalar(6.5 + Math.sin(agora / 90) * .6 + Math.sin(agora / 37) * .4);
      M.passaros.forEach((b) => { const u = b.userData; u.a += u.v * dt; b.position.set(u.cx + Math.cos(u.a) * u.r, u.y, u.cz + Math.sin(u.a) * u.r); b.rotation.y = -u.a; b.scale.y = 1 + Math.sin(s * 8 + u.r) * .6; });
      for (const [tipo, o, k] of M.anim) {
        if (tipo === 'farol') o.rotation.y = s * .8; else if (tipo === 'gira') o.rotation.y = s * o.userData.gira;
        else if (tipo === 'agua') o.material.opacity = .55 + Math.sin(s * 9) * .12; else if (tipo === 'pisca') o.material.opacity = .4 + .6 * Math.max(0, Math.sin(s * 3 + k));
      }
      M.grupo.forEach((g, i) => { g.position.y += Math.sin(s * 2 + i) * .004; });
      M.ocos.forEach((g) => { // a cabeça vira devagar para a câmera, sem perder a inclinação de quem escuta
        const u = g.userData, q0 = u.h.quaternion.clone(); u.h.lookAt(cam.position); u.h.rotateZ(u.inclina); const q1 = u.h.quaternion.clone(); u.h.quaternion.copy(q0).slerp(q1, Math.min(1, dt * .5)); });
      if (M.po) { const q = M.po.geometry.attributes.position; for (let i = 0; i < q.count; i++) { let y = q.getY(i) - dt * 1.1; if (y < M.po.userData.base) y += 14; q.setY(i, y); q.setX(i, q.getX(i) + Math.sin(s + i) * dt * .3); } q.needsUpdate = true; }
    }
    M.part.position.set(alvo.x, 0, alvo.z); M.chuva.position.set(cam.position.x, 0, cam.position.z);
    if (M.horaAuto !== false && agora - ultHora > 60000) { ultHora = agora; const h = horaReal(); if (h !== M.hora) luzes(h, M.clima); }
    posCam(); R.render(cena, cam);
    opts.aoGirar?.(ang);
  }
  function desmontar() {
    if (!cena) return; remendados.clear();
    cena.traverse((o) => { if (o === ceu) return; o.geometry?.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { m?.map?.dispose(); m?.dispose?.(); }); });
    cena = null; M = null; trilha = falta = null; iniciarKit(T);
  }

  // ---------- API ----------
  const api = {
    mostrar(d, { introducao = false } = {}) { montar(d); medir(); if (introducao && !reduzir) { intro = { t: 0 }; opts.aoIntro?.(true); } },
    // anima a Névoa de um posto para outro (chegada ou recuo) com o rádio sintonizando
    mover(de, para) { if (!M) return; M.frente = frenteDe(de); M.frenteAlvo = frenteDe(para); posNevoas(); pintar(para); rota(para); voar(M.pontos[Math.min(9, para)], 70); },
    focar(i) { if (M && M.pontos[i]) voar(M.pontos[i]); },
    trilha(i = M?.d.atual) { if (!M) return; const de = alvo.clone(), d0 = dist, a0 = ang, i0 = inc; vistaTrilha(Math.max(0, Math.min(9, i)));
      const a1 = Math.atan2(Math.sin(ang - a0), Math.cos(ang - a0)); // giro pelo caminho mais curto
      voo = { de, para: alvo.clone(), d0, d1: dist, a0, a1, i0, i1: inc, t: 0 }; alvo.copy(de); ang = a0; inc = i0; },
    pularIntro: fimIntro,
    tempo(hora, clima, auto = true) { if (!M) return; M.horaAuto = auto; luzes(hora, clima ?? M.clima); },
    estado: () => M && { hora: M.hora, clima: M.clima },
    leve(v) { leve = v; if (M) { const d = M.d; montar(d); } medir(); },
    destruir() { morto = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); ev.forEach(([a, t, f, o]) => a.removeEventListener(t, f, o)); desmontar(); ceu.geometry.dispose(); ceuMat.dispose(); R.dispose(); R.forceContextLoss?.(); cv.remove(); }
  };
  raf = requestAnimationFrame(laco);
  return api;

  function texPuff() { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    for (let i = 0; i < 7; i++) { const px = 38 + Math.random() * 52, py = 38 + Math.random() * 52, r = 28 + Math.random() * 32, g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(255,255,255,.32)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } return new T.CanvasTexture(c); }
}
