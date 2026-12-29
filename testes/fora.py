# "Lavinia fora" na semana do mestrado (v2.62.0): Casa, Rotina, Lua, massagem e lembretes; desligado, tudo volta.
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/fora.py [caminho do Chrome]
import asyncio, sys
from playwright.async_api import async_playwright

async def main(exe=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox']); falhas = []
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, locale='pt-BR', timezone_id='America/Sao_Paulo', service_workers='block'); await ctx.clock.install(time='2027-03-07T10:00:00-03:00')
        await ctx.add_init_script("sessionStorage.setItem('splashVisto','1'); localStorage.setItem('comecoDepois', new Date().toLocaleDateString('sv')); addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '.mo-fundo, .pz-fundo, .dc-fundo { display: none !important }'; document.head.append(e); })")
        pg = await ctx.new_page(); erros = []; pg.on('pageerror', lambda e: erros.append(str(e))); pg.on('console', lambda m: erros.append(m.text) if 'ajustesUnicos' in m.text or '[vivo]' in m.text else None)
        def ok(nome, v): print(('ok      ' if v else 'FALHOU  ') + nome); v or falhas.append(nome)
        js = pg.evaluate; DB = "const db = (await import(location.origin + '/js/db.js')).dbCru;"
        async def abrir(r): await js(f"location.hash='{r}'"); await pg.reload(); await pg.wait_for_timeout(3000)
        async def dia(d): await ctx.clock.set_system_time(f'{d}T09:00:00-03:00'); await js(f"localStorage.setItem('comecoDepois','{d}')"); await abrir('rotina')
        linhas = lambda: js("[...document.querySelectorAll('.pdia-pas li, .pdia-it')].map((x) => x.innerText.replace(/\\s+/g, ' ').trim())")
        tem = lambda L, *t: any(all(x in l for x in t) for l in L)
        await pg.goto('http://localhost:8766/#rotina'); await pg.wait_for_timeout(3000)
        await js("""async () => { const J = await import(location.origin + '/js/jogo/jogo-servico.js'); await J.criarRotina2027(['acordar', 'pos', 'fogueira']); await J.iniciarJogo('2027-01-01');
          const L = await import(location.origin + '/js/servicos/lua-servico.js'); await L.salvarCfg({ refeicoes: { ...L.CFG_PADRAO.refeicoes, horarios: ['08:00', '20:00'] } }); await L.salvarPlano({ cat: 'remedio', nome: 'Benazepril', horarios: ['08:00', '20:00'], inicio: '2027-01-01', ativo: true }); }""")
        await dia('2027-03-10'); L = await linhas(); ok('desligado, quarta: futebol 19:35, Lua 20:00', tem(L, '19:35', 'futebol') and tem(L, '20:00', 'Benazepril') and tem(L, '20:00', 'Refeição') and not tem(L, 'Varrer'))
        await ctx.clock.set_system_time('2027-03-14T10:00:00-03:00'); await abrir('casa')
        ok('tarefas na semana combinada', await js("async () => {" + DB + "const t = async (i) => { const x = await db.casaTarefas.get('fora-' + i); return x.freq + x.dias.join() + x.quem; }; return [await t('cozinhar'), await t('roupa'), await t('varrer'), await t('banheiro')].join(' '); }") == 'semanal0nos semanal0,3eu diariaeu semanal4eu')
        await pg.get_by_role('switch', name='Lavinia fora').click(); await pg.wait_for_timeout(500); await pg.locator('.cs2-fora').scroll_into_view_if_needed(); await pg.screenshot(path='/tmp/fo1.png')
        esperado = {'2027-03-14': ['Cozinhar', 'roupa', 'Varrer'], '2027-03-15': ['Varrer'], '2027-03-17': ['roupa', 'Varrer'], '2027-03-18': ['Varrer', 'banheiro'], '2027-03-19': ['Varrer'], '2027-03-20': ['Varrer']}
        for d, t in esperado.items():
            await dia(d); L = await linhas(); achou = [x for x in ['Cozinhar', 'roupa', 'Varrer', 'banheiro'] if tem(L, x)]; ok(f'{d}: {", ".join(t)}', achou == t)
            if d == '2027-03-15':
                ok('segunda: ligação às 20:30', tem(L, '20:30', 'Ligação com a Lavinia') and not tem(L, 'Tempo livre')); await pg.locator('.pdia-pas li', has_text='Ligação').locator('.pdia-tx').click()
                ok('ligação não mostra o checklist do tempo livre', 'Checklist' not in await pg.locator('.modal').inner_text()); await pg.get_by_role('button', name='Editar atividade').click(); await pg.wait_for_timeout(500)
                ok('editar abre a atividade de verdade', await js("[...document.querySelectorAll('input')].some((x) => x.value === 'Tempo livre com a Lavinia')"))
            if d == '2027-03-17':
                ok('quarta: futebol 19:50 e Lua 19:45', tem(L, '19:50', 'futebol') and not tem(L, '19:35') and tem(L, '19:45', 'Benazepril') and tem(L, '19:45', 'Refeição') and not tem(L, '20:00', 'Benazepril')); await pg.screenshot(path='/tmp/fo2.png', full_page=True)
                n = await js("async () => (await (await import(location.origin + '/js/servicos/notif-servico.js')).planejar()).filter((x) => x.id.startsWith('luaDia|2027-03-17') && x.quando > new Date('2027-03-17T15:00').getTime()).map((x) => new Date(x.quando).toTimeString().slice(0, 5)).join()"); ok('lembrete da Lua às 19:55: ' + n, n == '19:55,19:55')
                await pg.locator('.pdia-pas li', has_text='Benazepril').last.locator('.pdia-ck').click(); await pg.wait_for_timeout(500); ok('dose gravada no horário do cadastro', await js("async () => {" + DB + "return (await db.luaReg.toArray()).some((r) => r.tipo === 'dose' && r.hora === '20:00' && !r.excluido); }"))
                await pg.locator('.pdia-pas li', has_text='Sair para o futebol').locator('.pdia-ck').click(); await pg.wait_for_timeout(400); ok('sair para o futebol marca', await js("async () => {" + DB + "return (await db.marcacoes.get('2027-03-17|r27-sairfut|19:50'))?.valor === 'f'; }"))
            if d == '2027-03-18': await abrir('lavinia'); ok('massagem com meta 2', '0/2' in await pg.locator('main').inner_text()); await abrir('radio'); ok('massagem 2 também no Rádio', '0 de 2' in await pg.locator('.ms-l', has_text='Massagem').inner_text())
            if d == '2027-03-19': ok('sexta: tempo livre normal, com a ideia', tem(L, '20:30', 'Tempo livre com a Lavinia'))
        await abrir('casa'); await pg.get_by_role('switch', name='Lavinia fora').click(); await pg.wait_for_timeout(400); await dia('2027-03-24'); L = await linhas()
        ok('desligou: tudo volta', tem(L, '19:35', 'futebol') and tem(L, '20:00', 'Benazepril') and not tem(L, 'Varrer'))
        ok('o passado continua como foi', await js("async () => { const C = await import(location.origin + '/js/servicos/casa-servico.js'), p = C.periodosFora(await C.lerCfg()); return C.ligacaoEm(p, '2027-03-15') && !C.ligacaoEm(p, '2027-03-22') && !C.ligacaoEm(p, '2027-03-17'); }"))
        ok('sem erro de JS: ' + '; '.join(erros)[:300], not erros)
        await b.close(); print('falhas:', ', '.join(falhas) or 'nenhuma'); sys.exit(1 if falhas else 0)

asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
