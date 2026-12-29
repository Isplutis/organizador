// Mais / Configurações: atalhos, sincronização com o Google Drive, sobre.
import { icone } from '../icones.js';
import { ref, reactive, computed, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, agora as agoraISO } from '../db.js';
import { avisar, confirmar, Modal } from '../ui.js';
import * as LP from '../servicos/limpeza-servico.js';
import * as B from '../servicos/backup-servico.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import * as F from '../servicos/fin-servico.js';
import Notificacoes from './notificacoes.js';
import { AjCab, salvo } from './aj-ui.js';
import { inscrito as notifInscrito } from '../servicos/notif-servico.js';
import { sync, conectar, resolverPrimeira, desconectar, sincronizar, carregarLogin, ID_FIXO } from '../sync.js';

export const VERSAO = '2.61.0';

export default {
  components: { Modal, Notificacoes, AjCab },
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
    async function sair() { if (await confirmar({ titulo: 'Desconectar deste aparelho?', texto: 'Os dados continuam aqui e no Drive.', ok: 'Desconectar' })) desconectar(); }
    const ultimoTxt = computed(() => sync.ultimo ? new Date(sync.ultimo).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'nunca');
    const estadoTxt = computed(() => ({ ok: 'Sincronizado', sincronizando: 'Sincronizando…', reconectar: 'Precisa reconectar ao Google', offline: 'Sem internet — sincroniza quando voltar', erro: 'Erro: ' + sync.msg, desconectado: 'Desconectado' })[sync.estado]);
    // Início da contagem da rotina
    const inicioCont = vivo(() => db.meta.get('inicioContagem'), null);
    const inicioData = ref('');
    watch(inicioCont, (v) => { inicioData.value = v?.data || ''; }, { immediate: true });
    async function salvarInicio() {
      await db.meta.put({ chave: 'inicioContagem', data: inicioData.value || '', atualizadoEm: agoraISO() });
      salvo(); avisar(inicioData.value ? 'Contagem começa em ' + inicioData.value.split('-').reverse().join('/') : 'Contagem sem data de início');
    }
    // Backup manual
    const bkUlt = ref(B.ultimoBackup());
    const bk = ref(null); // resumo do arquivo lido
    let bkDados = null;   // dados brutos (fora do Vue: o IndexedDB não aceita objetos reativos)
    async function baixar() { const n = await B.baixarBackup(); bkUlt.value = B.ultimoBackup(); avisar(`Backup baixado (${n} registros). Guarde o arquivo em local seguro.`); }
    async function escolherArquivo(e) {
      const f = e.target.files?.[0]; e.target.value = '';
      if (!f) return;
      try { const r = await B.lerArquivo(f); bkDados = r.dados; bk.value = { total: r.total, geradoEm: r.geradoEm, parcial: r.parcial }; } catch (err) { avisar('Não foi possível ler: ' + err.message); }
    }
    async function restaurar(modo) {
      if (modo === 'substituir' && !(await confirmar({ titulo: 'Substituir tudo?', texto: 'Apaga os dados atuais e coloca os do arquivo, neste aparelho e, na próxima sincronização, nos outros também.', ok: 'Apagar e substituir', perigo: true }))) return;
      try { await B.restaurar(bkDados, modo); avisar(modo === 'substituir' ? 'Dados substituídos pelo backup' : 'Backup juntado aos dados atuais'); }
      catch (err) { avisar('Erro ao restaurar: ' + err.message); }
      bk.value = null; bkDados = null;
    }
    const fmtData = (s) => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : 'nunca';
    const sec = ref(sessionStorage.getItem('cfgSec') || '');
    const irSec = (k) => { sec.value = k; sessionStorage.setItem('cfgSec', k); window.scrollTo(0, 0); };
    const diasBk = computed(() => bkUlt.value ? Math.floor((Date.now() - new Date(bkUlt.value + 'T12:00:00')) / 864e5) : null);
    const secoes = computed(() => [
      { k: 'sync', n: 'Sincronização', ic: 'nuvem', info: sync.conectado ? estadoTxt.value + ' · último ' + ultimoTxt.value : 'desconectado', st: sync.conectado ? (sync.estado === 'reconectar' || sync.estado === 'erro' ? 'alerta' : 'ok') : 'alerta' },
      { k: 'backup', n: 'Backup manual', ic: 'disco', info: diasBk.value == null ? 'nunca feito' : diasBk.value === 0 ? 'feito hoje' : 'há ' + diasBk.value + ' dia(s)', st: diasBk.value == null || diasBk.value > 30 ? 'alerta' : 'ok' },
      { k: 'notif', n: 'Notificações', ic: 'sino', info: notifInscrito() ? 'ativas neste aparelho · lembretes e horários' : 'desligadas neste aparelho', st: notifInscrito() ? 'ok' : '' },
      { k: 'inicio', n: 'Início e limpeza', ic: 'calendario', info: inicioData.value ? 'contagem começa em ' + inicioData.value.split('-').reverse().join('/') + ' · apagar histórico' : 'sem data de início · apagar histórico', st: '' },
      { k: 'abas', n: 'Ajustes das áreas', ic: 'bussola', info: 'Jornada, Mochila, Rotina, Finanças, Compras, Lua, Casa, Xadrez', st: '' },
      { k: 'sobre', n: 'Sobre', ic: 'info', info: 'versão ' + VERSAO, st: '' }]);
    const tituloSec = computed(() => secoes.value.find((x) => x.k === sec.value)?.n || 'Configurações');
    // Ajustes de todas as áreas num lugar só: cada item abre a tela de ajustes da própria área
    const AJ = { radio: ['radioAba', 'gerenciar', 'radio'], futebol: ['futAba', 'ajustes', 'futebol'], rotina: ['rotinaAjustes', '1', 'rotina'], financas: ['finAjAberto', '1', 'financas'], compras: ['compAjAberto', '1', 'compras'], lua: ['luaAj', '1', 'lua'], casa: ['casaAj', '1', 'casa'], jornada: ['jogoCfg', '1', 'refugio'], mochila: ['arOrg', '1', 'areas'], xadrez: ['duoChessCfg', '1', 'xadrez'] };
    const AJ_LISTA = [ // v2.19.0: as 10 áreas direto na tela de Ajustes
      ['jornada', 'Jornada', 'início, rotina de 2027, datas especiais', 'fogo'],
      ['mochila', 'Mochila', 'áreas visíveis', 'caixa'],
      ['rotina', 'Rotina', 'atividades, contagem e meu dia', 'calendario'],
      ['radio', 'Rádio', 'Chamados, Casa e Reserva', 'radio'],
      ['financas', 'Finanças', 'senha, digital e bloqueio', 'etiqueta'],
      ['compras', 'Compras', 'categorias e itens', 'caixa'],
      ['lua', 'Lua', 'perfil, passeios, refeições e remédios', 'pata'],
      ['casa', 'Casa', 'tarefas, frequências e pessoas', 'estrela'],
      ['futebol', 'Futebol', 'campeonatos', 'bola'],
      ['xadrez', 'Xadrez', 'usuário do Chess.com', 'alvo']];
    const abrirAjustes = (aba) => { const k = AJ[aba]; sessionStorage.setItem(k[0], k[1]); sessionStorage.setItem('ajDe', aba); emit('ir', k[2]); }; // ajDe: a página da área volta para Ajustes
    // Apagar histórico: data de corte + abas escolhidas; backup antes; confirmação digitando APAGAR
    const lp = reactive({ corte: hojeStr(), grupos: LP.GRUPOS.map((g) => g.k), n: {}, conf: false, txt: '', ocupado: false });
    watch(inicioCont, (v) => { if (v?.data) lp.corte = v.data; }, { immediate: true }); // sugere a data de início
    const fmtD = (s) => s ? s.split('-').reverse().join('/') : '';
    async function contarLp() { if (lp.corte) lp.n = await LP.contar(lp.corte); }
    watch(() => [lp.corte, sec.value], () => { if (sec.value === 'inicio') contarLp(); }, { immediate: true });
    const finAberta = computed(() => F.desbloqueadoRecente());
    const totalLp = computed(() => lp.grupos.reduce((a, k) => a + (lp.n[k] || 0), 0));
    const alternarLp = (k) => { lp.grupos = lp.grupos.includes(k) ? lp.grupos.filter((x) => x !== k) : [...lp.grupos, k]; };
    function pedirLimpeza() {
      if (!lp.corte || !lp.grupos.length) return avisar('Escolha a data e pelo menos uma aba');
      if (lp.grupos.some((k) => LP.GRUPOS.find((g) => g.k === k).cifra) && !finAberta.value) return avisar('Desbloqueie Finanças (abra a aba e digite a senha) para apagar Finanças');
      lp.txt = ''; lp.conf = true;
    }
    async function executarLimpeza() {
      if (lp.txt.trim().toUpperCase() !== 'APAGAR') return avisar('Digite APAGAR para confirmar');
      lp.ocupado = true;
      try {
        await baixar(); // backup automático antes
        const r = await LP.limpar(lp.corte, [...lp.grupos]);
        const tot = Object.values(r).reduce((a, x) => a + (x || 0), 0);
        lp.conf = false; avisar(`Histórico antes de ${fmtD(lp.corte)} apagado (${tot} registros). Backup baixado antes.`);
        await contarLp();
      } catch (e) { avisar(e.message); } finally { lp.ocupado = false; }
    }
    const antesDeFev = hojeStr() < '2027-02-01', verComeco = () => window.dispatchEvent(new CustomEvent('ver-comeco-2027'));
    return { antesDeFev, verComeco, AJ_LISTA, icone, lp, GRUPOS: LP.GRUPOS, fmtD, finAberta, totalLp, alternarLp, pedirLimpeza, executarLimpeza, sec, irSec, secoes, tituloSec, abrirAjustes, bkUlt, bk, baixar, escolherArquivo, restaurar, fmtData, inicioData, salvarInicio, ID_FIXO, persistente, VERSAO, sync, clientId, ocupado, pergunta, ligar, escolher, agora, sair, ultimoTxt, estadoTxt };
  },
  template: `
  <section class="pilha cfg ap">
    <template v-if="!sec">
      <header class="ap-cab"><span>AJUSTES · OFICINA DO RÁDIO</span><h2>Ajustes</h2><p>{{ sync.conectado ? 'Sincronizado com o Drive' : 'Tudo salvo neste aparelho' }} · versão {{ VERSAO }}</p></header>
      <section class="ap-sec"><h3>Dados</h3><div class="ap-card">
        <button v-for="x in secoes.slice(0, 2)" :key="x.k" class="ap-l" @click="irSec(x.k)"><span class="ap-ic" v-html="icone(x.ic, 18)"></span><span class="ap-t"><b>{{ x.n }}</b><small :class="{ 'ap-al': x.st==='alerta', 'ap-ok': x.st==='ok' }">{{ x.info }}</small></span><span class="ap-ch">›</span></button>
      </div></section>
      <section class="ap-sec"><h3>Este aparelho</h3><div class="ap-card">
        <button class="ap-l" @click="irSec('notif')"><span class="ap-ic" v-html="icone('sino', 18)"></span><span class="ap-t"><b>Notificações</b><small>{{ secoes[2].info }}</small></span><span class="ap-ch">›</span></button>
        <button class="ap-l" @click="irSec('inicio')"><span class="ap-ic" v-html="icone('calendario', 18)"></span><span class="ap-t"><b>Início e limpeza</b><small>{{ secoes[3].info }}</small></span><span class="ap-ch">›</span></button>
      </div></section>
      <section class="ap-sec"><h3>Áreas</h3><div class="ap-card">
        <button v-for="a in AJ_LISTA" :key="a[0]" class="ap-l" @click="abrirAjustes(a[0])"><span class="ap-ic" v-html="icone(a[3], 18)"></span><span class="ap-t"><b>{{ a[1] }}</b><small>{{ a[2] }}</small></span><span class="ap-ch">›</span></button>
      </div></section>
      <section class="ap-sec"><h3>Sobre</h3><div class="ap-card">
        <button class="ap-l" @click="irSec('sobre')"><span class="ap-ic" v-html="icone('info', 18)"></span><span class="ap-t"><b>Sobre o app</b></span><span class="ap-v">v{{ VERSAO }}</span><span class="ap-ch">›</span></button>
      </div></section>
    </template>
    <AjCab v-else :titulo="tituloSec" area="OFICINA DO RÁDIO" @voltar="irSec('')"></AjCab>

    <template v-if="sec==='sync'">
      <section v-if="!sync.conectado" class="ap-sec"><h3>Google Drive</h3>
        <div class="ap-card">
          <label v-if="!ID_FIXO" class="ap-l"><span class="ap-t"><b>ID do cliente Google</b></span><input v-model="clientId" placeholder="xxxx.apps.googleusercontent.com" autocomplete="off"></label>
          <button class="ap-l ap-acao" :disabled="ocupado" @click="ligar">{{ ocupado ? 'Conectando…' : 'Conectar ao Google' }}</button>
        </div>
        <p class="ap-nota">Os dados ficam numa pasta oculta do seu Drive que só este app enxerga. Uma janela do Google vai pedir sua autorização.</p>
      </section>
      <section v-else class="ap-sec"><h3>Google Drive</h3>
        <div class="ap-card">
          <div class="ap-l"><span class="ap-t"><b>Estado</b></span><span class="ap-v">{{ estadoTxt }}</span></div>
          <div class="ap-l"><span class="ap-t"><b>Última sincronização</b></span><span class="ap-v">{{ ultimoTxt }}</span></div>
          <button class="ap-l ap-acao" :disabled="sync.estado==='sincronizando'" @click="agora">Sincronizar agora</button>
          <button class="ap-l ap-perigo" @click="sair">Desconectar deste aparelho</button>
        </div>
        <p class="ap-nota">Sincroniza sozinho ao abrir o app, ao voltar a internet e alguns segundos depois de cada alteração. A cada ~1 hora o Google pode pedir para reconectar (toque no aviso no topo).</p>
      </section>
    </template>

    <Notificacoes v-else-if="sec==='notif'" @ir="$emit('ir', $event)"/>
    <section v-else-if="sec==='backup'" class="ap-sec"><h3>Backup</h3>
      <div class="ap-card">
        <div class="ap-l"><span class="ap-t"><b>Último backup neste aparelho</b></span><span class="ap-v">{{ fmtData(bkUlt) }}</span></div>
        <button class="ap-l ap-acao" @click="baixar">Baixar backup agora</button>
        <label class="ap-l ap-acao btn-arquivo">Restaurar de um arquivo…<input type="file" accept=".json,application/json" @change="escolherArquivo"></label>
      </div>
      <p class="ap-nota">O arquivo tem TODOS os seus dados. Finanças vai cifrada (só abre com a sua senha ou a chave de recuperação); o resto vai legível: guarde em local seguro e não envie a ninguém.</p>
    </section>

    <template v-else-if="sec==='inicio'">
      <section class="ap-sec"><h3>Início da contagem</h3>
        <div class="ap-card"><label class="ap-l"><span class="ap-t"><b>O app passa a valer em</b></span><input type="date" v-model="inicioData" @change="salvarInicio"></label></div>
        <p class="ap-nota">Vale para tudo: Rotina, Constância, Início, metas e sequência. Antes dessa data é período de teste: dá para marcar tudo, mas não conta nos percentuais.</p>
      </section>
      <section v-if="antesDeFev" class="ap-sec"><h3>Começar 2027</h3>
        <div class="ap-card"><button class="ap-l ap-acao" @click="verComeco">Ver o que sai e o que fica em 01/01/2027…</button></div>
        <p class="ap-nota">A tela aparece sozinha na primeira abertura de 2027 e pede sua confirmação antes de apagar.</p>
      </section>
      <section class="ap-sec"><h3>Apagar histórico</h3>
        <div class="ap-card">
          <label class="ap-l"><span class="ap-t"><b>Apagar o que aconteceu antes de</b></span><input type="date" v-model="lp.corte"></label>
          <label v-for="g in GRUPOS" :key="g.k" class="ap-l" :class="{ off: !lp.grupos.includes(g.k) }">
            <span class="ap-t"><b>{{ g.n }} · {{ lp.n[g.k] ?? '…' }}</b><small>{{ g.d }}</small><small v-if="g.cifra && !finAberta" class="ap-al">Finanças bloqueada: abra Finanças e digite a senha antes.</small></span>
            <span class="ap-sw"><input type="checkbox" :checked="lp.grupos.includes(g.k)" @change="alternarLp(g.k)" :aria-label="'Incluir ' + g.n"><i></i></span>
          </label>
          <button class="ap-l ap-perigo" :disabled="!totalLp" @click="pedirLimpeza">Apagar {{ totalLp }} registro(s) antes de {{ fmtD(lp.corte) }}…</button>
        </div>
        <p class="ap-nota">Nunca são apagados: atividades da Rotina, tarefas da Casa, itens e categorias de Compras, plano, saldos, cartões, categorias e contas cadastradas de Finanças, perfil e planos da Lua, cursos, metas e hobbies. Um backup é baixado automaticamente antes.</p>
      </section>
    </template>

    <section v-else-if="sec" class="ap-sec"><h3>Este app</h3>
      <div class="ap-card">
        <div class="ap-l"><span class="ap-t"><b>Versão</b></span><span class="ap-v">{{ VERSAO }}</span></div>
        <div class="ap-l"><span class="ap-t"><b>Armazenamento persistente</b></span><span class="ap-v">{{ persistente }}</span></div>
      </div>
      <p class="ap-nota">Organizador pessoal · funciona offline · dados no seu aparelho e no seu Google Drive.</p>
    </section>

    <Modal v-if="lp.conf" titulo="Confirmar exclusão" @fechar="lp.conf=false">
      <p>Vai apagar <b>{{ totalLp }}</b> registro(s) de antes de <b>{{ fmtD(lp.corte) }}</b> em: {{ GRUPOS.filter((g) => lp.grupos.includes(g.k)).map((g) => g.n).join(', ') }}.</p>
      <p class="dica ajuda">Primeiro um backup completo é baixado neste aparelho. Depois disso não há como desfazer pelo app (só restaurando o backup).</p>
      <label class="campo">Digite APAGAR para confirmar <input v-model="lp.txt" autocomplete="off" autocapitalize="characters"></label>
      <div class="acoes"><button class="btn" @click="lp.conf=false">Cancelar</button><button class="btn perigo" :disabled="lp.ocupado || lp.txt.trim().toUpperCase() !== 'APAGAR'" @click="executarLimpeza">{{ lp.ocupado ? 'Apagando…' : 'Apagar' }}</button></div>
    </Modal>

    <Modal v-if="bk" titulo="Restaurar backup" @fechar="bk=null">
      <p>Arquivo de {{ fmtData(bk.geradoEm.slice(0,10)) }} com {{ bk.total }} registros.</p>
      <button class="btn primario largo" @click="restaurar('juntar')">Juntar com os dados atuais (seguro)</button>
      <button v-if="!bk.parcial" class="btn perigo largo" @click="restaurar('substituir')">Substituir tudo pelos dados do arquivo</button>
      <p class="dica ajuda">“Juntar” só acrescenta o que falta e atualiza o que for mais recente no arquivo; nada é apagado. Com a sincronização ligada, o resultado vai para o Drive em seguida.</p>
      <div class="acoes"><button class="btn" @click="bk=null">Cancelar</button></div>
    </Modal>

    <Modal v-if="pergunta" titulo="Já existem dados neste aparelho e na nuvem" @fechar="pergunta=false">
      <p>O que fazer com os dados deste aparelho?</p>
      <button class="btn primario largo" @click="escolher('nuvem')">Usar só os da nuvem (apaga os deste aparelho)</button>
      <button class="btn largo" @click="escolher('juntar')">Juntar os dois</button>
      <p class="dica ajuda">Recomendado: “usar só os da nuvem” se este é o seu segundo aparelho. “Juntar” pode duplicar atividades cadastradas nos dois.</p>
    </Modal>
  </section>`
};
