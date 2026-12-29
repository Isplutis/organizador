# Sextas com a Lavinia e blocos de Trabalho de volta (v2.60.0).
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/sextas.py [caminho do Chrome]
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
        blocos = lambda: js("[...document.querySelectorAll('.pdia-pas li')].map((x) => x.innerText).filter((x) => /Trabalho/.test(x)).length")
        await pg.goto('http://localhost:8766/#rotina'); await pg.wait_for_timeout(3000)
        await js("""async () => { const J = await import(location.origin + '/js/jogo/jogo-servico.js'); await J.criarRotina2027(['acordar', 'pos', 'fogueira']); await J.iniciarJogo('2026-12-15'); }"""); await abrir('rotina')
        LIMPA = "await db.atividades.update('r27-abrir', { tr2912: false });"; PLANO = "await db.meta.put({ chave: 'diaPlano-2026-12-29', tipo: 'normal', pular: %s, horas: {}, atualizadoEm: '2026-12-29T09:10:00Z' });"
        for nome, c in {'início em 15/01/2027': "await db.atividades.update('r27-abrir', { criadoEm: '2027-01-15', tr2912: true });", 'pular antigo': PLANO % "['r27-abrir', 'r27-pos|07:10']", 'pausada': "await db.atividades.update('r27-abrir', { desativadoEm: '2026-12-29' });",
                        'tipo de dia oculta': PLANO % '[]' + "const c = structuredClone((await import(location.origin + '/js/servicos/dia-servico.js')).CFG_PADRAO); c.tipos[0].ocultar = ['r27-abrir', 'r27-pia']; await db.meta.put({ ...c, chave: 'diaCfg' });",
                        'excluída': "await db.atividades.update('r27-abrir', { excluido: true });", 'sem horários': "const a = await db.atividades.get('r27-abrir'); await db.atividades.update(a.id, { versoes: [...a.versoes, { desde: '2026-12-29', horarios: {} }] });"}.items():
            await js('async () => {' + DB + LIMPA + c + '}'); await abrir('rotina'); ok('Trabalho volta: ' + nome, await blocos() == 3)
        ok('outras ocultas e puladas ficam', await js("async () => {" + DB + "return (await db.meta.get('diaCfg')).tipos[0].ocultar.join() === 'r27-pia'; }"))
        await js('async () => {' + DB + "await db.atividades.update('r27-abrir', { desativadoEm: '2026-12-29' }); }"); await abrir('rotina'); ok('pausar depois continua valendo', await blocos() == 0)
        await js('async () => {' + DB + "await db.atividades.update('r27-abrir', { desativadoEm: null }); }")
        await abrir('lavinia'); card = pg.locator('.lv-hoje').first; t = await card.inner_text(); ok('antes de janeiro mostra 08/01', '08/01' in t.lower() and 'Pizza' in t and '0/52' in t); await pg.screenshot(path='/tmp/sx1.png')
        await card.get_by_role('button', name='Trocar ideia').click(); await pg.wait_for_timeout(500); ok('trocar muda a ideia', 'Pizza' not in await card.inner_text())
        await card.get_by_role('button', name='Ver as sextas').click(); ok('ano com 52', await pg.locator('.modal .lv-reg').count() == 52); await pg.screenshot(path='/tmp/sx2.png')
        await pg.locator('.modal .lv-reg button').first.click(); await pg.screenshot(path='/tmp/sx3.png'); await pg.get_by_role('button', name='Voltar à sugestão').click(); await pg.wait_for_timeout(500); ok('volta à sugestão e à lista', 'Pizza' in await pg.locator('.modal .lv-reg').first.inner_text())
        await pg.locator('.modal .lv-reg button').nth(1).click(); await pg.get_by_label('O que vamos fazer').fill('Nossa ideia'); await pg.locator('.modal').get_by_role('button', name='Salvar').click(); await pg.wait_for_timeout(500); ok('ideia própria', 'Nossa ideia' in await pg.locator('.modal .lv-reg').nth(1).inner_text())
        await js("async () => { await (await import(location.origin + '/js/servicos/comeco-servico.js')).comecar(['lavinia']); }"); ok('Começar 2027 mantém as sextas', await js("async () => {" + DB + "return !(await db.lvReg.get('sexta|2027-01-15')).excluido; }"))
        await ctx.clock.set_system_time('2027-01-08T19:00:00-03:00'); await js("localStorage.setItem('comecoDepois','2027-01-08')"); await abrir('lavinia'); card = pg.locator('.lv-hoje').first; await card.get_by_role('button', name='Fizemos').click(); await pg.wait_for_timeout(500); t = await card.inner_text(); ok('na sexta: Fizemos', '1/52' in t and '✓ Fizemos' in t)
        await abrir('rotina'); ok('a ideia aparece no Tempo livre da sexta', 'Pizza' in ' '.join(await pg.locator('.pdia-pas li', has_text='Tempo livre').all_inner_texts()))
        await js("async () => { await (await import(location.origin + '/js/servicos/casa-servico.js')).mudarFora(true); }"); await ctx.clock.set_system_time('2027-01-09T19:00:00-03:00'); await js("localStorage.setItem('comecoDepois','2027-01-09')")
        await abrir('lavinia'); await pg.locator('.lv-hoje').first.get_by_role('button', name='Ver as sextas').click(); t = await pg.locator('.modal').inner_text(); ok('Lavinia fora: as próximas são a distância', 'com a chamada aberta' not in t.split('Nossa ideia')[0] and 'Jogo online' in t and '✓ Pizza' in t)
        ok('sem erro de JS: ' + '; '.join(erros)[:300], not erros)
        await b.close(); print('falhas:', ', '.join(falhas) or 'nenhuma'); sys.exit(1 if falhas else 0)

asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
