// Estrutura do app: navegação, módulos e aviso rápido.
import { createApp, ref, computed, watch, nextTick } from '../lib/vue.esm-browser.prod.js';
import { instalarDicas } from './dica-grafico.js';
import { instalarDicasSomem } from './dicas.js';
import { ui, Confirmacao, Checagem } from './ui.js';
import { sync, iniciarSync, sincronizar } from './sync.js';
import { ajustesUnicos } from './servicos/migracoes.js';
import Busca from './modulos/busca.js';
import Financas from './modulos/financas.js';
import Saude from './modulos/saude.js';
import Config, { VERSAO } from './modulos/config.js';
import { db } from './db.js';
import Rotina from './modulos/rotina.js';
import Estudos from './modulos/estudos.js';
import { Detox } from './modulos/diario-detox.js';
import CronFlutuante from './modulos/cron-flutuante.js';
import Lua from './modulos/lua.js';
import Viagens from './modulos/viagens.js';
import Trabalho from './modulos/trabalho.js';
import Futebol from './modulos/futebol.js';
import Clima from './modulos/clima.js';
import Lore from './modulos/lore.js';
import Momentos from './jogo/momentos.js';
import Splash from './modulos/splash.js';
import Casa from './modulos/casa.js';
import LuaFlutuante from './modulos/lua-flutuante.js';
import DiaPlano from './modulos/dia-plano.js';
import DiaRevisao from './modulos/dia-revisao.js';
import CasaDuplicadas from './modulos/casa-duplicadas.js';
import AvisosTopo from './modulos/avisos-topo.js';
import Comeco2027 from './modulos/comeco-2027.js';
import { TelaRefugio, TelaRadio } from './jogo/telas.js';
import Mapa from './jogo/mapa.js';
import { garantirChamadosNovos } from './jogo/chamados-servico.js';
import Ficha from './jogo/ficha.js';
import Taverna from './jogo/taverna.js';
import Areas from './modulos/areas.js';
import { cena, imagemDaCena, etiquetas, ehAba, dicaDoDia, poseDaLua } from './jogo/cena.js';
import Lavinia from './modulos/lavinia.js';
import { periodo } from './modulos/abertura.js';
import { garantirAgua, migracoes, hojeStr } from './servicos/rotina-servico.js';
import { garantirEstudos } from './servicos/estudos-servico.js';
import { garantirFinancas } from './servicos/fin-servico.js';
import { garantirCasa } from './servicos/casa-servico.js';
import NoJogo from './modulos/no-jogo.js';
import Treino from './modulos/treino.js';
import * as LUA from './servicos/lua-servico.js';
import { iniciarCripto } from './servicos/cripto-servico.js';
import { iniciarNotificacoes } from './servicos/notif-servico.js';


// Para adicionar um módulo: importe-o e inclua uma linha aqui.
// jogo: nome da área no jogo (aparece pequeno acima do título). preset: sub-aba aberta ao entrar pela grade do Mais.
// Barra de baixo (05/12): só o jogo. Todo o resto mora em Mais (grade de áreas).
const MODULOS = {
  refugio:    { titulo: 'O Refúgio', jogo: 'Depois da Queda', comp: TelaRefugio, nav: true },
  radio:      { titulo: 'Rádio', jogo: 'Canal 7 · Chamados', comp: TelaRadio, nav: true },
  mapa:       { titulo: 'Mapa', jogo: 'A jornada até o Farol', comp: Mapa, nav: true },
  taverna:    { titulo: 'Taverna', jogo: 'Posto de troca · Tião Retrovisor', comp: Taverna, nav: true },
  ficha:      { titulo: 'Ficha', jogo: 'Sobrevivente', comp: Ficha, nav: true },
  areas:      { titulo: 'Mochila', jogo: 'Fora do jogo', comp: Areas, nav: true },
  rotina:     { titulo: 'Rotina', jogo: 'Escala de turnos', comp: Rotina },
  detox:      { titulo: 'Detox', jogo: 'Sem recaídas', comp: Detox }, // v2.21.0: o Diário saiu, o Detox virou área
  cursos:     { titulo: 'Cursos', jogo: 'Biblioteca da torre', comp: Estudos, props: { fixa: 'cursos' } },
  pos:        { titulo: 'Pós', jogo: 'Academia do Farol', comp: Estudos, props: { fixa: 'pos' } },
  alemao:     { titulo: 'Alemão', jogo: 'Frequência estrangeira', comp: Estudos, props: { fixa: 'duo', duoFoco: 'alemao' } },
  xadrez:     { titulo: 'Xadrez', jogo: 'Lances do Seu Tomás', comp: Estudos, props: { fixa: 'duo', duoFoco: 'xadrez' } },
  metas:      { titulo: 'Metas', jogo: 'Juramentos', comp: Ficha, props: { aba: 'jur' } }, // v2.32.0: Metas mora na Ficha
  hobbies:    { titulo: 'Hobbies', jogo: 'Projetor da vila', comp: Estudos, props: { fixa: 'leit' } },
  estudos:    { titulo: 'Estudos', jogo: 'Registro do sobrevivente', comp: Estudos }, // módulo completo (busca, cronômetro e endereços antigos)
  saude:      { titulo: 'Saúde', jogo: 'Enfermaria', comp: Saude }, // Água e Sono
  treino:     { titulo: 'Treino', jogo: 'Campo de treino', comp: Treino },
  lua:        { titulo: 'Lua', jogo: 'Canil da Farejadora', comp: Lua }, // pet: passeios, saúde, rotina, vet
  lore:       { titulo: 'Lore', jogo: 'Logbook do batedor', comp: Lore }, // tudo o que foi desbloqueado, para reler
  trabalho:   { titulo: 'Trabalho', jogo: 'Oficina do Posto', comp: Trabalho }, // tarefas, missões do dia, foco, semana
  clima:      { titulo: 'Clima', jogo: 'Céu do Vale', comp: Clima }, // v2.10.0: previsão pelo GPS (Open-Meteo)
  futebol:    { titulo: 'Futebol', jogo: 'Rádio esportivo do Vale', comp: Futebol }, // v2.9.0: jogos ao vivo (ESPN), tabelas
  viagens:    { titulo: 'Viagens', jogo: 'Rumo ao mar', comp: Viagens }, // globo, roteiro, mala, orçamento, SOS
  lavinia:    { titulo: 'Lavinia', jogo: 'Só para você', comp: Lavinia }, // v2.24.0
  casa:       { titulo: 'Casa', jogo: 'Manutenção do Refúgio', comp: Casa }, // v2.31.0
  financas:   { titulo: 'Finanças', jogo: 'Posto de troca', comp: Financas },
  compras:    { titulo: 'Compras', jogo: 'Posto de troca', comp: Financas, preset: ['finAba', 'compras'] }, // Compras mora em Finanças (Fase 3)
  estoque:    { titulo: 'Compras', jogo: 'Posto de troca', comp: Financas, preset: ['finAba', 'compras'] },  // endereço antigo
  mais:       { titulo: 'Ajustes', jogo: 'Oficina do rádio', comp: Config }
};
const ALIAS = { inicio: 'refugio', estudar: 'pos', resumo: 'refugio', evolucao: 'pos', diario: 'detox' }; // v2.21.0: Evolução e Diário removidos // Resumo removido em 06/12 (pedido dele); nada foi apagado // endereços antigos

const ICONE_NAV = { refugio: 'refugio', radio: 'radio', mapa: 'mapa', taverna: 'taverna', ficha: 'ficha', areas: 'mochila' }; // img/ui/ic-*.png

const App = {
  components: { Splash, Momentos, NoJogo, Busca, Confirmacao, Checagem, CronFlutuante, LuaFlutuante, DiaPlano, DiaRevisao, CasaDuplicadas, AvisosTopo, Comeco2027 },
  setup() {
    const rota = (k) => ALIAS[k] || k;
    const inicial = rota(location.hash.slice(1));
    const preset = (k) => { const p = MODULOS[k]?.preset; if (p) sessionStorage.setItem(p[0], p[1]); };
    const aba = ref(MODULOS[inicial] ? inicial : 'refugio'); preset(aba.value);
    const ir = (k) => { k = rota(k); if (!MODULOS[k]) return; preset(k); aba.value = k; location.hash = k; window.scrollTo(0, 0); };
    window.addEventListener('hashchange', () => { const k = rota(location.hash.slice(1)); if (MODULOS[k] && k !== aba.value) { preset(k); aba.value = k; } });
    const NOMES_NAV = { refugio: 'Refúgio', radio: 'Rádio', mapa: 'Mapa', taverna: 'Taverna', ficha: 'Ficha', areas: 'Mochila' };
    const menu = Object.entries(MODULOS).filter(([, m]) => m.nav).map(([k]) => ({ k, nome: NOMES_NAV[k], ic: 'ic-' + ICONE_NAV[k] }));
    const navAtiva = computed(() => (MODULOS[aba.value]?.nav ? aba.value : 'areas'));
    const pendRadio = ref(0); window.addEventListener('radio-pendentes', (e) => { pendRadio.value = e.detail || 0; });
    const atual = computed(() => MODULOS[aba.value]);
    // áreas que usam o módulo Estudos (Pós, Cursos, Alemão, Xadrez, Metas, Hobbies) herdam o tema de Estudos
    const classeTela = computed(() => ['tela-' + aba.value, atual.value?.comp === Estudos && aba.value !== 'estudos' ? 'tela-estudos' : '']);
    const online = ref(navigator.onLine);
    addEventListener('online', () => { online.value = true; });
    addEventListener('offline', () => { online.value = false; });
    const selo = computed(() => {
      if (!online.value) return { txt: 'Offline', cls: 'off' };
      const e = sync.estado;
      if (e === 'sincronizando') return { txt: 'Sincronizando…', cls: '' };
      if (e === 'ok') return { txt: '✓ Sincronizado', cls: '' };
      if (e === 'reconectar') return { txt: 'Reconectar Google', cls: 'off', acao: true };
      if (e === 'erro') return { txt: 'Erro na sincronização', cls: 'off' };
      return { txt: 'Online', cls: '' };
    });
    const clicarSelo = () => { if (selo.value.acao) sincronizar({ interativo: true }); else ir('mais'); };
    const buscaAberta = ref(false), recarga = ref(0);
    const irBusca = (k) => { recarga.value++; ir(k); }; // recria a tela para aplicar a aba escolhida
    const comeco = ref(false); // "Começar 2027" aberta: as telas de momento esperam
    // tela de abertura simples (v2.2): uma vez por sessão, ao abrir o app do zero
    const splash = ref((() => { try { if (sessionStorage.getItem('splashVisto')) return false; sessionStorage.setItem('splashVisto', '1'); return true; } catch { return false; } })());
    const minAgora = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
    const horaAgora = () => new Date().toTimeString().slice(0, 5);
    const perFundo = ref(periodo(minAgora())), hora = ref(horaAgora()); setInterval(() => { perFundo.value = periodo(minAgora()); hora.value = horaAgora(); }, 30000);
    // v2.37.0: a imagem da aba é o fundo da tela; o topo mostra as etiquetas e encolhe ao rolar
    const mqPc = matchMedia('(min-width: 900px)'), pc = ref(mqPc.matches); mqPc.addEventListener('change', (e) => { pc.value = e.matches; });
    const img = computed(() => imagemDaCena(aba.value, perFundo.value, pc.value));
    const tipoCena = computed(() => (aba.value === 'mapa' ? 'c-mapa' : ehAba(aba.value) ? 'c-' + aba.value + (cena.nivel === 'cerco' ? ' c-cerco' : '') : 'c-banner c-curta'));
    const chips = computed(() => etiquetas(aba.value, { periodo: perFundo.value, hora: hora.value, pendentes: pendRadio.value, sub: atual.value.jogo }));
    const titulo = computed(() => { if (aba.value !== 'refugio') return atual.value.titulo; const h = +hora.value.slice(0, 2); return (h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite') + ', Bernardo'; });
    const icTopo = computed(() => (navAtiva.value !== 'areas' || aba.value === 'areas' ? 'pxi ic-' + ICONE_NAV[navAtiva.value] : 'pxi ia-' + ({ compras: 'financas', estoque: 'financas', estudos: 'pos' }[aba.value] || aba.value)));
    const col = ref(false); addEventListener('scroll', () => { const c = scrollY > (col.value ? 12 : 40); if (c !== col.value) col.value = c; }, { passive: true });
    watch(aba, () => nextTick(() => { col.value = scrollY > 40; }));
    // a cena da região muda com a hora do dia (tinta por período) e com a região (data-regiao, definido pelo jogo)
    try { document.documentElement.dataset.regiao = localStorage.getItem('regiaoAtual') || '1'; } catch { /* ok */ }
    watch(perFundo, (p) => { document.documentElement.dataset.periodo = p; }, { immediate: true });
    return { img, tipoCena, chips, titulo, icTopo, col, pc, dica: dicaDoDia(), poseLua: computed(() => poseDaLua(perFundo.value)), splash, comeco, classeTela, perFundo, aba, ir, menu, navAtiva, pendRadio, atual, ui, online, selo, clicarSelo, buscaAberta, irBusca, recarga };
  },
  template: `
  <div class="fundo-app" :class="tipoCena" aria-hidden="true"><i :key="img" :style="{ backgroundImage: 'url(' + img + ')' }"></i></div>
  <Splash v-if="splash" @fim="splash = false"></Splash>
  <Momentos v-if="!splash && !comeco"></Momentos>
  <div class="casca">
    <nav class="menu" :class="{ col }" aria-label="Menu principal">
      <span class="marca">Depois da Queda</span>
      <button v-for="m in menu" :key="m.k" :data-k="m.k" :class="{ ativo: navAtiva===m.k }" @click="ir(m.k)" :aria-current="aba===m.k ? 'page' : null">
        <span class="m-ic"><span class="pxi" :class="m.ic" aria-hidden="true"></span><i v-if="m.k==='radio' && pendRadio" class="m-badge" :aria-label="pendRadio + ' Chamados pendentes'">{{ pendRadio }}</i></span><span class="m-nome">{{ m.nome }}</span>
      </button>
      <aside v-if="pc" class="m-lua"><img :src="'img/lua/' + poseLua + '.webp'" alt="A Lua"><span><b>Dica da Lua</b>{{ dica }}</span></aside>
    </nav>
    <div class="conteudo">
      <header class="topo" :class="{ col }">
        <div class="topo-tit"><h1><span v-if="aba !== 'refugio'" :class="icTopo" aria-hidden="true"></span><span>{{ titulo }}</span></h1>
          <div class="topo-chips"><span v-for="c in chips" :key="c">{{ c }}</span></div></div>
        <div class="topo-acoes">
          <button v-if="online || pc" class="selo" :class="selo.cls" @click="clicarSelo">{{ selo.txt }}</button>
          <button class="btn-engr" @click="buscaAberta=true" aria-label="Buscar"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg></button>
          <button class="btn-engr" @click="ir('mais')" aria-label="Ajustes"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button>
        </div>
      </header>
      <main :class="[classeTela, tipoCena]"><component :is="atual.comp" v-bind="atual.props || {}" :key="aba + recarga" @ir="ir"></component><NoJogo :key="'nj-' + aba" :area="aba"></NoJogo></main>
      <CronFlutuante v-if="aba!=='estudos'" @abrir="ir('estudos')"></CronFlutuante>
      <LuaFlutuante v-if="aba!=='lua'" @abrir="ir('lua')"></LuaFlutuante>
      <DiaPlano></DiaPlano>
      <DiaRevisao></DiaRevisao>
      <CasaDuplicadas></CasaDuplicadas>
      <AvisosTopo @ir="ir"></AvisosTopo>
      <Comeco2027 @aberto="comeco = $event" @ir="ir"></Comeco2027>
    </div>
    <Busca v-if="buscaAberta" @fechar="buscaAberta=false" @ir="irBusca"></Busca>
    <div v-if="ui.toast" class="toast" role="status">{{ ui.toast }}</div>
    <div v-if="!online" class="off-faixa" role="status"><img src="img/lua/curiosa.webp" alt=""><span>Sem internet. Tudo que você marcar fica salvo aqui e sincroniza quando a rede voltar.</span></div>
    <Confirmacao></Confirmacao>
    <Checagem></Checagem>
  </div>`
};

// Dados automáticos (ids fixos, não duplicam entre aparelhos)
iniciarCripto().then(garantirAgua).then(migracoes).then(garantirEstudos).then(garantirFinancas).then(garantirCasa).then(garantirChamadosNovos).then(() => db.meta.bulkDelete(['jogoCfg', 'jogoRevisao', 'jogoRiqueza'])).then(async () => { const c = await db.meta.get('luaCfg'); if (c) await LUA.garantirPasseio(); }).catch((e) => console.error(e));

instalarDicasSomem();
const app = createApp(App);
// Erros aparecem na tela (com botão copiar) para facilitar o diagnóstico
function mostrarErro(msg) {
  try {
    let el = document.getElementById('erro-app');
    if (!el) { el = document.createElement('div'); el.id = 'erro-app'; el.innerHTML = '<b>⚠ Erro no app</b><pre></pre><div><button data-a="c">Copiar</button><button data-a="x">Fechar</button></div>'; document.body.appendChild(el);
      el.addEventListener('click', (e) => { const a = e.target.dataset.a; if (a === 'x') el.remove(); if (a === 'c') navigator.clipboard?.writeText(el.querySelector('pre').textContent); }); }
    const pre = el.querySelector('pre'); pre.textContent = (pre.textContent ? pre.textContent + '\n' : '') + `[${VERSAO}] ${location.hash || '#'} · ${msg}`.slice(0, 600);
  } catch { /* nada */ }
}
app.config.errorHandler = (err, inst, info) => { console.error(err); mostrarErro(`${err?.message || err} · ${inst?.$options?.name || inst?.$options?.__name || ''} · ${info} · ${(err?.stack || '').split('\n').slice(1, 3).join(' | ').replace(/https?:\/\/[^/]+/g, '')}`); };
window.addEventListener('unhandledrejection', (e) => mostrarErro('promessa: ' + (e.reason?.message || e.reason)));
app.mount('#app');
instalarDicas();

// Pede ao navegador para não apagar os dados sozinho.
navigator.storage?.persist?.();

// Sincronização com o Google Drive
iniciarSync();
ajustesUnicos(); watch(() => sync.estado, (e) => { if (e === 'ok') ajustesUnicos(); }); // ajustes únicos de 07/12 (idempotentes)

// Virou o dia com o app aberto: as telas guardam o "hoje" de quando abriram, então o app recarrega na mesma tela.
// Espera se houver janela aberta ou campo em edição; se ficou 30 min ou mais em segundo plano, recarrega de qualquer jeito.
{
  const dia = hojeStr(); let saiu = 0;
  const ocupado = () => !!document.querySelector('[aria-modal="true"]') || document.body.style.overflow === 'hidden' || !!document.activeElement?.matches?.('input, textarea, select, [contenteditable]');
  const conferir = (forcar = false) => { if (document.visibilityState === 'visible' && hojeStr() !== dia && (forcar || !ocupado())) location.reload(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saiu = Date.now(); else conferir(!!saiu && Date.now() - saiu >= 30 * 60e3); });
  setInterval(() => conferir(), 30e3);
}

// Funcionamento offline
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
iniciarNotificacoes();
