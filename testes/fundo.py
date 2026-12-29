# Texto sobre a imagem do topo (v2.57.0): em toda tela e subtela, nenhum texto ou botão do conteúdo pode ficar sem fundo próprio.
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/fundo.py [caminho do Chrome]
import asyncio, pathlib, re, sys
from playwright.async_api import async_playwright

URL = 'http://localhost:8766/'
APP = pathlib.Path(__file__).resolve().parent.parent / 'js' / 'app.js'
ROTAS = re.findall(r"^\s*(\w+):\s*\{", APP.read_text(encoding='utf-8').split('const MODULOS')[1].split('\n};')[0], re.M)
# soma a opacidade dos fundos do texto até o <main>; menos de 0,75 some em cima da imagem
VER = """() => { const alfa = (c) => { const m = /rgba?\\(([^)]+)\\)/.exec(c), n = m && m[1].split(/[ ,\\/]+/).filter(Boolean); if (n) return n.length > 3 ? parseFloat(n[3]) : 1; const s = /\\/ ?([\\d.]+)\\)/.exec(c); return c.startsWith('color') ? (s ? +s[1] : 1) : 0; };
  const main = document.querySelector('main'), r = {}; if (!main) return r;
  const cm = getComputedStyle(main), folha = cm.backgroundImage === 'none' ? 0 : alfa(cm.backgroundImage.match(/rgba?\\([^)]+\\)/)[0]), ini = parseFloat(cm.paddingTop) - 13;
  const w = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const t = w.currentNode.textContent.trim(), e = w.currentNode.parentElement; if (t.length < 2 || !e || e.closest('.modal-fundo, svg, script, style, option, .sr, [aria-hidden=true]')) continue;
    const b = e.getBoundingClientRect(), s0 = getComputedStyle(e); if (!b.width || !b.height || s0.visibility === 'hidden' || +s0.opacity === 0) continue;
    let falta = 1; for (let x = e; x && x !== main; x = x.parentElement) { const s = getComputedStyle(x); falta *= 1 - alfa(s.backgroundColor); if (/gradient|url/.test(s.backgroundImage)) { const g = s.backgroundImage.match(/rgba?\\([^)]+\\)/g); falta *= 1 - (g ? Math.min(...g.map(alfa)) : 1); } if (s.position === 'fixed') { falta = 0; } }
    if (folha && b.top + scrollY >= ini) falta *= 1 - folha; // a folha do <main> (telas curtas e mapa)
    if (1 - falta < .75) { const c = [e, e.parentElement, e.parentElement?.parentElement].map((x) => x && x !== main ? x.tagName.toLowerCase() + (x.className?.trim ? '.' + x.className.trim().split(/\\s+/).join('.') : '') : '').filter(Boolean).reverse().join(' > '); (r[c] ||= []).push(t.slice(0, 40)); } }
  return r; }"""
ABAS = "main :is([role=tab], .ap-abas button, .seg-visao button, .abas-seg button, .chips-nav button, .lua-abas button)"

async def main(exe=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox']); achados = {}
        for larg, alt in ((390, 844), (1280, 860)):
            ctx = await b.new_context(viewport={'width': larg, 'height': alt}, locale='pt-BR', timezone_id='America/Sao_Paulo', service_workers='block')
            await ctx.add_init_script("sessionStorage.setItem('splashVisto','1'); localStorage.setItem('comecoDepois', new Date().toLocaleDateString('sv')); addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '.mo-fundo, .pz-fundo, .dc-fundo { display: none !important }'; document.head.append(e); })")
            pg = await ctx.new_page(); await pg.goto(URL + '#refugio'); await pg.wait_for_timeout(3000)
            await pg.evaluate("""async () => { const i = (m) => import(location.origin + '/js/' + m), J = await i('jogo/jogo-servico.js'), W = await i('servicos/trabalho-servico.js'), L = await i('servicos/lua-servico.js'), hoje = new Date().toLocaleDateString('sv');
              await J.iniciarJogo(new Date(Date.now() - 864e5 * 9).toLocaleDateString('sv')); await J.criarRotina2027(['acordar', 'pos', 'fogueira', 'futebol', 'duo', 'luzes', 'mapa']); await (await i('servicos/pessoal-servico.js')).usarMetasCombinadas(); await (await i('jogo/chamados-servico.js')).usarListaCombinada();
              await W.salvarTarefa({ titulo: 'Tarefa', status: 'afazer', prioridade: 'urgente', tipo: 'analise', prazo: hoje }); await L.salvarPlano({ cat: 'remedio', nome: 'Remédio', horarios: ['08:00'], inicio: hoje }); await L.salvarPlano({ cat: 'vacina', nome: 'V10', intervaloDias: 365, proxima: hoje }); await L.registrarPasseio({ data: hoje, inicio: '06:10', min: 20, quem: 'Eu' });
              await (await i('servicos/lavinia-servico.js')).registrarTarefa('Louça'); }""")
            await pg.reload(); await pg.wait_for_timeout(3000)
            async def ver(onde):
                await pg.wait_for_timeout(350); await pg.evaluate("document.querySelectorAll('main details').forEach((d) => { d.open = true; })")
                for k, v in (await pg.evaluate(VER)).items(): achados.setdefault(k, {}).setdefault(f'{onde} ({larg})', v[:2])
            async def abas(onde, fundo=0):
                await ver(onde); n = await pg.locator(ABAS).count()
                for i in range(n):
                    try:
                        t = pg.locator(ABAS).nth(i); nome = (await t.inner_text(timeout=300)).strip()[:18]; await t.click(timeout=600); await ver(f'{onde}›{nome}')
                    except Exception: pass
            for r in ROTAS:
                await pg.evaluate(f"location.hash='{r}'"); await pg.wait_for_timeout(900); await abas(r)
                # página de ajustes da própria área e, em Ajustes, cada seção
                aj = "main :is(.rot-aj-btn, .btn-aj, [aria-label^='Ajustes'], [aria-label*='ajustes'])" if r != 'mais' else 'main .ap-card > button.ap-l'
                for i in range(await pg.locator(aj).count()):
                    try:
                        await pg.evaluate("location.hash='refugio'"); await pg.wait_for_timeout(150); await pg.evaluate(f"location.hash='{r}'"); await pg.wait_for_timeout(500)
                        nome = (await pg.locator(aj).nth(i).inner_text(timeout=300)).split('\n')[0].strip()[:18]; await pg.locator(aj).nth(i).click(timeout=600); await pg.wait_for_timeout(500); await abas(f'{r}›aj {nome}')
                        for j in range(await pg.locator('main .ap-card > button.ap-l').count()) if r != 'mais' else []:
                            try: await pg.locator('main .ap-card > button.ap-l').nth(j).click(timeout=400); await ver(f'{r}›aj {nome}›{j}'); await pg.locator('main .ap-voltar').first.click(timeout=400)
                            except Exception: pass
                    except Exception: pass
                await pg.evaluate("sessionStorage.clear(); sessionStorage.setItem('splashVisto','1')")
            await ctx.close()
        for k, v in sorted(achados.items(), key=lambda x: -len(x[1])): print(f'FALHOU {k}\n         ' + ' | '.join(f'{o}: {t[0]}' for o, t in list(v.items())[:4]) + (f' | +{len(v) - 4}' if len(v) > 4 else ''))
        print(f'\n{len(achados)} tipo(s) de texto sem fundo'); await b.close(); sys.exit(1 if achados else 0)

asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
