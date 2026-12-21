# Converte os originais aprovados (pacotes 2 e 3 + avatares) nas imagens do app.
# Uso: python testes/converter_imagens.py <pasta com 05-originais-aprovados> <avatares-casal.png> <pasta assets-ui>
# Precisa de: pip install opencv-python-headless numpy
import sys, glob, shutil, pathlib
import cv2
import numpy as np

SRC, AVATAR, UI = map(pathlib.Path, sys.argv[1:4])
IMG = pathlib.Path(__file__).resolve().parent.parent / 'img'
ICO = IMG.parent / 'icones'

def ler(p):
    i = cv2.imread(str(p), cv2.IMREAD_COLOR)
    assert i is not None, f'não abriu: {p}'
    return i

def gravar(rel, i, q=80):
    d = IMG / rel; d.parent.mkdir(parents=True, exist_ok=True)
    assert cv2.imwrite(str(d), i, [cv2.IMWRITE_WEBP_QUALITY, q]), d

def normalizar(i, esq=None):
    """981/982 px de largura -> corta 40 px no total de cada lado e volta a 941x1672, sem suavizar."""
    h, w = i.shape[:2]
    if w in (981, 982):
        e = 40 if esq is None else esq
        i = i[:, e:w - 40]
    alvo = (941, 1672) if i.shape[0] > i.shape[1] else (1672, 941)
    return i if (i.shape[1], i.shape[0]) == alvo else cv2.resize(i, alvo, interpolation=cv2.INTER_NEAREST)

# ---------- recorte das folhas verdes ----------
AMBAR = np.array([74, 162, 242], np.float32)  # #F2A24A em BGR
def recortar_verde(i, ambar=False):
    f = i.astype(np.int16); b, g, r = f[..., 0], f[..., 1], f[..., 2]
    sobra = g - np.maximum(r, b)
    fundo = sobra > 90
    borda = cv2.dilate(fundo.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    out = f.copy()
    m = borda & (sobra > 0) & ~fundo                    # franja verde: tira o excesso
    out[..., 1][m] = np.maximum(r, b)[m]
    if ambar:                                           # vidro de lamparina que ficou verde
        v = (sobra > 14) & (g > 110) & ~fundo & ~m
        lum = f.max(axis=2, keepdims=True).astype(np.float32) / 242
        out = np.where(v[..., None], np.clip(AMBAR * lum, 0, 255), out)
    a = np.where(fundo, 0, 255).astype(np.uint8)
    # some com ciscos soltos
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 0).astype(np.uint8), connectivity=8)
    for k in range(1, n):
        if st[k, 4] < 60: a[lab == k] = 0
    return np.dstack([out.astype(np.uint8), a])

def celulas(rgba, cols, lins):
    """Uma figura por célula: cada pedaço vai para a célula do seu centro."""
    H, W = rgba.shape[:2]
    n, lab, st, c = cv2.connectedComponentsWithStats((rgba[..., 3] > 0).astype(np.uint8), connectivity=8)
    grupos = {}
    for k in range(1, n):
        grupos.setdefault((int(c[k][1] * lins / H), int(c[k][0] * cols / W)), []).append(k)
    out = {}
    for cel, ks in grupos.items():
        m = np.isin(lab, ks); ys, xs = np.where(m)
        s = rgba.copy(); s[~m] = 0
        out[cel] = s[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    assert len(out) == cols * lins, (len(out), cols * lins)
    return out

def reduzir(rgba, maior):
    h, w = rgba.shape[:2]; k = maior / max(h, w)
    if k >= 1: return rgba
    a = rgba[..., 3:].astype(np.float32) / 255
    p = np.dstack([rgba[..., :3] * a, a * 255]).astype(np.float32)   # alfa pré-multiplicado: sem halo
    p = cv2.resize(p, (round(w * k), round(h * k)), interpolation=cv2.INTER_AREA)
    a = np.maximum(p[..., 3:] / 255, 1e-3)
    return np.dstack([np.clip(p[..., :3] / a, 0, 255), p[..., 3]]).astype(np.uint8)

# ---------- cenas ----------
PER = ['amanhecer', 'dia', 'entardecer', 'noite']
for nivel in ['base', 'rondando', 'cerco']:
    for p in PER:
        gravar(f'cena/refugio-{nivel}-{p}.webp', normalizar(ler(SRC / f'refugio/celular/{nivel}/{nivel}-{p}.png')), 74)
        gravar(f'cena/refugio-{nivel}-{p}-pc.webp', normalizar(ler(SRC / f'refugio/pc/{nivel}/{nivel}-{p}-pc.png')), 74)
for f in sorted((SRC / 'abas').glob('*.png')): gravar(f'cena/{f.stem}.webp', normalizar(ler(f)), 74)
for f in sorted((SRC / 'banners-mochila').glob('*.png')):   # só a faixa útil (assunto em 28-72% da altura)
    i = ler(f); h = i.shape[0]
    gravar(f"banner/{f.stem.replace('banner-', '')}.webp", i[int(h * .2):int(h * .8)], 74)
for n in range(1, 11):
    m = normalizar(ler(SRC / f'mapas/mapa-{n:02d}.png'), 20 if n == 8 else None)
    gravar(f'jogo/mapa-r{n}.webp', m, 74)

# ---------- postos p0..p99 ----------
def quadros(f):
    f = f.astype(np.int16); v = (f[..., 1] - np.maximum(f[..., 0], f[..., 2])) > 90
    def faixas(perfil):
        ok = perfil < .5; r = []; ini = None
        for k, x in enumerate(list(ok) + [False]):
            if x and ini is None: ini = k
            if not x and ini is not None:
                if k - ini > 200: r.append((ini, k))
                ini = None
        assert len(r) == 2, r
        return r
    return [(y, x) for y in faixas(v.mean(axis=1)) for x in faixas(v.mean(axis=0))]
feitos = set()
for d in sorted((SRC / 'postos/folhas').iterdir()):
    ini = int(d.name.split('_')[0]) - 1                 # nome 1-based -> app 0-based
    if d.name == '5_a_8':
        for k in range(5, 9): shutil.copy(d / f'p{k}.webp', IMG / f'postos/p{k - 1}.webp'); feitos.add(k - 1)
        continue
    folha = ler(next(d.glob('*.png')))
    for k, ((y0, y1), (x0, x1)) in enumerate(quadros(folha)):
        q = folha[y0 + 3:y1 - 3, x0 + 3:x1 - 3]; h, w = q.shape[:2]
        ah = min(h, w // 2); aw = ah * 2
        q = q[(h - ah) // 2:(h - ah) // 2 + ah, (w - aw) // 2:(w - aw) // 2 + aw]
        gravar(f'postos/p{ini + k}.webp', cv2.resize(q, (1200, 600), interpolation=cv2.INTER_CUBIC), 82); feitos.add(ini + k)
assert feitos == set(range(100)), sorted(set(range(100)) - feitos)

# ---------- folhas verdes ----------
for arq, nomes in [('props-gerador-enfermaria', ['gerador', 'enfermaria']), ('props-radio-muralha', ['radio', 'muralha'])]:
    for (l, c), s in celulas(recortar_verde(ler(SRC / f'props-e-lua/folhas-verdes/{arq}.png'), True), 3, 2).items():
        gravar(f'props/{nomes[l]}-{c + 1}.webp', reduzir(s, 360), 88)
LUA = [['sentada', 'dormindo', 'correndo'], ['alerta', 'curiosa', 'deitada']]
for (l, c), s in celulas(recortar_verde(ler(SRC / 'props-e-lua/folhas-verdes/lua-mascote.png')), 3, 2).items():
    gravar(f'lua/{LUA[l][c]}.webp', reduzir(s, 360), 88)
    if LUA[l][c] == 'sentada':                          # avatar: só a cabeça
        h, w = s.shape[:2]; lado = int(h * .66); x = max(0, w - lado)
        gravar('jogo/lua.webp', reduzir(s[:lado, x:x + lado], 192), 88)
for (l, c), s in celulas(recortar_verde(ler(AVATAR)), 2, 2).items():
    nome = ['bernardo', 'lavinia'][l] + ('-feliz' if c else '')
    h, w = s.shape[:2]; lado = max(h, w); q = np.zeros((lado, lado, 4), np.uint8)
    q[lado - h:, (lado - w) // 2:(lado - w) // 2 + w] = s
    gravar(f'jogo/{nome}.webp', reduzir(q, 192), 90)
for f in sorted((SRC / 'mapa-figuras/recortadas').glob('*.png')):
    gravar(f'figuras/{f.stem}.webp', reduzir(cv2.imread(str(f), cv2.IMREAD_UNCHANGED), 180), 85)

# ---------- interface e ícones do app ----------
for sub, dest in [('icones', 'ui'), ('nevoa', 'nevoa')]:
    (IMG / dest).mkdir(exist_ok=True)
    for f in (UI / sub).glob('*.png'): shutil.copy(f, IMG / dest / f.name.replace('nevoa-', 'r1-'))
ic = ler(SRC / 'icone/icone_torre_vigia_1024.png')
def png(nome, i): assert cv2.imwrite(str(ICO / nome), i, [cv2.IMWRITE_PNG_COMPRESSION, 9])
for lado, nome in [(512, 'icone-512'), (192, 'icone-192'), (180, 'apple-180'), (32, 'favicon-32')]:
    png(nome + '.png', cv2.resize(ic, (lado, lado), interpolation=cv2.INTER_AREA))
m = int(1024 * .68); a = (1024 - m) // 2                # maskable: 68% no centro, bordas estendidas
mk = cv2.copyMakeBorder(cv2.resize(ic, (m, m), interpolation=cv2.INTER_AREA), a, 1024 - m - a, a, 1024 - m - a, cv2.BORDER_REPLICATE)
for lado in (512, 192): png(f'icone-maskable-{lado}.png', cv2.resize(mk, (lado, lado), interpolation=cv2.INTER_AREA))
print('ok')
