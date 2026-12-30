# Massagem: registro manual (v2.63.0). Uso:  python -m http.server 8766  e  python testes/massagem.py
import asyncio, sys
from playwright.async_api import async_playwright

async def main(exe=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox']); falhas = []
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, locale='pt-BR', timezone_id='America/Sao_Paulo', service_workers='block')
        await ctx.add_init_script("sessionStorage.setItem('splashVisto','1'); localStorage.setItem('comecoDepois', new Date().toLocaleDateString('sv')); addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '.mo-fundo, .pz-fundo, .dc-fundo { display: none !important }'; document.head.append(e); })")
        pg = await ctx.new_page(); erros = []; pg.on('pageerror', lambda e: erros.append(str(e)))
        def ok(nome, v): print(('ok      ' if v else 'FALHOU  ') + nome); v or falhas.append(nome)
        regs = lambda: pg.evaluate("async () => (await (await import(location.origin + '/js/db.js')).db.lvReg.toArray()).filter((r) => r.tipo === 'massagem' && !r.excluido).map((r) => [r.min, r.hora, r.data])")
        await pg.goto('http://localhost:8766/#lavinia'); await pg.wait_for_timeout(4000)
        hoje = await pg.evaluate("new Date().toLocaleDateString('sv')")
        async def abrir(): await pg.get_by_role('button', name='Registrar tempo').click()
        salvar = pg.get_by_role('button', name='Salvar', exact=True)
        await abrir(); await salvar.click(); await pg.wait_for_timeout(300); ok('vazio não grava', not await regs())
        await pg.get_by_label('Início').fill('21:00'); await pg.get_by_label('Fim').fill('21:25'); ok('início e fim calculam', await pg.get_by_label('Duração').input_value() == '25')
        await salvar.click(); await pg.wait_for_timeout(500); ok('grava com início', await regs() == [[25, '21:00', hoje]])
        await abrir(); await pg.get_by_label('Data').select_option(label='Ontem'); await pg.get_by_label('Duração').fill('15'); await salvar.click(); await pg.wait_for_timeout(500)
        r = await regs(); ok('só minutos, ontem', any(x[0] == 15 and x[1] == '' and x[2] < hoje for x in r))
        await abrir(); await pg.get_by_label('Início').fill('23:50'); await pg.get_by_label('Fim').fill('00:10'); ok('passa da meia-noite', await pg.get_by_label('Duração').input_value() == '20')
        ok('sem erro de JS: ' + '; '.join(erros), not erros)
        await b.close(); print('falhas:', ', '.join(falhas) or 'nenhuma'); sys.exit(1 if falhas else 0)

asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
