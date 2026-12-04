// Conteúdo dos desafios de conhecimento (DEPOIS DA QUEDA).

// Transmissões em alemão (A1). [alemão, português]. O vocabulário da aba Alemão também entra nos desafios.
export const DE_FRASES = [
  ['Hallo, hier ist der Leuchtturm.', 'Olá, aqui é o Farol.'],
  ['Guten Morgen! Wie geht es dir?', 'Bom dia! Como você está?'],
  ['Ich bin müde.', 'Estou cansado.'],
  ['Das Wasser ist kalt.', 'A água está fria.'],
  ['Wir haben Brot und Wasser.', 'Temos pão e água.'],
  ['Der Hund ist klein.', 'O cachorro é pequeno.'],
  ['Komm heute nicht. Es ist gefährlich.', 'Não venha hoje. É perigoso.'],
  ['Die Brücke ist kaputt.', 'A ponte está quebrada.'],
  ['Wo bist du?', 'Onde você está?'],
  ['Ich trinke Kaffee.', 'Eu bebo café.'],
  ['Danke, bis morgen!', 'Obrigado, até amanhã!'],
  ['Der Nebel kommt am Abend.', 'A névoa chega à noite.'],
  ['Wir sind im Norden.', 'Estamos no norte.'],
  ['Mein Name ist Anna.', 'Meu nome é Anna.'],
  ['Das Radio ist alt.', 'O rádio é velho.'],
  ['Bitte hilf uns!', 'Por favor, ajude-nos!'],
  ['Die Frau isst einen Apfel.', 'A mulher come uma maçã.'],
  ['Der Mann trinkt Tee.', 'O homem bebe chá.'],
  ['Ich spreche ein bisschen Deutsch.', 'Eu falo um pouco de alemão.'],
  ['Gute Nacht!', 'Boa noite!'],
  ['Das Kind hat Hunger.', 'A criança está com fome.'],
  ['Der Turm ist hoch.', 'A torre é alta.'],
  ['Wir brauchen Medizin.', 'Precisamos de remédio.'],
  ['Die Straße ist frei.', 'A estrada está livre.']
];
export const DE_PALAVRAS = [
  ['Hallo', 'Olá'], ['Tschüss', 'Tchau'], ['Danke', 'Obrigado'], ['Bitte', 'Por favor'], ['Ja', 'Sim'], ['Nein', 'Não'],
  ['das Wasser', 'a água'], ['das Brot', 'o pão'], ['der Kaffee', 'o café'], ['der Tee', 'o chá'], ['die Milch', 'o leite'], ['der Apfel', 'a maçã'],
  ['der Hund', 'o cachorro'], ['die Katze', 'o gato'], ['der Mann', 'o homem'], ['die Frau', 'a mulher'], ['das Kind', 'a criança'],
  ['der Junge', 'o menino'], ['das Mädchen', 'a menina'], ['das Haus', 'a casa'], ['gut', 'bom'], ['schlecht', 'ruim'], ['klein', 'pequeno'],
  ['groß', 'grande'], ['kalt', 'frio'], ['heiß', 'quente'], ['alt', 'velho'], ['neu', 'novo'], ['heute', 'hoje'], ['morgen', 'amanhã'],
  ['die Nacht', 'a noite'], ['der Freund', 'o amigo'], ['essen', 'comer'], ['trinken', 'beber'], ['sprechen', 'falar'], ['ich', 'eu'],
  ['du', 'você'], ['wir', 'nós'], ['die Brücke', 'a ponte'], ['der Nebel', 'a névoa']
];

// Máquina pensante: perguntas por nível (IA e Data Science). [pergunta, [opções], índice da certa, explicação]
export const MAQUINA = [
  { nivel: 1, nome: 'Ligar a energia', poder: 'Moral prevista da semana', perguntas: [
    ['Em Python, qual tipo guarda uma sequência ordenada e alterável de itens?', ['tuple', 'list', 'set', 'str'], 1, 'Listas (list) são ordenadas e mutáveis; tuplas não mudam.'],
    ['O que `len([3, 5, 7])` retorna?', ['3', '7', '15', '[3, 5, 7]'], 0, 'len conta os itens: 3.'],
    ['Qual destes é um dado categórico?', ['Altura em cm', 'Cor favorita', 'Temperatura', 'Salário'], 1, 'Categórico = categorias sem medida numérica.'],
    ['Em uma tabela, cada linha costuma representar…', ['Uma variável', 'Uma observação (registro)', 'Um gráfico', 'Um arquivo'], 1, 'Linhas = observações; colunas = variáveis.'],
    ['Qual biblioteca Python é a mais usada para tabelas (DataFrames)?', ['NumPy', 'pandas', 'Flask', 'Requests'], 1, 'pandas trabalha com DataFrames.'],
    ['O que é um CSV?', ['Uma imagem', 'Um texto com valores separados por vírgula', 'Um banco de dados', 'Um vídeo'], 1, 'Comma-Separated Values.'],
    ['`for x in range(3): print(x)` imprime…', ['1 2 3', '0 1 2', '0 1 2 3', '3'], 1, 'range(3) gera 0, 1 e 2.'],
    ['Um valor ausente num conjunto de dados é chamado de…', ['outlier', 'valor faltante (missing/NaN)', 'rótulo', 'média'], 1, 'Valores ausentes aparecem como NaN no pandas.']
  ] },
  { nivel: 2, nome: 'Calibrar os sensores', poder: 'Aviso de Névoa por perto', perguntas: [
    ['A média de 2, 4 e 9 é…', ['4', '5', '6', '15'], 1, '(2+4+9)/3 = 5.'],
    ['A mediana de 1, 3, 100 é…', ['3', '34,7', '100', '1'], 0, 'Valor do meio ordenado: 3. A mediana resiste a outliers.'],
    ['Qual medida é mais afetada por um valor extremo (outlier)?', ['Mediana', 'Moda', 'Média', 'Quartil'], 2, 'A média é puxada pelos extremos.'],
    ['O desvio padrão mede…', ['O valor mais comum', 'O quanto os dados se espalham em torno da média', 'O maior valor', 'A soma'], 1, 'Dispersão em torno da média.'],
    ['Correlação de +0,9 entre duas variáveis indica…', ['Relação forte e positiva', 'Que uma causa a outra', 'Nenhuma relação', 'Relação negativa'], 0, 'Correlação não prova causa.'],
    ['Um histograma mostra…', ['A distribuição de uma variável numérica', 'A relação de duas categorias', 'Uma série no tempo', 'Um mapa'], 0, 'Barras de frequência por faixa.'],
    ['Amostra é…', ['Toda a população', 'Uma parte da população usada para estudar o todo', 'Um gráfico', 'Um erro'], 1, 'Estudamos a amostra para inferir sobre a população.'],
    ['A moda de 2, 2, 3, 5 é…', ['2', '3', '3,0', '5'], 0, 'O valor mais frequente.']
  ] },
  { nivel: 3, nome: 'Ler os arquivos antigos', poder: 'Seu pior dia e horário da rotina', perguntas: [
    ['No pandas, `df.head()` mostra…', ['As últimas linhas', 'As primeiras linhas', 'As colunas', 'Um resumo estatístico'], 1, 'head = primeiras 5 linhas por padrão.'],
    ['Para resumo estatístico rápido das colunas numéricas, use…', ['df.describe()', 'df.plot()', 'df.drop()', 'df.merge()'], 0, 'describe traz contagem, média, desvio, quartis.'],
    ['`df.groupby("mes")["gasto"].sum()` faz…', ['Ordena por mês', 'Soma o gasto de cada mês', 'Apaga os meses', 'Conta linhas'], 1, 'Agrupa por mês e soma.'],
    ['Para tirar linhas com valores ausentes:', ['df.dropna()', 'df.fillna()', 'df.isna()', 'df.sort_values()'], 0, 'dropna remove; fillna preenche.'],
    ['Juntar duas tabelas por uma coluna em comum é…', ['concat', 'merge (join)', 'pivot', 'melt'], 1, 'merge/join usam chaves em comum.'],
    ['Melhor gráfico para ver evolução no tempo:', ['Pizza', 'Linha', 'Dispersão', 'Boxplot'], 1, 'Linha mostra tendência temporal.'],
    ['Um boxplot destaca…', ['Mediana, quartis e outliers', 'Só a média', 'Proporções', 'Correlação'], 0, 'Caixa = quartis; linha = mediana; pontos = outliers.'],
    ['`df[df["nota"] > 7]` retorna…', ['Todas as linhas', 'Linhas com nota maior que 7', 'A coluna nota', 'A média das notas'], 1, 'Filtro booleano.']
  ] },
  { nivel: 4, nome: 'Ensinar a máquina a prever', poder: 'Ordem sugerida dos Chamados', perguntas: [
    ['Prever o preço de uma casa é um problema de…', ['Classificação', 'Regressão', 'Agrupamento', 'Redução de dimensão'], 1, 'Saída numérica contínua = regressão.'],
    ['Separar e-mails em spam / não spam é…', ['Regressão', 'Classificação', 'Agrupamento', 'Série temporal'], 1, 'Saída em classes.'],
    ['Agrupar clientes parecidos sem rótulos é aprendizado…', ['Supervisionado', 'Não supervisionado', 'Por reforço', 'Manual'], 1, 'Sem rótulos = não supervisionado (ex.: k-means).'],
    ['Overfitting é quando o modelo…', ['Erra tudo', 'Decora o treino e vai mal em dados novos', 'É simples demais', 'Treina rápido'], 1, 'Generaliza mal.'],
    ['Por que separar dados de treino e de teste?', ['Para treinar mais rápido', 'Para medir o desempenho em dados que o modelo não viu', 'Para apagar outliers', 'Para ter mais colunas'], 1, 'Avaliação honesta.'],
    ['Acurácia é…', ['Acertos ÷ total de previsões', 'Erros ÷ acertos', 'A média dos dados', 'O tempo de treino'], 0, 'Proporção de acertos.'],
    ['Em classificação com classes desbalanceadas, a acurácia pode enganar. Uma métrica melhor é…', ['F1-score', 'Soma', 'Média', 'Moda'], 0, 'F1 combina precisão e revocação.'],
    ['Uma "feature" é…', ['O resultado previsto', 'Uma variável de entrada do modelo', 'Um erro', 'Um gráfico'], 1, 'Features alimentam o modelo; o alvo é o que se prevê.']
  ] },
  { nivel: 5, nome: 'Acordar a máquina pensante', poder: 'Relatório mensal dos seus dados', perguntas: [
    ['Um LLM (como o Claude) gera texto…', ['Copiando páginas da internet', 'Prevendo os próximos tokens com base no contexto', 'Buscando respostas prontas num banco', 'Ao acaso'], 1, 'Modelos de linguagem preveem tokens.'],
    ['"Alucinação" em IA é…', ['Um erro de digitação', 'Uma resposta convincente, mas falsa', 'Um travamento', 'Um vírus'], 1, 'Por isso é preciso verificar fontes.'],
    ['Uma rede neural aprende ajustando…', ['Pesos', 'Pixels', 'Arquivos', 'Linhas de código'], 0, 'Os pesos são ajustados no treino (ex.: gradiente descendente).'],
    ['RAG (geração aumentada por recuperação) serve para…', ['Treinar do zero', 'Dar ao modelo documentos relevantes na hora de responder', 'Comprimir imagens', 'Apagar dados'], 1, 'Busca documentos e coloca no contexto.'],
    ['Um bom prompt costuma…', ['Ser vago', 'Dar contexto, objetivo e formato esperado', 'Ter só uma palavra', 'Evitar exemplos'], 1, 'Contexto + objetivo + formato + exemplos.'],
    ['Viés em um modelo geralmente vem…', ['Dos dados de treino', 'Da cor da tela', 'Do teclado', 'Da internet lenta'], 0, 'Dados enviesados geram modelo enviesado.'],
    ['Validação cruzada (k-fold) ajuda a…', ['Avaliar o modelo de forma mais estável', 'Coletar mais dados', 'Desenhar gráficos', 'Acelerar a internet'], 0, 'Treina e testa em k partições.'],
    ['Normalizar/padronizar features é importante para modelos que…', ['Usam distâncias ou gradiente (ex.: k-NN, redes neurais)', 'Não usam números', 'Só usam texto', 'Nunca treinam'], 0, 'Escalas diferentes distorcem distâncias e o treino.']
  ] }
];
