// Cartão padrão "O que isso desbloqueia no jogo" — aparece no fim de cada área da Mochila que mexe no jogo.
// Só descreve o que já funciona (os números vêm de jogo/config.js e dos serviços).
import { XP, REC, LAZER } from '../jogo/config.js';
import { PRAZOS } from '../servicos/pessoal-servico.js';

const T = {
  rotina: [
    ['🔥', '#F2A24A', 'Cada missão cumprida', `+${XP.rotina} XP e +${REC.rotina} do recurso da área (Comida, Água, Conhecimento, Sucata, Laço ou Combustível).`],
    ['🛡', '#8FC27A', 'Moral do dia', '70% da moral vem da Rotina. Dia com moral firme conta para conquistar o posto; 3 dias críticos seguidos chamam a Névoa.'],
    ['🏅', '#E2B6C4', 'Dia firme', `Moral 70+ rende +${XP.diaFirme} XP e conta para os troféus de constância.`],
    ['★', '#F2A24A', '3 prioridades do dia', 'Escolhidas no Bom dia ou aqui no Dia: as 3 cumpridas = +30 XP de Disciplina; 7 dias seguidos = baú.'],
    ['🧭', '#C9A27A', 'Expedição da semana', 'No Rádio: 3 etapas tiradas do que você já registra. Cada uma +60 XP; as 3 até sábado = +300 XP e baú.']
  ],
  detox: [
    ['🧹', '#8FC27A', 'Dias limpos', 'Cada 7 dias limpos num hábito rendem um baú. Recair não tira nada.'],
    ['🏆', '#F2A24A', 'Troféus', '"Uma semana limpa" e "Livre da tela".']
  ],
  pos: [
    ['📘', '#F2A24A', 'Manuais do Instituto', '2 semanas seguidas (domingo a sábado) com 5 h de Pós destravam o último posto de cada região.'],
    ['📓', '#B49BE0', 'Aula concluída', 'Cada aula rende +10 XP e Conhecimento; a cada 10, um baú e um fragmento do Arquivo do Farol.'],
    ['🎓', '#F2C14A', 'Diploma', 'Concluir a Pós libera o troféu "Diploma" e tira a trava da Pós do jogo.']
  ],
  cursos: [
    ['🤖', '#8C9EF0', 'Cursos de IA e dados', 'Cada nível consertado na máquina pensante do porão libera um poder (moral prevista, alertas…).'],
    ['📓', '#B49BE0', 'Aula concluída', 'Igual à Pós: XP, Conhecimento e, a cada 10 aulas, um fragmento do Arquivo do Farol.'],
    ['⏱', '#F2A24A', 'Cronômetro', 'O tempo do cronômetro do curso entra na semana e marca a Rotina do curso.']
  ],
  alemao: [
    ['📻', '#6FB3C8', 'Trechos em alemão', 'Em 2 postos de cada região (diferentes em cada uma; o Mapa mostra quais): decifre 4 de 5 trechos para seguir viagem.'],
    ['✉️', '#F2A24A', 'Mensagem da Anna', 'No último posto de cada região: a mensagem inteira, só em alemão, sem pistas. Junto com o mapa do Seu Tomás, abre a próxima zona.'],
    ['🔥', '#E0A458', 'Ofensiva do Duolingo', 'Missão diária do Turno e troféus de constância ("Cem transmissões").'],
    ['📈', '#F2A24A', 'Score do Duolingo', 'Atualizado aqui, conta sozinho no Pacto "Score 30" de Metas.']
  ],
  xadrez: [
    ['♟', '#8FC27A', 'Mapas do Seu Tomás', '3 xeque-mates no último posto de cada região entregam o mapa da próxima zona.'],
    ['🎁', '#F2A24A', 'Desafio diário', 'Todo dia (chess.com e Duolingo). Baú a cada 7 dias seguidos; troféu "Mente de estrategista" aos 30.'],
    ['🏆', '#F2A24A', 'Marcos de rating', '600, 700 e 800 no Chess.com: troféus "Peão do Vale", "Torre do Farol" e "Rei da Serra".']
  ],
  metas: [
    ['📜', '#F2A24A', 'Meta concluída', `Baú garantido e XP pelo prazo: ${PRAZOS.curto.nome} +${PRAZOS.curto.xp}, ${PRAZOS.medio.nome} +${PRAZOS.medio.xp}, ${PRAZOS.semestral.nome} +${PRAZOS.semestral.xp}, ${PRAZOS.longo.nome} +${PRAZOS.longo.xp}. Meta do ano dividida: cada mês +50, trimestre +150 e semestre +300 (sem baú).`],
    ['🖼', '#E2B6C4', 'Meu sonho', 'A meta escolhida como sonho aparece com a foto na Ficha.']
  ],
  hobbies: [
    ['📚', '#E2B6C4', 'Livro terminado', `+${LAZER.livroFim.xp} XP, baú, +15 Laço e uma página na Estante do Refúgio (Diário do Vale).`],
    ['🎬', '#E0A458', 'Série terminada', `+${LAZER.serieFim.xp} XP e baú; com a Lavinia vai para o Laço.`],
    ['🍿', '#F2A24A', 'Lazer do dia', 'Filme, episódio e leitura marcados no Refúgio rendem XP extra (com limite por dia).'],
    ['🏆', '#8FC27A', 'Troféus', '"Sessão a dois" (10) e "Cinema no Refúgio" (52) com a Lavinia; "Promessa do ano" ao bater um desafio — a capa você escolhe na Ficha.']
  ],
  financas: [
    ['⛽', '#8FC27A', 'Dia dentro do ritmo', 'Gastou no dia até o "livre por dia": +10 XP e +6 Combustível.'],
    ['🎁', '#F2A24A', 'Mês dentro do plano', 'Nenhum grupo passou do teto e o crédito ficou no combinado: +120 XP e baú no fim do mês.'],
    ['📈', '#8FC27A', 'Mês sob controle', 'Até 10% do gasto do mês fora de controle: +5 de moral no 1º dia do mês seguinte.'],
    ['🏦', '#F2A24A', 'Reserva no ritmo', 'Saldos conferidos até o dia 10 e o guardado igual ou acima do plano do mês anterior: baú.'],
    ['🔎', '#6FB3C8', 'Conferir no domingo', 'Atualizar os saldos num domingo: +15 XP.'],
    ['📉', '#E8695C', 'Grupo acima do teto', 'Enquanto o mês não vira, a Taverna cobra 25% a mais.']
  ]
};
T.saude = [
  ['💧', '#6FB3C8', 'Água e sono', 'Meta de água e dormir no horário são missões do Turno (pilar Vigor).'],
  ['🦷', '#7FC98F', 'Missões de saúde', 'Cada etapa: +60 XP e +15 Água. Missão concluída: baú, troféu ("Sorriso de sobrevivente", "Mente mapeada") e uma página da Enfermaria no Diário do Vale.'],
  ['🏥', '#E0A458', 'Consulta ou exame feito', 'Conta como Chamado médio de Vigor no dia (sintomas não entram no jogo).'],
  ['⚖️', '#8FC27A', 'Peso e medidas', 'Peso semanal: +20 XP (troféu "Corpo de batedor" com 12 semanas seguidas). Medida do mês: baú. Foto do mês: +20 XP.'],
  ['🩺', '#E8695C', 'Ficha SOS completa', 'Tipo sanguíneo e telefone de emergência preenchidos: a Enfermaria do Refúgio custa 25% menos.']
];
T.treino = [
  ['💪', '#6FB3C8', 'Treino registrado', '+40 XP e +20 Água (pilar Vigor); a natação e o futebol cumprem os seus Chamados quando estão no rádio.'],
  ['🎁', '#F2A24A', 'Semana com 3 treinos', 'Baú. Semana com 150 min: +5 de moral no domingo seguinte.'],
  ['🏆', '#8FC27A', 'Troféus', '"Doze treinos", "Quarenta treinos" e "Pulmão de serra" (80).'],
];
T.compras = [
  ['🧺', '#E6B85A', 'Zerado reposto em até 3 dias', '+10 XP de Engenho e +2 Sucata por item.'],
  ['📦', '#E6B85A', 'Domingo sem nada zerado', 'Baú (conta só itens que já tinham movimento).'],
  ['🛒', '#8FC27A', 'Lista toda comprada', 'Marcar o último item pendente da lista: +15 XP e +8 Combustível (Comércio).'],
  ['🏪', '#E0A458', 'Prêmios da Taverna', 'Troca com valor em dinheiro lembra de separar a quantia.']
];
T.casa = [
  ['🏠', '#F5C542', 'Tarefas da casa', 'Estão na Rotina: contam como missões do Turno (pesam na moral).'],
  ['📻', '#F2A24A', 'Semanais e mensais', 'Também valem Chamado no Rádio.']
];
T.trabalho = [
  ['📋', '#C9A27A', 'Missões do dia', 'Escolhidas no Encerrar o dia anterior; cumprir todas: +60 XP de Disciplina. Sexta com todas cumpridas: baú.'],
  ['🌙', '#F2A24A', 'Encerrar o dia', 'Planejar o próximo dia útil até as 21h conta como missão do Turno (pesa na moral).'],
  ['⏱', '#C9A27A', 'Check-ins', 'Manhã e tarde: +10 XP cada. Todos os dias úteis da semana: baú na sexta. Folgas e feriados não contam.'],
  ['⏰', '#E8695C', 'Tarefa atrasada', 'Vira Chamado urgente no Rádio até ser feita ou replanejada.'],
  ['🗓', '#C9A27A', 'Revisão da semana', 'Na sexta: entreguei, travou, próxima semana. Feita = baú.'],
  ['📵', '#8FC27A', 'Celular fora no trabalho', 'Hábito do Detox: a cada 7 dias limpos, um baú.']
];
T.financas = [...T.financas, ['💳', '#E2B6C4', 'Fatura paga em dia', 'Fatura marcada como paga em Próximos até o vencimento: +40 XP e +10 Combustível no dia do pagamento.']];
T.viagens = [
  ['🗺', '#E0A458', 'País novo visitado', '+120 XP de Laço, +30 Laço e um baú no dia; o país vira um capítulo do Diário do Vale e conta para o troféu "Primeira fronteira".'],
  ['🎒', '#F2A24A', 'Mala pronta antes da partida', '+60 XP de Disciplina e o troféu "Mochila de batedor".'],
  ['🔥', '#E2B6C4', 'Juramento da viagem', 'O orçamento vira uma meta em Metas ligada à caixinha: com mais de 3 meses pela frente é um Juramento (+1800 XP e baú); com mais de 6, um Pacto (+3000).'],
  ['⏸', '#6FB3C8', 'Viagem pausa o jogo', 'Com "pausar" marcado, os dias de viagem não contam para a moral nem chamam a Névoa.']
];
T.lua = [
  ['🐾', '#E2B6C4', 'Cuidados do dia', 'Refeições, remédios e preventivos marcados rendem XP e Laço. Não pesam na moral nem no % do dia; o passeio pesa.'],
  ['💉', '#8FC27A', 'Vacina no prazo', 'Aplicada até a data marcada: +40 XP de Laço e +15 Laço.'],
  ['🛁', '#6FB3C8', 'Chamados da Farejadora', 'Banho, unhas ou tártaro vencidos aparecem no rádio. Resolver rende +30 XP de Laço.'],
  ['🏆', '#F2A24A', 'Guardião da Lua', 'Um mês inteiro com remédios e preventivos sem atraso: baú, +100 XP de Laço e o troféu.'],
  ['🔥', '#E0A458', 'Lua animada', 'Com a moral da semana firme, a Lua fica animada no Refúgio. 60 passeios dão o troféu "Ronda da Farejadora".']
];

export default {
  props: { area: { type: String, required: true } },
  data() { let a = false; try { a = localStorage.getItem('njAberto-' + this.area) === '1'; } catch { /* */ } return { aberto: a }; },
  computed: { itens() { return this.area === 'rotina' ? null : T[this.area] || null; } }, // v2.18.0: a Rotina ficou enxuta, sem este cartão
  methods: { alternar() { this.aberto = !this.aberto; try { localStorage.setItem('njAberto-' + this.area, this.aberto ? '1' : '0'); } catch { /* */ } } },
  template: `
  <section v-if="itens" class="nj" :class="{ fechado: !aberto }" aria-label="O que isso desbloqueia no jogo">
    <button class="nj-cab" :aria-expanded="aberto" @click="alternar"><span class="tj-et">O QUE ISSO DESBLOQUEIA NO JOGO</span><small>{{ aberto ? 'recolher ▴' : itens.length + ' itens · ver ▾' }}</small></button>
    <div v-if="aberto" v-for="i in itens" :key="i[2]" class="nj-it"><span class="nj-ico" :style="{ '--c': i[1] }">{{ i[0] }}</span><span><b>{{ i[2] }}</b><small>{{ i[3] }}</small></span></div>
  </section>`
};
