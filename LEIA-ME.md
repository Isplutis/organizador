# Depois da Queda — organizador pessoal em forma de jogo

App web (PWA) em https://isplutis.github.io/organizador/ — funciona offline e sincroniza pelo Google Drive.
A versão fica em `js/modulos/config.js` (`VERSAO`).

## Publicar
O GitHub Pages publica a branch `main`. O app baixa a versão nova sozinho quando o aparelho está online.
Seus dados nunca são apagados ao atualizar: ficam no navegador (IndexedDB) e no arquivo do Drive.

## Antes de publicar
Regras de cálculo (precisa do Node) e todas as telas (precisa de Python e do Playwright):

    node testes/regras.mjs
    python -m http.server 8766
    python testes/telas.py
    python testes/fundo.py    # nenhum texto solto em cima da imagem do topo
    python testes/passeio.py  # passeio da Lua sem trocar de tela e Metas da semana
    python testes/resumo.py
    python testes/diario.py
    python testes/avisos.py   # lembretes (água, domingo, opcional) e contagem do Rádio

O servidor (Cloudflare: lembretes) não fica neste repositório. Finanças mora em outro app, o Reconstrução; aqui só se lê o resumo dele (`js/servicos/resumo-servico.js`).

Mude a versão nos dois lugares: `VERSAO` em `js/modulos/config.js` e `CACHE` em `sw.js`.

## Onde mexer
| O quê | Onde |
|---|---|
| Telas e rotas (`MODULOS`) | `js/app.js` |
| Telas das áreas | `js/modulos/` |
| Regras e dados das áreas | `js/servicos/` |
| Jogo (motor, Refúgio, Rádio, Mapa, Ficha, conquistas) | `js/jogo/` |
| Textos da história e desafios | `js/dados/` |
| Banco de dados (tabelas) e sincronização | `js/db.js`, `js/sync.js` |
| Visual | `css/` |
| Cache offline (lista de arquivos) | `sw.js` |
