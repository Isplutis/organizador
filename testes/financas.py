# Finanças de ponta a ponta (v2.51.0): migração, cofre, vazamento de valores, janelas, dois aparelhos, Começar 2027 e virada de ano.
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/financas.py
# Os números são inventados: este repositório é público.
import asyncio, json, sys
from playwright.async_api import async_playwright

URL, SENHA = 'http://localhost:8766/', 'SenhaTeste#2027'
PLANO = {'tipo': 'plano-financas', 'v': 1, 'meta': 9000, 'base': {'m': '2027-01', 'valor': 3333.33}, 'cartoes': [{'id': 'k-nubank', 'fechamento': 1, 'vencimento': 8}, {'id': 'k-mp', 'fechamento': 29, 'vencimento': 4}],
  'caixinhas': [{'contaId': 'c-nubank', 'nome': 'Caixinha', 'saldo': 2222.22}, {'contaId': 'c-mp', 'nome': 'Cofrinho', 'saldo': 1111.11}],
  'itens': [{'id': 'p-luz', 'nome': 'Contasecreta', 'valor': 123.45, 'dia': 5, 'periodo': 'mensal', 'inicio': '2027-01', 'grupo': 'casa'}, {'id': 'p-app', 'nome': 'Assinatura', 'valor': 10, 'dia': 5, 'periodo': 'mensal', 'inicio': '2027-01', 'grupo': 'fixo', 'cartaoId': 'k-nubank'}],
  'meses': {f'2027-{i:02d}': {'renda': 4567, 'casa': 777, 'bolsa': 0, 'gl': 0, 'certo': i < 3, 'credito': i == 1, 'tetos': {'mercado--0': 456, 'n-lazer': 100}, 'fat': {'k-nubank': 888}} for i in range(1, 13)}}
falhas = []
def ok(nome, cond, extra=''):
    print(('ok     ' if cond else 'FALHOU ') + nome + ('' if cond else f'  → {extra}'))
    if not cond: falhas.append(nome)

IMP = "const imp = (p) => import(location.origin + '/js/' + p + '.js');"
class Tela:
    def __init__(s, pg, erros): s.pg, s.erros = pg, erros
    async def js(s, corpo, arg=None): return await s.pg.evaluate("async (arg) => { %s %s }" % (IMP, corpo), arg)
    async def ir(s, h): await s.pg.evaluate("(h) => { location.hash = 'areas'; setTimeout(() => { location.hash = h; }, 60); }", h); await s.pg.wait_for_timeout(900)
    async def fin(s): return await s.js("const F = await imp('servicos/fin-servico'), f = await F.lerFin(); if (!f) return null; const P = f.plano('2027'); return { guardado: f.guardado, total: P.meses.map((m) => m.total), gasto: f.totalGasto(f.mesHoje), n: f.gastos(f.mesHoje).length, certos: P.meses.filter((m) => m.certo).length, pagos: f.agenda('2027-01').filter((x) => x.pago).map((x) => x.id), cats: f.cats.length, itens: f.fixas.length, meta: f.meta };")

async def abrir(b, data, rota='financas', largura=390):
    ctx = await b.new_context(viewport={'width': largura, 'height': 844}, timezone_id='America/Sao_Paulo', locale='pt-BR', service_workers='block'); await ctx.clock.install(time=data)
    await ctx.add_init_script("sessionStorage.setItem('splashVisto','1'); try { localStorage.setItem('comecoDepois', '%s') } catch {}; addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '.pz-fundo, .mo-fundo { display: none !important }'; document.head.append(e); })" % data[:10])
    pg = await ctx.new_page(); erros = []
    pg.on('pageerror', lambda e: erros.append(str(e)[:200])); pg.on('console', lambda m: erros.append(m.text[:200]) if m.type == 'error' and 'Failed to load' not in m.text and 'ERR_' not in m.text else None)
    await pg.goto(URL + '#' + rota); await pg.wait_for_timeout(2500); return Tela(pg, erros)

async def main(exe=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox'])
        # ---------- aparelho A: cadastro da versão antiga, antes da senha ----------
        A = await abrir(b, '2026-12-28T10:00:00'); pg = A.pg
        await A.js("""const { dbCru: d } = await imp('db'), t = '2026-12-10T00:00:00.000Z', x = { excluido: false, atualizadoEm: t };
          for (const tb of ['fContas', 'fCartoes', 'fCategorias']) await d[tb].clear();
          for (const [id, nome, pessoa] of [['c-nubank', 'Nubank', 'PF'], ['c-mp', 'Mercado Pago', 'PF'], ['c-wise-pf', 'Wise', 'PF'], ['c-c6', 'C6', 'PJ']]) await d.fContas.put({ id, nome, pessoa, saldoInicial: { BRL: 0, USD: 0 }, ordem: ['c-nubank', 'c-mp'].indexOf(id) >>> 0, ...x });
          await d.fCartoes.bulkPut([{ id: 'k-nubank', nome: 'Nubank Croma', contaId: 'c-nubank', ...x }, { id: 'k-mp', nome: 'MP', contaId: 'c-mp', ...x }]);
          await d.fCategorias.bulkPut([{ id: 'mercado', nome: 'Mercado', tipo: 'desp', paiId: null, ...x }, { id: 'mercado--0', nome: 'Super', tipo: 'desp', paiId: 'mercado', ...x }, { id: 'moradia', nome: 'Moradia', tipo: 'desp', paiId: null, ...x }, { id: 'minha', nome: 'Minha', tipo: 'desp', paiId: 'mercado', ...x }]);
          await d.fFixas.put({ id: 'velha', nome: 'Aluguel antigo', valor: 9, dia: 5, tipo: 'desp', periodo: 'mensal', ...x }); await d.fPlanos.put({ id: 'ano|2027', teto: {}, ...x }); await d.fLanc.put({ id: 'antigo', tipo: 'desp', data: '2026-12-05', valor: 7, valorBRL: 7, categoriaId: 'moradia', contaId: 'c-nubank', ...x });
          await d.meta.put({ chave: 'onlineCfg', url: 'https://x.workers.dev', segredo: 'segredo-do-servidor', atualizadoEm: t });""")
        await A.js("const C = await imp('servicos/cripto-servico'); await C.ativar(await C.configurar(arg));", SENHA); await pg.wait_for_timeout(1500)
        r = await A.js("const { db } = await imp('db'); const c = await db.fCategorias.toArray(), v = (id) => c.find((x) => x.id === id); return { sup: v('mercado--0').nome, morOff: v('moradia').excluido, minha: v('minha').excluido, imp: !!v('n-imprevistos'), wise: (await db.fContas.get('c-wise-pf')).excluido, nub: (await db.fContas.get('c-nubank')).excluido, cart: (await db.fCartoes.get('k-nubank')).nome };")
        ok('migração do cadastro antigo', r == {'sup': 'Supermercado', 'morOff': True, 'minha': False, 'imp': True, 'wise': True, 'nub': False, 'cart': 'Nubank Croma'}, r)
        # importação pela tela, com o arquivo
        await pg.get_by_role('button', name='Plano', exact=True).click(); await pg.wait_for_timeout(300)
        await pg.locator('.fn-arq input').set_input_files({'name': 'x.json', 'mimeType': 'application/json', 'buffer': b'{"tipo":"outra coisa"}'}); await pg.wait_for_timeout(300)
        ok('arquivo errado é recusado', 'não é um plano' in await pg.locator('.toast').inner_text())
        await pg.locator('.fn-arq input').set_input_files({'name': 'plano.json', 'mimeType': 'application/json', 'buffer': json.dumps(PLANO).encode()}); await pg.wait_for_timeout(400)
        await pg.get_by_role('button', name='Importar', exact=True).click(); await pg.wait_for_timeout(1000)
        f = await A.fin(); ok('plano importado', f['guardado'] == 3333.33 and f['certos'] == 2 and f['itens'] == 2 and f['meta'] == 9000, f)
        ok('em dezembro o Plano já abre em 2027', await pg.locator('.fn-mes b').inner_text() == '2027')
        # ---------- vazamento: nada legível no banco, no Drive ou no backup ----------
        r = await A.js("""const { dbCru } = await imp('db'), S = await imp('sync'), o = {}; for (const t of ['fContas','fCartoes','fCategorias','fLanc','fCaixinhas','fFixas','fPlanos']) o[t] = await dbCru[t].toArray();
          const ex = JSON.stringify(await S.exportar()), cru = JSON.stringify(o), ruins = ['Contasecreta', '4567', '123.45', '3333.33', '2222.22', '888', 'Supermercado', 'Nubank Croma', 'segredo-do-servidor']; return { cru: ruins.filter((x) => cru.includes(x)), ex: ruins.filter((x) => ex.includes(x)) };""")
        ok('nenhum valor ou nome legível no banco nem no que vai para o Drive', r == {'cru': [], 'ex': []}, r)
        # ---------- janela de gasto pela tela ----------
        await pg.get_by_role('button', name='Agora', exact=True).click(); await pg.locator('.fn-mais').click(); dlg = pg.locator('.modal')
        await dlg.get_by_role('button', name='Lançar').click(); ok('gasto sem valor é recusado', 'Digite o valor' in await dlg.locator('.fn-av').inner_text())
        for k in ('1', '2', '3'): await dlg.get_by_role('button', name=k, exact=True).click()
        await pg.keyboard.press('4'); ok('teclado físico digita o valor', '12,34' in await dlg.locator('.fn-vis').inner_text())
        await dlg.get_by_role('button', name='Supermercado').click(); await dlg.get_by_text('Foi por impulso').click(); await dlg.get_by_role('button', name='Lançar').click(); await pg.wait_for_timeout(600)
        f = await A.fin(); ok('gasto lançado', f['gasto'] == 12.34 + 7 and f['n'] == 2, f)
        ok('gasto antigo, sem categoria nova, continua contando', f['n'] == 2)
        await pg.get_by_role('button', name='Gastos', exact=True).click(); await pg.locator('.fn-ga', has_text='Supermercado').click(); await dlg.get_by_role('button', name='Apagar dígito').click(); await dlg.get_by_role('button', name='Salvar').click(); await pg.wait_for_timeout(500)
        r = await A.js("const { db } = await imp('db'); return (await db.fLanc.toArray()).filter((l) => !l.excluido && l.categoriaId === 'mercado--0').map((l) => [l.valor, l.imp]);"); ok('corrigir mantém um registro só', r == [[1.23, True]], r)
        # parcelado: entra inteiro no mês, cada parcela na sua fatura; apagar tira todas
        r = await A.js("""const F = await imp('servicos/fin-servico'), { db } = await imp('db'); await F.lancar({ tipo: 'desp', data: '2026-12-28', valor: 100, categoriaId: 'n-online', cartaoId: 'k-nubank', parcelas: 3 }); const L = (await db.fLanc.toArray()).filter((l) => l.parcela && !l.excluido).sort((a, b) => a.parcela.n - b.parcela.n), g = (await F.lerFin()).gastos('2026-12').find((l) => l.parcela);
          const s = L.map((l) => [l.valor, l.fatura]); await F.excluirLanc(L[1]); return { s, v: g.v, sobrou: (await db.fLanc.toArray()).filter((l) => l.parcela && !l.excluido).length };"""); ok('compra parcelada', r == {'s': [[33.33, '2027-01'], [33.33, '2027-02'], [33.34, '2027-03']], 'v': 100, 'sobrou': 0}, r)
        r = await A.js("const F = await imp('servicos/fin-servico'), r = []; for (const d of [{ data: '2026-02-30', valor: 1, contaId: 'c-mp' }, { data: '2026-12-01', valor: 0, contaId: 'c-mp' }, { data: '2026-12-01', valor: 'abc', contaId: 'c-mp' }, { data: '2026-12-01', valor: 5 }, { data: '2026-12-01', valor: 5, cartaoId: 'nao-existe' }]) try { await F.lancar({ tipo: 'desp', ...d }); r.push('passou'); } catch { r.push('erro'); } return r;"); ok('entradas inválidas são recusadas', r == ['erro'] * 5, r)
        # Compras manda o gasto pronto
        await A.js("sessionStorage.setItem('finNovo', JSON.stringify({ tipo: 'desp', descricao: 'Mercado · Loja', catNome: 'Mercado', valor: 55.5, data: '2026-12-27' }));"); await A.ir('financas')
        ok('Compras abre o gasto preenchido', '55,50' in await dlg.locator('.fn-vis').inner_text() and await dlg.locator('[aria-pressed=true]', has_text='Supermercado').count() == 1); await dlg.get_by_role('button', name='Fechar').click()
        await pg.locator('.fn-mais').click(); await pg.wait_for_timeout(200); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200); ok('Esc fecha a janela', await dlg.count() == 0)
        await A.js("const { confirmar } = await imp('ui'); window.__c = 'aberta'; confirmar({ titulo: 'x' }).then((v) => { window.__c = v; });"); await pg.wait_for_timeout(200); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200); ok('Esc na confirmação é não', await pg.evaluate('window.__c') is False)
        # editor do mês e categoria
        await pg.get_by_role('button', name='Plano', exact=True).click(); await pg.locator('.fn-pa button').nth(3).click(); await pg.wait_for_timeout(600)
        await pg.get_by_label('Salário previsto, líquido').fill('5.000'); await pg.get_by_text('Repetir nos meses provisórios').click(); await pg.wait_for_timeout(700)
        r = await A.js("const f = await (await imp('servicos/fin-servico')).lerFin(); return ['2027-02', '2027-03', '2027-04', '2027-12'].map((m) => f.planoDe(m).renda);"); ok('"1.500" é mil e quinhentos, e repetir não mexe em mês certo nem no passado', r == [4567, 4567, 5000, 5000], r)
        await pg.get_by_role('button', name='Marcar como certo').click(); await pg.wait_for_timeout(500); r = await A.js("const { dbCru } = await imp('db'); return (await dbCru.meta.get('finPlanos')).meses;"); ok('mês marcado como certo', r == ['2027-01', '2027-02', '2027-04'], r)
        await pg.get_by_role('button', name='Voltar ao plano aprovado').click(); await pg.get_by_role('button', name='Voltar', exact=True).click(); await pg.wait_for_timeout(600); r = await A.js("const f = await (await imp('servicos/fin-servico')).lerFin(); return [f.planoDe('2027-04').renda, f.planoDe('2027-12').renda];"); ok('voltar ao plano aprovado', r == [4567, 4567], r)
        # saldo mudado antes de o ano começar acompanha o ponto de partida do plano
        await pg.get_by_role('button', name='Agora', exact=True).click(); await pg.get_by_role('button', name='Atualizar', exact=True).click(); await dlg.get_by_label('Saldo').first.fill('3.000,00'); await dlg.get_by_role('button', name='Salvar').click(); await pg.wait_for_timeout(600)
        r = await A.js("const { db } = await imp('db'); return (await db.fPlanos.get('base|2027')).valor;"); ok('saldo de dezembro vira o ponto de partida de 2027', r == 4111.11, r)
        # ---------- cofre fechado no meio do uso ----------
        await pg.locator('.fn-mais').click(); await A.js("(await imp('servicos/cripto-servico')).bloquear();"); await pg.wait_for_timeout(700)
        ok('trancar fecha a janela e mostra a senha', await dlg.count() == 0 and await pg.locator('.senha-tela').count() == 1)
        r = await A.js("const F = await imp('servicos/fin-servico'); let e = ''; try { await F.lancar({ tipo: 'desp', data: '2026-12-28', valor: 5, categoriaId: 'n-lazer', contaId: 'c-mp' }); } catch (x) { e = x.constructor.name; } return { e, fin: await F.lerFin(), cx: await F.saldosCaixinhas() };"); ok('com o cofre fechado nada é lido nem gravado', r == {'e': 'FinancasBloqueada', 'fin': None, 'cx': None}, r)
        await pg.get_by_role('button', name='Abrir Compras').click(); await pg.wait_for_timeout(500); ok('Compras funciona com o cofre fechado', await pg.locator('.compras').count() == 1); await pg.get_by_role('button', name='‹ Finanças').click()
        # Refúgio: o botão pede a senha e já abre o gasto
        await A.js("await (await imp('jogo/jogo-servico')).iniciarJogo('2026-12-20');"); await A.ir('refugio'); await pg.locator('.fn-ref .btn').click(); await pg.wait_for_timeout(300)
        await dlg.locator('input[type=password]').fill(SENHA); await dlg.get_by_role('button', name='Abrir').click(); await pg.wait_for_timeout(2500); ok('Refúgio: senha e depois o gasto', await dlg.locator('.fn-tec').count() == 1); await dlg.get_by_role('button', name='Fechar').click()
        ok('aparelho A sem erros de JavaScript', not A.erros, A.erros)

        # ---------- aparelho B, em 05/01: recebe pelo Drive, cofre fechado ----------
        dados = await A.js("return JSON.stringify(await (await imp('sync')).exportar());")
        B = await abrir(b, '2027-01-05T10:00:00', 'rotina'); await B.js("await (await imp('sync')).receber(JSON.parse(arg));", dados); await B.ir('rotina')
        corpo = await B.pg.inner_text("main"); ok('Rotina avisa "Conta a vencer" com o cofre fechado, sem dizer qual', 'Conta a vencer' in corpo and 'Contasecreta' not in corpo and corpo.count('Conta a vencer') == 1)
        await B.ir('financas'); await B.pg.locator('.senha-tela input').first.fill('errada'); await B.pg.get_by_role('button', name='Abrir com a senha').click(); await B.pg.wait_for_timeout(1500); ok('senha errada', 'Senha incorreta' in await B.pg.inner_text('main'))
        await B.pg.locator('.senha-tela input').first.fill(SENHA); await B.pg.get_by_role('button', name='Abrir com a senha').click(); await B.pg.wait_for_timeout(2500)
        fa, fb = await A.fin(), await B.fin(); ok('os dois aparelhos com os mesmos números', fa['guardado'] == fb['guardado'] and fa['total'][-1] == fb['total'][-1], (fa, fb))
        # a mesma conta marcada como paga nos dois; gasto diferente em cada um
        pagar = "const F = await imp('servicos/fin-servico'), f = await F.lerFin(); await F.marcarPago(f.agenda('2027-01').find((x) => x.id === 'p-luz'), '2027-01', true); await F.lancar({ tipo: 'desp', data: arg, valor: 20, categoriaId: 'n-lazer', contaId: 'c-mp' });"
        await A.js(pagar, '2026-12-28'); await B.js(pagar, '2027-01-04')
        da, db_ = await A.js("return JSON.stringify(await (await imp('sync')).exportar());"), await B.js("return JSON.stringify(await (await imp('sync')).exportar());")
        await A.js("await (await imp('sync')).receber(JSON.parse(arg));", db_); await B.js("await (await imp('sync')).receber(JSON.parse(arg));", da); await B.js("await (await imp('sync')).receber(JSON.parse(arg));", await A.js("return JSON.stringify(await (await imp('sync')).exportar());"))
        n = "const { db } = await imp('db'); const L = (await db.fLanc.toArray()).filter((l) => !l.excluido); return [L.filter((l) => l.tipo === 'pg').length, L.filter((l) => l.categoriaId === 'n-lazer').length];"
        ra, rb = await A.js(n), await B.js(n); ok('marcar pago nos dois não duplica e nenhum gasto se perde', ra == rb == [1, 2], (ra, rb))
        await B.pg.wait_for_timeout(500); r = await B.js("const { dbCru } = await imp('db'); return await dbCru.meta.get('finJogo');"); ok('jogo recebe só sim/não e datas', r['dias'].get('2027-01-04') is not None and all(isinstance(v, bool) for v in r['dias'].values()), r)
        # Começar 2027: limpa 2026 e mantém o plano
        r = await B.js("const C = await imp('servicos/comeco-servico'); await C.comecar(['financas']); const { db } = await imp('db'); return { lanc: (await db.fLanc.toArray()).filter((l) => !l.excluido).map((l) => l.data).sort(), ano: (await db.fPlanos.get('ano|2027')).excluido, velha: (await db.fFixas.get('velha')).excluido };"); f = await B.fin()
        ok('Começar 2027 mantém plano, saldos e contas', f['itens'] == 2 and f['guardado'] == fa['guardado'] and f['total'][-1] and r['ano'] and r['velha'], (f, r)); ok('e apaga só os lançamentos de 2026', r['lanc'] == ['2027-01-04', '2027-01-05'], r)
        # tela de Próximos: pagar pela caixa de seleção
        await B.pg.get_by_role('button', name='Próximos', exact=True).click(); await B.pg.wait_for_timeout(400); await B.pg.get_by_label('Fatura Nubank Croma, Janeiro, pago').check(); await B.pg.wait_for_timeout(400); r = await B.js("const { dbCru } = await imp('db'); return (await dbCru.meta.get('finJogo')).faturas;"); ok('fatura paga em dia vira data no jogo', r == {'k-nubank|2027-01': '2027-01-05'}, r)
        await B.pg.evaluate("document.querySelector('main').scrollIntoView()"); await B.js("const F = await imp('servicos/fin-servico'); for (const n of ['Aa', 'Bb']) await F.salvarItem({ nome: n, valor: 1, dia: 2, inicio: '2027-01', periodo: 'unica', grupo: 'avulso', cartaoId: null });"); await B.pg.wait_for_timeout(500); await B.pg.get_by_role('button', name='vencidas como pagas').click(); await B.pg.wait_for_timeout(500); f = await B.fin(); ok('marcar todas as vencidas de uma vez', len(f['pagos']) == 4, f['pagos'])
        for rota in ('radio', 'metas', 'viagens', 'ficha', 'taverna', 'lua', 'mais'): await B.ir(rota)
        ok('aparelho B sem erros de JavaScript', not B.erros, B.erros)
        # ---------- virada para 2028 ----------
        fim = await B.js("return JSON.stringify(await (await imp('sync')).exportar());"); V = await abrir(b, '2028-01-02T10:00:00'); await V.js("await (await imp('sync')).receber(JSON.parse(arg));", fim); await V.js("await (await imp('servicos/cripto-servico')).desbloquear(arg);", SENHA); await V.pg.wait_for_timeout(1200)
        r = await V.js("const F = await imp('servicos/fin-servico'), f = await F.lerFin(), x = f.mesPlano('2028-01'); return { renda: x.renda, certo: x.certo, total: x.total, teto: f.tetoMes('2028-01') };"); ok('2028 herda o último mês como provisório', r['renda'] == 4567 and not r['certo'] and r['teto'] == 556 and r['total'] is not None, r)
        for a in ('Gastos', 'Próximos', 'Plano', 'Agora'): await V.pg.get_by_role('button', name=a, exact=True).click(); await V.pg.wait_for_timeout(300)
        ok('2028 sem erros de JavaScript', not V.erros, V.erros)
        await b.close(); print(f'\n{len(falhas)} falha(s)'); sys.exit(1 if falhas else 0)

if __name__ == '__main__': asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
