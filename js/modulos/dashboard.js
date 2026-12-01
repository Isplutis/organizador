// Início: saudação, cartão Hoje (rotina), cartões com a cor de cada aba (personalizáveis) e Agenda.
import { ref, reactive, computed, onUnmounted } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum } from '../db.js';
import { avisar, Modal } from '../ui.js';
import Agenda from './agenda.js';
import { mapaSaldos } from '../servicos/estoque-servico.js';
import { criarCalc, hojeStr, lerCfgAgua, beber, ritmoAgua, marcar } from '../servicos/rotina-servico.js';
import * as DS from '../servicos/dia-servico.js';
import { casaVivo } from '../servicos/casa-servico.js';
import * as A from '../servicos/agenda-servico.js';
import * as S from '../servicos/sono-servico.js';
import * as XS from '../servicos/xadrez-servico.js';
import { estado as cripto } from '../servicos/cripto-servico.js';
import { diasDeEstudo, calcCurso, ofensiva, duoIdioma, hm } from '../servicos/estudos-servico.js';
import { pendentes as pendIdioma } from '../servicos/idiomas-servico.js';
import { conferirFlashHoje } from '../servicos/idiomas-rotina.js';
import { fixasDeHoje, assinaturas } from '../servicos/fin-servico.js';
import { precisaBackup } from '../servicos/backup-servico.js';
import * as LU from '../servicos/lua-servico.js';
import { montar as montarOnline, vistos as avisosVistos } from '../servicos/online-servico.js';

export default {
  components: { Agenda, Modal },
  emits: ['ir'],
  setup() {
    const itens = vivo(() => db.itens.filter((i) => !i.excluido).toArray(), []);
    const saldos = vivo(() => mapaSaldos(), {});
    const nLista = vivo(() => db.lista.where('status').equals('pendente').filter((l) => !l.excluido).count(), 0);
    const nZerados = computed(() => itens.value.filter((i) => (saldos.value[i.id] || 0) <= 0).length);
    const atividades = vivo(() => db.atividades.toArray(), []);
    const marcacoes = vivo(() => db.marcacoes.toArray(), []);
    const agua = vivo(() => db.agua.toArray(), []);
    const cfg = vivo(() => lerCfgAgua(), null);
    const viagens = vivo(() => db.viagens.toArray(), []);
    const sessoes = vivo(() => db.sessoes.toArray(), []);
    const inicioCont = vivo(() => db.meta.get('inicioContagem'), null);
    const metasEstudo = vivo(async () => Object.fromEntries((await db.meta.filter((m) => m.chave.startsWith('estudoMeta-')).toArray()).map((m) => [m.chave, m.minutos])), {});
    const est = vivo(async () => ({ curso: await db.cursos.get('pos-puc'), disciplinas: await db.disciplinas.toArray(), unidades: await db.unidades.toArray(), secoes: await db.secoes.toArray(), aulas: await db.aulas.toArray() }), null);
    const duoBase = vivo(() => db.meta.get('duoBase'), null);
    const hoje = hojeStr();
    const casaDados = casaVivo(), planosDia = vivo(() => DS.lerPlanos(), {}), diaCfg = vivo(() => DS.lerCfg(), DS.CFG_PADRAO);
    const calc = computed(() => cfg.value && criarCalc({ casa: casaDados.value, planos: planosDia.value, diaCfg: diaCfg.value, atividades: atividades.value, marcacoes: marcacoes.value, agua: agua.value, cfg: cfg.value, hoje, viagens: viagens.value, estudoDias: diasDeEstudo(sessoes.value, metasEstudo.value), inicio: inicioCont.value?.data || '' }));
    const pos = computed(() => est.value?.curso ? calcCurso({ ...est.value, sessoes: sessoes.value, hoje }) : null);
    const duoFeitos = computed(() => new Set(marcacoes.value.filter((m) => m.atividadeId === 'duolingo' && (m.valor === 'f' || m.valor === 'o')).map((m) => m.data)));
    const lItens = vivo(() => db.lItens.toArray(), []);
    const duo = computed(() => ({ ofensiva: ofensiva(duoBase.value, duoFeitos.value, hoje), idioma: duoIdioma(hoje), feito: duoFeitos.value.has(hoje), cartas: pendIdioma(lItens.value.filter((i) => !i.excluido), hoje).length }));
    conferirFlashHoje();
    const rotina = computed(() => { const d = calc.value?.dia(hoje); if (d?.viagem) return { pct: '–', txt: 'dia de viagem' }; if (d?.antes) { const t = calc.value.ocorrencias(hoje), f = t.filter((o) => calc.value.feito(calc.value.status(o, hoje))).length; return { pct: t.length ? Math.round(f / t.length * 100) : '–', txt: `${f} de ${t.length} feitas`, antes: true, inicio: calc.value.inicio.split('-').reverse().join('/') }; } return d && d.t ? { pct: Math.round(d.f / d.t * 100), txt: `${d.f} de ${d.t} feitas` } : { pct: '–', txt: 'sem atividades' }; });
    const litros = computed(() => calc.value?.litros(hoje) || 0);
    const meta = computed(() => calc.value?.cfgEm(hoje).meta || 3);
    const garrafa = computed(() => cfg.value?.recipientes?.[0]);
    const ritmo = computed(() => {
      if (!cfg.value || !calc.value) return null;
      const d = new Date(), regs = agua.value.filter((x) => x.data === hoje && !x.excluido).sort((a, b) => (b.hora || '').localeCompare(a.hora || ''));
      const r = ritmoAgua({ total: litros.value, meta: meta.value, acorda: cfg.value.acorda || '06:00', dorme: cfg.value.dorme || '22:00', agoraMin: d.getHours() * 60 + d.getMinutes(), ultimaHora: regs[0]?.hora ?? null, ml: garrafa.value?.ml || 500 });
      return r.estado === 'meta' ? (r.fim ? 'meta batida ✓' : 'meta batida ✓ · bônus ' + String(r.bonus).replace('.', ',') + ' L · próxima ' + r.proxima) : r.estado === 'acima' ? 'acima do ritmo · próxima ' + r.proxima : r.estado === 'abaixo' ? 'abaixo do ritmo · beba agora' : r.estado === 'ritmo' ? 'no ritmo · próxima ' + r.proxima : '';
    });
    async function addGarrafa() { if (!garrafa.value) return; await beber(garrafa.value.ml); avisar(`+${garrafa.value.ml} ml (${garrafa.value.nome})`); }
    const irRotina = (aba) => { sessionStorage.setItem('rotinaAba', aba); };
    const dataTxt = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    const irEstudos = (aba) => sessionStorage.setItem('estudosAba', aba);
    const irEstoque = (aba) => sessionStorage.setItem('estoqueAba', aba);
    const fixasFin = vivo(() => db.fFixas.toArray(), []), lancsFin = vivo(() => db.fLanc.toArray(), []);
    const contasHoje = computed(() => fixasDeHoje(fixasFin.value, lancsFin.value, hoje).length);
    const renovam = computed(() => assinaturas(fixasFin.value, lancsFin.value, 5.3, hoje).lista.filter((a) => a.aviso).length);
    const oDes = vivo(() => db.oDesejos.toArray(), []), oPre = vivo(() => db.oPrecos.toArray(), []), oPed = vivo(() => db.oPedidos.toArray(), []);
    const online = computed(() => { const m = montarOnline({ desejos: oDes.value, precos: oPre.value, pedidos: oPed.value, hoje }); const v = avisosVistos(); return { avisos: m.avisos.filter((a) => !v.has(a.chave)).length, caminho: m.nCaminho + m.nAtraso, alvo: m.nAlvo }; });

    // ---------- saudação ----------
    const agoraMin = ref(new Date().getHours() * 60 + new Date().getMinutes());
    const tm = setInterval(() => { const d = new Date(); agoraMin.value = d.getHours() * 60 + d.getMinutes(); }, 60000); onUnmounted(() => clearInterval(tm));
    const saudacao = computed(() => { const h = Math.floor(agoraMin.value / 60); return (h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite') + ', Bernardo'; });
    const hm2 = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
    // ---------- cartão Hoje ----------
    const ocsHoje = computed(() => calc.value ? calc.value.ocorrencias(hoje).filter((o) => !o.a.agua).map((o) => ({ ...o, st: calc.value.status(o, hoje) })) : []);
    const pendentesHoje = computed(() => ocsHoje.value.filter((o) => o.st === 'p'));
    const proxima = computed(() => { const p = pendentesHoje.value; const c = p.filter((o) => o.hora).sort((a, b) => a.hora.localeCompare(b.hora)); const x = c[0] || p[0]; return x ? { ...x, atrasada: !!x.hora && hm2(x.hora) < agoraMin.value } : null; });
    async function feitoProxima() { const x = proxima.value; if (!x) return; await marcar(hoje, x.a.id, x.hora, 'f'); avisar('✓ ' + x.a.nome); }
    const compromissos = vivo(() => db.aCompromissos.toArray(), []);
    const compsHoje = computed(() => A.itensDoDia(hoje, { hoje, compromissos: compromissos.value, fixas: [], lancs: [], cartoes: [], pedidos: [], viagens: [], cursos: [], disciplinas: [], google: [] }).filter((x) => !x.feito && (!x.hora || hm2(x.hora) >= agoraMin.value - 30)));
    const resumoDia = computed(() => { const a = pendentesHoje.value.length, c = compsHoje.value.length;
      if (!a && !c) return ocsHoje.value.length ? 'tudo feito por hoje ✓' : 'dia livre';
      return [a ? `${a} ${a === 1 ? 'atividade' : 'atividades'}` : '', c ? `${c} ${c === 1 ? 'compromisso' : 'compromissos'}` : ''].filter(Boolean).join(' e ') + ' pela frente'; });
    const pctAnel = computed(() => typeof rotina.value.pct === 'number' ? rotina.value.pct : 0);
    // ---------- sono ----------
    const noites = vivo(() => db.sSono.toArray(), []), cochilos = vivo(() => db.sCochilos.toArray(), []), metaSono = vivo(() => S.lerMeta(), S.META_PADRAO);
    const sono = computed(() => S.analisar(noites.value, cochilos.value, metaSono.value, hoje));
    // ---------- xadrez ----------
    const xAb = vivo(() => db.xAberturas.toArray(), []), xPad = vivo(() => XS.lerPadroes(), { liberados: [], srs: {}, proprios: [] });
    const xadrez = computed(() => ({ ab: XS.linhasPendentes(xAb.value, hoje).length, pad: XS.padroesPendentes(xPad.value, hoje).length }));
    // ---------- cartões personalizáveis ----------
    const CARTOES = [['hoje', 'Hoje (destaque)'], ['agua', 'Água'], ['sono', 'Sono'], ['lua', 'Lua (pet)'], ['financas', 'Finanças'], ['duolingo', 'Duolingo'], ['pos', 'Pós'], ['compras', 'Compras (lista, estoque e online)'], ['xadrez', 'Xadrez (separado)'], ['estoque', 'Estoque zerado (separado)'], ['lista', 'Lista de compras (separada)'], ['online', 'Compras online (separado)']];
    const PADRAO_OFF = ['xadrez', 'estoque', 'lista', 'online'];
    const pref = vivo(() => db.meta.get('inicioCartoes'), null);
    const ordem = computed(() => { const o = (pref.value?.ordem || []).filter((k) => CARTOES.some((c) => c[0] === k)); return [...o, ...CARTOES.map((c) => c[0]).filter((k) => !o.includes(k))]; });
    const ocultos = computed(() => new Set(pref.value?.ocultos || PADRAO_OFF));
    const visiveis = computed(() => ordem.value.filter((k) => !ocultos.value.has(k) && (k !== 'pos' || pos.value)));
    const pers = reactive({ aberto: false, ordem: [], ocultos: [] });
    const abrirPers = () => Object.assign(pers, { aberto: true, ordem: [...ordem.value], ocultos: [...ocultos.value] });
    const nomeCartao = (k) => CARTOES.find((c) => c[0] === k)?.[1] || k;
    function mover(i, d) { const j = i + d; if (j < 0 || j >= pers.ordem.length) return; const o = [...pers.ordem]; [o[i], o[j]] = [o[j], o[i]]; pers.ordem = o; }
    function alternar(k) { pers.ocultos = pers.ocultos.includes(k) ? pers.ocultos.filter((x) => x !== k) : [...pers.ocultos, k]; }
    async function salvarPers() { await db.meta.put({ chave: 'inicioCartoes', ordem: [...pers.ordem], ocultos: [...pers.ocultos], atualizadoEm: new Date().toISOString() }); pers.aberto = false; avisar('Início atualizado'); }
    async function padraoPers() { Object.assign(pers, { ordem: CARTOES.map((c) => c[0]), ocultos: [...PADRAO_OFF] }); }
    const ICO = {
      agua: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>', sono: '<path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z"/>',
      financas: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/>', duolingo: '<path d="M4 5h16M7 5c0 6 4 10 10 12M17 5c-1 6-5 10-11 12"/>',
      pos: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>', compras: '<path d="M3 4h2l2 12h11l2-8H6"/><circle cx="9" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
      xadrez: '<path d="M9 21h6M8 18h8l-1-6h-6zM10 12V9h4v3M12 3v4M10 5h4"/>', estoque: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
      lista: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>', online: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a4 4 0 0 1 8 0v2"/>'
    };
    const icone = (k) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k] || ''}</svg>`;
    const finBloq = computed(() => cripto.ativo && !cripto.aberto);
    const lembrarBackup = precisaBackup();
    const irBackup = () => { location.hash = 'mais'; };
    const irSaude = () => sessionStorage.setItem('saudeAba', 'agua');
    const irSono = () => sessionStorage.setItem('saudeAba', 'sono');
    const luaRegs = vivo(() => db.luaReg.toArray(), []), luaPlanos = vivo(() => db.luaPlanos.toArray(), []), luaVets = vivo(() => db.luaVets.toArray(), []), luaCfg = vivo(() => LU.lerCfg(), LU.CFG_PADRAO), luaPerfil = vivo(() => LU.lerPerfil(), {});
    const lua = computed(() => { const D = LU.criarLua({ regs: luaRegs.value, planos: luaPlanos.value, vets: luaVets.value, perfil: luaPerfil.value || {}, cfg: luaCfg.value }); const p = luaPerfil.value || {}; const md = hoje.slice(5); const festa = p.nascimento && p.nascimento.slice(5) === md ? '🎂 Aniversário da ' + (p.nome || 'Lua') + '!' : p.adocao && p.adocao.slice(5) === md ? '🏠 Dia da adoção da ' + (p.nome || 'Lua') + '!' : ''; return { n: D.passHoje.length, meta: luaCfg.value.passeios.meta, alerta: D.alertas[0]?.txt || '', festa, nome: p.nome || 'Lua' }; });
    const irLua = () => sessionStorage.setItem('luaAba', 'hoje');
    const irXadrez = () => { sessionStorage.setItem('estudosAba', 'duo'); sessionStorage.setItem('duoAba', 'xadrez'); };
    return { lua, irLua, irSono, irXadrez, saudacao, proxima, feitoProxima, compsHoje, resumoDia, pctAnel, sono, fmtDur: S.fmtDur, xadrez, visiveis, pers, abrirPers, nomeCartao, mover, alternar, salvarPers, padraoPers, icone, finBloq, irSaude, calc, renovam, ritmo, lembrarBackup, irBackup, online, contasHoje, pos, duo, hm, irEstudos, irEstoque, nZerados, nLista, rotina, litros, meta, garrafa, addGarrafa, irRotina, dataTxt, fmtNum };
  },
  template: `
  <section class="pilha inicio">
    <header class="ini-cab">
      <div class="pilha-p"><h2 class="ini-saud">{{ saudacao }}</h2><span class="suave">{{ dataTxt }} · {{ resumoDia }}</span></div>
      <button class="btn-icone" aria-label="Personalizar o Início" @click="abrirPers"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button>
    </header>
    <div class="ini-grade">
      <div class="ini-esq">
        <div class="cartoes ini-cartoes">
          <template v-for="k in visiveis" :key="k">
            <div v-if="k==='hoje'" class="cartao ini-hoje" role="button" tabindex="0" @click="irRotina('semana'); $emit('ir','rotina')" @keyup.enter="irRotina('semana'); $emit('ir','rotina')">
              <div class="anel" :style="{ '--p': pctAnel }"><div><b class="num">{{ rotina.pct }}{{ rotina.pct === '–' ? '' : '%' }}</b><small>rotina</small></div></div>
              <div class="pilha-p cresce">
                <template v-if="proxima">
                  <span class="ini-rot">{{ proxima.atrasada ? 'Atrasada' : 'Próxima' }}</span>
                  <div class="entre"><b class="ini-prox">{{ proxima.a.nome }} <span v-if="proxima.hora" class="num suave">{{ proxima.hora }}</span></b>
                    <button class="btn-feito" :aria-label="'Marcar ' + proxima.a.nome + ' como feita'" @click.stop="feitoProxima">✓</button></div>
                </template>
                <span v-else class="ini-rot">{{ rotina.txt }}</span>
                <small v-if="compsHoje[0]" class="suave">Compromisso: {{ compsHoje[0].titulo }}{{ compsHoje[0].hora ? ' às ' + compsHoje[0].hora : '' }}</small>
                <small v-if="rotina.antes" class="suave">em teste · o % conta a partir de {{ rotina.inicio }}</small>
              </div>
            </div>
            <div v-else-if="k==='agua'" class="cartao c-saude" role="button" tabindex="0" @click="irSaude(); $emit('ir','saude')" @keyup.enter="irSaude(); $emit('ir','saude')">
              <span class="ini-tit" v-html="icone('agua') + ' Água'"></span><b class="num">{{ fmtNum(litros) }} L</b><span v-if="ritmo" class="suave">{{ ritmo }}</span>
              <span class="barra"><i :style="{ width: Math.min(100, litros / meta * 100) + '%' }"></i></span>
              <button v-if="garrafa" class="btn primario" @click.stop="addGarrafa">+ {{ garrafa.nome }}</button>
            </div>
            <button v-else-if="k==='lua'" class="cartao c-lua" @click="irLua(); $emit('ir','lua')">
              <span class="ini-tit">🐾 {{ lua.nome }}</span>
              <b class="num">{{ lua.n }}/{{ lua.meta }}</b><span class="suave">{{ lua.festa || lua.alerta || 'passeios hoje' }}</span>
            </button>
            <button v-else-if="k==='sono'" class="cartao c-saude" @click="irSono(); $emit('ir','saude')">
              <span class="ini-tit" v-html="icone('sono') + ' Sono'"></span>
              <template v-if="sono.aberta"><b class="num">💤</b><span class="suave">dormindo desde {{ sono.aberta.deitou.slice(11, 16) }}</span></template>
              <template v-else><b class="num">{{ sono.ultima ? fmtDur(sono.ultima.dur) : '—' }}</b><span class="suave">{{ sono.ultima ? 'última noite · média ' + fmtDur(sono.media7) : 'registre sua noite' }}</span></template>
            </button>
            <button v-else-if="k==='financas'" class="cartao c-fin" @click="$emit('ir','financas')">
              <span class="ini-tit" v-html="icone('financas') + ' Finanças' + (finBloq ? ' 🔒' : '')"></span><b class="num">{{ contasHoje }}</b>
              <span class="suave">{{ contasHoje === 1 ? 'conta vence hoje' : 'contas vencem hoje' }}<template v-if="renovam"> · {{ renovam }} {{ renovam === 1 ? 'assinatura' : 'assinaturas' }} em breve</template></span>
            </button>
            <button v-else-if="k==='duolingo'" class="cartao c-desenv" @click="irEstudos('duo'); $emit('ir','estudos')">
              <span class="ini-tit" v-html="icone('duolingo') + ' Duolingo'"></span><b class="num ofensiva">{{ duo.ofensiva }}</b>
              <span class="suave">{{ duo.feito ? 'feito hoje ✓' : 'hoje: ' + duo.idioma }}{{ duo.cartas ? ' · ' + duo.cartas + ' cartas' : '' }}{{ xadrez.ab + xadrez.pad ? ' · ' + (xadrez.ab + xadrez.pad) + ' de xadrez' : '' }}</span>
            </button>
            <button v-else-if="k==='pos'" class="cartao c-desenv" @click="irEstudos('pos'); $emit('ir','estudos')">
              <span class="ini-tit" v-html="icone('pos') + ' Pós · semana'"></span><b class="num">{{ hm(pos.semMin) }}</b><span class="suave">meta {{ pos.plano ? hm(pos.plano.metaSem) : '' }} · {{ pos.diasSem }}/5 dias</span>
            </button>
            <button v-else-if="k==='compras'" class="cartao c-compras" @click="irEstoque('compras'); $emit('ir','compras')">
              <span class="ini-tit" v-html="icone('compras') + ' Compras'"></span><b class="num">{{ nLista }}</b>
              <span class="suave">na lista · {{ nZerados }} {{ nZerados === 1 ? 'zerado' : 'zerados' }} · {{ online.caminho }} a caminho{{ online.avisos ? ' · ' + online.avisos + (online.avisos === 1 ? ' aviso' : ' avisos') : '' }}</span>
            </button>
            <button v-else-if="k==='xadrez'" class="cartao c-desenv" @click="irXadrez(); $emit('ir','estudos')">
              <span class="ini-tit" v-html="icone('xadrez') + ' Xadrez'"></span><b class="num">{{ xadrez.ab + xadrez.pad }}</b><span class="suave">{{ xadrez.ab }} linhas · {{ xadrez.pad }} mates e táticas</span>
            </button>
            <button v-else-if="k==='estoque'" class="cartao c-compras" @click="irEstoque('itens'); $emit('ir','compras')">
              <span class="ini-tit" v-html="icone('estoque') + ' Estoque zerado'"></span><b class="num alerta">{{ nZerados }}</b><span class="suave">itens</span>
            </button>
            <button v-else-if="k==='lista'" class="cartao c-compras" @click="irEstoque('compras'); $emit('ir','compras')">
              <span class="ini-tit" v-html="icone('lista') + ' Lista de compras'"></span><b class="num">{{ nLista }}</b><span class="suave">pendentes</span>
            </button>
            <button v-else-if="k==='online'" class="cartao c-compras" @click="irEstoque('online'); $emit('ir','compras')">
              <span class="ini-tit" v-html="icone('online') + ' Compras online'"></span><b class="num" :class="{ alerta: online.avisos }">{{ online.avisos }}</b><span class="suave">avisos · {{ online.caminho }} a caminho · {{ online.alvo }} no alvo</span>
            </button>
          </template>
        </div>
      </div>
      <div class="ini-dir"><Agenda v-if="calc" :calc="calc" @ir="$emit('ir', $event)"></Agenda></div>
    </div>
    <Modal v-if="pers.aberto" titulo="Personalizar o Início" @fechar="pers.aberto=false">
      <p class="dica">Ligue ou desligue cada cartão e use as setas para mudar a ordem.</p>
      <div v-for="(k, i) in pers.ordem" :key="k" class="pers-item" :class="{ off: pers.ocultos.includes(k) }">
        <label class="caixa-linha cresce"><input type="checkbox" :checked="!pers.ocultos.includes(k)" @change="alternar(k)"> {{ nomeCartao(k) }}</label>
        <button class="btn mini" :disabled="i===0" :aria-label="'Subir ' + nomeCartao(k)" @click="mover(i, -1)">↑</button><button class="btn mini" :disabled="i===pers.ordem.length-1" :aria-label="'Descer ' + nomeCartao(k)" @click="mover(i, 1)">↓</button>
      </div>
      <div class="acoes"><button class="btn" @click="padraoPers">Restaurar padrão</button><span class="espaco"></span><button class="btn" @click="pers.aberto=false">Cancelar</button><button class="btn primario" @click="salvarPers">Salvar</button></div>
    </Modal>
  </section>`
};
