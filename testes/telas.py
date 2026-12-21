# Teste rápido antes de publicar: abre todas as telas do app num Chrome sem janela e lista erros de JavaScript.
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/telas.py
# Precisa de: pip install playwright && playwright install chromium
import asyncio, re, sys, pathlib
from playwright.async_api import async_playwright

URL = 'http://localhost:8766/'
APP = pathlib.Path(__file__).resolve().parent.parent / 'js' / 'app.js'
ROTAS = re.findall(r"^\s*(\w+):\s*\{", APP.read_text(encoding='utf-8').split('const MODULOS')[1].split('\n};')[0], re.M)

RAIZ = APP.parent.parent
def conferir_arquivos():
    sw = (RAIZ / 'sw.js').read_text(encoding='utf-8'); lista = set(re.findall(r"'\./([^']+)'", sw.split('self.addEventListener')[0]))
    faltam = [f for f in lista if not (RAIZ / f).exists()]
    fora = [str(f.relative_to(RAIZ)).replace('\\', '/') for d in ('js', 'css') for f in (RAIZ / d).rglob('*.*') if str(f.relative_to(RAIZ)).replace('\\', '/') not in lista]
    citadas = {m for d in ('js', 'css') for f in (RAIZ / d).rglob('*.*') for m in re.findall(r"img/[\w/-]+\.(?:webp|png)", f.read_text(encoding='utf-8'))}
    quebradas = [i for i in citadas if not (RAIZ / i).exists()]
    for t, l in (('no sw.js mas não existe', faltam), ('fora do sw.js', fora), ('imagem citada que não existe', quebradas)):
        for x in l: print(f'FALHOU {t}: {x}')
    return len(faltam) + len(fora) + len(quebradas)

async def main(exe=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        await ctx.add_init_script("sessionStorage.setItem('splashVisto','1')")
        pg = await ctx.new_page(); erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)[:200]))
        pg.on('console', lambda m: erros.append(m.text[:200]) if m.type == 'error' and 'Failed to load resource' not in m.text and 'ERR_' not in m.text else None)
        await pg.goto(URL + '#refugio'); await pg.wait_for_timeout(3000)
        falhas = 0
        for r in ROTAS:
            erros.clear(); await pg.evaluate(f"location.hash='{r}'"); await pg.wait_for_timeout(1200)
            vazio = not await pg.evaluate("(document.querySelector('main')?.innerText || '').trim().length")
            if erros or vazio: falhas += 1; print(f'FALHOU {r}: {"tela vazia " if vazio else ""}{erros[:3]}')
            else: print(f'ok     {r}')
        await b.close()
        print(f'\n{len(ROTAS) - falhas} de {len(ROTAS)} telas sem erro'); sys.exit(1 if falhas + conferir_arquivos() else 0)

asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
