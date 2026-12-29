// Seção da Lua (pet · "Canil da Farejadora"): Hoje | Saúde | Rotina | Vet | Perfil (SOS sem senha, perfil, documentos e marcos, PDF, passeios e refeições).
import { AjCab, salvo } from './aj-ui.js';
import { ref, reactive, computed, provide, watch, onMounted, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum, lerNumero } from '../db.js';
import { avisar, Modal, confirmar } from '../ui.js';
import * as L from '../servicos/lua-servico.js';
import * as F from '../servicos/fin-servico.js';
import { novoGasto } from '../servicos/resumo-servico.js';
import { podeDose } from './checar-rotina.js';
import { rechavear, passeiosNosHorarios } from '../servicos/passos-servico.js';
import { aplicarPlano } from '../servicos/dia-servico.js';
import { hojeStr, somaDias, marcarDia, marcar as marcarRotina, versaoEm, MOTIVOS_FORCA } from '../servicos/rotina-servico.js';
import { passeio, iniciarPasseio, tocarPasseio, pararPasseio, pedirFim } from './lua-estado.js';
import { LuaSaude, LuaRotina, LuaVet, irCuidado } from './lua-abas.js';
import Ficha from './lua-ficha.js';
import { jogoVivo } from '../jogo/jogo-servico.js';
import { mapaSaldos } from '../servicos/estoque-servico.js';
import { faixaMoral } from '../jogo/config.js';

const fd = (s) => s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '';
const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

const Ajustes = {
  props: { embutido: Boolean, ap: Boolean, voltarTxt: { type: String, default: 'Lua' } },
  emits: ['sair', 'pdf'],
  components: { Modal, AjCab },
  setup(props, { emit }) {
    const { perfil, cfg } = inject2();
    const sec = ref(sessionStorage.getItem('luaAjSec') || '');
    const irSec = (k) => { sec.value = k; sessionStorage.setItem('luaAjSec', k); window.scrollTo(0, 0); };
    const voltar = () => (sec.value ? irSec('') : emit('sair'));
    const vetsLista = computed(() => inject2().D.value.vets);
    const vetSos = computed(() => vetsLista.value.find((v) => v.id === p.vetConfianca) || vetsLista.value[0] || null);
    const tel = (t) => 'tel:' + String(t || '').replace(/[^\d+]/g, '');
    const p = reactive({}), c = reactive({ minutos: 30, refeicoes: '', gDia: '', racao: '', pessoas: '', porDia: [] });
    const DSEM = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    watch(perfil, (v) => Object.assign(p, { nome: 'Lua', especie: 'Cachorro', sexo: 'Fêmea', raca: '', pelagem: '', nascimento: '', adocao: '', castrada: false, microchip: '', alergias: '', sangue: '', plano: '', pesoMin: '', pesoMax: '', tutor: '', telefone: '', emergencia24: '', vetConfianca: '', docs: [], ...JSON.parse(JSON.stringify(v || {})) }), { immediate: true });
    watch(cfg, (v) => Object.assign(c, { minutos: v.passeios.minutos, refeicoes: v.refeicoes.horarios.join(', '), gDia: v.refeicoes.gDia || '', racao: v.refeicoes.racao || '', pessoas: (v.pessoas || []).join(', '), porDia: DSEM.map((_, d) => ({ minutos: v.passeios.porDia?.[d]?.minutos ?? '' })) }), { immediate: true });
    const horas = (t) => t.split(/[,;\s]+/).map((x) => x.trim()).filter((x) => /^\d{1,2}:\d{2}$/.test(x)).map((x) => x.padStart(5, '0')).sort();
    async function salvarPerfil() { try { await L.salvarPerfil({ ...JSON.parse(JSON.stringify(p)), pesoMin: p.pesoMin ? lerNumero(String(p.pesoMin)) : null, pesoMax: p.pesoMax ? lerNumero(String(p.pesoMax)) : null }); avisar('Perfil salvo'); } catch (e) { avisar('Erro ao salvar: ' + e.message); } }
    async function salvarCfg() {
      const porDia = JSON.parse(JSON.stringify(cfg.value.passeios.porDia || {})); // a quantidade por dia vem dos horários na Rotina
      // exceções por dia da semana: campo vazio = usa o padrão
      c.porDia.forEach((x, d) => { const mi = String(x.minutos).trim() === '' ? null : Math.max(0, parseInt(x.minutos, 10) || 0); const { minutos, ...resto } = porDia[d] || {}; porDia[d] = { ...resto, ...(mi != null ? { minutos: mi } : {}) }; });
      await L.salvarCfg({ passeios: { ...JSON.parse(JSON.stringify(cfg.value.passeios)), minutos: parseInt(c.minutos, 10) || 0, porDia }, refeicoes: { ...JSON.parse(JSON.stringify(cfg.value.refeicoes)), ...(cfg.value.refeicoes.avisos ? { avisos: rechavear(JSON.parse(JSON.stringify(cfg.value.refeicoes.avisos)), cfg.value.refeicoes.horarios || [], horas(c.refeicoes)) } : {}), horarios: horas(c.refeicoes), gDia: c.gDia ? lerNumero(String(c.gDia)) : 0, racao: c.racao.trim() }, pessoas: c.pessoas.split(',').map((x) => x.trim()).filter(Boolean) });
      salvo(); // v2.19.0: salva ao sair de cada campo
    }
    async function escolherFoto(ev) {
      const f = ev.target.files?.[0]; ev.target.value = ''; if (!f) return;
      try {
        const img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = URL.createObjectURL(f); });
        const lado = 600, k = Math.min(1, lado / Math.max(img.width, img.height)), cv = document.createElement('canvas');
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        p.foto = cv.toDataURL('image/jpeg', 0.82); URL.revokeObjectURL(img.src); await salvarPerfil();
      } catch { avisar('Não foi possível ler a imagem'); }
    }
    async function tirarFoto() { if (await confirmar({ titulo: 'Remover foto', texto: 'Remover a foto da Lua?', ok: 'Remover', perigo: true })) { p.foto = null; await salvarPerfil(); } }
    const doc = reactive({ aberto: false, i: -1, nome: '', numero: '', validade: '', obs: '' });
    const abrirDoc = (d, i) => Object.assign(doc, { aberto: true, i, nome: d?.nome || '', numero: d?.numero || '', validade: d?.validade || '', obs: d?.obs || '' });
    async function salvarDoc() { if (!doc.nome.trim()) return avisar('Informe o nome'); const docs = [...(p.docs || [])]; const v = { nome: doc.nome.trim(), numero: doc.numero.trim(), validade: doc.validade, obs: doc.obs.trim() }; if (doc.i >= 0) docs[doc.i] = v; else docs.push(v); p.docs = docs; await salvarPerfil(); doc.aberto = false; }
    async function excluirDoc() { if (!(await confirmar({ titulo: 'Excluir documento', texto: `Excluir “${doc.nome}”?`, ok: 'Excluir', perigo: true }))) return; p.docs = p.docs.filter((_, i) => i !== doc.i); await salvarPerfil(); doc.aberto = false; }
    const { D } = inject2();
    const marcos = computed(() => D.value.marcos);
    const mc = reactive({ aberto: false, id: null, titulo: '', data: hojeStr(), obs: '' });
    const abrirMarco = (m) => Object.assign(mc, { aberto: true, id: m?.id || null, titulo: m?.titulo || '', data: m?.data || hojeStr(), obs: m?.obs || '' });
    async function salvarMarco() { if (!mc.titulo.trim()) return avisar('Informe o marco'); await L.salvarReg({ id: mc.id || undefined, tipo: 'marco', titulo: mc.titulo.trim(), data: mc.data, obs: mc.obs.trim() }); mc.aberto = false; }
    async function excluirMarco() { await L.excluirReg(mc.id); mc.aberto = false; }
    const secoes = computed(() => [
      { k: 'perfil', n: 'Dados da Lua', ic: '🐶', info: [p.raca, p.nascimento ? L.idadeTxt(p.nascimento) : '', p.castrada ? 'castrada' : ''].filter(Boolean).join(' · ') || 'complete o perfil', al: !p.nascimento },
      { k: 'docs', n: 'Documentos e marcos', ic: '📄', info: (p.docs || []).length + ' documento(s) · ' + marcos.value.length + ' marco(s)' },
      { k: 'pdf', n: 'Exportar ficha em PDF', ic: '📄', info: 'tudo sobre ela, pronto para o veterinário' },
      { k: 'rotina', n: 'Passeios e refeições', ic: '🐾', info: `${c.meta} passeio(s)/dia · ${c.minutos} min · refeições ${c.refeicoes || '—'}` }]);
    return { DSEM, vetsLista, vetSos, tel, escolherFoto, tirarFoto, sec, irSec, voltar, p, c, salvarPerfil, salvarCfg, doc, abrirDoc, salvarDoc, excluirDoc, marcos, mc, abrirMarco, salvarMarco, excluirMarco, secoes, fd, idadeTxt: L.idadeTxt };
  },
  template: `
  <div class="lua-aj pilha" :class="{ ap }">
    <AjCab v-if="ap" :voltar="sec ? 'Lua' : voltarTxt" area="CANIL DA FAREJADORA" :titulo="({ perfil: 'Dados da Lua', docs: 'Documentos e marcos', rotina: 'Passeios e refeições' })[sec] || 'Lua'" :sub="sec ? '' : 'Perfil, documentos, passeios e refeições.'" @voltar="sec ? irSec('') : $emit('sair')"></AjCab>
    <section v-if="ap && !sec" class="ap-sec"><h3>Lua</h3><div class="ap-card">
      <button v-for="x in secoes" :key="x.k" class="ap-l" @click="x.k==='pdf' ? $emit('pdf') : irSec(x.k)"><span class="ap-ic" aria-hidden="true">{{ x.ic }}</span><span class="ap-t"><b>{{ x.n }}</b><small :class="{ 'ap-al': x.al }">{{ x.info }}</small></span><span class="ap-ch">›</span></button>
    </div><p class="ap-nota">O SOS da Lua e o perfil completo ficam na aba Perfil da Lua.</p></section>
    <template v-if="!ap">
    <button v-if="sec || !embutido" class="btn-voltar" @click="voltar">‹ {{ sec ? 'Perfil' : 'Lua' }}</button>
    <div v-if="sec || !embutido" class="lua-cab"><b>{{ ({ perfil: 'Dados da Lua', docs: 'Documentos e marcos', rotina: 'Passeios e refeições' })[sec] || 'Perfil da Lua' }}</b></div>
    <section v-if="!sec && !ap" class="lua-pag lua-sos">
      <div class="lua-tit-l"><h3 class="lua-tit">SOS da {{ p.nome || 'Lua' }} · sem senha</h3><button class="lua-link" @click="irSec('perfil')">editar</button></div>
      <div class="lua-sos-t"><span class="lua-foto"><img v-if="p.foto" :src="p.foto" alt="Foto da Lua"><template v-else>🐾</template></span><div><b>{{ p.nome || 'Lua' }}</b><small>{{ [p.especie, p.raca, p.sexo, p.nascimento ? idadeTxt(p.nascimento) : ''].filter(Boolean).join(' · ') }}</small></div></div>
      <div class="lua-l"><span>Microchip</span><i></i><b>{{ p.microchip || '—' }}</b></div>
      <div class="lua-l"><span>Alergias</span><i></i><b>{{ p.alergias || 'nenhuma informada' }}</b></div>
      <div class="lua-l"><span>Tipo sanguíneo</span><i></i><b>{{ p.sangue || '—' }}</b></div>
      <div class="lua-l"><span>Vet de confiança</span><i></i><a v-if="vetSos && vetSos.tel" :href="tel(vetSos.tel)"><b>{{ vetSos.nome }} · {{ vetSos.tel }}</b></a><b v-else>{{ vetSos ? vetSos.nome : '—' }}</b></div>
      <div class="lua-l"><span>Emergência 24 h</span><i></i><a v-if="p.emergencia24" :href="tel(p.emergencia24)"><b>{{ p.emergencia24 }}</b></a><b v-else>—</b></div>
      <div class="lua-l"><span>Tutor(a)</span><i></i><a v-if="p.telefone" :href="tel(p.telefone)"><b>{{ p.tutor || 'tutor' }} · {{ p.telefone }}</b></a><b v-else>{{ p.tutor || '—' }}</b></div>
      <p class="dica ajuda">Fica legível sem a senha de Finanças, para quem achar a Lua ou para o veterinário de plantão.</p>
    </section>
    </template>
    <section v-if="!sec" v-show="!ap" class="lua-pag"><button v-for="x in secoes" :key="x.k" class="lua-it" @click="x.k==='pdf' ? $emit('pdf') : irSec(x.k)"><span class="lua-ic">{{ x.ic }}</span><span class="lua-t"><b>{{ x.n }}</b><small :class="{ 'lua-al': x.al }">{{ x.al ? '● ' : '' }}{{ x.info }}</small></span><span class="lua-s">›</span></button></section>

    <section v-else-if="sec==='perfil'" class="lua-pag pilha">
      <div class="lua-foto-ed"><span class="lua-foto g"><img v-if="p.foto" :src="p.foto" alt="Foto da Lua"><template v-else>🐾</template></span>
        <div class="pilha-p"><label class="lua-btn-p">📷 {{ p.foto ? 'Trocar foto' : 'Adicionar foto' }}<input type="file" accept="image/*" hidden @change="escolherFoto"></label><button v-if="p.foto" class="lua-link" @click="tirarFoto">remover</button></div></div>
      <div class="grade-2"><label class="campo">Nome <input v-model="p.nome"></label><label class="campo">Espécie <input v-model="p.especie"></label>
        <label class="campo">Sexo <select v-model="p.sexo"><option>Fêmea</option><option>Macho</option></select></label><label class="campo">Raça <input v-model="p.raca"></label>
        <label class="campo">Nascimento <input type="date" v-model="p.nascimento"></label><label class="campo">Adoção <input type="date" v-model="p.adocao"></label>
        <label class="campo">Pelagem <input v-model="p.pelagem"></label><label class="campo">Tipo sanguíneo <input v-model="p.sangue"></label>
        <label class="campo">Tutor(a) <input v-model="p.tutor" placeholder="Seu nome"></label><label class="campo">Telefone do tutor <input v-model="p.telefone" type="tel" inputmode="tel" placeholder="(11) 90000-0000"></label>
        <label class="campo">Emergência 24 h <input v-model="p.emergencia24" type="tel" inputmode="tel" placeholder="clínica de plantão"></label>
        <label class="campo">Vet de confiança <select v-model="p.vetConfianca"><option value="">o primeiro da lista</option><option v-for="v in vetsLista" :key="v.id" :value="v.id">{{ v.nome }}</option></select></label>
        <label class="campo">Microchip <input v-model="p.microchip" inputmode="numeric"></label><label class="campo">Plano de saúde pet <input v-model="p.plano"></label>
        <label class="campo">Peso ideal mín. (kg) <input v-model="p.pesoMin" inputmode="decimal"></label><label class="campo">Peso ideal máx. (kg) <input v-model="p.pesoMax" inputmode="decimal"></label></div>
      <label class="caixa-linha"><input type="checkbox" v-model="p.castrada"> Castrada</label>
      <label class="campo">Alergias e restrições <textarea v-model="p.alergias" rows="2" placeholder="Ex.: frango, dipirona"></textarea></label>
      <p v-if="p.nascimento" class="dica">Idade: {{ idadeTxt(p.nascimento) }}</p>
      <button class="btn primario" @click="salvarPerfil">Salvar perfil</button>
    </section>

    <template v-else-if="sec==='docs'">
      <section class="lua-pag"><div class="lua-tit-l"><h3 class="lua-tit">Documentos</h3><button class="lua-link" @click="abrirDoc(null, -1)">+ documento</button></div>
        <p v-if="!(p.docs || []).length" class="suave pequeno">Ex.: RG animal, carteira de vacinação, plano de saúde, microchip.</p>
        <button v-for="(d, i) in p.docs || []" :key="i" class="lua-l lua-btn-l" @click="abrirDoc(d, i)"><span>{{ d.nome }}</span><i></i><b>{{ d.numero || '—' }}</b><small v-if="d.validade" class="suave">até {{ fd(d.validade) }}/{{ d.validade.slice(2, 4) }}</small></button></section>
      <section class="lua-pag"><div class="lua-tit-l"><h3 class="lua-tit">Marcos</h3><button class="lua-link" @click="abrirMarco(null)">+ marco</button></div>
        <div v-if="p.nascimento" class="lua-l"><span>🎂 Aniversário</span><i></i><b>{{ fd(p.nascimento) }}</b></div>
        <div v-if="p.adocao" class="lua-l"><span>🏠 Dia da adoção</span><i></i><b>{{ fd(p.adocao) }}/{{ p.adocao.slice(0, 4) }}</b></div>
        <button v-for="m in marcos" :key="m.id" class="lua-l lua-btn-l" @click="abrirMarco(m)"><span>⭐ {{ m.titulo }}</span><i></i><b>{{ fd(m.data) }}/{{ m.data.slice(0, 4) }}</b></button>
        <p class="dica ajuda">Aniversário e adoção vêm do Perfil e aparecem no Início no dia.</p></section>
    </template>

    <section v-else class="lua-pag pilha">
      <h3 class="lua-tit">Passeios</h3>
      <label class="campo">Minutos por dia (total) <input v-model="c.minutos" @change="salvarCfg" type="number" min="0"></label>
      <h3 class="lua-tit">Minutos por dia da semana</h3>
      <p class="dica">Deixe em branco para usar o padrão ({{ c.minutos }} min).</p>
      <div class="lua-pd"><span></span><small>Passeios</small><small>Minutos</small>
        <template v-for="(x, d) in c.porDia" :key="d"><span>{{ DSEM[d] }}</span>
          <b>{{ cfg.passeios.porDia?.[d]?.meta ?? cfg.passeios.meta }}</b>
          <input v-model="x.minutos" @change="salvarCfg" type="number" min="0" :placeholder="String(c.minutos)" :aria-label="'Minutos na ' + DSEM[d]"></template></div>
      <p class="dica ajuda" style="margin-top:10px">Os horários e a quantidade vêm de “Passeio com a Lua”, em Rotina › Ajustes › Atividades. Registrar um passeio marca o horário mais perto; se quem levou não foi você, conta como “outra pessoa fez”.</p>
      <h3 class="lua-tit">Refeições</h3>
      <label class="campo">Horários das refeições <input v-model="c.refeicoes" @change="salvarCfg" placeholder="08:00, 19:00"></label>
      <div class="grade-2"><label class="campo">Ração atual <input v-model="c.racao" @change="salvarCfg" placeholder="marca e linha"></label><label class="campo">Gramas por dia <input v-model="c.gDia" @change="salvarCfg" inputmode="decimal"></label></div>
      <label class="campo">Quem cuida (separado por vírgula) <input v-model="c.pessoas" @change="salvarCfg" placeholder="Eu, Lavinia"></label>
      <p class="ap-nota">Salva sozinho ao sair de cada campo.</p>
    </section>

    <Modal v-if="doc.aberto" :titulo="doc.i >= 0 ? 'Documento' : 'Novo documento'" @fechar="doc.aberto=false">
      <label class="campo">Nome <input v-model="doc.nome" placeholder="RG animal, plano de saúde…" autofocus></label>
      <div class="grade-2"><label class="campo">Número <input v-model="doc.numero"></label><label class="campo">Validade <input type="date" v-model="doc.validade"></label></div>
      <label class="campo">Observação <input v-model="doc.obs"></label>
      <div class="acoes"><button v-if="doc.i >= 0" class="btn perigo" @click="excluirDoc">Excluir</button><span class="espaco"></span><button class="btn" @click="doc.aberto=false">Cancelar</button><button class="btn primario" @click="salvarDoc">Salvar</button></div>
    </Modal>
    <Modal v-if="mc.aberto" :titulo="mc.id ? 'Marco' : 'Novo marco'" @fechar="mc.aberto=false">
      <label class="campo">O que aconteceu <input v-model="mc.titulo" placeholder="Primeiro banho, aprendeu a sentar…" autofocus></label>
      <label class="campo">Data <input type="date" v-model="mc.data"></label><label class="campo">Observação <input v-model="mc.obs"></label>
      <div class="acoes"><button v-if="mc.id" class="btn perigo" @click="excluirMarco">Excluir</button><span class="espaco"></span><button class="btn" @click="mc.aberto=false">Cancelar</button><button class="btn primario" @click="salvarMarco">Salvar</button></div>
    </Modal>
  </div>`
};

// contexto compartilhado (setado no componente principal)
let ctxAtual = null;
function inject2() { return ctxAtual; }

const Hoje = {
  components: { Modal },
  setup() {
    const { D, cfg, perfil, irAba, novoPasseio, outroLevou, outraPessoa, itensHoje, marcarItem, jogoLua, racao, planos: planosRaw } = inject2();
    // v2.5.11: passeio que não deu por força maior (chuva, doença...): não conta como falha
    const fm = ref(null);
    const forcaHoje = vivo(async () => (await db.marcacoes.where('data').equals(hojeStr()).toArray()).filter((m) => m.atividadeId === L.ATIV_PASSEIO && m.valor === 'j'), []);
    async function desfazerForca() { for (const m of forcaHoje.value) await marcarRotina(m.data, m.atividadeId, m.hora, null); avisar('↺ Força maior do passeio desfeita'); }
    async function confirmarForca() { const m = fm.value; fm.value = null; const ok = await marcarDia(hojeStr(), L.ATIV_PASSEIO, 'j', m); avisar(ok === false ? 'Esse dia não pode mais ser editado' : '☂ Passeio de hoje: força maior' + (m ? ' · ' + m : '') + '. Não conta como falha.'); }
    const agoraMs = ref(Date.now()); const t = setInterval(() => { agoraMs.value = Date.now(); }, 1000); onUnmounted(() => clearInterval(t));
    const decorrido = computed(() => { if (!passeio.value) return ''; const s = Math.max(0, Math.floor((agoraMs.value - new Date(passeio.value.inicio)) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; });
    const pctMeta = computed(() => Math.min(100, Math.round(D.value.passHoje.length / Math.max(1, D.value.metaHoje.meta) * 100)));
    const proximos = computed(() => [...D.value.prev.filter((p) => p.dias > 0).slice(0, 4).map((p) => ({ k: p.id, ic: L.CATS[p.cat]?.ic, t: p.nome, d: p.proxima, dias: p.dias })), ...D.value.retornos.slice(0, 2).map((c) => ({ k: c.id, ic: '🩺', t: 'Retorno: ' + (c.motivo || 'veterinário'), d: c.retorno, dias: Math.round((new Date(c.retorno) - new Date(hojeStr())) / 864e5) }))].sort((a, b) => a.d.localeCompare(b.d)).slice(0, 5));
    const abrirProximo = (x) => { const p = planosRaw.value.find((y) => y.id === x.k); if (p) irCuidado(p, irAba); else irAba('vet'); };
    const mx7 = computed(() => Math.max(1, ...D.value.ultimos7.map((x) => x.min || x.n * 15)));
    const DS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    // ficha da Farejadora (Fase 9): medidores e Chamados da Farejadora
    const refeicoes = computed(() => itensHoje.value.filter((x) => x.lua?.acao === 'refeicao'));
    const med = computed(() => ({ comida: [refeicoes.value.filter((x) => x.feito).length, refeicoes.value.length], saude: D.value.alertas.length }));
    const chamados = computed(() => L.cuidadosVencidos(planosRaw.value).map((p) => ({ ...p, ic: L.CATS[p.cat]?.ic || '🐾' })));
    // passeios da Rotina de hoje, um por horário (os mesmos da Rotina › Dia), junto com remédios e refeições
    const atvPasseio = vivo(() => db.atividades.get(L.ATIV_PASSEIO), null), planoHoje = vivo(() => db.meta.get('diaPlano-' + hojeStr()), null), diaCfg = vivo(() => db.meta.get('diaCfg'), null);
    const passeiosHoje = computed(() => {
      const a = atvPasseio.value; if (!a || a.excluido || (a.desativadoEm && a.desativadoEm <= hojeStr())) return [];
      const hs = versaoEm(a.versoes, hojeStr())?.horarios?.[new Date().getDay()] || [], feitos = passeiosNosHorarios(hs, [...D.value.passHoje].sort((x, y) => (x.inicio || '').localeCompare(y.inicio || '')));
      return aplicarPlano(hs.map((hora, i) => ({ a, hora, reg: feitos[i] })), planoHoje.value, diaCfg.value).map((o) => { const h = o.horaOrig ?? o.hora, r = o.reg;
        return { k: 'passeio-' + h, passeio: true, slot: h, hora: o.hora, reg: r, feito: !!r, titulo: '🐾 Passeio com a Lua', sub: r ? (r.quem && r.quem !== 'Eu' ? r.quem + ' levou' : 'às ' + r.inicio) + (r.min ? ' · ' + r.min + ' min' : '') : a.opcionais?.includes(h) ? 'se der tempo' : 'toque em ▶ para sair' }; });
    });
    const missoes = computed(() => [...itensHoje.value, ...passeiosHoje.value].sort((a, b) => (a.hora || '00:00').localeCompare(b.hora || '00:00')));
    const levou = async (x) => { await L.passeioNoHorario(hojeStr(), x.slot, outraPessoa.value); avisar('🐾 ' + outraPessoa.value + ' levou a Lua'); };
    async function desfazerPasseio(x) { if (!(await confirmar({ titulo: 'Desfazer o passeio?', texto: `Passeio das ${x.reg.inicio}. A Rotina também é ajustada.`, ok: 'Desfazer' }))) return; await L.excluirReg(x.reg.id); await L.sincPasseiosRotina(hojeStr()); }
    const missoesFeitas = computed(() => missoes.value.filter((x) => x.feito).length);
    const agoraHM = computed(() => { const d = new Date(agoraMs.value); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); });
    const proxK = computed(() => missoes.value.find((x) => !x.feito && x.hora && x.hora >= agoraHM.value.slice(0, 2) + ':00')?.k || null);
    return { abrirProximo, forcaHoje, desfazerForca, fm, confirmarForca, MOTIVOS: MOTIVOS_FORCA, med, chamados, missoes, levou, desfazerPasseio, tocarPasseio, missoesFeitas, proxK, jogoLua, racao, D, cfg, perfil, passeio, decorrido, iniciarPasseio, novoPasseio, outroLevou, outraPessoa, pctMeta, proximos, itensHoje, marcarItem, irAba, mx7, DS, fd, fmtNum };
  },
  template: `
  <div class="lua-hoje">
    <div class="lua-col lua-col-e">
    <section class="lfz">
      <div class="lfz-foto" :style="perfil.foto ? { backgroundImage: 'linear-gradient(180deg,rgba(25, 22, 19, 0) 30%,rgba(25, 22, 19, 0.9)),url(' + perfil.foto + ')' } : null">
        <span class="lfz-tag">A FAREJADORA</span>
        <span v-if="jogoLua" class="lua-humor lfz-humor" :class="jogoLua.humor">{{ jogoLua.humor }}</span>
        <div class="lfz-nome"><b>{{ perfil.nome || 'Lua' }}</b><small>{{ [perfil.raca, D.idade, D.pesoAtual != null ? fmtNum(D.pesoAtual) + ' kg' : ''].filter(Boolean).join(' · ') || 'complete o perfil' }}</small></div>
        <b v-if="jogoLua" class="lfz-laco">LAÇO {{ jogoLua.laco }}</b>
      </div>
      <div class="lfz-corpo">
        <template v-if="jogoLua && jogoLua.xpProx"><span class="lfz-bar"><i :style="{ width: Math.min(100, jogoLua.xpNoNivel / jogoLua.xpProx * 100) + '%' }"></i></span><small class="lfz-mut">Laço {{ jogoLua.laco }} → {{ jogoLua.laco + 1 }}: {{ jogoLua.xpNoNivel }} de {{ jogoLua.xpProx }} XP · {{ jogoLua.txt }}</small></template>
        <small v-else-if="jogoLua" class="lfz-mut">{{ jogoLua.txt }}</small>
        <div class="lfz-med">
          <div><div class="lfz-ml"><span>Passeios</span><b>{{ D.passHoje.length }}/{{ D.metaHoje.meta }}</b></div><span class="lfz-bar lfz-b2"><i :style="{ width: pctMeta + '%' }"></i></span></div>
          <div><div class="lfz-ml"><span>Saúde</span><b>{{ med.saude ? med.saude + ' aviso' + (med.saude > 1 ? 's' : '') : 'em dia' }}</b></div><span class="lfz-bar lfz-b2 v"><i :class="{ al: med.saude }" :style="{ width: (med.saude ? 50 : 100) + '%' }"></i></span></div>
          <div><div class="lfz-ml"><span>Comida</span><b>{{ med.comida[0] }}/{{ med.comida[1] }}</b></div><span class="lfz-bar lfz-b2 g"><i :style="{ width: (med.comida[1] ? med.comida[0] / med.comida[1] * 100 : 0) + '%' }"></i></span></div>
        </div>
        <small class="lfz-mut">{{ D.minHoje }}/{{ D.metaHoje.minutos }} min de passeio hoje{{ D.seq ? ' · 🔥 ' + D.seq + (D.seq === 1 ? ' dia' : ' dias') + ' seguidos' : '' }}</small>
        <div class="lfz-bts">
          <button v-if="!passeio" class="lua-btn-g" @click="iniciarPasseio()">🐾 Sair com a {{ perfil.nome || 'Lua' }}</button>
          <button v-else class="lua-btn-g ativo" @click="novoPasseio(true)">Passeando há <b class="num">{{ decorrido }}</b> · Voltei</button>
          <button class="lfz-b-sec" @click="novoPasseio(false)">+ passeio feito</button>
          <button class="lfz-b-sec" @click="outroLevou">🚶 {{ outraPessoa }} levou</button>
        </div>
        <div v-if="forcaHoje.length" class="lfz-forca"><span>☂ Força maior hoje{{ forcaHoje[0].motivo ? ' · ' + forcaHoje[0].motivo : '' }} · {{ forcaHoje.length }} passeio(s) que faltavam não contam</span><button class="tj-link" @click="desfazerForca">Desfazer</button></div>
        <button v-else class="lfz-forca-bt" @click="fm = ''">☂ Não deu hoje (força maior)</button>
        <Modal v-if="fm !== null" titulo="Passeio: força maior" @fechar="fm = null">
          <p class="dica ajuda">Os passeios que faltam hoje não contam como falha nem entram no % do dia (também não dão XP). Os que você já fez continuam valendo.</p>
          <div class="rg-op"><button v-for="m in MOTIVOS" :key="m" type="button" :class="{ on: fm === m }" @click="fm = fm === m ? '' : m">{{ m }}</button></div>
          <label class="campo">Motivo (opcional) <input v-model="fm" maxlength="80" placeholder="Ex.: estava chovendo"></label>
          <div class="acoes"><span class="espaco"></span><button class="btn" @click="fm = null">Cancelar</button><button class="btn primario" @click="confirmarForca">☂ Registrar</button></div>
        </Modal>
      </div>
    </section>
    <section class="lua-pag lua-o3">
      <div class="lua-tit-l"><h3 class="lua-tit">Passeios na semana</h3><button class="lua-link" @click="irAba('rotina')">histórico ›</button></div>
      <div class="lua-sem"><div v-for="x in D.ultimos7" :key="x.d" class="lua-sem-c" :data-tip="fd(x.d) + ': ' + x.n + ' passeio(s), ' + x.min + ' min'"><i :class="{ ok: x.n >= D.metaDe(x.d).meta }" :style="{ height: Math.max(4, (x.min || x.n * 15) / mx7 * 100) + '%' }"></i><small>{{ DS[new Date(x.d + 'T12:00').getDay()] }}</small></div></div>
    </section>
    </div>
    <div class="lua-col lua-col-d">
    <section class="lua-pag lua-o2">
      <div class="lua-tit-l"><h3 class="lua-tit">Missões da Farejadora · hoje</h3><small class="suave">{{ missoesFeitas }} de {{ missoes.length }}</small></div>
      <p v-if="!missoes.length" class="suave pequeno">Nada para hoje. Configure refeições no Perfil e remédios em Saúde.</p>
      <div v-for="x in missoes" :key="x.k" class="lfz-miss" :class="{ ok: x.feito, agora: x.k === proxK }"><span class="lfz-h num">{{ x.hora || '—' }}</span><span class="lfz-t"><b>{{ x.titulo }}</b><small>{{ x.sub }}</small><button v-if="x.passeio && !x.feito" class="lua-link" @click="novoPasseio(false, x.slot)">já saí: pôr o tempo</button></span>
        <template v-if="x.passeio"><button class="lua-chk-b" :class="{ on: x.feito }" :aria-label="x.feito ? 'Desfazer o passeio das ' + x.hora : passeio ? 'Voltei do passeio' : 'Sair com a Lua, passeio das ' + x.hora" @click="x.feito ? desfazerPasseio(x) : tocarPasseio(x.slot)">{{ x.feito ? '✓' : passeio && passeio.slot === x.slot ? '■' : '▶' }}</button><button v-if="!x.feito" class="lua-chk-b" :aria-label="outraPessoa + ' levou no passeio das ' + x.hora" @click="levou(x)">L</button></template>
        <template v-else><button class="lua-chk-b" :class="{ on: x.feito }" :aria-label="(x.feito ? 'Desmarcar ' : 'Marcar ') + x.titulo" @click="marcarItem(x)">{{ x.feito ? '✓' : '' }}</button><button v-if="!x.feito && x.lua?.acao !== 'desfazer'" class="lua-chk-b" :aria-label="'Lavinia fez: ' + x.titulo" @click="marcarItem(x, 'Lavinia')">L</button></template></div>
      <p class="dica ajuda">Valem como missões de Laço e também aparecem na Rotina (só os passeios contam no %).</p>
    </section>
    <section v-if="chamados.length || racao.length || D.alertas.length" class="lua-pag lfz-ch">
      <h3 class="lua-tit lfz-tit-a">Chamados da Farejadora</h3>
      <button v-for="c in chamados" :key="c.id" class="lua-l lfz-l" @click="irAba('saude')"><span>{{ c.ic }} {{ c.nome }}<small>venceu há {{ c.dias }} dia{{ c.dias > 1 ? 's' : '' }} · +30 XP de Laço ao resolver</small></span><b>resolver</b></button>
      <a v-for="r in racao" :key="r.id" class="lua-l lfz-l" href="#estoque"><span>🥣 {{ r.nome }}<small>{{ r.saldo <= 0 ? 'acabou' : 'acabando' }} na Despensa</small></span><b>comprar</b></a>
      <button v-for="a in D.alertas.filter((a) => !chamados.some((c) => a.txt.includes(c.nome)))" :key="a.k" class="lua-l lfz-l" @click="irAba('saude')"><span>{{ a.txt }}</span><b>ver</b></button>
    </section>
    <section class="lua-pag lua-o4">
      <div class="lua-tit-l"><h3 class="lua-tit">Próximos cuidados</h3><button class="lua-link" @click="irAba('saude')">saúde ›</button></div>
      <p v-if="!proximos.length" class="suave pequeno">Cadastre vacinas, vermífugo, antipulgas e banho em Saúde para ver aqui.</p>
      <div class="lfz-cronos"><button type="button" v-for="x in proximos" :key="x.k" @click="abrirProximo(x)" class="lfz-crono" :class="{ perto: x.dias <= 14 }"><div class="lua-tit-l"><b>{{ x.ic }} {{ x.t }}</b><b class="num">{{ x.dias }} d</b></div><small>{{ fd(x.d) }}</small><span class="lfz-bar"><i :style="{ width: Math.max(4, 100 - Math.min(100, x.dias / 60 * 100)) + '%' }"></i></span></button></div>
    </section>
    </div>
  </div>`
};

export default {
  emits: ['ir'],
  components: { Modal, Ajustes, Hoje, LuaSaude, LuaRotina, LuaVet, Ficha },
  setup(props, { emit }) {
    const regs = vivo(() => db.luaReg.toArray(), []), planos = vivo(() => db.luaPlanos.toArray(), []), vets = vivo(() => db.luaVets.toArray(), []);
    const perfilV = vivo(() => L.lerPerfil(), { nome: 'Lua', docs: [] }), cfg = vivo(() => L.lerCfg(), L.CFG_PADRAO);
    const D = computed(() => L.criarLua({ regs: regs.value, planos: planos.value, vets: vets.value, perfil: perfilV.value || {}, cfg: cfg.value }));
    const aba = ref(sessionStorage.getItem('luaAba') || 'hoje');
    const irAba = (k) => { aba.value = k; sessionStorage.setItem('luaAba', k); window.scrollTo(0, 0); };
    const ajPag = ref(sessionStorage.getItem('luaAj') === '1'); sessionStorage.removeItem('luaAj'); // v2.19.0: página de ajustes da Lua
    const deAj = ref(sessionStorage.getItem('ajDe') === 'lua'); if (deAj.value) sessionStorage.removeItem('ajDe');
    const sairAj = () => { ajPag.value = false; sessionStorage.removeItem('luaAjSec'); if (deAj.value) { deAj.value = false; emit('ir', 'mais'); } };
    // jogo: humor da Lua no Refúgio e nível de Laço; ração acabando na Despensa
    const { estado: EJ } = jogoVivo();
    const jogoLua = computed(() => { const E = EJ.value; if (!E) return null; const H = { animada: ['animada', 'A moral da semana está firme: ela corre na frente na trilha.'], tranquila: ['tranquila', 'Cochila perto do fogo.'], preocupada: ['inquieta', 'A semana está difícil; ela fica de olho em você.'], abatida: ['abatida', 'A Névoa chegou. Um passeio ajuda os dois.'] }[E.luaHumor] || ['tranquila', '']; return { humor: H[0], txt: H[1], laco: E.atrib?.laco?.nivel || 1, xpNoNivel: E.atrib?.laco?.xpNoNivel || 0, xpProx: E.atrib?.laco?.xpProx || 0, faixa: faixaMoral(E.moralSemana ?? null) }; });
    const saldos = vivo(() => mapaSaldos(), {}), itensEst = vivo(() => db.itens.toArray(), []);
    const racao = computed(() => itensEst.value.filter((i) => !i.excluido && /ra[cç][aã]o/i.test(i.nome || '')).map((i) => ({ ...i, saldo: saldos.value[i.id] || 0 })).filter((i) => i.saldo <= 0 || i.saldo < (i.qtdReposicaoPadrao || 1) * 0.5));
    const itensHoje = computed(() => L.itensRotina(hojeStr(), { regs: regs.value, planos: planos.value, cfg: cfg.value }).sort((a, b) => (a.hora || '00:00').localeCompare(b.hora || '00:00')));
    async function marcarItem(x, quem = null) { if (!x.feito && !quem) { const ok = await podeDose(x); if (!ok) return; if (ok === 'alt') quem = 'Lavinia'; } await L.marcarRotina(x, hojeStr(), !x.feito, quem); }
    // passeio: registrar (do cronômetro ou depois)
    const ps = reactive({ aberto: false, crono: false, data: hojeStr(), inicio: '', min: '', xixi: true, coco: false, quem: 'Eu', obs: '' });
    let voltarRotina = false;
    function novoPasseio(crono, slot = '') {
      const d = new Date(); let ini = hm(d), min = '';
      if (crono && passeio.value) { const i = new Date(passeio.value.inicio); ini = hm(i); min = String(Math.max(1, Math.round((d - i) / 60000))); }
      Object.assign(ps, { aberto: true, slot: slot || (crono && passeio.value?.slot) || '', crono, data: hojeStr(), inicio: !crono && slot ? slot : ini, min, xixi: true, coco: false, quem: (cfg.value.pessoas || ['Eu'])[0] || 'Eu', obs: '' });
    }
    async function salvarPasseio() {
      // v2.7.0: quando outra pessoa leva, a duração é opcional (0 = sem tempo)
      const min = String(ps.min).trim() === '' && ps.quem !== 'Eu' ? 0 : parseInt(ps.min, 10); if (!(min > 0) && min !== 0) return avisar('Informe a duração em minutos');
      if (ps.data < somaDias(hojeStr(), -60)) return avisar('Data muito antiga');
      await L.registrarPasseio({ data: ps.data, inicio: ps.inicio, ...(ps.slot ? { slot: ps.slot } : {}), min, xixi: ps.xixi, coco: ps.coco, quem: ps.quem, obs: ps.obs.trim() });
      if (ps.crono) pararPasseio();
      ps.aberto = false; avisar('Passeio registrado 🐾');
      voltar();
    }
    const outraPessoa = computed(() => (cfg.value.pessoas || []).find((q) => q !== 'Eu') || 'Lavinia');
    async function outroLevou() { const d = new Date(); await L.registrarPasseio({ data: hojeStr(), inicio: hm(d), min: 0, xixi: true, coco: false, quem: outraPessoa.value, obs: '' }); avisar('🐾 Passeio com ' + outraPessoa.value + ' registrado · conta na meta'); }
    async function descartarPasseio() { if (await confirmar({ titulo: 'Descartar passeio', texto: 'Parar o cronômetro sem registrar?', ok: 'Descartar', perigo: true })) { pararPasseio(); ps.aberto = false; } }
    // vem do botão flutuante
    // vindo do To-Do da Rotina: abre o registro de passeio na aba Rotina › Passeios e, ao salvar/cancelar, volta
    function voltar() { if (voltarRotina) { voltarRotina = false; location.hash = 'rotina'; } }
    watch(() => ps.aberto, (v) => { if (!v) voltar(); });
    onMounted(() => {
      const dRot = sessionStorage.getItem('luaPasseioRotina');
      if (dRot) { sessionStorage.removeItem('luaPasseioRotina'); sessionStorage.setItem('luaRotSec', 'passeios'); irAba('rotina'); { const [d, h] = dRot.split('|'); novoPasseio(false, h); ps.data = d; } voltarRotina = true; return; }
      if (pedirFim.value) { pedirFim.value = false; irAba('hoje'); novoPasseio(true); }
    });
    watch(pedirFim, (v) => { if (v) { pedirFim.value = false; irAba('hoje'); novoPasseio(true); } });
    // lançar custos no Reconstrução; sub: categoria antiga do grupo Lua
    async function oferecerFinancas(reg, desc, sub = 'lua--2') {
      if (!(reg.valor > 0)) return;
      const ok = await confirmar({ titulo: 'Lançar no Reconstrução?', texto: `${desc}: ${F.fmtR(reg.valor)}. O gasto abre preenchido, falta só escolher como pagou.`, ok: 'Abrir' });
      await L.salvarReg({ ...reg, finPend: !ok, ...(ok ? { lancado: true } : {}) });
      if (ok) novoGasto({ nome: desc, cat: 'lua', sub: { 'lua--0': 'racao', 'lua--1': 'remedio' }[sub], valor: reg.valor, data: reg.data });
    }
    const ctx = { D, regs, planos, vets, cfg, perfil: computed(() => perfilV.value || {}), irAba, novoPasseio, outroLevou, outraPessoa, itensHoje, marcarItem, oferecerFinancas, jogoLua, racao };
    ctxAtual = ctx; provide('lua', ctx);
    const fab = () => { if (aba.value === 'perfil') return; if (aba.value === 'hoje' || aba.value === 'rotina') novoPasseio(!!passeio.value); else window.dispatchEvent(new CustomEvent('lua-fab', { detail: aba.value })); };
    const ficha = ref(false);
    const alertaAj = computed(() => !perfilV.value?.nascimento);
    return { ajPag, deAj, sairAj, ficha, aba, irAba, ps, salvarPasseio, descartarPasseio, fab, alertaAj, cfg, D };
  },
  template: `
  <Ficha v-if="ficha" @fechar="ficha=false"></Ficha>
  <section v-if="ajPag" class="pilha lua ap">
    <Ajustes ap :voltar-txt="deAj ? 'Ajustes' : 'Lua'" @sair="sairAj" @pdf="ficha=true"></Ajustes>
  </section>
  <section v-else class="pilha lua">
    <div class="lua-topo">
      <nav class="lua-abas" aria-label="Seções da Lua"><button v-for="[k, n] in [['hoje','Hoje'],['saude','Saúde'],['rotina','Rotina'],['vet','Vet'],['perfil','Perfil']]" :key="k" :class="{ on: aba===k }" @click="irAba(k)">{{ n }}<b v-if="k==='saude' && D.alertas.length" class="lua-badge">{{ D.alertas.length }}</b><i v-if="k==='perfil' && alertaAj" class="dot-aviso"></i></button></nav><button class="btn-engr lua-aj-btn" aria-label="Ajustes da Lua" @click="ajPag = true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg></button>
    </div>
    <Hoje v-if="aba==='hoje'"></Hoje>
    <LuaSaude v-else-if="aba==='saude'"></LuaSaude>
    <LuaRotina v-else-if="aba==='rotina'"></LuaRotina>
    <LuaVet v-else-if="aba==='vet'"></LuaVet>
    <Ajustes v-else embutido @pdf="ficha=true"></Ajustes>
    <button v-if="aba!=='perfil'" class="fab lua-fab" :aria-label="aba==='vet' ? 'Nova consulta' : aba==='saude' ? 'Registrar na saúde' : 'Registrar passeio'" @click="fab">+</button>

    <Modal v-if="ps.aberto" :titulo="ps.crono ? 'Voltei do passeio' : 'Registrar passeio'" @fechar="ps.aberto=false">
      <div class="grade-2"><label class="campo">Data <input type="date" v-model="ps.data"></label><label class="campo">Saída <input type="time" v-model="ps.inicio"></label></div>
      <label class="campo">Duração (min){{ ps.quem !== 'Eu' ? ' · opcional' : '' }} <input v-model="ps.min" inputmode="numeric" autofocus></label>
      <div class="lua-tg"><button :class="{ on: ps.xixi }" @click="ps.xixi=!ps.xixi">💧 xixi</button><button :class="{ on: ps.coco }" @click="ps.coco=!ps.coco">💩 cocô</button></div>
      <div class="lua-tg"><button v-for="q in (cfg.pessoas && cfg.pessoas.length ? cfg.pessoas : ['Eu'])" :key="q" :class="{ on: ps.quem===q }" @click="ps.quem=q">{{ q }}</button></div>
      <label class="campo">Observação <input v-model="ps.obs" placeholder="Ex.: encontrou outro cachorro, puxou muito…"></label>
      <div class="acoes"><button v-if="ps.crono" class="btn perigo" @click="descartarPasseio">Descartar</button><span class="espaco"></span><button class="btn" @click="ps.aberto=false">{{ ps.crono ? 'Continuar passeando' : 'Cancelar' }}</button><button class="btn primario" @click="salvarPasseio">Salvar</button></div>
    </Modal>
  </section>`
};
