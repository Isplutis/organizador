# Gera as 10 camadas de névoa de cada região (2 a 10) a partir de js/dados/mapas-pos.js.
# As da região 1 são as aprovadas (vieram do protótipo) e não são refeitas.
# Território = posto mais próximo com a distância deformada por ruído. A borda só é suave do lado dos postos já alcançados.
import re, json, pathlib
import cv2
import numpy as np
RAIZ = pathlib.Path(__file__).resolve().parent.parent
W, H, NIVEIS = 236, 418, 24
CORES = np.array([[128, 125, 95], [139, 138, 106], [149, 150, 118], [157, 161, 132]], np.uint8)  # BGR: #5f7d80 a #84a19d
txt = (RAIZ / 'js/dados/mapas-pos.js').read_text(encoding='utf-8')
MAPAS = json.loads(re.search(r'MAPAS_POS = (\[.*\]);', txt, re.S).group(1))
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16

def ruido(rng, esc):
    n = rng.random((H // esc + 3, W // esc + 3)).astype(np.float32)
    return cv2.resize(n, (W, H), interpolation=cv2.INTER_CUBIC) - .5

for r, pos in enumerate(MAPAS):
    if r == 0: continue
    rng = np.random.default_rng(700 + r)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    x += ruido(rng, 40) * 46 + ruido(rng, 14) * 10; y += ruido(rng, 40) * 46 + ruido(rng, 14) * 10
    terr = np.argmin([np.hypot(x - px / 100 * W, y - py / 100 * H) for px, py in pos], axis=0)
    base = ruido(rng, 34) + ruido(rng, 60) * .8; base = (base - base.min()) / np.ptp(base)
    d = RAIZ / 'img/nevoa'; d.mkdir(exist_ok=True)
    for k in range(10):
        a = cv2.GaussianBlur((terr >= k).astype(np.float32), (0, 0), 7)
        a = np.clip((a - .02) / .46, 0, 1); a[terr == k] = 1   # opaca no próprio território; desfaz para fora
        a[terr > k] = 0
        a = np.round(a * (NIVEIS - 1)) / (NIVEIS - 1)
        aro = 1 - np.clip(cv2.distanceTransform((terr == k).astype(np.uint8), cv2.DIST_L2, 5) / 14, 0, 1)
        t = np.clip(base * .75 + aro * .3, 0, .999) * 3
        idx = np.clip((t + np.tile(BAYER, (H // 4 + 1, W // 4 + 1))[:H, :W]).astype(int), 0, 3)
        cv2.imwrite(str(d / f'r{r + 1}-{k:02d}.png'), np.dstack([CORES[idx], (a * 255).astype(np.uint8)]), [cv2.IMWRITE_PNG_COMPRESSION, 9])
print('ok')
