# Conferência com o banco de ponta a ponta (v2.52.0), com um servidor simulado: lançar com um toque, ajustar, ignorar, conta paga, fatura, caixinha, cofre e dois aparelhos.
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/banco.py
# Nomes e valores inventados: este repositório é público.
import asyncio, json, sys
from playwright.async_api import async_playwright
from financas import PLANO, SENHA, abrir, ok, falhas

SRV = 'https://servidor.exemplo.dev'
def T(i, conta, data, desc, valor, cat='', tipo='DEBIT', **o): return {'id': i, 'conta': conta, 'data': data, 'descricao': desc, 'valor': valor, 'categoria': cat, 'tipo': tipo, 'status': 'PENDING', **o}
def respostas():
    return {'/pluggy/contas': {'itens': [
        {'itemId': 'a', 'banco': 'MeuPluggy', 'status': 'UPDATED', 'atualizadoEm': '2027-01-20T01:04:06.794Z', 'consentimentoAte': '2027-11-26T00:00:00Z', 'investimentos': [{'nome': 'CDB', 'status': 'ACTIVE', 'saldo': 2000.5}, {'nome': 'CDB', 'status': 'ACTIVE', 'saldo': 300}],
         'contas': [{'id': 'nc', 'tipo': 'BANK', 'nome': 'Nu Pagamentos S.A.'}, {'id': 'nk', 'tipo': 'CREDIT', 'nome': 'croma-platinum'}]},
        {'itemId': 'b', 'banco': 'MeuPluggy', 'status': 'UPDATED', 'atualizadoEm': '2027-01-19T21:04:54Z', 'consentimentoAte': None, 'investimentos': [], 'contas': [{'id': 'mc', 'tipo': 'BANK', 'nome': 'Mercado Pago (Conta)'}, {'id': 'mk', 'tipo': 'CREDIT', 'nome': 'Mercado Pago'}]}]},
      '/pluggy/transacoes': {'transacoes': [T('1', 'nk', '2027-01-19', 'Mercadosecreto', 41.23, 'Groceries'), T('2', 'nk', '2027-01-18', 'Lojasecreta', 77.77, 'Shopping'), T('3', 'mc', '2027-01-17', 'Pix enviado Pessoasecreta', -150), T('4', 'mc', '2027-01-16', 'Pix enviado Pessoasecreta', -50),
        T('5', 'nc', '2027-01-06', 'Pagamento efetuado|CONTASECRETA SA', -130.01), T('6', 'nc', '2027-01-08', 'Pagamento de fatura', -900), T('7', 'nk', '2027-02-10', 'Futura 2/3', 10), T('8', 'mc', '2027-01-15', 'Dinheiro reservado', -99, 'Same person transfer'), T('9', 'nk', '2027-01-14', 'Parcelada 1/2', 60, 'Clothing'), T('10', 'nk', '2027-01-06', 'Pg *Assinatura', 11)]},
      '/pluggy/faturas': {'faturas': {'nk': [{'vencimento': '2027-02-08', 'total': 950.5}, {'vencimento': '2027-01-08', 'total': 900}], 'mk': []}}}

async def servidor(A, resp, pedidos):
    async def h(route):
        c = route.request.url.replace(SRV, ''); H = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, X-Chave', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'}
        if route.request.method == 'OPTIONS': return await route.fulfill(status=204, headers=H)
        pedidos.append(c); r = resp.get(c) or resp.get('*') or {}; await route.fulfill(status=r.get('_status', 200), headers=H, json=r)
    await A.pg.route(SRV + '/**', h)

async def main(exe=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox']); R, ped = respostas(), []
        A = await abrir(b, '2027-01-20T10:00:00'); pg = A.pg; await servidor(A, R, ped); card = pg.get_by_role('region', name='Banco'); dlg = pg.locator('.modal'); titulo = lambda: card.locator('h2').inner_text()
        await A.js("const { dbCru: d } = await imp('db'); await d.meta.put({ chave: 'onlineCfg', url: arg, segredo: 'segredo-do-servidor', atualizadoEm: '2026-12-01' });", SRV)
        await A.js("const C = await imp('servicos/cripto-servico'); await C.ativar(await C.configurar(arg));", SENHA)
        await A.js("const F = await imp('servicos/fin-servico'); await F.garantirFinancas(); await F.importarPlano(F.lerArquivoPlano(arg)); const { db } = await imp('db'); for (const x of await db.fCaixinhas.toArray()) await db.fCaixinhas.put({ ...x, saldoEm: '2027-01-10' }); await F.salvarCfg({ bancoDesde: '2027-01-01' });", json.dumps(PLANO))
        await A.ir('rotina'); ped.clear(); await A.ir('financas'); await pg.wait_for_timeout(1200)
        ok('abre e busca sozinho, uma vez', sorted(x for x in ped if 'pluggy' in x) == ['/pluggy/contas', '/pluggy/faturas', '/pluggy/transacoes'], ped)
        ok('mostra só o que falta lançar', await titulo() == '7 movimentos sem lançar', await card.inner_text())
        r = await A.js("const f = await (await imp('servicos/fin-servico')).lerFin(); return [f.caixinhas.map((x) => [x.contaId, x.saldoInicial, x.saldoEm]), f.plano('2027').base.valor];"); ok('caixinha do Nubank acompanha o banco; cofrinho e ponto de partida não mudam', r == [[['c-nubank', 2300.5, '2027-01-19'], ['c-mp', 1111.11, '2027-01-10']], 3333.33], r)
        # um toque, mesmo tocando duas vezes
        await card.get_by_role('button', name='Lançar em Supermercado').dblclick(); await pg.wait_for_timeout(700)
        lanc = "const { db } = await imp('db'); return (await db.fLanc.toArray()).filter((l) => !l.excluido && l.tipo !== 'pg').map((l) => [l.data, l.valor, l.categoriaId, l.cartaoId || l.contaId, l.imp, l.descricao]).sort();"
        r = await A.js(lanc); ok('lançar com um toque grava uma vez só', r == [['2027-01-19', 41.23, 'mercado--0', 'k-nubank', False, 'Mercadosecreto']], r); ok('e sai da lista', await titulo() == '6 movimentos sem lançar', await titulo())
        # ajustar antes: categoria, valor e impulso
        await card.locator('.fn-bc', has_text='Lojasecreta').get_by_role('button', name='Escolher categoria').click(); ok('a janela abre preenchida', '77,77' in await dlg.locator('.fn-vis').inner_text() and await dlg.locator('[aria-pressed=true]', has_text='Nubank, crédito').count() == 1 and await dlg.get_by_label('Outro dia').input_value() == '2027-01-18')
        await dlg.get_by_role('button', name='Ver todas').click(); await dlg.get_by_role('button', name='Coisas da casa').click(); await dlg.get_by_role('button', name='Apagar dígito').click(); await dlg.get_by_text('Foi por impulso').click(); await dlg.get_by_role('button', name='Lançar').click(); await pg.wait_for_timeout(700)
        r = await A.js(lanc); ok('gasto ajustado', ['2027-01-18', 7.77, 'compras--2', 'k-nubank', True, 'Lojasecreta'] in r, r); ok('mudar o valor não faz o movimento voltar', await titulo() == '5 movimentos sem lançar', await titulo())
        await pg.get_by_role('button', name='Gastos', exact=True).click(); await pg.locator('.fn-ga', has_text='Coisas da casa').click(); await dlg.get_by_role('button', name='Anteontem').click(); await dlg.get_by_role('button', name='Salvar').click(); await pg.wait_for_timeout(500); await pg.get_by_role('button', name='Agora', exact=True).click(); ok('nem corrigir depois', await titulo() == '5 movimentos sem lançar', await titulo())
        # ignorar um, ignorar sempre
        await card.get_by_role('button', name='Ver todos').click(); pes = card.locator('.fn-bc', has_text='Pessoasecreta')
        await pes.first.get_by_role('button', name='Ignorar').click(); await pes.first.get_by_role('button', name='Só este').click(); await pg.wait_for_timeout(500); ok('ignorar um deixa o outro', await pes.count() == 1)
        await pes.get_by_role('button', name='Ignorar').click(); await pes.get_by_role('button', name='Sempre que for').click(); await pg.wait_for_timeout(500); ok('ignorar sempre', await pes.count() == 0)
        # contas de Próximos e fatura
        await card.get_by_role('button', name='É “Contasecreta”').click(); await pg.wait_for_timeout(500); await card.locator('.fn-bc', has_text='paga pela conta').get_by_role('button', name='Marcar como paga').click(); await pg.wait_for_timeout(600)
        r = await A.js("const { db, dbCru } = await imp('db'); return [(await db.fLanc.toArray()).filter((l) => l.tipo === 'pg').map((l) => [l.id, l.valor, l.data]).sort(), (await dbCru.meta.get('finJogo')).faturas];"); ok('conta e fatura pagas com o valor e o dia do banco', r == [[['pg|fat-k-nubank|2027-01', 900, '2027-01-08'], ['pg|p-luz|2027-01', 130.01, '2027-01-06']], {'k-nubank|2027-01': '2027-01-08'}], r)
        ant = await A.js("const f = await (await imp('servicos/fin-servico')).lerFin(); return f.fatura('2027-02', f.cartoes[0]).total;"); await card.get_by_role('button', name='Usar o valor do banco').click(); await pg.wait_for_timeout(600)
        r = await A.js("const f = await (await imp('servicos/fin-servico')).lerFin(); return [f.fatura('2027-02', f.cartoes[0]).total, f.planoDe('2027-02').renda, f.planoDe('2027-02').certo];"); ok('a fatura passa a ter o total do banco, e o resto do mês não muda', r == [950.5, 4567, True] and ant != 950.5, (ant, r)); ok('e o aviso some', await card.get_by_role('button', name='Usar o valor do banco').count() == 0)
        # compra parcelada
        await card.get_by_role('button', name='Lançar em Roupas').click(); await pg.wait_for_timeout(600); r = await A.js("const { db } = await imp('db'); return (await db.fLanc.toArray()).filter((l) => l.parcela && !l.excluido).map((l) => [l.valor, l.fatura]).sort();"); ok('parcelada entra em todas as faturas', r == [[60, '2027-02'], [60, '2027-03']], r)
        ok('no fim, tudo lançado', await titulo() == 'Banco: tudo lançado', await card.inner_text())
        # vazamento e nova busca
        r = await A.js("""const { dbCru } = await imp('db'), S = await imp('sync'), o = { m: await dbCru.meta.get('bancoDia'), i: await dbCru.fImport.toArray(), l: await dbCru.fLanc.toArray(), p: await dbCru.fPlanos.toArray() }, cru = JSON.stringify(o), ex = JSON.stringify(await S.exportar()), ruins = ['secret', '41.23', '2300', '950.5', 'croma']; return { cru: ruins.filter((x) => cru.toLowerCase().includes(x)), ex: ruins.filter((x) => ex.toLowerCase().includes(x)), foi: ex.includes('bancoDia') };"""); ok('nada do banco fica legível, e a consulta do dia não vai para o Drive', r == {'cru': [], 'ex': [], 'foi': False}, r)
        ped.clear(); await A.ir('rotina'); await A.ir('financas'); ok('não busca de novo antes de 6 horas', not ped, ped)
        await A.js("(await imp('servicos/cripto-servico')).bloquear();"); await pg.wait_for_timeout(500); r = await A.js("return (await imp('servicos/banco-servico')).banco.dados;"); ok('trancar limpa os dados do banco da memória', r is None and await card.count() == 0)
        await A.js("await (await imp('servicos/cripto-servico')).desbloquear(arg);", SENHA); await pg.wait_for_timeout(1500); ok('destrancar mostra o que já foi buscado', await titulo() == 'Banco: tudo lançado' and not ped, ped)
        # servidor com defeito, servidor antigo, saldo digitado
        R['/pluggy/contas'] = {'_status': 500, 'erro': 'Pluggy 500'}; await card.get_by_role('button', name='Buscar').click(); await pg.wait_for_timeout(700); ok('defeito no servidor vira aviso, e a tela segue', 'Pluggy 500' in await card.inner_text() and await titulo() == 'Banco: tudo lançado')
        R.update(respostas()); [i.pop('investimentos') for i in R['/pluggy/contas']['itens']]; await A.js("const F = await imp('servicos/fin-servico'), f = await F.lerFin(); await F.salvarSaldos(f.caixinhas.map((x) => ({ ...x, saldo: 5 })));"); await card.get_by_role('button', name='Buscar').click(); await pg.wait_for_timeout(900)
        r = await A.js("return (await (await imp('servicos/fin-servico')).lerFin()).guardado;"); ok('worker antigo: não mexe no saldo e avisa', r == 10 and 'worker.js novo' in await card.inner_text(), r)
        R.update(respostas()); await card.get_by_role('button', name='Buscar').click(); await pg.wait_for_timeout(900); r = await A.js("return (await (await imp('servicos/fin-servico')).lerFin()).guardado;"); ok('saldo digitado hoje vale mais que o do banco de ontem', r == 10, r)
        R['/pluggy/contas']['itens'][0].update(status='LOGIN_ERROR'); R['/pluggy/contas']['itens'][1].update(atualizadoEm='2027-01-10T10:00:00Z', consentimentoAte='2027-01-25T00:00:00Z'); await card.get_by_role('button', name='Buscar').click(); await pg.wait_for_timeout(900); x = await card.inner_text(); ok('avisa autorização e dados parados', all(k in x for k in ('Nubank pede uma nova autorização', 'Mercado Pago está sem atualizar desde 10/01', 'Mercado Pago vence em 25/01')), x)
        # ajustes
        await pg.locator('.fn-topo').get_by_text('Ajustes').click(); aj = pg.locator('.ap-sec', has=pg.get_by_role('heading', name='Banco')); await aj.get_by_role('button', name='pessoasecreta').click(); await aj.get_by_role('button', name='1 movimento ignorado').click(); await pg.wait_for_timeout(500)
        await pg.locator('.ap').get_by_role('button', name='Finanças').first.click(); await pg.wait_for_timeout(300); ok('voltar a mostrar os ignorados', await titulo() == '2 movimentos sem lançar', await titulo())
        ok('aparelho A sem erros de JavaScript', not A.erros, A.erros)
        # ---------- outro aparelho: recebe pelo Drive e busca por conta própria ----------
        await A.js("const F = await imp('servicos/fin-servico'), B = await imp('servicos/banco-servico'), f = await F.lerFin(), L = B.resumoBanco(f, []).pend; await B.ignorar(L[0]);"); dados = await A.js("return JSON.stringify(await (await imp('sync')).exportar());")
        B = await abrir(b, '2027-01-20T18:00:00', 'rotina', 1366); await servidor(B, respostas(), []); await B.js("const { dbCru: d } = await imp('db'); await d.meta.put({ chave: 'onlineCfg', url: arg, segredo: 'segredo-do-servidor', atualizadoEm: '2026-12-01' });", SRV)
        await B.js("await (await imp('sync')).receber(JSON.parse(arg)); ", dados); await B.js("await (await imp('servicos/cripto-servico')).desbloquear(arg);", SENHA); await B.ir('financas'); await B.pg.wait_for_timeout(1500); cb = B.pg.get_by_role('region', name='Banco')
        ok('o outro aparelho mostra a mesma pendência', await cb.locator('h2').inner_text() == '1 movimento sem lançar', await cb.inner_text())
        # apagar o histórico não traz os gastos de volta como novidade
        r = await B.js("const L = await imp('servicos/limpeza-servico'), F = await imp('servicos/fin-servico'), B = await imp('servicos/banco-servico'); await L.limpar('2027-01-19', ['financas']); const f = await F.lerFin(); return [f.cfg.bancoDesde, B.resumoBanco(f, []).pend.length, f.meta];"); ok('apagar o histórico não traz gastos de volta', r == ['2027-01-19', 0, 9000], r)
        ok('aparelho B sem erros de JavaScript', not B.erros, B.erros)
        # sem servidor: nada aparece e nada é buscado
        S = await abrir(b, '2027-01-20T10:00:00', 'rotina'); await S.js("await (await imp('sync')).receber(JSON.parse(arg));", dados); await S.js("await (await imp('servicos/cripto-servico')).desbloquear(arg);", SENHA); await S.ir('financas'); await S.pg.wait_for_timeout(800); ok('sem servidor, Finanças funciona como antes', await S.pg.get_by_role('region', name='Banco').count() == 0 and not S.erros, S.erros)
        await b.close(); print(f'\n{len(falhas)} falha(s)'); sys.exit(1 if falhas else 0)

if __name__ == '__main__': asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
