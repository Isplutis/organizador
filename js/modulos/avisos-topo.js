// Avisos no topo (v2.6.0, pedidos de 13/12):
// 1) lembrete que chega por notificação com o app aberto também aparece aqui dentro;
// 2) fim do expediente: seg a sex, a partir das 19h30 (quarta 19h, por causa do futebol; v2.40.0) e até as 23h, chama o "Encerrar o dia" do Trabalho
//    enquanto as missões do próximo dia útil não forem escolhidas. "Depois" esconde até a próxima vez que o app abrir.
import { ref, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db } from '../db.js';
import { hojeStr } from '../servicos/rotina-servico.js';
import { planoDe, proximoDiaUtil, checkinFeito } from '../servicos/trabalho-servico.js';
import { ehUtil } from '../servicos/folgas.js';

const ss = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* ok */ } } };

export default {
  emits: ['ir'],
  setup(_, { emit }) {
    const fila = ref([]), lembrete = ref(null), fimExp = ref(false), almoco = ref(false);
    let tLem = null, tChk = null, questionario = false;
    function proximo() { clearTimeout(tLem); lembrete.value = fila.value.shift() || null; if (lembrete.value) tLem = setTimeout(proximo, 8000); }
    const msg = (e) => { if (e.data?.tipo !== 'lembrete') return; fila.value.push(...(e.data.itens || [])); if (!lembrete.value) proximo(); };
    const abrirLembrete = () => { const u = lembrete.value?.url; proximo(); if (u) emit('ir', u); };

    async function conferir() {
      const d = new Date(), m = d.getHours() * 60 + d.getMinutes(), hoje = hojeStr();
      // v2.26.0: check-in do almoço (seg a sex, 12:30–18:29) enquanto a manhã não for registrada
      const pedeAlmoco = !questionario && ss.get('almocoDepois') !== hoje && ehUtil(hoje) && m >= 12 * 60 + 30 && m < 18 * 60 + 30
        && !checkinFeito(await db.wHoras.where('data').equals(hoje).toArray(), hoje, 'manha');
      if (almoco.value !== pedeAlmoco) almoco.value = pedeAlmoco; // some sozinho depois que a manhã é registrada
      if (fimExp.value || questionario || ss.get('fimExpDepois') === hoje || !ehUtil(hoje) || m < (d.getDay() === 3 ? 19 * 60 : 19 * 60 + 30) || m >= 23 * 60) return;
      if (planoDe(await db.wPlanos.toArray(), proximoDiaUtil(hoje))) return; // já planejou
      fimExp.value = true;
    }
    const depois = () => { ss.set('fimExpDepois', hojeStr()); fimExp.value = false; };
    function encerrar() { depois(); ss.set('abrirEncerrar', '1'); emit('ir', 'trabalho'); window.dispatchEvent(new CustomEvent('abrir-encerrar')); }
    const almocoDepois = () => { ss.set('almocoDepois', hojeStr()); almoco.value = false; };
    function registrarManha() { almocoDepois(); ss.set('abrirEncerrar', 'checkin-manha'); emit('ir', 'trabalho'); window.dispatchEvent(new CustomEvent('abrir-encerrar')); }
    const q = (e) => { questionario = !!e.detail?.aberto; };
    onMounted(() => { navigator.serviceWorker?.addEventListener('message', msg); window.addEventListener('questionario', q); tChk = setInterval(conferir, 30000); setTimeout(conferir, 4000); });
    onUnmounted(() => { navigator.serviceWorker?.removeEventListener('message', msg); window.removeEventListener('questionario', q); clearInterval(tChk); clearTimeout(tLem); });
    return { lembrete, abrirLembrete, proximo, fimExp, depois, encerrar, almoco, almocoDepois, registrarManha };
  },
  template: `
  <div v-if="lembrete" class="lembrete-pop" role="alert">
    <b>🔔 {{ lembrete.titulo || 'Lembrete' }}</b><small v-if="lembrete.corpo">{{ lembrete.corpo }}</small>
    <div class="acoes"><button class="btn" @click="proximo">Ok</button><button v-if="lembrete.url" class="btn primario" @click="abrirLembrete">Abrir</button></div>
  </div>
  <div v-else-if="almoco" class="lembrete-pop" role="alertdialog" aria-label="Check-in do almoço">
    <b>🍽️ Check-in do almoço</b><small>O que você fez de manhã? 1 minuto · +10 XP.</small>
    <div class="acoes"><button class="btn" @click="almocoDepois">Depois</button><button class="btn primario" @click="registrarManha">Registrar</button></div>
  </div>
  <div v-else-if="fimExp" class="lembrete-pop" role="alertdialog" aria-label="Fim do expediente">
    <b>🔧 Fim do expediente</b><small>Anote como foi o dia (onde parou) e escolha as 3 missões do próximo dia útil.</small>
    <div class="acoes"><button class="btn" @click="depois">Depois</button><button class="btn primario" @click="encerrar">Encerrar o dia</button></div>
  </div>`
};
