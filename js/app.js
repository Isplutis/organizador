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
import Abertura, { periodo } from './modulos/abertura.js';
import { garantirAgua, migracoes } from './servicos/rotina-servico.js';
import { garantirEstudos } from './servicos/estudos-servico.js';
import { garantirFinancas } from './servicos/fin-servico.js';
import { garantirCasa } from './servicos/casa-servico.js';
import * as LUA from './servicos/lua-servico.js';
import { iniciarCripto } from './servicos/cripto-servico.js';

const EmBreve = (nome) => ({ template: `<p class="vazio">${nome}: módulo de uma etapa futura.</p>` });

// Para adicionar um módulo: importe-o e inclua uma linha aqui.
const MODULOS = {
  inicio:     { titulo: 'Início',   comp: Dashboard, menu: true },
  rotina:     { titulo: 'Rotina',   comp: Rotina, menu: true },
  estudos:    { titulo: 'Evolução', comp: Estudos, menu: true }, // Pós, Duolingo, Cursos, Metas, Hobbies
  saude:      { titulo: 'Saúde', comp: Saude, menu: true }, // Água e Sono
  lua:        { titulo: 'Lua', comp: Lua, menu: true }, // pet: passeios, saúde, rotina, vet
  casa:       { titulo: 'Casa', comp: Casa, menu: true }, // tarefas domésticas
  financas:   { titulo: 'Finanças', comp: Financas, menu: true },
  compras:    { titulo: 'Compras',  comp: Estoque, menu: true }, // abas: Estoque | Lista | Categorias
  estoque:    { titulo: 'Compras',  comp: Estoque },            // endereço antigo
  mais:       { titulo: 'Configurações', comp: Config }
};

const ICONES = {
  lua: '<circle cx="7" cy="9" r="2"/><circle cx="12" cy="6.5" r="2"/><circle cx="17" cy="9" r="2"/><path d="M12 12c-3 0-5.5 3-5.5 5.2 0 1.6 1.3 2.3 2.8 2.3 1.1 0 1.8-.6 2.7-.6s1.6.6 2.7.6c1.5 0 2.8-.7 2.8-2.3C17.5 15 15 12 12 12z"/>',
  casa: '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/><path d="M16 6V4h2v4"/>',
  inicio: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  estudos: '<path d="M2 7l10-4 10 4-10 4z"/><path d="M6 9v5c0 1.7 2.7 3 6 3s6-1.3 6-3V9"/>',
  rotina: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  saude: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  financas: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
  compras: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L21 7H6"/>',
};

const App = {
  components: { Busca, Confirmacao, CronFlutuante, LuaFlutuante, DiaPlano, DiaRevisao, CasaDuplicadas, Abertura },
  setup() {
    const inicial = location.hash.slice(1);
    const aba = ref(MODULOS[inicial] ? inicial : 'inicio');
    const ir = (k) => { aba.value = k; location.hash = k; window.scrollTo(0, 0); };
    window.addEventListener('hashchange', () => { const k = location.hash.slice(1); if (MODULOS[k]) aba.value = k; });
    const menu = Object.entries(MODULOS).filter(([, m]) => m.menu).map(([k, m]) => ({ k, nome: m.curto || m.titulo, longo: m.titulo, icone: ICONES[k] }));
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
    if (abertura.value && aba.value !== 'inicio') ir('inicio');
    const abrirAbertura = (entra) => { if (abertura.value) return; aberturaEntra.value = entra; abertura.value = true; if (!entra && aba.value !== 'inicio') ir('inicio'); };
    let escondidoEm = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) escondidoEm = Date.now();
      else if (escondidoEm && Date.now() - escondidoEm >= 30 * 60000) abrirAbertura(false);
    });
    let bx = null, by = 0;
    addEventListener('touchstart', (e) => { const t = e.touches[0]; bx = (aba.value === 'inicio' && !abertura.value && t.clientX < 28) ? t.clientX : null; by = t.clientY; }, { passive: true });
    addEventListener('touchmove', (e) => { if (bx == null) return; const t = e.touches[0]; if (Math.abs(t.clientY - by) > 50) { bx = null; return; } if (t.clientX - bx > 70) { bx = null; abrirAbertura(true); } }, { passive: true });
    const minAgora = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
    const perFundo = ref(periodo(minAgora())); setInterval(() => { perFundo.value = periodo(minAgora()); }, 60000);
    return { perFundo, aba, ir, menu, atual, ui, online, selo, clicarSelo, buscaAberta, irBusca, recarga, abertura, aberturaEntra };
  },
  template: `
  <div class="fundo-app" :class="'p-' + perFundo" aria-hidden="true"></div>
  <div class="casca">
    <nav class="menu" aria-label="Menu principal">
      <span class="marca"><svg class="marca-amp" viewBox="0 0 86 120" aria-hidden="true"><path d="M16 10h54c0 22-18 32-24 50 6 18 24 28 24 50H16c0-22 18-32 24-50-6-18-24-28-24-50z" fill="none" stroke="#D4AF37" stroke-width="7"/><path d="M22 108c2-14 13-20 21-26 8 6 19 12 21 26z" fill="#E8CF7A"/></svg> Organizador</span>
      <button v-for="m in menu" :key="m.k" :data-k="m.k" :class="{ ativo: aba===m.k }" @click="ir(m.k)" :aria-current="aba===m.k ? 'page' : null">
        <svg viewBox="0 0 24 24" aria-hidden="true" v-html="m.icone"></svg><span class="m-curto">{{ m.nome }}</span><span class="m-longo">{{ m.longo }}</span>
      </button>
    </nav>
    <div class="conteudo">
      <header class="topo">
        <h1><svg class="marca-amp" viewBox="0 0 86 120" aria-hidden="true"><path d="M16 10h54c0 22-18 32-24 50 6 18 24 28 24 50H16c0-22 18-32 24-50-6-18-24-28-24-50z" fill="none" stroke="#D4AF37" stroke-width="7"/><path d="M22 108c2-14 13-20 21-26 8 6 19 12 21 26z" fill="#E8CF7A"/></svg>{{ atual.titulo }}</h1>
        <div class="topo-acoes">
          <button class="selo" :class="selo.cls" @click="clicarSelo">{{ selo.txt }}</button>
          <button class="btn-engr" @click="buscaAberta=true" aria-label="Buscar"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg></button>
          <button class="btn-engr" @click="ir('mais')" aria-label="Configurações"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button>
        </div>
      </header>
      <main :class="'tela-' + aba"><component :is="atual.comp" :key="aba + recarga" @ir="ir"></component></main>
      <CronFlutuante v-if="aba!=='estudos'" @abrir="ir('estudos')"></CronFlutuante>
      <LuaFlutuante v-if="aba!=='lua'" @abrir="ir('lua')"></LuaFlutuante>
      <DiaPlano></DiaPlano>
      <DiaRevisao></DiaRevisao>
      <CasaDuplicadas></CasaDuplicadas>
    </div>
    <Busca v-if="buscaAberta" @fechar="buscaAberta=false" @ir="irBusca"></Busca>
    <div v-if="ui.toast" class="toast" role="status">{{ ui.toast }}</div>
    <Confirmacao></Confirmacao>
    <Abertura v-if="abertura" :entrando="aberturaEntra" @fechar="abertura=false"></Abertura>
  </div>`
};

// Dados automáticos (ids fixos, não duplicam entre aparelhos)
iniciarCripto().then(garantirAgua).then(migracoes).then(garantirEstudos).then(garantirFinancas).then(garantirCasa).then(() => db.meta.bulkDelete(['jogoCfg', 'jogoRevisao', 'jogoRiqueza'])).then(async () => { const c = await db.meta.get('luaCfg'); if (c) await LUA.garantirPasseio(); }).catch((e) => console.error(e));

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
