# Finanças vinda do Reconstrução (v2.55.0): ligar, cofre trancado, outro aparelho, quem lê o resumo (Rotina, Rádio, busca, metas, viagens, jogo), gasto preenchido e contadores do Refúgio.
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/resumo.py [navegador] [arquivo {cod, env} gerado pelo Reconstrução]
import asyncio, json, sys
from playwright.async_api import async_playwright

URL, SENHA = 'http://localhost:8766/', 'SenhaTeste#2027'
falhas = []
def ok(nome, cond, extra=''):
    print(('ok     ' if cond else 'FALHOU ') + nome + ('' if cond else f'  → {extra}'))
    if not cond: falhas.append(nome)

IMP = "const imp = (p) => import(location.origin + '/js/' + p + '.js');"
class Tela:
    def __init__(s, pg, erros): s.pg, s.erros = pg, erros
    async def js(s, corpo, arg=None): return await s.pg.evaluate("async (arg) => { %s %s }" % (IMP, corpo), arg)
    async def ir(s, h): await s.pg.evaluate("(h) => { location.hash = 'areas'; setTimeout(() => { location.hash = h; }, 60); }", h); await s.pg.wait_for_timeout(900)

async def abrir(b, data, rota='financas', largura=390):
    ctx = await b.new_context(viewport={'width': largura, 'height': 844}, timezone_id='America/Sao_Paulo', locale='pt-BR', service_workers='block'); await ctx.clock.install(time=data)
    await ctx.add_init_script("sessionStorage.setItem('splashVisto','1'); try { localStorage.setItem('comecoDepois', '%s') } catch {}; addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '.pz-fundo, .mo-fundo { display: none !important }'; document.head.append(e); })" % data[:10])
    pg = await ctx.new_page(); erros = []
    pg.on('pageerror', lambda e: erros.append(str(e)[:200])); pg.on('console', lambda m: erros.append(m.text[:200]) if m.type == 'error' and 'Failed to load' not in m.text and 'ERR_' not in m.text else None)
    await pg.goto(URL + '#' + rota); await pg.wait_for_timeout(2500); return Tela(pg, erros)

DADOS = {'v': 1, 'dia': '2027-01-20', 'mes': '2027-01', 'gasto': 54321, 'revisar': 2, 'tetos': [{'nome': 'Mercado', 'gasto': 30000, 'teto': 20000}], 'fatura': {'mes': '2027-02', 'total': 123456, 'prev': 234567, 'cartoes': [{'nome': 'Nubank', 'total': 100000, 'limite': 41}, {'nome': 'Mercado Pago', 'total': 23456, 'limite': None}]},
  'plano': {'mes': '2027-02', 'sobra': -7700}, 'guardado': 88800, 'divida': 999900, 'virada': '2027-10', 'vence': [{'nome': 'Luz <b>x</b>', 'v': 12345, 'data': '2027-01-25'}, {'nome': 'Fatura Hoje', 'v': 7700, 'data': '2027-01-20'}, {'nome': 'Fora da lista', 'v': 100, 'data': '2027-02-15'}], 'caixas': [{'id': 'nu', 'nome': 'Caixinha nova', 'banco': 'Nubank', 'v': 88800}],
  'lanc': [['2027-01-20', 'Lojinha Zebra', 'Presente da tia', 4321, 'Compras'], ['2027-01-12', 'Outra', '', 1000, 'Mercado']], 'jogo': {'lanc': ['2027-01-12'], 'dias': {'2027-01-12': True, '2027-01-13': False}, 'meses': {}, 'estouro': {'2027-01': False}, 'saude70': {}, 'metasMes': {}, 'conferido': {}, 'faturas': {'k-mp|2027-01': '2027-01-03'}}, 'med': [{'nome': 'Reserva', 'txt': '0,4 mês', 'e': 'ruim'}, {'nome': 'Limite', 'txt': '41%', 'e': 'ok'}]}
SELA = """const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u))), k = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12)), c = await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['encrypt']);
  return { cod: 'REC-' + b64(k).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, ''), env: { app: 'reconstrucao-resumo', v: 1, em: '2027-01-20T15:00:00.000Z', iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, c, new TextEncoder().encode(JSON.stringify(arg)))) } };"""
drive = {'env': None}
async def comDrive(T):
    async def rota(r):
        u = r.request.url
        if 'alt=media' in u: return await r.fulfill(json=drive['env'], headers={'access-control-allow-origin': '*'})
        await r.fulfill(json={'files': [{'id': 'r'}] if drive['env'] and 'reconstrucao-resumo' in u else []}, headers={'access-control-allow-origin': '*'})
    await T.pg.context.route('https://www.googleapis.com/**', rota)
    await T.pg.evaluate("localStorage.setItem('sync.token', JSON.stringify({ valor: 't', expira: Date.now() + 3e6, escopos: 'https://www.googleapis.com/auth/drive.appdata' }))")
async def senha(T, criar):
    await T.js("const C = await imp('servicos/cripto-servico'); " + ("await C.ativar(await C.configurar(arg));" if criar else "await C.desbloquear(arg);"), SENHA); await T.pg.wait_for_timeout(1200)

async def main(exe=None, real=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox'])
        A = await abrir(b, '2027-01-20T12:00:00'); pg = A.pg; await comDrive(A)
        # ligações antigas: meta e viagem presas à caixinha das telas antigas; dia lançado e fatura marcada lá
        await A.js("""const { dbCru: d } = await imp('db'), t = '2026-12-10T00:00:00.000Z'; await d.fCaixinhas.put({ id: 'cx-velha', contaId: 'c-nubank', nome: 'Velha', saldoInicial: 5, excluido: false, atualizadoEm: t }); await d.fLanc.put({ id: 'antigo', tipo: 'desp', data: '2027-01-02', valor: 7, valorBRL: 7, excluido: false, atualizadoEm: t });
          await d.pMetas.put({ id: 'mt', nome: 'Guardar', tipo: 'auto', fonte: 'caixinha', caixinhaId: 'cx-velha', unidade: 'R$', alvo: 1000, periodo: 'custom', inicio: '2027-01-01', fim: '2027-12-31', excluido: false, atualizadoEm: t }); await d.meta.put({ chave: 'finJogo', dias: { '2027-01-02': true }, meses: {}, faturas: { 'k-nubank|2027-01': '2027-01-05' }, metasMes: { '2026-12': true }, atualizadoEm: t });""")
        await senha(A, True); await A.ir('financas'); s = await A.js(SELA, DADOS); drive['env'] = s['env']; fn = pg.locator('.fn')
        ok('sem ligar, pede o código', 'Ligar ao Reconstrução' in await fn.inner_text()); campo, ligar = pg.locator('.fn .fn-f input'), pg.get_by_role('button', name='Ligar', exact=True)
        await campo.fill('abc'); await ligar.click(); await pg.wait_for_timeout(300); ok('código torto é recusado', 'REC-' in await pg.locator('[role=alert]').inner_text())
        await campo.fill('REC-' + 'A' * 43); await ligar.click(); await pg.wait_for_timeout(600); ok('código de outra chave é recusado', 'Não achei' in await pg.locator('[role=alert]').inner_text() and not await A.js("return !!(await (await imp('db')).db.meta.get('eloRec'))?.k"))
        await campo.fill(s['cod']); await ligar.click(); await pg.wait_for_timeout(900); t = await fn.inner_text()
        ok('mostra o resumo', all(x in t for x in ['1.234,56', '2.345,67', '0,4 mês', 'Luz <b>x</b>', '888,00', '9.999,00', 'Falta em']) and 'Fora da lista' not in t, t)
        ok('não estoura no celular', await pg.evaluate('document.documentElement.scrollWidth <= innerWidth')); await pg.screenshot(path='/tmp/o-resumo.png', full_page=True)
        r = await A.js("const { dbCru } = await imp('db'), S = await imp('sync'), m = JSON.stringify(await dbCru.meta.get('eloRec')), ex = JSON.stringify(await S.exportar()); return [m, ex, JSON.stringify(localStorage)].map((x) => [arg, 'Zebra', '4321'].some((y) => x.includes(y)));", s['cod'][4:20])
        ok('chave e gastos não ficam legíveis em lugar nenhum', r == [False] * 3, r)
        j = await A.js("return await (await imp('db')).dbCru.meta.get('finJogo');"); ok('jogo: junta o novo, guarda o já ganho', j['dias'] == {'2027-01-02': True, '2027-01-12': True, '2027-01-13': False} and j['faturas'] == {'k-mp|2027-01': '2027-01-03'} and j['metasMes'] == {'2026-12': True} and j['vence'] == ['2027-01-25', '2027-01-20', '2027-02-15'], j)
        r = await A.js("const { db } = await imp('db'), F = await imp('servicos/fin-conta'); return [(await db.pMetas.get('mt')).caixinhaId, F.diasComLanc(await db.fLanc.toArray(), await db.meta.get('finJogo'))];"); ok('meta passa para a caixinha nova; dias antigos e novos contam', r == ['nu', ['2027-01-02', '2027-01-12']], r)
        # quem lê o resumo
        await fn.get_by_role('button', name='Ajustes', exact=True).click(); await pg.wait_for_timeout(300); ok('Ajustes: só a segurança', 'Trocar senha' in await fn.inner_text() and 'Categorias' not in await fn.inner_text())
        await A.ir('rotina'); t = await pg.inner_text('main'); ok('Rotina avisa a conta de hoje', 'Vence hoje: Fatura Hoje' in t and '77,00' in t, t[:400])
        await A.js("await (await imp('jogo/jogo-servico')).iniciarJogo('2027-01-01'); sessionStorage.setItem('radioAba', 'proximos');"); await A.ir('radio'); r = await A.js("const { usarPrazos } = await imp('jogo/radio-prazos'); const p = usarPrazos(30); return p.value.filter((x) => x.o === 'financas').map((x) => [x.t, x.d, x.ic]);"); ok('Rádio recebe os prazos', r == [['Fatura Hoje', '2027-01-20', '💳'], ['Luz <b>x</b>', '2027-01-25', '💰'], ['Fora da lista', '2027-02-15', '💰']], r)
        # Refúgio: contadores com desfazer, faturas e gasto
        await A.ir('refugio'); await pg.wait_for_timeout(700); cont = pg.locator('.rf-cont'); base = await cont.inner_text(); ok('água soma 500', '+500 ml' in base and '+250' not in base, base)
        fru, agu = pg.get_by_role('button', name='Desfazer Frutas'), pg.get_by_role('button', name='Desfazer Água'); ok('nada a desfazer no começo', await fru.is_disabled() and await agu.is_disabled())
        await cont.get_by_role('button', name='Frutas').first.click(); await cont.get_by_role('button', name='Água').first.click(); await pg.wait_for_timeout(600); t = await cont.inner_text(); ok('os toques contam', '1/1' in t and '0,5/' in t, t); await cont.screenshot(path='/tmp/o-cont.png')
        await fru.click(); await agu.click(); await pg.wait_for_timeout(600); ok('desfazer volta ao que era', await cont.inner_text() == base and await fru.is_disabled(), await cont.inner_text())
        ref = pg.locator('.fn-ref'); ok('Refúgio mostra as faturas', '2.345,67' in await ref.inner_text()); await pg.evaluate("window.__u = []; window.open = (u) => { window.__u.push([u, localStorage.getItem('reconstrucao.novo')]); return {}; }; 0")
        await ref.get_by_role('button', name='+ Gasto').click(); await A.js("(await imp('servicos/resumo-servico')).novoGasto({ nome: 'Loja', cat: 'mercado', valor: 55.505, data: '2027-01-19' });")
        u = await pg.evaluate('window.__u'); ok('gasto vai preenchido, sem valor no endereço', u[0] == ['../reconstrucao/#novo', None] and u[1][0] == '../reconstrucao/#novo' and json.loads(u[1][1]) == {'nome': 'Loja', 'cat': 'mercado', 'data': '2027-01-19', 'v': 5551}, u)
        for rota in ('metas', 'viagens', 'ficha', 'taverna', 'lua', 'mais', 'compras', 'busca'): await A.ir(rota)
        # trancou
        await A.js("const C = await imp('servicos/cripto-servico'); C.bloquear();"); await pg.wait_for_timeout(600); ok('trancado não guarda nada aberto', await A.js("return (await imp('servicos/resumo-servico')).rec.dados") is None)
        await A.ir('rotina'); t = await pg.inner_text('main'); ok('trancado, a Rotina avisa sem dizer qual', 'Conta a vencer hoje' in t and 'Fatura Hoje' not in t)
        await A.ir('financas'); await pg.locator('.senha-tela input').first.fill('errada'); await pg.get_by_role('button', name='Abrir com a senha').click(); await pg.wait_for_timeout(1500); ok('senha errada não abre', 'Senha incorreta' in await pg.inner_text('main'))
        await pg.get_by_role('button', name='Abrir Compras').click(); await pg.wait_for_timeout(500); ok('Compras funciona com o cofre fechado', await pg.locator('.compras').count() == 1)
        # outro aparelho: recebe a ligação pela sincronização
        ex = await A.js("return JSON.stringify(await (await imp('sync')).exportar());"); B = await abrir(b, '2027-01-20T13:00:00', largura=1280); await comDrive(B); await B.js("await (await imp('sync')).receber(JSON.parse(arg));", ex); await senha(B, False); await B.ir('financas')
        ok('o outro aparelho já vem ligado', '1.234,56' in await B.pg.locator('.fn').inner_text(), (await B.pg.locator('.fn').inner_text())[:300]); await B.pg.screenshot(path='/tmp/o-resumo-pc.png', full_page=True)
        if real:
            x = json.load(open(real)); drive['env'] = json.loads(x['env']); await B.js("await (await imp('servicos/resumo-servico')).ligar(arg);", x['cod']); await B.pg.wait_for_timeout(500); ok('lê o arquivo que o Reconstrução gerou', 'Diagnóstico' in await B.pg.locator('.fn').inner_text() and await B.js("return (await imp('servicos/resumo-servico')).rec.dados.med.length") == 6)
        await B.pg.get_by_role('button', name='Desligar', exact=True).click(); await B.pg.get_by_role('button', name='Sim', exact=True).click(); await B.pg.wait_for_timeout(500); ok('desligar volta ao pedido do código', 'Ligar ao Reconstrução' in await B.pg.locator('.fn').inner_text())
        ok('sem erro no console', not A.erros + B.erros, A.erros + B.erros); await b.close()
    print('falhas:', falhas or 'nenhuma'); sys.exit(bool(falhas))
if __name__ == '__main__': asyncio.run(main(*sys.argv[1:]))
