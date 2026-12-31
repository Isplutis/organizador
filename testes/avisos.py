# Lembretes e textos conferidos na revisão de 31/12 (v2.63.1), com a rotina definitiva de 2027.
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/avisos.py [caminho do Chrome]
import asyncio, sys
from playwright.async_api import async_playwright

PLANO = "async () => (await (await import(location.origin + '/js/servicos/notif-servico.js')).planejar()).map((x) => [new Date(x.quando).toLocaleString('sv').slice(0, 16), x.id])"

async def main(exe=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox']); falhas = []
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, locale='pt-BR', timezone_id='America/Sao_Paulo', service_workers='block'); await ctx.clock.install(time='2027-01-01T10:00:00-03:00')
        await ctx.add_init_script("sessionStorage.setItem('splashVisto','1'); localStorage.setItem('comecoDepois', new Date().toLocaleDateString('sv')); addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '.mo-fundo, .pz-fundo, .dc-fundo { display: none !important }'; document.head.append(e); })")
        pg = await ctx.new_page(); erros = []; pg.on('pageerror', lambda e: erros.append(str(e))); js = pg.evaluate
        def ok(nome, v): print(('ok      ' if v else 'FALHOU  ') + nome); v or falhas.append(nome)
        async def em(q, r): await ctx.clock.set_system_time(q + ':00-03:00'); await js(f"location.hash='{r}'"); await pg.reload(); await pg.wait_for_timeout(3000)
        await pg.goto('http://localhost:8766/#refugio'); await pg.wait_for_timeout(3000)
        await js("""async () => { const i = (m) => import(location.origin + '/js/' + m), J = await i('jogo/jogo-servico.js'), R = await i('jogo/lore.js'); await J.criarRotina2027(R.ROTINA_2027.map((x) => x.k)); await J.iniciarJogo('2027-01-01'); await (await i('servicos/lua-servico.js')).salvarCfg({}); }""")
        await em('2027-01-02T09:00', 'refugio'); L = await js(PLANO); dom = [q[11:] for q, i in L if i.startswith('agua|2027-01-03')]
        ok(f'domingo: primeira água só depois de acordar ({dom[0]})', dom[0] >= '07:00')
        # o aviso das 09h já apareceu; a lista refeita às 09:20 não pode repetir a hora nem perder a próxima
        await em('2027-01-04T09:20', 'refugio'); await js("async () => (await caches.open('notif')).put('./notif-vistos', new Response(JSON.stringify(['agua|2027-01-04|h9', 'agua|2027-01-04|0'])))")
        L = await js(PLANO); hoje = [(q[11:], i) for q, i in L if i.startswith('agua|2027-01-04')]
        ok(f'água: a hora já avisada não repete, a próxima chega ({hoje[0][0]})', hoje[0][0].startswith('10:') and len({i for _, i in hoje}) == len(hoje))
        ok('passeio "se der tempo" não gera lembrete para amanhã', not any('lua-passeio|16:45' in i for _, i in L) and any('2027-01-05|lua-passeio|13:00' in i for _, i in L))
        # tarefa da Casa atrasada e nenhum sorteado: o topo do Rádio e a lista contam o mesmo
        await js("async () => { const db = (await import(location.origin + '/js/db.js')).dbCru; for (const c of await db.jChamados.toArray()) await db.jChamados.update(c.id, { ativo: false }); await db.casaTarefas.put({ id: 'x1', nome: 'Teste', ic: '', freq: 'mensal', inicio: '2027-01-02', desde: '2027-01-02', quem: 'eu', noRadio: true, pessoas: [], rotina: true, hora: '', dias: [], cada: 0, ordem: 1, excluido: false, atualizadoEm: '2027-01-02T00:00:00Z' }); }")
        await em('2027-01-04T09:30', 'radio'); n = (await pg.locator('.rdp-leds').inner_text()).split('Chamados de hoje:')[1].strip().split('/'); topo = await pg.locator('.topo-chips').inner_text()
        ok(f'Rádio: topo e lista iguais ({topo.splitlines()[0]} · {"/".join(n)})', topo.startswith(str(int(n[1].split()[0]) - int(n[0])) + ' Chamado'))
        await em('2027-01-04T09:40', 'lua'); await pg.locator('main button', has_text='Perfil').first.click(); await pg.wait_for_timeout(500); t = await pg.locator('main').inner_text(); ok('Lua › Perfil mostra os passeios do dia', '3 passeio(s) hoje' in t and 'undefined' not in t)
        ok('regra dos Ocos lê "Deitar para dormir"', await js("async () => (await import(location.origin + '/js/jogo/fontes.js')).itemDe({ id: 'a', a: { id: 'r27-luzes', nome: 'Deitar para dormir' } }, 'n').ocos"))
        ok('sem erro de JS: ' + '; '.join(erros)[:300], not erros)
        await b.close(); print('falhas:', ', '.join(falhas) or 'nenhuma'); sys.exit(1 if falhas else 0)

asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
