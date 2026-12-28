# Trabalho (v2.53.2): período exato no check-in e fundo sólido da Agenda e do Quadro sobre a imagem do topo.
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/trabalho.py
import asyncio, sys
from playwright.async_api import async_playwright

URL = 'http://localhost:8766/'; falhas = []; FOTOS = sys.argv[1] if len(sys.argv) > 1 else None
def ok(nome, cond, extra=''):
    print(('ok     ' if cond else 'FALHOU ') + nome + ('' if cond else f'  → {extra}'))
    if not cond: falhas.append(nome)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox']); erros = []
        ctx = await b.new_context(viewport={'width': 390, 'height': 780}, timezone_id='America/Sao_Paulo', locale='pt-BR', service_workers='block'); await ctx.clock.install(time='2026-12-28T13:52:00-03:00')
        await ctx.add_init_script("sessionStorage.setItem('splashVisto','1'); localStorage.setItem('comecoDepois','2026-12-28'); addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '.mo-fundo, .pz-fundo, .lembrete-pop { display: none !important }'; document.head.append(e); })")
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(str(e)[:300])); pg.on('console', lambda m: erros.append(m.text[:300]) if 'Vue' in m.text else None)
        async def foto(n):
            if FOTOS: await pg.screenshot(path=f'{FOTOS}/{n}.png')
        await pg.goto(URL + '#trabalho'); await pg.wait_for_timeout(1500)
        await pg.evaluate("async () => { const W = await import(location.origin + '/js/servicos/trabalho-servico.js'); const a = await W.salvarTarefa({ titulo: 'Tarefa A', status: 'fazendo', tipo: 'analise' }); await W.salvarTarefa({ titulo: 'Tarefa B', status: 'afazer', tipo: 'dev' }); await W.salvarBloco({ data: '2026-12-29', ini: 600, dur: 60, tarefaId: a }); }")
        async def abrir(): await pg.evaluate("sessionStorage.setItem('abrirEncerrar','checkin-manha')"); await pg.reload(); await pg.wait_for_selector('.ck-it', timeout=20000); await pg.wait_for_timeout(300)
        val = lambda q: pg.eval_on_selector_all(q, 'l => l.map((x) => x.value)')
        await abrir(); A = pg.locator('.ck-it', has_text='Tarefa A'); B = pg.locator('.ck-it', has_text='Tarefa B')
        await A.click(); ok('uma tarefa ocupa a manhã inteira', await val('.ck-pl input') == ['09:30', '12:30', '3h 00'], await val('.ck-pl input'))
        ok('o ✓ aparece na caixinha', await pg.eval_on_selector('.ck-it.on .fz-ck', "e => getComputedStyle(e).backgroundColor") != 'rgba(0, 0, 0, 0)')
        await B.click(); ok('duas dividem o tempo', await val('.ck-pl input') == ['09:30', '11:00', '1h 30', '11:00', '12:30', '1h 30'], await val('.ck-pl input'))
        async def muda(i, v): l = pg.locator('.ck-pl input').nth(i); await l.fill(v); await l.dispatch_event('change'); await pg.wait_for_timeout(100)
        await muda(1, '10:10'); ok('período exato; a outra se ajusta', await val('.ck-pl input') == ['09:30', '10:10', '0h 40', '10:10', '12:30', '2h 20'], await val('.ck-pl input')); await foto('ck1')
        await muda(5, '1h15'); ok('digitar só o tempo muda o fim', await val('.ck-pl input') == ['09:30', '10:10', '0h 40', '10:10', '11:25', '1h 15'], await val('.ck-pl input'))
        t = await pg.inner_text('.modal'); ok('mostra o que ficou sem registro', '1h 05 sem registro' in t and 'Registrar 1h 55' in t, t)
        await pg.click('.ck-per >> nth=0 >> text=+ outro período'); await pg.click('.modal .btn.primario'); await pg.wait_for_timeout(200); ok('período vazio não registra', await pg.locator('.modal').count() == 1)
        await muda(3, '11:00'); await muda(4, '11:30'); ok('avisa sobreposição', 'sobrepostos' in await pg.inner_text('.modal'))
        await muda(3, '11:30'); await muda(4, '12:00'); await foto('ck2'); await pg.click('.modal .btn.primario'); await pg.wait_for_timeout(600)
        r = await pg.evaluate("async () => (await (await import(location.origin + '/js/db.js')).dbCru.wHoras.toArray()).map((h) => [h.origem, h.tipo, h.minutos, h.periodos]).sort((a, b) => a[1].localeCompare(b[1]))")
        ok('grava minutos e períodos', r == [['checkin-manha', 'analise', 70, [[570, 610], [690, 720]]], ['checkin-manha', 'dev', 75, [[610, 685]]]], r)
        # Agenda e Quadro: nada transparente sobre a imagem
        fundo = "e => { for (let x = e; x && x.tagName !== 'MAIN'; x = x.parentElement) { const s = getComputedStyle(x), c = s.backgroundColor; if (/^rgb\\(/.test(c) || (/^color/.test(c) && !c.includes('/'))) return true; } return false; }"
        for w, h in ((390, 780), (980, 890)):
            await pg.set_viewport_size({'width': w, 'height': h})
            await pg.click('.of-abas button:nth-child(2)'); await pg.click('.ag-seg button:nth-child(2)'); await pg.wait_for_timeout(300); await pg.evaluate('scrollTo(0, 150)'); await pg.wait_for_timeout(200); await foto(f'ag{w}')
            ok(f'dias da semana com fundo sólido ({w}px)', all([await x.evaluate(fundo) for x in await pg.locator('.ag-wd span').all()]) and await pg.evaluate('document.documentElement.scrollWidth <= innerWidth'))
            c, d, g = await pg.locator('.ag-bl').bounding_box(), await pg.locator('.ag-wd span').nth(1).bounding_box(), await pg.locator('.ag-grade').bounding_box()
            ok(f'bloco no dia e na hora certos ({w}px)', abs(c['x'] + c['width'] / 2 - d['x'] - d['width'] / 2) < 6 and abs(c['y'] - g['y'] - 105) < 4 and c['width'] > d['width'] * .8, [c, d, g])
            await pg.click('.ag-seg button:nth-child(1)'); await pg.wait_for_timeout(100); s = await pg.locator('.ag-slot').first.bounding_box(); ok(f'visão Dia ocupa a largura ({w}px)', s['width'] > g['width'] * .8, s)
            await pg.evaluate('scrollTo(0, 0)'); await pg.click('.of-abas button:nth-child(3)'); await pg.wait_for_timeout(300); await foto(f'qd{w}')
            ok(f'filtros do Quadro com fundo sólido ({w}px)', all([await x.evaluate(fundo) for x in await pg.locator('.fz-sub .chip').all()]))
        ok('sem erro de JavaScript', not erros, erros[:3]); await b.close()
    print(f'\n{len(falhas)} falha(s)'); sys.exit(1 if falhas else 0)

asyncio.run(main())
