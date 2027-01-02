# Lista de tarefas extras da casa editável (v2.65.0).
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/tarefas.py [caminho do Chrome]
import asyncio, sys
from playwright.async_api import async_playwright

async def main(exe=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox']); falhas = []
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, locale='pt-BR', timezone_id='America/Sao_Paulo', service_workers='block'); await ctx.clock.install(time='2026-12-29T15:42:00-03:00')
        await ctx.add_init_script("sessionStorage.setItem('splashVisto','1'); localStorage.setItem('comecoDepois', new Date().toLocaleDateString('sv')); addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '.mo-fundo, .pz-fundo, .dc-fundo { display: none !important }'; document.head.append(e); })")
        pg = await ctx.new_page(); erros = []; pg.on('pageerror', lambda e: erros.append(str(e))); pg.on('console', lambda m: erros.append(m.text) if 'ajustesUnicos' in m.text or '[Vue' in m.text else None)
        def ok(nome, v): print(('ok      ' if v else 'FALHOU  ') + nome); v or falhas.append(nome)
        js = pg.evaluate; DB = "const db = (await import(location.origin + '/js/db.js')).dbCru;"
        async def abrir(r): await js(f"location.hash='{r}'"); await pg.reload(); await pg.wait_for_timeout(3500)
        await pg.goto('http://localhost:8766/#lavinia'); await pg.wait_for_timeout(3500)
        m = pg.locator('.modal'); chips = m.locator('.lv-chips button'); espera = lambda: pg.wait_for_timeout(600)
        await pg.get_by_role('button', name='Fiz uma tarefa da casa').click(); await espera(); ok('lista inicial com 6', await chips.count() == 6)
        await m.get_by_role('button', name='+ Nova').click(); await pg.get_by_label('Nome').fill('Banheiro'); await m.get_by_role('button', name='Salvar').click(); await espera(); ok('exige um passo', await pg.get_by_label('Nome').count() == 1)
        await pg.get_by_label('Últimos passos').fill('Vaso limpo\n\nPano guardado'); await m.get_by_role('button', name='Salvar').click(); await espera(); ok('nova entra', await chips.count() == 7 and 'Banheiro' in await chips.last.inner_text())
        await chips.last.click(); await espera(); t = await pg.locator('body').inner_text(); ok('pede os passos novos', 'Vaso limpo' in t and 'Pano guardado' in t)
        await abrir('lavinia'); await pg.get_by_role('button', name='Fiz uma tarefa da casa').click(); await espera(); ok('persiste', await chips.count() == 7)
        await m.get_by_role('button', name='Editar lista').click(); await chips.last.click(); await pg.get_by_label('Nome').fill('louça'); await m.get_by_role('button', name='Salvar').click(); await espera(); ok('não repete nome', await pg.get_by_label('Nome').count() == 1)
        await pg.get_by_label('Nome').fill('Banheiro 2'); await m.get_by_role('button', name='Salvar').click(); await espera(); ok('altera', await chips.count() == 7 and 'Banheiro 2' in await chips.last.inner_text())
        await m.get_by_role('button', name='Editar lista').click(); await chips.last.click(); await m.get_by_role('button', name='Excluir').click(); await pg.get_by_role('button', name='Excluir').last.click(); await espera(); ok('exclui', await chips.count() == 6)
        await js("async () => { await (await import(location.origin + '/js/servicos/comeco-servico.js')).comecar(['lavinia']); }"); ok('Começar 2027 mantém a lista', await js("async () => {" + DB + "return (await db.meta.get('lvTarefas')).lista.length === 6; }"))
        ok('sem erro de JS: ' + '; '.join(erros)[:300], not erros)
        await b.close(); print('falhas:', ', '.join(falhas) or 'nenhuma'); sys.exit(1 if falhas else 0)

asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
