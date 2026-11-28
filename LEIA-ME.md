# Organizador Pessoal — v0.18.0 (Rotina, Desenvolvimento, Finanças, Compras + Compras online)

## Publicar no GitHub Pages (sem instalar nada)
1. Crie uma conta em github.com (gratuita).
2. Clique em **New repository** → nome: `organizador` → **Public** → Create.
3. Na página do repositório: **Add file → Upload files** → arraste TODO o conteúdo desta pasta
   (index.html, sw.js, manifest.json e as pastas css, js, lib, icones) → **Commit changes**.
4. **Settings → Pages** → Source: *Deploy from a branch* → Branch: `main` / `(root)` → Save.
5. Em 1–2 minutos o app estará em: `https://SEU-USUARIO.github.io/organizador/`

## Instalar
- Android (Chrome): abra o endereço → menu ⋮ → **Adicionar à tela inicial / Instalar app**.
- PC (Chrome/Edge): ícone de instalar na barra de endereço.

## Atualizar o app depois
Repita o passo 3 arrastando TUDO de novo (arquivos + as 4 pastas); o GitHub substitui o que mudou. Não é preciso mudar versão em lugar nenhum:
quando o aparelho estiver online, ele baixa a versão nova sozinho.
Obs.: na PRIMEIRA atualização a partir da v0.2.0 pode levar até ~10 min (cache do GitHub). Feche e abra o app de novo. Das próximas em diante, é imediato.
Seus dados NUNCA são apagados ao atualizar: eles ficam no navegador, separados do código.

## Onde mexer
| Quero mudar…                     | Arquivo                              |
|----------------------------------|--------------------------------------|
| Cores do tema                    | css/estilo.css (bloco `:root`)       |
| Regras de estoque/lista          | js/servicos/estoque-servico.js       |
| Tela do estoque                  | js/modulos/estoque.js                |
| Tela da lista de compras         | js/modulos/compras.js                |
| Menu / incluir módulo novo       | js/app.js (objeto `MODULOS`)         |
| Unidades sugeridas               | js/modulos/estoque.js (`UNIDADES`)   |
| Regras da Rotina/Água (%, falhas)| js/servicos/rotina-servico.js        |
| Tela Semana                      | js/modulos/rotina-semana.js          |
| Tela Histórico                   | js/modulos/rotina-historico.js       |
| Tela Falhas                      | js/modulos/rotina-falhas.js          |
| Tela Água                        | js/modulos/agua.js                   |
| Cadastro de atividade            | js/modulos/rotina-form.js            |
| Lista de atividades / sugestões  | js/modulos/rotina-atividades.js      |
| Viagem                           | js/modulos/rotina-viagem.js          |
| Categorias do estoque            | js/modulos/estoque-categorias.js     |
| Regras de Estudos (plano, notas) | js/servicos/estudos-servico.js       |
| Tela da Pós / curso / cronômetro | js/modulos/estudos-curso.js          |
| Tela da disciplina (aulas/notas) | js/modulos/estudos-disciplina.js     |
| Duolingo                         | js/modulos/duolingo.js               |
| Cursos e certificações           | js/modulos/estudos-cursos.js         |
| Unidades de medida               | js/modulos/unidades.js               |
| Sincronização Google Drive       | js/sync.js (CLIENT_ID_PADRAO no topo)|

## Observações
- Abrir o index.html com duplo clique NÃO funciona (o navegador bloqueia por segurança). Use o endereço do GitHub Pages.
- Os dados ficam só no navegador de cada aparelho até a sincronização com o Google Drive (próxima entrega).

## Sincronização com o Google Drive (uma vez só)
1. Acesse console.cloud.google.com e crie um projeto (ex.: "Organizador").
2. Menu ☰ → APIs e serviços → Biblioteca → procure "Google Drive API" → Ativar.
3. Menu ☰ → Google Auth Platform → Primeiros passos/Branding: nome do app "Organizador", seu e-mail de suporte → Público: Externo → concluir.
4. Google Auth Platform → Público (Audience) → Usuários de teste → adicione o SEU Gmail.
5. Google Auth Platform → Clientes → Criar cliente → Tipo: Aplicativo da Web →
   Origens JavaScript autorizadas: https://isplutis.github.io  (sem barra e sem /organizador) → Criar.
6. Copie o "ID do cliente" (termina em .apps.googleusercontent.com). Não precisa da chave secreta.
7. No app: Mais → Sincronização → Conectar ao Google (o ID já vem fixo desde a v0.3.1) → escolha sua conta.
   Vai aparecer "O Google não verificou este app": clique em Continuar (o app é seu).
8. No segundo aparelho: mesmo passo 7. Se ele já tiver dados, escolha "Usar só os da nuvem".

## v0.6.0 — Compras online
- Compras › **Online**: Desejos (preço-alvo, histórico, selos No alvo / Menor preço / Indisponível) e Pedidos (status, atraso, devolução, garantia, somar ao Estoque).
- Amazon, Shopee e outras: preço registrado à mão. Mercado Livre: automático 4x/dia depois de configurar o servidor (pasta `servidor-cloudflare`, arquivo GUIA-CLOUDFLARE.md). A pasta `servidor-cloudflare` não precisa ir para o GitHub.

## v0.6.1 — Preços na lista de compras
- Preço sempre por unidade cheia (1 kg, 1 L, 1 un, 1 pct…; itens em g/ml usam preço por kg/L).
- Ao adicionar: preço previsto opcional (sugere o último). Ao marcar comprado: preço pago obrigatório → entra no histórico.
- Toque no item: gráfico, último, média e mínimo. Total estimado no topo. "Lançar gasto" já leva o total comprado hoje.

## v0.6.3 — Backup manual
- ⚙ › Backup manual: baixar arquivo .json com tudo; restaurar (juntar ou substituir). Lembrete no Início a cada 30 dias.

## v0.7.0
- Água: ritmo (acima/abaixo), de quanto em quanto tempo beber e projeção do dia; horários de acordar/dormir no ⚙ da Água.
- Estoque: previsão automática "acaba em ~X dias" (pelas baixas); Lista mostra o que vai acabar em até 3 dias.
- Busca geral (lupa no topo).

## v0.8.0
- Finanças › Assinaturas (mensais/anuais, R$ ou US$, custo mensal/anual, aviso de renovação).
- Estudos › Metas (automáticas ou manuais; ano, trimestre, mês ou livre) e Estudos › Leituras (livros, filmes, séries, cursos, lugares…).

## v0.9.0
- Agenda unificada no Início (Mês ou 14 dias): compromissos (horário, repetição, local, concluir), aniversários com idade, vencimentos e faturas, entregas/devoluções/garantias, viagens, prazos e provas da pós, atividades da Rotina (marcar ali mesmo).
- Leituras: comentário opcional sobre a nota.
- Disciplinas: data da prova.

## v0.10.0 — Google Agenda
- ⚙ › Google Agenda: cria a agenda "Organizador" e envia lembretes (compromissos, aniversários, contas/faturas/assinaturas só com nomes, entregas, devoluções, garantias, provas, prazos, Rotina com horário). Lê as demais agendas e mostra na Agenda do app.
- Antes: no Google Cloud, ative a "Google Calendar API" e adicione os escopos calendar.app.created e calendar.readonly na tela de consentimento.

## v0.11.0
- Revisão da semana no Início (domingo a quarta) + evento no Google Agenda domingo 20h.
- Finanças › Relatório (mês/ano) com "Salvar PDF".

## v0.11.1
- Estudos › Leituras renomeada para Atividades. Agenda sem atividades da Rotina.
- Revisão do período só sob demanda (botão no fim do Início; escolher datas; Salvar PDF). Sem aviso nem evento automático.
- Relatório: modo Período (de mês até mês), patrimônio no fim do mês e câmbio médio.

## v0.11.2
- Google Agenda: atividades da Rotina não são mais enviadas (as já enviadas são removidas na próxima sincronização).

## v0.11.3
- Aba Estudos renomeada para Desenvolvimento; Atividades → Hobbies.
- Água depois da meta: bônus (próximo 0,5 L) com intervalo e próxima dose, sequência de dias, recorde e média de 7 dias.
- Aviso de backup removido do Início (backup continua em ⚙).

## v0.11.4 — revisão geral
- PC: menu lateral fica fixo ao rolar a página (antes cortava no canto inferior esquerdo); nome completo "Desenvolvimento" no menu lateral.
- Garantia dos pedidos: data calculada no fuso local.

## v0.12.0 — Open Finance (Pluggy)
- Finanças › Banco: caixa de entrada (tudo editável antes de confirmar), histórico de 6 meses só leitura (categoria editável), alertas e contas conectadas com vínculo.
- Cloudflare: novas variáveis PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET (segredo) e PLUGGY_ITEMS (ids dos itens). Atualize o worker.js.

## v0.13.0
- Nova aba Saúde: Água (saiu da Rotina) e Sono (deitei/levantei, qualidade, despertares, cochilos à parte, meta, médias, débito, regularidade, observações).
- Rotina: atividades sem horário no topo; compromissos da Agenda aparecem no dia.
- Água: "Desfazer último" não remove mais registros automáticos (desmarque a atividade na Rotina).
- Banco: histórico de 12 meses; card de saldo e resultado; aplicação/resgate em caixinha (RDB) não conta como entrada/saída; edição de categoria em lote com filtro e busca; alertas abrem os lançamentos que os geraram (e "Cadastrar como assinatura").

## v0.13.1
- Banco: seletor de categoria com emojis, cores, busca e criação de categoria/subcategoria (fica salva para tudo); filtro por categoria e subcategoria; marcar/desmarcar "caixinha" manualmente; saldo sem negativo nos meses antes de usar a conta e somando o reservado (cofrinhos); atualização automática ao abrir o Banco (se a última tiver mais de 6 h); emoji e cor editáveis em Configurações.

## v0.14.0
- Duolingo dividido em Hoje | Alemão | Xadrez.
- Alemão (tudo nasce do que você cadastra): unidades na ordem do Duolingo; palavras (artigo colorido, plural, verbo com auxiliar/particípio/separável/irregular, exemplo, falso amigo, relacionadas), frases e caderno de erros; captura rápida (também pela busca geral); teclado ä ö ü ß; pronúncia pela voz do aparelho; dica de artigo pelo final da palavra.
- Treinos com repetição espaçada (1, 2, 4, 8, 16 dias): revisão do dia, quiz de artigos, plural, lacunas dos seus exemplos, particípio, erros, ditado e modo só ouvir.
- Gramática: 12 tabelas de referência escondidas, liberadas por você; anotações próprias.
- Diário em alemão com destaque das palavras do seu vocabulário; progresso (metas, calendário, por unidade, mais difíceis, conquistas); Excel/CSV (modelo, importar, exportar); baralho opcional de xadrez em alemão.
- Rotina: atividade "Revisar flashcards (alemão)" criada uma vez e concluída sozinha quando não sobra carta vencida.
- Xadrez: usuário do Chess.com salvo para a v0.15.

## v0.14.1
- Gráficos mostram o valor ao passar o mouse (PC) ou tocar (celular): água, sono, rating, histórico do Duolingo, calendário de estudo, relatório (mês a mês e categorias), pizza de categorias, projeção do saldo, preços (Compras e Online).
- Agenda começa no domingo.
- Duolingo: removido "Exportar".

## v0.15.0
- Xadrez (Duolingo › Xadrez): tabuleiro próprio (peças minimalistas, toque para mover, só lances válidos; regras pela biblioteca chess.js, licença BSD em lib/chess-LICENSE.txt).
- Aberturas: 13 sugestões para escolher ou grave a sua jogando/colando PGN; variantes; treinador (o app joga o adversário) com repetição espaçada por linha.
- Mates e táticas: 13 posições prontas e escondidas (libere quando quiser), suas próprias posições por FEN, treino com mate em 1 e 2, anotação de erros do Duolingo por tema.
- Partidas: Chess.com automático (últimos 3 meses) + anotação manual; visualizador lance a lance; aproveitamento por cor e por abertura.
- Progresso: rating do Duolingo, ratings do Chess.com, pontos fracos por tema com atalho para treinar.
- Hoje: linhas e posições para revisar.
- Worker: rota /chesscom (reserva, só se o navegador bloquear a chamada direta).

## v0.15.1
- Duolingo: removida a importação do Excel/CSV.

## v0.16.0
- Finanças protegida por SENHA LONGA (mín. 10 caracteres, com letra, número e símbolo), substituindo o PIN de 4 dígitos.
- Dados de Finanças CIFRADOS no aparelho, no arquivo do Google Drive e no backup (XChaCha20-Poly1305 via @noble/ciphers, licença MIT em lib/noble/LICENSE.txt; senha derivada com PBKDF2-SHA256, 400 mil iterações). Ficam legíveis só datas e códigos internos.
- Chave de recuperação (mostrada na criação, com cópia e .txt); "Esqueci a senha" pede a chave e cria uma senha nova.
- Digital neste aparelho (passkey com PRF); a senha continua valendo.
- Bloqueio automático após 15 min fora do app; "Bloquear agora"; trocar senha; gerar nova chave de recuperação (Finanças › ⚙ › Geral e segurança).
- Com Finanças bloqueada: Início, Agenda e Rotina mostram só "Conta a vencer" / "Fatura a vencer"; o Google Agenda mantém os últimos nomes enviados.

## v0.16.1
- Correção: o GitHub Pages ignora arquivos que começam com "_" (lib/noble/_arx.js e _poly1305.js). Renomeados para arx.js e poly1305.js.

## v0.16.2
- Finanças: aba Metas virou "Caixinhas", com total e extrato de cada caixinha.
- Banco: saldo não soma mais o valor "rendendo/reservado" informado pelo banco (Nubank e Mercado Pago já incluem no saldo); em Contas dá para marcar "Somar ao saldo" por conta, se o banco mostrar separado.
- Histórico: ordenar por mais recentes, maior ou menor valor; filtro por valor (exato, >, < ou faixa 50-200).
- Transferências (Pix/TED): pergunta se foi para uma conta sua (fica fora dos totais) ou para outra pessoa (conta normal).

## v0.17.0 — Início redesenhado
- Saudação pelo horário ("Bom dia/Boa tarde/Boa noite, Bernardo") e resumo do dia.
- Cartão Hoje em destaque: anel da rotina, próxima atividade (ou atrasada) com ✓ para marcar dali, próximo compromisso.
- Cartões com ícone e cor da aba: Água, Sono (novo), Finanças, Duolingo (com cartas e xadrez), Pós, Compras (lista + estoque zerado + online).
- Lápis "Personalizar o Início": ligar/desligar e ordenar cartões (Xadrez, Estoque, Lista e Online separados também disponíveis). Sincroniza.
- PC em duas colunas (cartões e agenda).
- Agenda: legenda de cores e ícone em cada linha; compromisso em azul, contas em âmbar.
- Cores das abas: Início dourado, Rotina azul, Desenvolvimento roxo, Saúde verde-água, Finanças âmbar, Compras coral.
- Removida a Revisão do período. Cadeado de Finanças só aparece quando bloqueada.

## v0.18.0 — Rotina › Semana redesenhada (azul)
- Semana da Rotina começa no domingo (como a Agenda). Estudos/Pós continua de segunda a domingo.
- Faixa da semana com mini-anéis de progresso; cabeçalho do dia com anel, "X de Y feitas" e Semana/Mês até ontem (o dia de hoje fica só no anel).
- Com horário em linha do tempo, com a marca "agora"; atrasadas em vermelho suave ("atrasada há 2h").
- Linhas mais limpas (nome em até 2 linhas, textos curtos), ✓ e "+ Fiz" em azul, compromisso em azul, barra da água verde-água.
- Menu "⋯": nova atividade e viagem. Dia vazio explica o motivo.
- PC em duas colunas: dia à esquerda, "Nesta semana" à direita.
- "Contas que vencem hoje" saiu da Rotina (continua na Agenda do Início).
