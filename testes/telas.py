# Teste rápido antes de publicar: abre todas as telas do app num Chrome sem janela e lista erros de JavaScript.
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/telas.py
# Precisa de: pip install playwright && playwright install chromium
import asyncio, base64, hashlib, re, sys, pathlib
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
    # a política de segurança só libera o script embutido no index.html pelo hash: mudou o script, muda o hash
    html = (RAIZ / 'index.html').read_text(encoding='utf-8')
    semhash = ['script do index.html fora da política: use sha256-' + h for x in re.findall(r'<script>(.*?)</script>', html, re.S) if (h := base64.b64encode(hashlib.sha256(x.encode()).digest()).decode()) not in html]
    versoes = {re.search(r"VERSAO = '([^']+)'", (RAIZ / 'js/modulos/config.js').read_text(encoding='utf-8'))[1], re.search(r"CACHE = 'depois-da-queda-([^']+)'", sw)[1]}
    if len(versoes) > 1: semhash.append('VERSAO e CACHE diferentes: ' + str(versoes))
    for t, l in (('no sw.js mas não existe', faltam), ('fora do sw.js', fora), ('imagem citada que não existe', quebradas), ('index.html / versão', semhash)):
        for x in l: print(f'FALHOU {t}: {x}')
    return len(faltam) + len(fora) + len(quebradas) + len(semhash)

async def main(exe=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        await ctx.add_init_script("sessionStorage.setItem('splashVisto','1')")
        pg = await ctx.new_page(); erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)[:200]))
        pg.on('console', lambda m: erros.append(m.text[:200]) if m.type == 'error' and 'Failed to load resource' not in m.text and 'ERR_' not in m.text and 'vibrate' not in m.text else None)
        await pg.goto(URL + '#refugio'); await pg.wait_for_timeout(3000)
        # com a jornada começada: sem isto o motor do jogo não roda e um erro nele passa despercebido
        await pg.evaluate("import(location.origin + '/js/jogo/jogo-servico.js').then((m) => m.iniciarJogo(new Date(Date.now() - 864e5 * 9).toLocaleDateString('sv')))"); await pg.reload(); await pg.wait_for_timeout(3000)
        falhas_ini = [e for e in erros]
        # conserto de estrutura danificada: 30% do custo do nível (já deu "Erro no app" por ler uma estrutura que saiu do jogo)
        cons = await pg.evaluate("import(location.origin + '/js/jogo/jogo-servico.js').then((m) => m.custoConserto({ estruturas: { gerador: { nivel: 1, danificada: true } } }, 'gerador')).catch((e) => String(e))")
        if cons != 18: falhas_ini.append(f'conserto do Gerador nível 1 deveria custar 18, deu {cons}')
        falhas = len(falhas_ini)
        for e in falhas_ini: print('FALHOU ao abrir com a jornada começada:', e)
        for r in ROTAS:
            erros.clear(); await pg.evaluate(f"location.hash='{r}'"); await pg.wait_for_timeout(1200)
            vazio = not await pg.evaluate("(document.querySelector('main')?.innerText || '').trim().length")
            if erros or vazio: falhas += 1; print(f'FALHOU {r}: {"tela vazia " if vazio else ""}{erros[:3]}')
            else: print(f'ok     {r}')
        await b.close()
        print(f'\n{len(ROTAS) - falhas} de {len(ROTAS)} telas sem erro'); sys.exit(1 if falhas + conferir_arquivos() else 0)

asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
