# Teste rápido antes de publicar: abre todas as telas do app num Chrome sem janela e lista erros de JavaScript.
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/telas.py
# Precisa de: pip install playwright && playwright install chromium
import asyncio, re, sys, pathlib
from playwright.async_api import async_playwright

URL = 'http://localhost:8766/'
APP = pathlib.Path(__file__).resolve().parent.parent / 'js' / 'app.js'
ROTAS = re.findall(r"^\s*(\w+):\s*\{", APP.read_text(encoding='utf-8').split('const MODULOS')[1].split('\n};')[0], re.M)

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
        print(f'\n{len(ROTAS) - falhas} de {len(ROTAS)} telas sem erro'); sys.exit(1 if falhas else 0)

asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
