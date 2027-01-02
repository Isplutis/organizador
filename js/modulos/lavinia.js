// Lavinia (v2.24.0): sextas do ano (v2.60.0), presente do mês (v2.61.0), tarefas extras da casa com os últimos passos, números da semana, tempo juntos e conversas/combinados.
import { ref, reactive, computed, watch, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo } from '../db.js';
import { avisar, checar, confirmar, Modal } from '../ui.js';
import { hojeStr, somaDias, versaoEm } from '../servicos/rotina-servico.js';
import * as LV from '../servicos/lavinia-servico.js';
import { lerCfg as lerCfgCasa, periodosFora, metaMassagem } from '../servicos/casa-servico.js';
import { TIPOS, GASTOS } from '../dados/sextas.js';

const fmtD = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '');

export default {
  components: { Modal },
  setup() {
    const regs = vivo(() => db.lvReg.toArray(), []);
    const marcacoes = vivo(() => db.marcacoes.where('data').aboveOrEqual(somaDias(hojeStr(), -7)).toArray(), []);
    const hoje = hojeStr();
    const tarefasHoje = computed(() => regs.value.filter((x) => !x.excluido && x.tipo === 'tarefa' && x.data === hoje).sort((a, b) => a.hora.localeCompare(b.hora)));
    const bonus = computed(() => LV.bonusCasa(tarefasHoje.value.length));
    const foraP = vivo(async () => periodosFora(await lerCfgCasa()), []);
    const sem = computed(() => LV.semana({ regs: regs.value, marcacoes: marcacoes.value, fora: foraP.value }, hoje));
    const metaM = vivo(async () => metaMassagem(versaoEm((await db.atividades.get(LV.ID_MASSAGEM))?.versoes || [], hoje)?.vezes || 3, periodosFora(await lerCfgCasa()), hoje), 3); // a mesma meta do Rádio
    const juntosHoje = computed(() => regs.value.find((x) => x.id === 'juntos|' + hoje && !x.excluido)?.min || 0);
    const conversas = computed(() => regs.value.filter((x) => !x.excluido && x.tipo === 'conversa').sort((a, b) => b.data.localeCompare(a.data)));
    const aRever = (c) => c.rever && c.rever <= hoje && (!c.revisado || c.revisado < c.rever);

    // Massagem: cronômetro (a hora de início fica salva; o tique só atualiza a tela)
    const cron = ref(LV.lerCronM()), agoraMs = ref(Date.now());
    const tique = setInterval(() => { agoraMs.value = Date.now(); }, 1000);
    onUnmounted(() => clearInterval(tique));
    const ms = computed(() => LV.decorridoM(cron.value, agoraMs.value));
    const relogio = computed(() => { const t = Math.floor(ms.value / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60, p = (n) => String(n).padStart(2, '0'); return (h ? h + ':' : '') + p(m) + ':' + p(s); });
    const massagensHoje = computed(() => regs.value.filter((x) => !x.excluido && x.tipo === 'massagem' && x.data >= somaDias(hoje, -1)).sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora)));
    const iniciarM = () => { cron.value = LV.iniciarM(); agoraMs.value = Date.now(); };
    const pausarM = () => { cron.value = LV.pausarM(); };
    async function encerrarM() { const min = await LV.encerrarM(); cron.value = LV.lerCronM(); avisar('Massagem: ' + min + ' min · conta nas Metas da semana'); }
    async function descartarM() { if (await confirmar({ titulo: 'Descartar o cronômetro?', texto: 'O tempo não é gravado.', ok: 'Descartar', perigo: true })) cron.value = LV.descartarM(); }
    async function desfazerM(r) { if (await confirmar({ titulo: 'Desfazer massagem?', texto: r.min + ' min' + (r.hora ? ' às ' + r.hora : ''), ok: 'Desfazer' })) await LV.desfazerMassagem(r); }

    // Registro manual: início e fim, ou só os minutos
    const man = reactive({ aberto: false, data: hoje, inicio: '', fim: '', min: '' });
    const abrirMan = () => Object.assign(man, { aberto: true, data: hoje, inicio: '', fim: '', min: '' });
    watch(() => [man.inicio, man.fim], ([i, f]) => { if (i && f) man.min = String(LV.minutosEntre(i, f)); });
    let salvandoMan = false;
    async function salvarMan() {
      const min = Number(man.min);
      if (!Number.isInteger(min) || min < 1 || min > 600) return avisar('Informe início e fim, ou os minutos (1 a 600)');
      if (salvandoMan) return; salvandoMan = true;
      try { await LV.registrarMassagem({ data: man.data, hora: man.inicio, min }); man.aberto = false; avisar('Massagem: ' + min + ' min · conta nas Metas da semana'); }
      finally { salvandoMan = false; }
    }

    // Sextas
    const sxAno = ref(false), sx = reactive({ aberto: false, doAno: false });
    const sexta = computed(() => LV.ideiaDe(LV.sextaDe(hoje), regs.value));
    const sextas = computed(() => LV.sextasDoAno(sexta.value.data.slice(0, 4)).map((d) => LV.ideiaDe(d, regs.value)));
    const mesesSx = computed(() => [...new Set(sextas.value.map((x) => x.data.slice(0, 7)))].map((m) => ({ m, nome: nomeMes(m), l: sextas.value.filter((x) => x.data.startsWith(m)) })));
    const mesHoje = hoje.slice(0, 7), pres = computed(() => LV.presenteDe(mesHoje < '2027-01' ? '2027-01' : mesHoje, regs.value));
    const nomeMes = (m) => new Date(m + '-15T12:00').toLocaleDateString('pt-BR', { month: 'long' }), jaPode = (x) => (x.mes ? x.mes <= mesHoje : x.data <= hoje);
    const entregar = () => LV.salvarPresente({ ...pres.value, feito: !pres.value.feito });
    const abrirSx = (x) => { Object.assign(sx, { mes: '', tipo: '' }, x, { aberto: true, doAno: sxAno.value }); sxAno.value = false; };
    const fecharSx = () => { sx.aberto = false; sxAno.value = sx.doAno; };
    async function salvarSx() { if (!sx.nome.trim()) return avisar(sx.mes ? 'Escreva o presente' : 'Escreva o que vão fazer'); await (sx.mes ? LV.salvarPresente(sx) : LV.salvarSexta(sx)); fecharSx(); avisar('Salvo'); }
    async function voltarSx() { if (sx.mes) await LV.salvarPresente({ ...sx, feito: false }); await LV.voltarSexta(sx); fecharSx(); avisar('Voltou para a sugestão'); }
    const trocarSx = () => LV.salvarSexta({ ...sexta.value, ...LV.outraIdeia(sexta.value.nome, regs.value) });
    const fizSx = () => LV.salvarSexta({ ...sexta.value, feito: !sexta.value.feito });

    const escolher = ref(false), editando = ref(false);
    watch(escolher, (v) => { if (!v) editando.value = false; });
    const tarefas = vivo(LV.listaTarefas, []);
    const tf = reactive({ aberto: false, antes: null, nome: '', passos: '' });
    const abrirTf = (t) => { escolher.value = false; Object.assign(tf, { aberto: true, antes: t?.nome || null, nome: t?.nome || '', passos: t?.passos.join('\n') || '' }); };
    async function salvarTf() {
      const erro = await LV.salvarTipoTarefa(tf.antes, tf.nome, tf.passos.split('\n').map((x) => x.trim()).filter(Boolean));
      if (erro) return avisar(erro);
      tf.aberto = false; escolher.value = true; avisar('Salvo');
    }
    async function excluirTf() { if (await confirmar({ titulo: 'Excluir "' + tf.antes + '" da lista?', texto: 'O que já foi feito continua no histórico.', ok: 'Excluir', perigo: true })) { await LV.salvarTipoTarefa(tf.antes, '', null); tf.aberto = false; escolher.value = true; } }
    async function fiz({ nome, passos }) {
      escolher.value = false;
      if (!(await checar({ titulo: nome, perguntas: passos }))) return;
      await LV.registrarTarefa(nome); avisar('✓ ' + nome + ' · conta no bônus do dia');
    }
    async function desfazer(t) { if (await confirmar({ titulo: 'Desfazer tarefa?', texto: t.nome + ' às ' + t.hora, ok: 'Desfazer' })) await LV.desfazerTarefa(t.id); }

    const conv = reactive({ aberto: false, id: null, assunto: '', combinado: '', rever: '' });
    const abrirConv = (c) => Object.assign(conv, c ? { aberto: true, id: c.id, assunto: c.assunto, combinado: c.combinado, rever: c.rever } : { aberto: true, id: null, assunto: '', combinado: '', rever: somaDias(hoje, 7) });
    async function salvarConv() { if (!conv.assunto.trim()) return avisar('Escreva o assunto'); await LV.salvarConversa(conv); conv.aberto = false; avisar('Combinado salvo'); }
    async function excluirConv() { if (await confirmar({ titulo: 'Excluir esta conversa?', ok: 'Excluir', perigo: true })) { await LV.excluirConversa(conv.id); conv.aberto = false; } }

    return { man, abrirMan, salvarMan, ontem: somaDias(hoje, -1), TIPOS, GASTOS, pres, nomeMes, jaPode, entregar, sexta, sextas, mesesSx, sx, sxAno, abrirSx, fecharSx, salvarSx, voltarSx, trocarSx, fizSx, metaM, cron, ms, relogio, massagensHoje, iniciarM, pausarM, encerrarM, descartarM, desfazerM, hm: (m) => (m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '') : m + ' min'), hoje,
      tarefas, tf, abrirTf, salvarTf, excluirTf, editando, JUNTOS: LV.JUNTOS, tarefasHoje, bonus, sem, juntosHoje, conversas, aRever, escolher, fiz, desfazer, conv, abrirConv, salvarConv, excluirConv, fmtD,
      marcarJuntos: LV.marcarJuntos, revisada: (c) => LV.conversaRevisada(c.id).then(() => avisar('Conferido')) };
  },
  template: `
  <section class="pilha">
    <div class="cartao lv-hoje">
      <span class="rotulo" style="margin-top:0">{{ sexta.data === hoje ? 'Sexta com a Lavinia · hoje' : 'Próxima sexta · ' + fmtD(sexta.data) }}</span>
      <div class="lv-grande lv-sx">{{ sexta.nome }}</div>
      <small class="suave">{{ TIPOS[sexta.tipo] }} · {{ GASTOS[sexta.gasto] }}</small>
      <p v-if="sexta.prep" class="lv-prep">Deixar pronto até sexta à tarde: {{ sexta.prep }}</p>
      <div class="acoes" style="margin-top:10px">
        <button v-if="sexta.data === hoje" class="btn primario" :aria-pressed="sexta.feito" @click="fizSx">{{ sexta.feito ? '✓ Fizemos' : 'Fizemos' }}</button>
        <button v-if="!sexta.feito" class="btn" @click="trocarSx">Trocar ideia</button><button class="btn" @click="abrirSx(sexta)">Editar</button>
      </div>
      <button class="btn largo" style="margin-top:10px" @click="sxAno = true">Ver as sextas do ano · {{ sextas.filter((x) => x.feito).length }}/{{ sextas.length }}</button>
    </div>
    <div class="cartao lv-hoje">
      <span class="rotulo" style="margin-top:0">Presente de {{ nomeMes(pres.mes) }} · entregar em {{ fmtD(pres.data) }}</span>
      <div class="lv-grande lv-sx">{{ pres.nome }}</div>
      <small class="suave">{{ GASTOS[pres.gasto] }}</small>
      <p v-if="pres.prep" class="lv-prep">Deixar pronto: {{ pres.prep }}</p>
      <div class="acoes" style="margin-top:10px">
        <button v-if="jaPode(pres)" class="btn primario" :aria-pressed="pres.feito" @click="entregar">{{ pres.feito ? '✓ Entregue' : 'Entregue' }}</button>
        <button class="btn" @click="abrirSx(pres)">Editar</button>
      </div>
    </div>
    <div class="cartao lv-hoje">
      <span class="rotulo" style="margin-top:0">Hoje</span>
      <div class="lv-grande">{{ tarefasHoje.length ? tarefasHoje.length + (tarefasHoje.length > 1 ? ' tarefas' : ' tarefa') + ' da casa' : 'Nenhuma tarefa extra ainda' }}</div>
      <small class="suave">Bônus "Casa em ordem" no fechamento do dia: {{ bonus ? '+' + bonus + ' XP' : 'faça 1 tarefa completa' }} (contam até 3)</small>
      <div class="lv-barra"><i :style="{ width: Math.min(tarefasHoje.length, 3) / 3 * 100 + '%' }"></i></div>
      <button class="btn largo lv-bt" @click="escolher = true">Fiz uma tarefa da casa</button>
    </div>
    <div class="cartao lv-hoje">
      <span class="rotulo" style="margin-top:0">Massagem · {{ sem.massagens }}/{{ metaM }} na semana</span>
      <div class="lv-grande lv-cron" role="timer" aria-live="off">{{ relogio }}</div>
      <small class="suave">{{ cron.inicio ? 'Contando. Pode bloquear o celular e deixar de lado.' : ms ? 'Pausado.' : 'Qualquer dia, sem tempo mínimo. Fora do jogo.' }}{{ sem.massagemMin ? ' Semana: ' + hm(sem.massagemMin) + '.' : '' }}</small>
      <div class="lv-barra"><i :style="{ width: Math.min(sem.massagens / metaM, 1) * 100 + '%' }"></i></div>
      <div class="acoes" style="margin-top:10px">
        <button v-if="!cron.inicio" class="btn primario" @click="iniciarM">{{ ms ? 'Continuar' : 'Iniciar' }}</button>
        <button v-else class="btn" @click="pausarM">Pausar</button>
        <template v-if="ms"><button class="btn primario" @click="encerrarM">Encerrar e salvar</button><span class="espaco"></span><button class="btn-mini" @click="descartarM" aria-label="Descartar o cronômetro">✕</button></template>
      </div>
      <button class="btn largo" style="margin-top:10px" @click="abrirMan">Registrar tempo</button>
      <div v-for="r in massagensHoje" :key="r.id" class="lv-reg"><b>{{ r.data === hoje ? 'Hoje' : 'Ontem' }} · {{ hm(r.min) }}</b><span><small>{{ r.hora }}</small> <button class="btn-mini" @click="desfazerM(r)" aria-label="Desfazer massagem">↺</button></span></div>
    </div>
    <template v-if="tarefasHoje.length">
      <span class="rotulo">Tarefas de hoje</span>
      <div class="cartao"><div v-for="t in tarefasHoje" :key="t.id" class="lv-reg"><b>{{ t.nome }}</b><span><small>{{ t.hora }} · últimos passos ✓</small> <button class="btn-mini" @click="desfazer(t)" :aria-label="'Desfazer ' + t.nome">↺</button></span></div></div>
    </template>

    <span class="rotulo">Esta semana</span>
    <div class="lv-nums">
      <div><b>{{ sem.noites }}</b><small>noites sem celular com ela</small></div>
      <div><b>{{ sem.tarefas }}</b><small>tarefas extras da casa</small></div>
      <div><b>{{ sem.massagens }}/{{ metaM }}</b><small>massagens</small></div>
    </div>

    <span class="rotulo">Tempo juntos hoje</span>
    <div class="lv-chips"><button v-for="[n, m] in JUNTOS" :key="m" :class="{ on: juntosHoje === m }" :aria-pressed="juntosHoje === m" @click="marcarJuntos(m)">{{ n }}</button></div>
    <small class="suave">Só tempo de qualidade: sem celular, fazendo algo juntos. Fora do jogo.{{ sem.juntosMin ? ' Semana: ' + (sem.juntosMin >= 60 ? Math.floor(sem.juntosMin / 60) + ' h' + (sem.juntosMin % 60 ? ' ' + sem.juntosMin % 60 + ' min' : '') : sem.juntosMin + ' min') + '.' : '' }}</small>

    <span class="rotulo">Conversas e combinados</span>
    <div class="cartao">
      <p v-if="!conversas.length" class="suave">Nada registrado. Anote o assunto, o que vocês combinaram e quando conferir se está de pé.</p>
      <div v-for="c in conversas" :key="c.id" class="lv-reg">
        <button class="linha-info" @click="abrirConv(c)"><b>{{ c.assunto }}</b><small>{{ c.combinado ? 'Combinado: ' + c.combinado : 'sem combinado' }}</small></button>
        <button v-if="aRever(c)" class="btn-mini lv-rever" @click="revisada(c)">conferir</button>
        <small v-else-if="c.rever">rever {{ fmtD(c.rever) }}</small>
      </div>
      <button class="btn largo" style="margin-top:10px" @click="abrirConv()">+ Registrar conversa</button>
    </div>
    <p class="dica">Fora do jogo. Use "Organizar" na Mochila se quiser esconder esta área.</p>

    <Modal v-if="man.aberto" titulo="Registrar massagem" @fechar="man.aberto = false">
      <label class="campo">Data<select v-model="man.data"><option :value="hoje">Hoje</option><option :value="ontem">Ontem</option></select></label>
      <div class="grade-2"><label class="campo">Início<input type="time" v-model="man.inicio"></label><label class="campo">Fim<input type="time" v-model="man.fim"></label></div>
      <label class="campo">Duração (min)<input v-model="man.min" inputmode="numeric"></label>
      <div class="acoes"><span class="espaco"></span><button class="btn" @click="man.aberto = false">Cancelar</button><button class="btn primario" @click="salvarMan">Salvar</button></div>
    </Modal>
    <Modal v-if="sxAno" titulo="Sextas do ano" @fechar="sxAno = false">
      <template v-for="m in mesesSx" :key="m.m"><span class="rotulo">{{ m.nome }}</span>
        <div v-for="x in m.l" :key="x.data" class="lv-reg"><button class="linha-info" @click="abrirSx(x)"><b>{{ x.feito ? '✓ ' : '' }}{{ x.nome }}</b><small>{{ fmtD(x.data) }} · {{ TIPOS[x.tipo] }} · {{ GASTOS[x.gasto] }}{{ x.nota ? ' · ' + x.nota : '' }}</small></button></div>
      </template>
      <div class="acoes"><span class="espaco"></span><button class="btn primario" @click="sxAno = false">Fechar</button></div>
    </Modal>
    <Modal v-if="sx.aberto" :titulo="sx.mes ? 'Presente de ' + nomeMes(sx.mes) : 'Sexta, ' + fmtD(sx.data)" @fechar="fecharSx">
      <label class="campo">{{ sx.mes ? 'Presente' : 'O que vamos fazer' }}<textarea v-model="sx.nome" rows="2" maxlength="120"></textarea></label>
      <label class="campo">Deixar pronto<input v-model="sx.prep" maxlength="160"></label>
      <div class="grade-2"><label v-if="!sx.mes" class="campo">Tipo<select v-model="sx.tipo"><option v-for="(n, k) in TIPOS" :key="k" :value="k">{{ n }}</option></select></label>
        <label class="campo">Gasto<select v-model="sx.gasto"><option v-for="(n, k) in GASTOS" :key="k" :value="k">{{ n }}</option></select></label></div>
      <template v-if="jaPode(sx)"><label class="pdia-op"><input type="checkbox" v-model="sx.feito"> {{ sx.mes ? 'Entregue' : 'Fizemos' }}</label>
        <label class="campo">Como foi<input v-model="sx.nota" maxlength="160"></label></template>
      <div class="acoes"><button v-if="sx.mudada" class="btn" @click="voltarSx">Voltar à sugestão</button><span class="espaco"></span><button class="btn" @click="fecharSx">Cancelar</button><button class="btn primario" @click="salvarSx">Salvar</button></div>
    </Modal>
    <Modal v-if="escolher" titulo="Qual tarefa?" @fechar="escolher = false">
      <p class="suave">{{ editando ? 'Toque na tarefa para alterar ou excluir.' : 'Depois vêm os últimos passos.' }}</p>
      <div class="lv-chips"><button v-for="t in tarefas" :key="t.nome" @click="editando ? abrirTf(t) : fiz(t)">{{ editando ? '✎ ' : '' }}{{ t.nome }}</button></div>
      <div class="acoes" style="margin-top:12px"><button class="btn" @click="abrirTf()">+ Nova</button><button class="btn" :aria-pressed="editando" @click="editando = !editando">{{ editando ? 'Concluir edição' : 'Editar lista' }}</button><span class="espaco"></span><button class="btn" @click="escolher = false">Cancelar</button></div>
    </Modal>
    <Modal v-if="tf.aberto" :titulo="tf.antes ? 'Alterar tarefa' : 'Nova tarefa'" @fechar="tf.aberto = false">
      <label class="campo">Nome<input v-model="tf.nome" maxlength="40"></label>
      <label class="campo">Últimos passos (um por linha)<textarea v-model="tf.passos" rows="3" maxlength="300"></textarea></label>
      <div class="acoes"><button v-if="tf.antes" class="btn perigo" @click="excluirTf">Excluir</button><span class="espaco"></span><button class="btn" @click="tf.aberto = false">Cancelar</button><button class="btn primario" @click="salvarTf">Salvar</button></div>
    </Modal>
    <Modal v-if="conv.aberto" :titulo="conv.id ? 'Conversa' : 'Nova conversa'" @fechar="conv.aberto = false">
      <label class="campo">Assunto<input v-model="conv.assunto" maxlength="80" placeholder="Ex.: celular no trabalho"></label>
      <label class="campo">O que combinamos<textarea v-model="conv.combinado" rows="3" maxlength="300"></textarea></label>
      <label class="campo">Conferir em<input type="date" v-model="conv.rever"></label>
      <div class="acoes"><button v-if="conv.id" class="btn perigo" @click="excluirConv">Excluir</button><span class="espaco"></span><button class="btn" @click="conv.aberto = false">Cancelar</button><button class="btn primario" @click="salvarConv">Salvar</button></div>
    </Modal>
  </section>`
};
