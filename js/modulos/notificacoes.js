// Ajustes › Notificações (v2.5.1): ativar neste aparelho, testar, escolher lembretes e horários, silêncio.
import { ref, reactive, computed, onMounted } from '../../lib/vue.esm-browser.prod.js';
import { avisar } from '../ui.js';
import * as N from '../servicos/notif-servico.js';

export default {
  emits: ['ir'],
  setup(props, { emit }) {
    const cfg = ref(null), est = reactive({ suportado: N.suportado(), permissao: N.permissao(), inscrito: N.inscrito(), servidor: true, ocupado: false });
    const proximos = ref([]);
    async function carregar() { cfg.value = await N.lerCfg(); est.servidor = await N.temServidor(); est.permissao = N.permissao(); est.inscrito = N.inscrito(); proximos.value = (await N.planejar(cfg.value)).slice(0, 5); }
    onMounted(carregar);
    let t = null;
    const salvar = () => { clearTimeout(t); t = setTimeout(async () => { await N.salvarCfg(cfg.value); proximos.value = (await N.planejar(cfg.value)).slice(0, 5); }, 400); };
    async function ativar() {
      est.ocupado = true;
      try { await N.ativarAparelho(); avisar('Notificações ativadas neste aparelho'); await carregar(); } catch (e) { avisar(e.message); est.permissao = N.permissao(); } finally { est.ocupado = false; }
    }
    async function desligar() { est.ocupado = true; await N.desativarAparelho(); est.ocupado = false; await carregar(); avisar('Notificações desligadas neste aparelho'); }
    async function testar() { est.ocupado = true; try { const r = await N.testar(); avisar(r.enviados ? 'Enviado: deve chegar em alguns segundos' : 'O servidor não encontrou este aparelho. Desligue e ative de novo.'); } catch (e) { avisar(e.message); } finally { est.ocupado = false; } }
    const diag = ref(null), diagErro = ref(''), envio = ref(null);
    async function verificar() {
      est.ocupado = true; diagErro.value = '';
      envio.value = N.ultimoEnvio();
      try { diag.value = await N.estadoServidor(); } catch (e) { diag.value = null; diagErro.value = e.message; } finally { est.ocupado = false; }
    }
    async function reenviar() { est.ocupado = true; try { await N.reenviar(); await verificar(); avisar('Lista de lembretes reenviada'); } finally { est.ocupado = false; } }
    const hhmm = (ms) => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    const cronOk = computed(() => diag.value?.cron && diag.value.agora - diag.value.cron < 20 * 60e3);
    // servidor (Cloudflare): morava em Finanças › Banco conectado até a v2.50
    const srv = reactive({ url: '', segredo: '', erro: '', ok: false });
    N.lerServidor().then((s) => Object.assign(srv, { url: s.url, segredo: s.segredo }));
    async function salvarSrv() { est.ocupado = true; srv.erro = ''; srv.ok = false; try { await N.salvarServidor(srv.url, srv.segredo); srv.ok = true; } catch (e) { srv.erro = e.message; } finally { est.ocupado = false; } await carregar(); }
    const fmt = (ms) => { const d = new Date(ms), hoje = new Date(); const dia = d.toDateString() === hoje.toDateString() ? 'hoje' : 'amanhã'; return dia + ' · ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    return { envio, diag, diagErro, verificar, reenviar, hhmm, cronOk, cfg, est, proximos, salvar, ativar, desligar, testar, srv, salvarSrv, fmt, LEMBRETES: N.LEMBRETES, MINUTOS: N.MINUTOS };
  },
  template: `
  <div class="ap nt">
    <section class="ap-sec"><h3>Notificações · este aparelho</h3><div class="ap-card">
      <p v-if="!est.suportado" class="dica">Este navegador não aceita notificações. No celular, use o app instalado (Adicionar à tela inicial) pelo Chrome.</p>
      <template v-else-if="!est.servidor">
        <p class="dica ajuda">As notificações passam pelo seu servidor do Cloudflare. Informe o endereço e a chave logo abaixo.</p>
      </template>
      <p v-else-if="est.permissao === 'denied'" class="dica">As notificações deste site estão bloqueadas. Libere em: configurações do navegador › Notificações › isplutis.github.io. Depois volte aqui.</p>
      <template v-else-if="!est.inscrito">
        <p class="dica ajuda">Ative para receber os lembretes abaixo mesmo com o app fechado.</p>
        <button class="btn primario" :disabled="est.ocupado" @click="ativar">{{ est.ocupado ? 'Ativando…' : 'Ativar neste aparelho' }}</button>
      </template>
      <template v-else>
        <div class="ap-l"><span class="ap-t"><b>Ativo neste aparelho ✓</b><small>o servidor guarda só os horários e os textos dos lembretes</small></span></div>
        <div class="acoes"><button class="btn" :disabled="est.ocupado" @click="desligar">Desligar aqui</button><span class="espaco"></span><button class="btn primario" :disabled="est.ocupado" @click="testar">Testar agora</button></div>
      </template>
    </div></section>

    <section class="ap-sec"><h3>Servidor (Cloudflare)</h3><div class="ap-card"><details class="nt-srv" :open="!est.servidor"><summary>{{ est.servidor ? 'Configurado neste aparelho' : 'Falta configurar neste aparelho' }}</summary>
      <label class="campo">Endereço <input v-model="srv.url" inputmode="url" autocomplete="off" placeholder="https://organizador-online.SEU-NOME.workers.dev"></label>
      <label class="campo">Chave do app (a CHAVE_APP do Cloudflare) <input v-model="srv.segredo" type="password" autocomplete="off"></label>
      <p class="dica ajuda">Usado pelas notificações e pelo rating do Chess.com. A chave fica só neste aparelho: não vai para o Drive nem para o backup.</p>
      <button class="btn" :disabled="est.ocupado" @click="salvarSrv">{{ est.ocupado ? 'Testando…' : 'Salvar e testar' }}</button>
      <p v-if="srv.ok" class="dica" role="status">Servidor conectado ✓</p><p v-if="srv.erro" class="erro" role="alert">{{ srv.erro }}</p></details></div></section>
    <template v-if="cfg">
      <section class="ap-sec"><h3>Lembretes</h3><div class="ap-card">
        <div v-for="l in LEMBRETES" :key="l.k" class="ap-l" :class="{ off: !cfg.itens[l.k].on }">
          <span class="ap-t"><b>{{ l.n }}</b><small>{{ l.s }}</small></span>
          <input v-if="l.h" type="time" class="nt-h" v-model="cfg.itens[l.k].h" @change="salvar" :aria-label="'Horário: ' + l.n">
          <select v-else-if="l.min != null" class="nt-h nt-min" v-model.number="cfg.itens[l.k].min" @change="salvar" :aria-label="'Minutos ' + l.minTxt + ': ' + l.n"><option v-for="m in MINUTOS" :key="m" :value="m">{{ m ? m + ' min' : 'na hora' }}</option></select>
          <label class="ap-sw"><input type="checkbox" v-model="cfg.itens[l.k].on" @change="salvar" :aria-label="l.n"><i></i></label>
        </div>
      </div></section>
      <section class="ap-sec"><h3>Silêncio</h3><div class="ap-card">
        <div class="ap-l nt-sil" :class="{ off: !cfg.silencio.on }">
          <span class="ap-t"><b>Não avisar entre</b><small>nenhuma notificação nesse horário</small></span>
          <span class="nt-faixa"><input type="time" class="nt-h" v-model="cfg.silencio.de" @change="salvar" aria-label="Silêncio a partir de">–<input type="time" class="nt-h" v-model="cfg.silencio.ate" @change="salvar" aria-label="Silêncio até"></span>
          <label class="ap-sw"><input type="checkbox" v-model="cfg.silencio.on" @change="salvar" aria-label="Silêncio"><i></i></label>
        </div>
        <div class="ap-l" :class="{ off: !cfg.viagem }">
          <span class="ap-t"><b>Em viagem (jogo pausado)</b><small>sem lembretes nos dias de viagem</small></span>
          <label class="ap-sw"><input type="checkbox" v-model="cfg.viagem" @change="salvar" aria-label="Sem lembretes em viagem"><i></i></label>
        </div>
      </div></section>
      <section v-if="est.inscrito || cfg.ativo" class="ap-sec"><h3>Próximos lembretes</h3><div class="ap-card">
        <div v-for="p in proximos" :key="p.id" class="ap-l"><span><b>{{ p.titulo }}</b><small>{{ fmt(p.quando) }} · {{ p.corpo }}</small></span></div>
        <p v-if="!proximos.length" class="dica">Nada pendente para hoje e amanhã.</p>
        <p class="dica ajuda">Quando você cumpre a tarefa, o lembrete daquele dia some: a lista é refeita ao abrir e ao sair do app.</p>
      </div></section>
      <section v-if="est.servidor" class="ap-sec"><h3>Diagnóstico do servidor</h3><div class="ap-card">
        <p v-if="!diag && !diagErro" class="dica">Se o teste chega mas os lembretes não, toque em Verificar.</p>
        <p v-if="diagErro" class="dica" style="color:#F3A39A">{{ diagErro }}</p>
        <template v-if="diag">
          <div class="ap-l"><span class="ap-t"><b>{{ cronOk ? 'Cron funcionando ✓' : 'Cron sem sinal ✕' }}</b><small>{{ cronOk ? 'último sinal às ' + hhmm(diag.cron) : diag.cron ? 'último sinal às ' + hhmm(diag.cron) + ': parou. Confira o gatilho Cron no painel do Cloudflare' : 'nunca rodou: adicione o gatilho Cron "* * * * *" no painel (Configurações › Gatilhos). O sinal aparece a cada 15 min' }}</small></span></div>
          <div class="ap-l"><span class="ap-t"><b>{{ diag.lembretes ? diag.lembretes + ' lembretes guardados ✓' : 'Nenhum lembrete guardado ✕' }}</b><small>{{ diag.proximos.length ? 'próximo: ' + diag.proximos.map((p) => p.titulo + ' às ' + hhmm(p.quando)).join(' · ') : 'toque em Reenviar lembretes' }}</small></span></div>
          <div class="ap-l"><span class="ap-t"><b>{{ diag.aparelhos.length }} aparelho(s) inscrito(s)</b><small>{{ diag.aparelhos.join(', ') || 'ative neste aparelho acima' }}</small></span></div>
          <div class="ap-l"><span class="ap-t"><b>{{ envio && envio.erro ? 'Este aparelho não conseguiu enviar a lista ✕' : 'Lista enviada por este aparelho' }}</b><small>{{ !envio ? 'ainda não enviou: toque em Reenviar lembretes' : envio.erro ? hhmm(envio.em) + ' · ' + envio.erro : hhmm(envio.em) + ' · ' + envio.itens + ' lembretes' }}</small></span></div>
          <div class="ap-l"><span class="ap-t"><b>Último envio</b><small>{{ diag.ultimo ? hhmm(diag.ultimo.t) + ' · ' + diag.ultimo.titulos.join(', ') + ' · ' + diag.ultimo.n + ' aparelho(s)' : 'nenhum ainda' }}</small></span></div>
        </template>
        <div class="acoes"><button class="btn" :disabled="est.ocupado" @click="reenviar">Reenviar lembretes</button><span class="espaco"></span><button class="btn primario" :disabled="est.ocupado" @click="verificar">Verificar</button></div>
      </div></section>
    </template>
  </div>`
};
