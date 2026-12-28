# Resumo do Reconstrução na aba Finanças (v2.54.0): ligar, ler do Drive, cofre trancado, outro aparelho, Refúgio e desligar.
# Uso (na pasta do app):  python -m http.server 8766  e, em outro terminal,  python testes/resumo.py [navegador] [arquivo {cod, env} gerado pelo Reconstrução]
import asyncio, json, sys
from playwright.async_api import async_playwright
from financas import abrir, ok, falhas, SENHA

DADOS = {'v': 1, 'dia': '2027-01-20', 'mes': '2027-01', 'gasto': 54321, 'revisar': 2, 'tetos': [{'nome': 'Mercado', 'gasto': 30000, 'teto': 20000}], 'fatura': {'mes': '2027-02', 'total': 123456, 'prev': 234567, 'cartoes': [{'nome': 'Nubank', 'total': 100000, 'limite': 41}, {'nome': 'Mercado Pago', 'total': 23456, 'limite': None}]},
  'plano': {'mes': '2027-02', 'sobra': -7700}, 'guardado': 88800, 'divida': 999900, 'virada': '2027-10', 'vence': [{'nome': 'Luz <b>x</b>', 'v': 12345, 'data': '2027-01-25'}], 'med': [{'nome': 'Reserva', 'txt': '0,4 mês', 'e': 'ruim'}, {'nome': 'Limite', 'txt': '41%', 'e': 'ok'}]}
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
        A = await abrir(b, '2027-01-20T12:00:00'); pg = A.pg; await comDrive(A); await senha(A, True); await A.ir('financas')
        s = await A.js(SELA, DADOS); drive['env'] = s['env']; seg = pg.locator('.fn-abas')
        ok('sem ligar, abre como antes', await seg.get_by_role('button', name='Agora', exact=True).get_attribute('aria-current') == 'page', await seg.inner_html())
        await seg.get_by_role('button', name='Resumo', exact=True).click(); campo, ligar = pg.locator('.fn .fn-f input'), pg.get_by_role('button', name='Ligar', exact=True)
        await campo.fill('abc'); await ligar.click(); await pg.wait_for_timeout(300); ok('código torto é recusado', 'REC-' in await pg.locator('[role=alert]').inner_text())
        await campo.fill('REC-' + 'A' * 43); await ligar.click(); await pg.wait_for_timeout(600); ok('código de outra chave é recusado', 'Não achei' in await pg.locator('[role=alert]').inner_text() and not await A.js("return !!(await (await imp('db')).db.meta.get('eloRec'))?.k"))
        await campo.fill(s['cod']); await ligar.click(); await pg.wait_for_timeout(900); t = await pg.locator('.fn').inner_text()
        ok('mostra o resumo', all(x in t for x in ['1.234,56', '2.345,67', '0,4 mês', 'Luz <b>x</b>', '888,00', '9.999,00', 'Falta em']), t)
        ok('não estoura no celular', await pg.evaluate('document.documentElement.scrollWidth <= innerWidth')); await pg.screenshot(path='/tmp/o-resumo.png', full_page=True)
        r = await A.js("const { dbCru } = await imp('db'), S = await imp('sync'), m = JSON.stringify(await dbCru.meta.get('eloRec')), ex = JSON.stringify(await S.exportar()); return [m, ex, JSON.stringify(localStorage)].map((x) => x.includes(arg));", s['cod'][4:20])
        ok('a chave não fica legível em lugar nenhum', r == [False] * 3, r)
        await A.ir('financas'); ok('ligado, abre no Resumo', 'Faturas de' in await pg.locator('.fn').inner_text())
        await seg.get_by_role('button', name='Plano', exact=True).click(); await pg.wait_for_timeout(300); ok('as telas antigas continuam', 'Faturas de' not in await pg.locator('.fn').inner_text())
        # Refúgio
        await A.js("const { createApp } = await import(location.origin + '/lib/vue.esm-browser.prod.js'), m = await imp('modulos/fin-refugio'), d = document.createElement('div'); d.id = 'tref'; document.body.append(d); window.__u = []; window.open = (u) => { window.__u.push(u); }; createApp(Object.values(m).find((x) => x?.template?.includes('fn-rl'))).mount(d);"); await pg.wait_for_timeout(800)
        ok('Refúgio usa o resumo', '2.345,67' in await pg.locator('#tref').inner_text(), await pg.locator('#tref').inner_text()); await pg.evaluate("[...document.querySelectorAll('#tref button')].find((x) => x.textContent.includes('Gasto')).click()"); ok('+ Gasto abre o outro app', await pg.evaluate('window.__u') == ['../reconstrucao/#novo'])
        # trancou
        await A.js("const C = await imp('servicos/cripto-servico'); C.bloquear();"); await pg.wait_for_timeout(600); ok('trancado não guarda nada aberto', await A.js("return (await imp('servicos/resumo-servico')).rec.dados") is None)
        # outro aparelho: recebe a ligação pela sincronização
        ex = await A.js("return JSON.stringify(await (await imp('sync')).exportar());"); B = await abrir(b, '2027-01-20T13:00:00', largura=1280); await comDrive(B); await B.js("await (await imp('sync')).receber(JSON.parse(arg));", ex); await senha(B, False); await B.ir('financas')
        ok('o outro aparelho já vem ligado', '1.234,56' in await B.pg.locator('.fn').inner_text(), (await B.pg.locator('.fn').inner_text())[:300]); await B.pg.screenshot(path='/tmp/o-resumo-pc.png', full_page=True)
        if real:
            x = json.load(open(real)); drive['env'] = json.loads(x['env']); await B.js("await (await imp('servicos/resumo-servico')).ligar(arg);", x['cod']); await B.pg.wait_for_timeout(500); ok('lê o arquivo que o Reconstrução gerou', 'Diagnóstico' in await B.pg.locator('.fn').inner_text() and await B.js("return (await imp('servicos/resumo-servico')).rec.dados.med.length") == 6)
        await B.pg.get_by_role('button', name='Desligar', exact=True).click(); await B.pg.get_by_role('button', name='Sim', exact=True).click(); await B.pg.wait_for_timeout(500); ok('desligar volta ao pedido do código', 'Ligar ao Reconstrução' in await B.pg.locator('.fn').inner_text())
        ok('sem erro no console', not A.erros + B.erros, A.erros + B.erros); await b.close()
    print('falhas:', falhas or 'nenhuma'); sys.exit(bool(falhas))
if __name__ == '__main__': asyncio.run(main(*sys.argv[1:]))
