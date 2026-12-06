// Estrutura do app: navegação, módulos e aviso rápido.
import { createApp, ref, computed } from '../lib/vue.esm-browser.prod.js';
import { instalarDicas } from './dica-grafico.js';
import { ui, Confirmacao } from './ui.js';
import { sync, iniciarSync, sincronizar } from './sync.js';
import Dashboard from './modulos/dashboard.js';
import Busca from './modulos/busca.js';
import Estoque from './modulos/estoque.js';
import Financas from './modulos/financas.js';
import Saude from './modulos/saude.js';
import Config, { VERSAO } from './modulos/config.js';
import { db } from './db.js';
import Rotina from './modulos/rotina.js';
import Estudos from './modulos/estudos.js';
import CronFlutuante from './modulos/cron-flutuante.js';
import Lua from './modulos/lua.js';
import Casa from './modulos/casa.js';
import LuaFlutuante from './modulos/lua-flutuante.js';
import DiaPlano from './modulos/dia-plano.js';
import DiaRevisao from './modulos/dia-revisao.js';
import CasaDuplicadas from './modulos/casa-duplicadas.js';
import { TelaRefugio, TelaRadio } from './jogo/telas.js';
import Mapa from './jogo/mapa.js';
import { Triagem, Reserva } from './jogo/triagem.js';
import { garantirChamadosNovos } from './jogo/chamados-servico.js';
import Ficha from './jogo/ficha.js';
import Areas, { EmBreve } from './modulos/areas.js';
import Abertura, { periodo } from './modulos/abertura.js';
import { garantirAgua, migracoes } from './servicos/rotina-servico.js';
import { garantirEstudos } from './servicos/estudos-servico.js';
import { garantirFinancas } from './servicos/fin-servico.js';
import { garantirCasa } from './servicos/casa-servico.js';
import * as LUA from './servicos/lua-servico.js';
import { iniciarCripto } from './servicos/cripto-servico.js';


// Para adicionar um módulo: importe-o e inclua uma linha aqui.
// jogo: nome da área no jogo (aparece pequeno acima do título). preset: sub-aba aberta ao entrar pela grade do Mais.
// Barra de baixo (05/12): só o jogo. Todo o resto mora em Mais (grade de áreas).
const MODULOS = {
  refugio:    { titulo: 'O Refúgio', jogo: 'Depois da Queda', comp: TelaRefugio, nav: true },
  radio:      { titulo: 'Rádio', jogo: 'Canal 7 · Chamados', comp: TelaRadio, nav: true },
  triagem:    { titulo: 'Triagem da Casa', jogo: 'Rádio · o que é seu agora', comp: Triagem, navDe: 'radio' },
  reserva:    { titulo: 'Reserva', jogo: 'Rádio · tarefas guardadas', comp: Reserva, navDe: 'radio' },
  mapa:       { titulo: 'Mapa', jogo: 'A jornada até o Farol', comp: Mapa, nav: true },
  ficha:      { titulo: 'Ficha', jogo: 'Sobrevivente', comp: Ficha, nav: true },
  areas:      { titulo: 'Mochila', jogo: 'Fora do jogo', comp: Areas, nav: true },
  resumo:     { titulo: 'Resumo', jogo: 'Mural da torre', comp: Dashboard },
  rotina:     { titulo: 'Rotina', jogo: 'Escala de turnos', comp: Rotina, props: { sem: 'diario' } },
  diario:     { titulo: 'Diário', jogo: 'Diário de bordo', comp: Rotina, props: { fixa: 'diario' } },
  evolucao:   { titulo: 'Evolução', jogo: 'Registro do sobrevivente', comp: Estudos, props: { fixa: 'ano' } }, // curva de aprendizagem e trilhas do ano
  cursos:     { titulo: 'Cursos', jogo: 'Biblioteca da torre', comp: Estudos, props: { fixa: 'cursos' } },
  pos:        { titulo: 'Pós', jogo: 'Academia do Farol', comp: Estudos, props: { fixa: 'pos' } },
  alemao:     { titulo: 'Alemão', jogo: 'Frequência estrangeira', comp: Estudos, props: { fixa: 'duo', duoFoco: 'alemao' } },
  xadrez:     { titulo: 'Xadrez', jogo: 'Lances do velho Tomé', comp: Estudos, props: { fixa: 'duo', duoFoco: 'xadrez' } },
  metas:      { titulo: 'Metas', jogo: 'Juramentos', comp: Estudos, props: { fixa: 'metas' } },
  hobbies:    { titulo: 'Hobbies', jogo: 'Projetor da vila', comp: Estudos, props: { fixa: 'leit' } },
  estudos:    { titulo: 'Evolução', jogo: 'Registro do sobrevivente', comp: Estudos }, // módulo completo (busca e endereços antigos)
  saude:      { titulo: 'Saúde', jogo: 'Enfermaria', comp: Saude }, // Água e Sono
  treino:     { titulo: 'Treino', jogo: 'Campo de treino', comp: EmBreve('treino') },
  lua:        { titulo: 'Lua', jogo: 'Canil da Farejadora', comp: Lua }, // pet: passeios, saúde, rotina, vet
  viagens:    { titulo: 'Viagens', jogo: 'Rumo ao mar', comp: EmBreve('viagens') },
  casa:       { titulo: 'Casa', jogo: 'Tarefas do lar', comp: Casa }, // vira Chamados na Fase 2
  financas:   { titulo: 'Finanças', jogo: 'Posto de troca', comp: Financas },
  compras:    { titulo: 'Compras', jogo: 'Despensa', comp: Estoque }, // abas: Estoque | Lista | Categorias (entra em Finanças na Fase 3)
  estoque:    { titulo: 'Compras', jogo: 'Despensa', comp: Estoque },            // endereço antigo
  mais:       { titulo: 'Ajustes', jogo: 'Oficina do rádio', comp: Config }
};
const ALIAS = { inicio: 'refugio', estudar: 'evolucao' }; // endereços antigos

const ICONES = {
  refugio: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 1 1 2 2 3 1-1-2 0-4 0-5z"/>',
  radio: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M7 8l9-5M7 14h4"/><circle cx="16" cy="14" r="2"/>',
  mapa: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  ficha: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  areas: '<path d="M8 7V5a4 4 0 0 1 8 0v2"/><rect x="4" y="7" width="16" height="14" rx="4"/><path d="M4 13h16M10 13v3h4v-3"/>',
};

const App = {
  components: { Busca, Confirmacao, CronFlutuante, LuaFlutuante, DiaPlano, DiaRevisao, CasaDuplicadas, Abertura },
  setup() {
    const rota = (k) => ALIAS[k] || k;
    const inicial = rota(location.hash.slice(1));
    const preset = (k) => { const p = MODULOS[k]?.preset; if (p) sessionStorage.setItem(p[0], p[1]); };
    const aba = ref(MODULOS[inicial] ? inicial : 'refugio'); preset(aba.value);
    const ir = (k) => { k = rota(k); if (!MODULOS[k]) return; preset(k); aba.value = k; location.hash = k; window.scrollTo(0, 0); };
    window.addEventListener('hashchange', () => { const k = rota(location.hash.slice(1)); if (MODULOS[k] && k !== aba.value) { preset(k); aba.value = k; } });
    const NOMES_NAV = { refugio: 'Refúgio', radio: 'Rádio', mapa: 'Mapa', ficha: 'Ficha', areas: 'Mochila' };
    const menu = Object.entries(MODULOS).filter(([, m]) => m.nav).map(([k]) => ({ k, nome: NOMES_NAV[k], icone: ICONES[k] }));
    const navAtiva = computed(() => (MODULOS[aba.value]?.nav ? aba.value : MODULOS[aba.value]?.navDe || 'areas'));
    const pendRadio = ref(0); window.addEventListener('radio-pendentes', (e) => { pendRadio.value = e.detail || 0; });
    const atual = computed(() => MODULOS[aba.value]);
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
    // Tela de abertura: ao abrir o app, ao voltar depois de 30 min e arrastando da borda esquerda no Início
    // (em testes automáticos a abertura fica desligada, a menos que o teste peça)
    const semAbertura = navigator.webdriver && !localStorage.getItem('testarAbertura');
    const abertura = ref(!semAbertura), aberturaEntra = ref(false);
    if (abertura.value && aba.value !== 'refugio') ir('refugio');
    const abrirAbertura = (entra) => { if (abertura.value) return; aberturaEntra.value = entra; abertura.value = true; if (!entra && aba.value !== 'refugio') ir('refugio'); };
    let escondidoEm = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) escondidoEm = Date.now();
      else if (escondidoEm && Date.now() - escondidoEm >= 30 * 60000) abrirAbertura(false);
    });
    let bx = null, by = 0;
    addEventListener('touchstart', (e) => { const t = e.touches[0]; bx = (aba.value === 'refugio' && !abertura.value && t.clientX < 28) ? t.clientX : null; by = t.clientY; }, { passive: true });
    addEventListener('touchmove', (e) => { if (bx == null) return; const t = e.touches[0]; if (Math.abs(t.clientY - by) > 50) { bx = null; return; } if (t.clientX - bx > 70) { bx = null; abrirAbertura(true); } }, { passive: true });
    const minAgora = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
    const perFundo = ref(periodo(minAgora())); setInterval(() => { perFundo.value = periodo(minAgora()); }, 60000);
    return { perFundo, aba, ir, menu, navAtiva, pendRadio, atual, ui, online, selo, clicarSelo, buscaAberta, irBusca, recarga, abertura, aberturaEntra };
  },
  template: `
  <div class="fundo-app" :class="'p-' + perFundo" aria-hidden="true"></div>
  <div class="casca">
    <nav class="menu" aria-label="Menu principal">
      <span class="marca">Depois da Queda</span>
      <button v-for="m in menu" :key="m.k" :data-k="m.k" :class="{ ativo: navAtiva===m.k }" @click="ir(m.k)" :aria-current="aba===m.k ? 'page' : null">
        <span class="m-ic"><svg viewBox="0 0 24 24" aria-hidden="true" v-html="m.icone"></svg><i v-if="m.k==='radio' && pendRadio" class="m-badge" :aria-label="pendRadio + ' Chamados pendentes'">{{ pendRadio }}</i></span><span>{{ m.nome }}</span>
      </button>
    </nav>
    <div class="conteudo">
      <header class="topo">
        <div class="topo-tit"><small v-if="atual.jogo" class="topo-jogo">{{ atual.jogo }}</small><h1>{{ atual.titulo }}</h1></div>
        <div class="topo-acoes">
          <button class="selo" :class="selo.cls" @click="clicarSelo">{{ selo.txt }}</button>
          <button class="btn-engr" @click="buscaAberta=true" aria-label="Buscar"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg></button>
          <button class="btn-engr" @click="ir('mais')" aria-label="Ajustes"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button>
        </div>
      </header>
      <main :class="'tela-' + aba"><component :is="atual.comp" v-bind="atual.props || {}" :key="aba + recarga" @ir="ir"></component></main>
      <CronFlutuante v-if="aba!=='estudos'" @abrir="ir('estudos')"></CronFlutuante>
      <LuaFlutuante v-if="aba!=='lua'" @abrir="ir('lua')"></LuaFlutuante>
      <template v-if="!abertura"><!-- avisos do dia só depois da tela de abertura -->
        <DiaPlano></DiaPlano>
        <DiaRevisao></DiaRevisao>
        <CasaDuplicadas></CasaDuplicadas>
      </template>
    </div>
    <Busca v-if="buscaAberta" @fechar="buscaAberta=false" @ir="irBusca"></Busca>
    <div v-if="ui.toast" class="toast" role="status">{{ ui.toast }}</div>
    <Confirmacao></Confirmacao>
    <Abertura v-if="abertura" :entrando="aberturaEntra" @fechar="abertura=false"></Abertura>
  </div>`
};

// Dados automáticos (ids fixos, não duplicam entre aparelhos)
iniciarCripto().then(garantirAgua).then(migracoes).then(garantirEstudos).then(garantirFinancas).then(garantirCasa).then(garantirChamadosNovos).then(() => db.meta.bulkDelete(['jogoCfg', 'jogoRevisao', 'jogoRiqueza'])).then(async () => { const c = await db.meta.get('luaCfg'); if (c) await LUA.garantirPasseio(); }).catch((e) => console.error(e));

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

// Funcionamento offline
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
