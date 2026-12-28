# Diário de campo (v2.53.0): Bom dia e Revisão da noite no celular e no PC. Virada, rascunho, carimbo e o que fica gravado.
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/diario.py
import asyncio, sys
from playwright.async_api import async_playwright

URL = 'http://localhost:8766/'; falhas = []; FOTOS = sys.argv[2] if len(sys.argv) > 2 else None
def ok(nome, cond, extra=''):
    print(('ok     ' if cond else 'FALHOU ') + nome + ('' if cond else f'  → {extra}'))
    if not cond: falhas.append(nome)

SEMEIA = """async () => { const R = await import(location.origin + '/js/servicos/rotina-servico.js');
  const T = [0,1,2,3,4,5,6]; for (const [nome, h] of [['Alongamento', '07:20'], ['Estudar', '12:30'], ['Treino', '18:30'], ['Leitura', '21:30']]) await R.salvarAtividade({ nome, tipo: 'fixo', horarios: Object.fromEntries(T.map((d) => [d, [h]])) }); }"""
BANCO = """async () => { const { dbCru: d } = await import(location.origin + '/js/db.js'); const m = Object.fromEntries((await d.meta.toArray()).map((x) => [x.chave, x]));
  return { p27: m['diaPlano-2026-12-27'], p28: m['diaPlano-2026-12-28'], rev: m['revisao-2026-12-27'], comp: (await d.aCompromissos.toArray()).filter((c) => !c.excluido).map((c) => [c.titulo, c.data]), tela: await d.dTela.get('2026-12-27'), rasc: Object.keys(localStorage).filter((k) => k.startsWith('rascunho')) }; }"""

async def main(exe=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox']); erros = []
        async def abrir(hora, w, h, **k):
            ctx = await b.new_context(viewport={'width': w, 'height': h}, timezone_id='America/Sao_Paulo', locale='pt-BR', service_workers='block', **k); await ctx.clock.install(time='2026-12-27T12:00:00-03:00')
            await ctx.add_init_script("sessionStorage.setItem('splashVisto','1'); localStorage.setItem('comecoDepois','2026-12-27'); localStorage.setItem('rascunho-x', '') ; addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '.mo-fundo { display: none !important }'; document.head.append(e); })")
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(str(e)[:200])); pg.on('console', lambda m: erros.append(m.text[:200]) if m.type in ('error', 'warning') and 'Service Worker' not in m.text and 'Failed to load' not in m.text and 'ERR_' not in m.text else None)
            await pg.goto(URL + '#rotina'); await pg.wait_for_timeout(1500); await pg.evaluate(SEMEIA)
            await ctx.clock.set_system_time(f'2026-12-27T{hora}:00-03:00'); await pg.reload(); await pg.wait_for_selector('.dc', timeout=20000); await pg.wait_for_timeout(500); return pg
        async def foto(pg, n):
            if FOTOS: await pg.screenshot(path=f'{FOTOS}/{n}.png')
        onde = lambda pg: pg.inner_text('.dc-pe span')
        async def prox(pg, n=1):
            for _ in range(n): await pg.click('.dc-pe .vai'); await pg.wait_for_timeout(700)

        # ---------- Revisão da noite no celular ----------
        pg = await abrir('21:10', 390, 780, has_touch=True, is_mobile=True); cdp = await pg.context.new_cdp_session(pg)
        async def toque(t, x=0, y=0): await cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [] if t == 'touchEnd' else [{'x': x, 'y': y}]})
        async def desliza(x0, x1, y0=400, y1=400, n=None):
            await toque('touchStart', x0, y0)
            for i in range(1, 11): await toque('touchMove', x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10); await pg.wait_for_timeout(20)
            if n: await foto(pg, n)
            await toque('touchEnd'); await pg.wait_for_timeout(700)
        await foto(pg, 'n1'); ok('abre sozinha depois das 21h', 'Página 1 de 6' in await onde(pg), await onde(pg))
        pend = await pg.locator('.dc-car').count(); ok('lista as pendências do dia', pend >= 4, pend)
        cx = await pg.locator('.dc-car .dc-q').first.bounding_box(); y = cx['y'] + 20
        await desliza(cx['x'] + 20, cx['x'] - 130, y, y, 'n2'); ok('deslizar vira a página', 'Página 2' in await onde(pg), await onde(pg))
        await desliza(80, 300); ok('deslizar de volta', 'Página 1' in await onde(pg)); ok('deslizar sobre um botão não marca', await pg.locator('.dc-car').count() == pend)
        await desliza(250, 215); await desliza(200, 195, 600, 300); ok('gesto curto ou vertical não vira', 'Página 1' in await onde(pg))
        s = await pg.evaluate("async () => { const q = (x) => document.querySelector(x), aba = () => q('.dc-abas [aria-current]').textContent.trim(); q('.dc-abas button:nth-child(3)').click(); await new Promise((r) => setTimeout(r, 60)); const r = [aba(), !!q('.voa'), q('.dc-pe span').textContent]; await new Promise((r) => setTimeout(r, 700)); q('.dc-abas button:nth-child(1)').click(); await new Promise((r) => setTimeout(r, 700)); return [...r, aba()]; }")
        ok('aba e número mudam no começo da virada', s == ['Acordar', True, 'Página 3 de 6', 'Hoje'], s)
        for x in range(4): await desliza(300, 60) if x % 2 == 0 else await desliza(60, 330)
        ok('ir e voltar várias vezes não trava', 'Página 1' in await onde(pg) and not await pg.locator('.voa').count())
        await pg.locator('.dc-rola').first.evaluate('e => e.scrollTop = 0'); await pg.locator('.dc-car:has-text("Alongamento") .dc-q').first.tap(); await pg.wait_for_timeout(500); ok('✓ marca a atividade', await pg.locator('.dc-car').count() == pend - 1)
        await prox(pg); await pg.locator('.dc-folha.dc-dir input').first.fill('3h40'); await foto(pg, 'n3'); await prox(pg); await pg.locator('.dc-folha.dc-dir .dc-hora button').first.click(); await foto(pg, 'n4')
        h = await pg.input_value('.dc-folha.dc-dir input[type=time]'); await prox(pg); await foto(pg, 'n5'); await prox(pg)
        await pg.fill('.dc-folha.dc-dir .dc-add input', 'Dentista'); await pg.click('.dc-folha.dc-dir .dc-cheio'); await foto(pg, 'n6')
        ok('nada gravado antes do carimbo', not (await pg.evaluate(BANCO))['p28'])
        await pg.reload(); await pg.wait_for_selector('.dc', timeout=20000); await pg.wait_for_timeout(500); await pg.click('.dc-abas button:nth-child(6)'); await pg.wait_for_timeout(700)
        t = await pg.inner_text('.dc-folha.dc-dir .dc-f'); ok('rascunho volta depois de fechar o app', '3h40' in t and h in t and 'Dentista' in t, t)
        await pg.click('.dc-folha.dc-dir .dc-lugar'); await pg.wait_for_timeout(600); await foto(pg, 'n7'); await pg.wait_for_timeout(1500); r = await pg.evaluate(BANCO)
        ok('carimbo fecha o diário', not await pg.locator('.dc').count())
        ok('grava plano, tela, extra e revisão uma vez', r['p28']['acordei'] == h and r['p28']['previsto'] and r['tela']['celular'] == 220 and r['comp'] == [['Dentista', '2026-12-28']] and r['rev']['feita'] and r['rasc'] == ['rascunho-x'], r)

        # ---------- Bom dia no celular ----------
        pg = await abrir('06:40', 360, 640); await foto(pg, 'm1'); ok('Bom dia abre de manhã', 'Bom dia' in await pg.inner_text('.dc-topo'))
        ok('sem rolagem lateral em 360 px', await pg.evaluate('document.documentElement.scrollWidth <= innerWidth'))
        await prox(pg, 3); await pg.click('.dc-folha.dc-dir .dc-op'); await foto(pg, 'm2'); await pg.click('.dc-folha.dc-dir .dc-seg button:nth-child(2)'); await pg.wait_for_timeout(100); await pg.locator('.dc-folha.dc-dir .dc-ln input').last.fill('22:00'); await pg.locator('.dc-folha.dc-dir .dc-ln input').last.dispatch_event('change'); await foto(pg, 'm3')
        await prox(pg); await foto(pg, 'm4'); await prox(pg); await foto(pg, 'm5'); await pg.click('.dc-folha.dc-dir .dc-lugar'); await pg.wait_for_timeout(2000); r = (await pg.evaluate(BANCO))['p27']
        ok('grava pular, horário e 3 prioridades', len(r['pular']) == 1 and list(r['horas'].values()) == ['22:00'] and len(r['prioridades']) == 3 and r['previsto'] is False, r)

        # ---------- PC: duas páginas ----------
        pg = await abrir('21:10', 1366, 768); await foto(pg, 'p1'); ok('PC mostra duas páginas', 'Páginas 1 e 2 de 6' in await onde(pg), await onde(pg))
        async def inteiras(): # as duas páginas ocupam a altura do caderno (já sumiu a da esquerda por conflito de classe)
            a, b_, l = [await pg.locator(q).bounding_box() for q in ('.dc-folha.dc-esq .dc-v', '.dc-folha.dc-dir .dc-f', '.dc-livro')]; return abs(a['height'] - l['height']) < 2 and abs(b_['height'] - l['height']) < 2 and abs(a['x'] + a['width'] - b_['x']) < 2
        ok('as duas páginas aparecem inteiras', await inteiras())
        await pg.mouse.move(1050, 640); await pg.mouse.down(); await pg.mouse.move(600, 640, steps=8); await pg.wait_for_timeout(50); await foto(pg, 'p2'); await pg.mouse.up(); await pg.wait_for_timeout(700); await foto(pg, 'p3'); ok('arrastar com o mouse vira', 'Páginas 3 e 4' in await onde(pg) and await inteiras() and 'acordar' in (await pg.inner_text('.dc-folha.dc-esq .dc-v')).lower())
        await pg.mouse.move(300, 640); await pg.mouse.down(); await pg.mouse.move(800, 640, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(700); ok('e volta', 'Páginas 1 e 2' in await onde(pg))
        await pg.locator('.dc-folha.dc-esq .dc-car:has-text("Alongamento") .dc-q').first.click(); await pg.fill('.dc-folha.dc-dir input >> nth=0', '2h'); await pg.click('.dc-abas button:nth-child(6)'); await pg.wait_for_timeout(700); await foto(pg, 'p4'); ok('aba leva ao carimbo', 'Páginas 5 e 6' in await onde(pg) and '2h' in await pg.inner_text('.dc-folha.dc-dir'))
        await pg.set_viewport_size({'width': 390, 'height': 780}); await pg.wait_for_timeout(300); ok('mudar de tamanho mantém a parte', 'Página 6' in await onde(pg), await onde(pg))
        await pg.click('.dc-topo button'); await pg.wait_for_timeout(300); ok('Depois fecha sem gravar o plano', not await pg.locator('.dc').count() and not (await pg.evaluate(BANCO))['p28'])
        pg = await abrir('06:40', 1366, 768); await foto(pg, 'p5'); await prox(pg, 2); await foto(pg, 'p6')
        ok('sem erro de JavaScript', not erros, erros[:4]); await b.close()
    print(f'\n{len(falhas)} falha(s)'); sys.exit(1 if falhas else 0)

asyncio.run(main((sys.argv[1] or None) if len(sys.argv) > 1 else None))
