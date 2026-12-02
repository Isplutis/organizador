// Mais / Configurações: atalhos, sincronização com o Google Drive, sobre.
import { ref, computed, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, agora as agoraISO } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import * as LP from '../servicos/limpeza-servico.js';
import * as B from '../servicos/backup-servico.js';
import { gcal, ativarCalendar, desativarCalendar, sincronizarCalendar } from '../gcal.js';
import { sync, conectar, resolverPrimeira, desconectar, sincronizar, carregarLogin, ID_FIXO } from '../sync.js';

export const VERSAO = '1.4.11';

export default {
  components: { Modal },
  emits: ['ir'],
  setup(props, { emit }) {
    const persistente = ref('verificando…');
    navigator.storage?.persisted?.().then((p) => { persistente.value = p ? 'sim' : 'não (o navegador pode limpar se faltar espaço)'; });
    const clientId = ref(sync.clientId);
    const ocupado = ref(false);
    const pergunta = ref(false);
    carregarLogin().catch(() => {}); // deixa o login pronto antes do toque

    async function ligar() {
      if (!/\.apps\.googleusercontent\.com$/.test(clientId.value.trim())) return avisar('ID inválido: deve terminar com .apps.googleusercontent.com');
      ocupado.value = true;
      try {
        const r = await conectar(clientId.value);
        if (r.perguntar) pergunta.value = true; else avisar('Conectado e sincronizado');
      } catch (e) { avisar(e.message); } finally { ocupado.value = false; }
    }
    async function escolher(op) {
      pergunta.value = false; ocupado.value = true;
      try { await resolverPrimeira(op); avisar('Sincronizado'); } catch (e) { avisar(e.message); } finally { ocupado.value = false; }
    }
    async function agora() { await sincronizar({ interativo: true }); if (sync.estado === 'ok') avisar('Sincronizado'); else if (sync.msg) avisar(sync.msg); }
    function sair() { if (confirm('Desconectar deste aparelho? Os dados continuam aqui e no Drive.')) desconectar(); }
    const ultimoTxt = computed(() => sync.ultimo ? new Date(sync.ultimo).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'nunca');
    const estadoTxt = computed(() => ({ ok: 'Sincronizado', sincronizando: 'Sincronizando…', reconectar: 'Precisa reconectar ao Google', offline: 'Sem internet — sincroniza quando voltar', erro: 'Erro: ' + sync.msg, desconectado: 'Desconectado' })[sync.estado]);
    // Início da contagem da rotina
    const inicioCont = vivo(() => db.meta.get('inicioContagem'), null);
    const inicioData = ref('');
    watch(inicioCont, (v) => { inicioData.value = v?.data || ''; }, { immediate: true });
    async function salvarInicio() {
      await db.meta.put({ chave: 'inicioContagem', data: inicioData.value || '', atualizadoEm: agoraISO() });
      avisar(inicioData.value ? 'Contagem começa em ' + inicioData.value.split('-').reverse().join('/') : 'Contagem sem data de início');
    }
    // Backup manual
    const bkUlt = ref(B.ultimoBackup());
    const bk = ref(null); // resumo do arquivo lido
    let bkDados = null;   // dados brutos (fora do Vue: o IndexedDB não aceita objetos reativos)
    async function baixar() { const n = await B.baixarBackup(); bkUlt.value = B.ultimoBackup(); avisar(`Backup baixado (${n} registros). Guarde o arquivo em local seguro.`); }
    async function escolherArquivo(e) {
      const f = e.target.files?.[0]; e.target.value = '';
      if (!f) return;
      try { const r = await B.lerArquivo(f); bkDados = r.dados; bk.value = { total: r.total, geradoEm: r.geradoEm }; } catch (err) { avisar('Não foi possível ler: ' + err.message); }
    }
    async function restaurar(modo) {
      if (modo === 'substituir' && !confirm('Isso APAGA os dados atuais deste aparelho e coloca os do arquivo. Continuar?')) return;
      try { await B.restaurar(bkDados, modo); avisar(modo === 'substituir' ? 'Dados substituídos pelo backup' : 'Backup juntado aos dados atuais'); }
      catch (err) { avisar('Erro ao restaurar: ' + err.message); }
      bk.value = null; bkDados = null;
    }
    const fmtData = (s) => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : 'nunca';
    const calOcupado = ref(false);
    async function ligarCal() {
      if (!sync.conectado) return avisar('Conecte primeiro a sincronização com o Google (acima)');
      calOcupado.value = true; try { await ativarCalendar(); avisar(gcal.estado === 'ok' ? 'Google Agenda conectada' : gcal.msg); } catch (e) { avisar('Erro: ' + e.message); } calOcupado.value = false;
    }
    async function calAgora() { calOcupado.value = true; await sincronizarCalendar({ interativo: true, forcar: true }); calOcupado.value = false; avisar(gcal.msg || 'Pronto'); }
    function desligarCal() { if (!confirm('Parar de enviar e ler a Google Agenda neste aparelho? (Os eventos já criados continuam na agenda “Organizador”; para removê-los, apague essa agenda no Google.)')) return; desativarCalendar(); avisar('Google Agenda desligada'); }
    const calUlt = computed(() => gcal.ultimo ? new Date(gcal.ultimo).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'nunca');
    const sec = ref(sessionStorage.getItem('cfgSec') || '');
    const irSec = (k) => { sec.value = k; sessionStorage.setItem('cfgSec', k); window.scrollTo(0, 0); };
    const diasBk = computed(() => bkUlt.value ? Math.floor((Date.now() - new Date(bkUlt.value + 'T12:00:00')) / 864e5) : null);
    const secoes = computed(() => [
      { k: 'sync', n: 'Sincronização', ic: '☁️', info: sync.conectado ? estadoTxt.value + ' · último ' + ultimoTxt.value : 'desconectado', st: sync.conectado ? (sync.estado === 'reconectar' || sync.estado === 'erro' ? 'alerta' : 'ok') : 'alerta' },
      { k: 'agenda', n: 'Google Agenda', ic: '📅', info: gcal.ativo ? 'conectada · último ' + calUlt.value : 'desligada', st: gcal.ativo ? (gcal.estado === 'reconectar' || gcal.estado === 'erro' ? 'alerta' : 'ok') : '' },
      { k: 'backup', n: 'Backup manual', ic: '💾', info: diasBk.value == null ? 'nunca feito' : diasBk.value === 0 ? 'feito hoje' : 'há ' + diasBk.value + ' dia(s)', st: diasBk.value == null || diasBk.value > 30 ? 'alerta' : 'ok' },
      { k: 'abas', n: 'Ajustes das abas', ic: '🧭', info: 'Rotina, Finanças e Compras', st: '' },
      { k: 'sobre', n: 'Sobre', ic: 'ℹ️', info: 'versão ' + VERSAO, st: '' }]);
    const tituloSec = computed(() => secoes.value.find((x) => x.k === sec.value)?.n || 'Configurações');
    const abrirAjustes = (aba) => { const k = { rotina: ['rotinaAjustes', '1'], financas: ['finAjAberto', '1'], compras: ['compAjAberto', '1'] }[aba]; sessionStorage.setItem(k[0], k[1]); emit('ir', aba); };
    // Recomeçar: apaga histórico anterior a hoje (Finanças fica)
    async function recomecar() {
      const n = await LP.contar();
      const ok = await confirmar({ titulo: 'Apagar histórico anterior a hoje?', ok: 'Apagar', perigo: true, texto: `• Rotina/Saúde: ${n.marc} marcações, ${n.agua} registros de água, ${n.sono} de sono\n• Duolingo: dias marcados (a ofensiva atual é mantida)\n• Compras: histórico de consumo, ${n.precos} preços de mercado, ${n.comprados} itens comprados da lista (saldos ficam)\n• Lua: ${n.lua} passeios/refeições\n\nFinanças, atividades, itens, estudos e treinos NÃO são apagados. Não dá para desfazer — baixe um backup antes.` });
      if (!ok) return;
      const of = await LP.limparAntesDeHoje(); avisar('Histórico apagado · ofensiva ' + of);
    }
    return { recomecar, sec, irSec, secoes, tituloSec, abrirAjustes, gcal, calOcupado, ligarCal, calAgora, desligarCal, calUlt, bkUlt, bk, baixar, escolherArquivo, restaurar, fmtData, inicioData, salvarInicio, ID_FIXO, persistente, VERSAO, sync, clientId, ocupado, pergunta, ligar, escolher, agora, sair, ultimoTxt, estadoTxt };
  },
  template: `
  <section class="pilha cfg">
    <button v-if="sec" class="btn-voltar" @click="irSec('')">‹ Configurações</button>
    <div v-if="sec" class="cfg-cab"><b>{{ tituloSec }}</b></div>

    <div v-if="!sec" class="cfg-pag">
      <button v-for="x in secoes" :key="x.k" class="cfg-it" @click="irSec(x.k)"><span class="cfg-ic">{{ x.ic }}</span><span class="cfg-t"><b>{{ x.n }}</b><small :class="{ 'cfg-al': x.st==='alerta', 'cfg-ok': x.st==='ok' }">{{ x.st==='alerta' ? '● ' : x.st==='ok' ? '✓ ' : '' }}{{ x.info }}</small></span><span class="cfg-s">›</span></button>
    </div>

    <template v-else-if="sec==='sync'">
      <div v-if="!sync.conectado" class="cfg-pag pilha">
        <label v-if="!ID_FIXO" class="campo">ID do cliente Google <input v-model="clientId" placeholder="xxxx.apps.googleusercontent.com" autocomplete="off"></label>
        <button class="btn primario" :disabled="ocupado" @click="ligar">{{ ocupado ? 'Conectando…' : 'Conectar ao Google' }}</button>
        <p class="dica">Os dados ficam numa pasta oculta do seu Drive que só este app enxerga. Uma janela do Google vai pedir sua autorização.</p>
      </div>
      <div v-else class="cfg-pag pilha">
        <div class="cfg-l"><span>Estado</span><i></i><b>{{ estadoTxt }}</b></div>
        <div class="cfg-l"><span>Última sincronização</span><i></i><b>{{ ultimoTxt }}</b></div>
        <div class="acoes"><button class="btn" @click="sair">Desconectar</button><button class="btn primario" :disabled="sync.estado==='sincronizando'" @click="agora">Sincronizar agora</button></div>
        <p class="dica">Sincroniza sozinho ao abrir o app, ao voltar a internet e alguns segundos depois de cada alteração. A cada ~1 hora o Google pode pedir para reconectar (toque no aviso no topo).</p>
      </div>
    </template>

    <div v-else-if="sec==='agenda'" class="cfg-pag pilha">
      <template v-if="!gcal.ativo">
        <p class="dica">Envia para uma agenda chamada “Organizador” no seu Google Agenda: compromissos, aniversários, contas e faturas (só nomes), assinaturas, entregas, devoluções, garantias, provas e prazos — com aviso no celular mesmo com o app fechado. Também mostra os eventos das suas outras agendas na Agenda do app.</p>
        <button class="btn primario" :disabled="calOcupado" @click="ligarCal">{{ calOcupado ? 'Conectando…' : 'Conectar Google Agenda' }}</button>
      </template>
      <template v-else>
        <div class="cfg-l"><span>Estado</span><i></i><b>{{ ({ ok: '✓ Conectada', sincronizando: 'Sincronizando…', reconectar: 'Reconectar', erro: 'Erro', offline: 'Offline' })[gcal.estado] || 'Conectada' }}</b></div>
        <div class="cfg-l"><span>Última atualização</span><i></i><b>{{ calUlt }}</b></div>
        <p v-if="gcal.msg" class="dica">{{ gcal.msg }}</p>
        <div class="acoes"><button class="btn" @click="desligarCal">Desligar</button><button class="btn primario" :disabled="calOcupado" @click="calAgora">Sincronizar agenda agora</button></div>
        <p class="dica">Atualiza sozinha ao abrir o app e a cada 30 min. Avisos: contas/entregas na véspera e no dia às 9h; compromissos 1 dia e 1 h antes.</p>
      </template>
    </div>

    <div v-else-if="sec==='backup'" class="cfg-pag pilha">
      <div class="cfg-l"><span>Último backup neste aparelho</span><i></i><b>{{ fmtData(bkUlt) }}</b></div>
      <button class="btn primario" @click="baixar">Baixar backup agora</button>
      <label class="btn btn-arquivo">Restaurar de um arquivo…<input type="file" accept=".json,application/json" @change="escolherArquivo"></label>
      <p class="dica">O arquivo tem TODOS os seus dados. Finanças vai cifrada (só abre com a sua senha ou a chave de recuperação); o resto vai legível: guarde em local seguro (ex.: uma pasta sua no Drive ou no PC) e não envie a ninguém. Lembrete no Início a cada 30 dias.</p>
      <div class="cfg-recomecar"><b>Recomeçar do zero</b><p class="dica">Apaga o histórico anterior a hoje de Rotina, Saúde, Duolingo, Compras e passeios/refeições da Lua. Finanças fica.</p><button class="btn perigo" @click="recomecar">Apagar histórico anterior a hoje…</button></div>
    </div>

    <div v-else-if="sec==='abas'" class="cfg-pag">
      <button class="cfg-it" @click="abrirAjustes('rotina')"><span class="cfg-ic" style="color:#7FB3FF">📋</span><span class="cfg-t"><b>Rotina</b><small>atividades, contagem e início da contagem</small></span><span class="cfg-s">›</span></button>
      <button class="cfg-it" @click="abrirAjustes('financas')"><span class="cfg-ic">💳</span><span class="cfg-t"><b>Finanças</b><small>contas, cartões, categorias, fixas, banco, segurança</small></span><span class="cfg-s">›</span></button>
      <button class="cfg-it" @click="abrirAjustes('compras')"><span class="cfg-ic">🛒</span><span class="cfg-t"><b>Compras</b><small>categorias, subcategorias e itens</small></span><span class="cfg-s">›</span></button>
    </div>

    <div v-else class="cfg-pag pilha">
      <div class="cfg-l"><span>Versão</span><i></i><b>{{ VERSAO }}</b></div>
      <div class="cfg-l"><span>Armazenamento persistente</span><i></i><b>{{ persistente }}</b></div>
      <p class="dica">Organizador pessoal · funciona offline · dados no seu aparelho e no seu Google Drive.</p>
    </div>

    <Modal v-if="bk" titulo="Restaurar backup" @fechar="bk=null">
      <p>Arquivo de {{ fmtData(bk.geradoEm.slice(0,10)) }} com {{ bk.total }} registros.</p>
      <button class="btn primario largo" @click="restaurar('juntar')">Juntar com os dados atuais (seguro)</button>
      <button class="btn perigo largo" @click="restaurar('substituir')">Substituir tudo pelos dados do arquivo</button>
      <p class="dica">“Juntar” só acrescenta o que falta e atualiza o que for mais recente no arquivo; nada é apagado. Com a sincronização ligada, o resultado vai para o Drive em seguida.</p>
      <div class="acoes"><button class="btn" @click="bk=null">Cancelar</button></div>
    </Modal>

    <Modal v-if="pergunta" titulo="Já existem dados neste aparelho e na nuvem" @fechar="pergunta=false">
      <p>O que fazer com os dados deste aparelho?</p>
      <button class="btn primario largo" @click="escolher('nuvem')">Usar só os da nuvem (apaga os deste aparelho)</button>
      <button class="btn largo" @click="escolher('juntar')">Juntar os dois</button>
      <p class="dica">Recomendado: “usar só os da nuvem” se este é o seu segundo aparelho. “Juntar” pode duplicar atividades cadastradas nos dois.</p>
    </Modal>
  </section>`
};
