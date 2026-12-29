# Passeio da Lua sem trocar de página (Voltei / Já saí) e Metas da semana no Rádio (v2.57.0).
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/passeio.py [caminho do Chrome]
import asyncio, sys
from playwright.async_api import async_playwright

async def main(exe=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox']); falhas = []
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, locale='pt-BR', timezone_id='America/Sao_Paulo', service_workers='block')
        await ctx.add_init_script("sessionStorage.setItem('splashVisto','1'); localStorage.setItem('comecoDepois', new Date().toLocaleDateString('sv')); addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '.mo-fundo, .pz-fundo, .dc-fundo { display: none !important }'; document.head.append(e); })")
        pg = await ctx.new_page(); erros = []; pg.on('pageerror', lambda e: erros.append(str(e)))
        def ok(nome, v): print(('ok      ' if v else 'FALHOU  ') + nome); v or falhas.append(nome)
        js = pg.evaluate
        regs = lambda: js("async () => (await (await import(location.origin + '/js/db.js')).db.luaReg.toArray()).filter((r) => r.tipo === 'passeio' && !r.excluido).map((r) => ({ min: r.min, slot: r.slot, data: r.data }))")
        async def ir(r): await js(f"location.hash='{r}'"); await pg.wait_for_timeout(900)
        await pg.goto('http://localhost:8766/#refugio'); await pg.wait_for_timeout(3000)
        await js("""async () => { const J = await import(location.origin + '/js/jogo/jogo-servico.js'); await J.iniciarJogo(new Date(Date.now() - 864e5 * 9).toLocaleDateString('sv')); await J.criarRotina2027(['acordar', 'pos', 'fogueira']); await (await import(location.origin + '/js/servicos/lua-servico.js')).salvarCfg({}); }""")
        await pg.reload(); await pg.wait_for_timeout(3000)
        for tela in ('rotina', 'refugio', 'trabalho', 'lua'):
            await ir(tela); n = len(await regs())
            await js("async () => { (await import(location.origin + '/js/modulos/lua-estado.js')).iniciarPasseio(''); }"); await pg.wait_for_timeout(300)
            await pg.locator('.lua-flut, .lua-btn-g.ativo').first.click(); await pg.get_by_role('button', name='Salvar', exact=True).click(); await pg.wait_for_timeout(500)
            ok(f'{tela}: Voltei grava e fica na tela', len(await regs()) == n + 1 and await js('location.hash') == '#' + tela and not await js("localStorage.getItem('luaPasseio')"))
        await ir('rotina')
        await js("async () => { (await import(location.origin + '/js/modulos/lua-estado.js')).iniciarPasseio(''); }"); await pg.locator('.lua-flut').click(); await pg.get_by_role('button', name='Continuar passeando').click()
        ok('Continuar passeando mantém o cronômetro', await pg.locator('.lua-flut').count() == 1 and bool(await js("localStorage.getItem('luaPasseio')")))
        await js("async () => { const m = await import(location.origin + '/js/modulos/lua-estado.js'); m.pararPasseio(); m.abrirPasseio(false, '06:10', new Date(Date.now() - 864e5).toLocaleDateString('sv')); }"); await pg.wait_for_timeout(300)
        await pg.get_by_label('Duração').fill('25'); await pg.get_by_role('button', name='Salvar', exact=True).click(); await pg.wait_for_timeout(500)
        ult = await regs(); hoje = await js("new Date().toLocaleDateString('sv')"); ok('Já saí, de ontem: vai para o dia e o horário certos', any(r['slot'] == '06:10' and r['min'] == 25 and r['data'] < hoje for r in ult) and await js('location.hash') == '#rotina')
        ok('Metas da semana fora da Rotina', await pg.get_by_text('Levar o lixo').count() == 0)
        await ir('radio'); lixo = pg.locator('.ms-l', has_text='Levar o lixo')
        ok('massagem com meta 3', '0 de 3' in await pg.locator('.ms-l', has_text='Massagem').inner_text())
        await lixo.get_by_role('button', name='Fiz').click(); await pg.wait_for_timeout(400)
        for c in await pg.locator('.chk-q').all(): await c.click()
        await pg.get_by_role('button', name='Sim, concluir').click()
        await pg.wait_for_timeout(500); ok('+ Fiz soma', '1 de 3' in await lixo.inner_text())
        await lixo.get_by_role('button', name='Desfazer').click(); await pg.wait_for_timeout(500); ok('desfazer tira', '0 de 3' in await lixo.inner_text())
        await pg.locator('.ms-l', has_text='Massagem').get_by_role('button').click(); await pg.wait_for_timeout(800); ok('Cronometrar abre a Lavinia com /3', '0/3' in await pg.locator('main').inner_text())
        ok('sem erro de JS: ' + '; '.join(erros), not erros)
        await b.close(); print('falhas:', ', '.join(falhas) or 'nenhuma'); sys.exit(1 if falhas else 0)

asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
