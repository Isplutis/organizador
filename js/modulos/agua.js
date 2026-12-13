// Rotina > Água: registro do dia, recipientes (segure para editar), meta e histórico.
import { reactive, computed, inject } from '../../lib/vue.esm-browser.prod.js';
import { fmtNum, lerNumero, uid } from '../db.js';
import { avisar, Modal, criarPressao } from '../ui.js';
import * as R from '../servicos/rotina-servico.js';

export default {
  components: { Modal },
  setup() {
    const r = inject('rot');
    const c = computed(() => r.calc.value);
    const hoje = computed(() => r.hoje.value);
    const cfgH = computed(() => c.value.cfgEm(hoje.value));
    const total = computed(() => c.value.litros(hoje.value));
    const status = computed(() => {
      const t = total.value, { meta, limiar } = cfgH.value;
      if (t >= meta) return 'Meta batida!';
      if (t >= limiar) return `Concluído na rotina. Faltam ${fmtNum(meta - t)} L para a meta.`;
      return `Faltam ${fmtNum(limiar - t)} L para concluir na rotina.`;
    });
    const rit = computed(() => {
      const d = new Date(), cfg = r.cfg.value, rec = cfg.recipientes?.[0];
      const ult = registros.value[0];
      return R.ritmoAgua({ total: total.value, meta: cfgH.value.meta, acorda: cfg.acorda || '06:00', dorme: cfg.dorme || '22:00',
        agoraMin: d.getHours() * 60 + d.getMinutes(), ultimaHora: ult?.hora ?? null, ml: rec?.ml || 500 });
    });
    const recP = computed(() => r.cfg.value.recipientes?.[0] || { nome: 'Garrafa', ml: 500 });
    const est = computed(() => R.estatAgua(c.value, hoje.value, r.agua.value));
    const registros = computed(() => r.agua.value.filter((x) => x.data === hoje.value && !x.excluido).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm)));
    const hist = computed(() => {
      const out = [];
      for (let i = 29; i >= 0; i--) {
        const s = R.somaDias(hoje.value, -i), l = c.value.litros(s), lim = c.value.cfgEm(s).limiar;
        out.push({ s, l, ok: l >= lim, h: Math.min(100, (l / 4) * 100), tit: R.pd(s).toLocaleDateString('pt-BR') + ': ' + fmtNum(l) + ' L' });
      }
      return out;
    });
    const escala = computed(() => Math.max(4, cfgH.value.meta * 1.2, ...hist.value.map((b) => b.l)));
    const histG = computed(() => hist.value.map((b, i) => ({ ...b, h: Math.min(100, b.l / escala.value * 100), rot: i % 7 === 2 ? b.s.slice(8, 10) + '/' + b.s.slice(5, 7) : '', hoje: b.s === hoje.value })));
    const linhaLimiar = computed(() => cfgH.value.limiar / escala.value * 100);
    const media30 = computed(() => { const l = hist.value.filter((b) => b.l > 0); return l.length ? l.reduce((a, b) => a + b.l, 0) / l.length : 0; });
    const linhaMedia = computed(() => media30.value / escala.value * 100);
    // anel principal (SVG)
    const R0 = 52, CIRC = 2 * Math.PI * R0;
    const anel = computed(() => { const f = Math.min(1, total.value / cfgH.value.meta); const lim = cfgH.value.limiar / cfgH.value.meta; const ang = lim * 2 * Math.PI - Math.PI / 2; return { dash: (f * CIRC).toFixed(1) + ' ' + CIRC.toFixed(1), pct: Math.round(total.value / cfgH.value.meta * 100), mx: 60 + Math.cos(ang) * R0, my: 60 + Math.sin(ang) * R0 }; });
    // projeção realista: o que já bebeu + a média dos seus dias proporcional ao que falta do dia acordado
    const projecao = computed(() => {
      const cfg = r.cfg.value, d = new Date(), agora = d.getHours() * 60 + d.getMinutes();
      const [ah, am] = (cfg.acorda || '06:00').split(':').map(Number), [dh, dm] = (cfg.dorme || '22:00').split(':').map(Number);
      const ini = ah * 60 + am, fim = dh * 60 + dm, frac = Math.max(0, Math.min(1, (fim - agora) / Math.max(1, fim - ini)));
      const base = est.value.media7 > 0 ? est.value.media7 : cfgH.value.meta;
      return Math.round((total.value + base * frac) * 10) / 10;
    });
    const iconeRec = (n) => { const t = (n || '').toLowerCase(); return t.includes('garraf') ? '🧴' : t.includes('copo') ? '🥛' : t.includes('caneca') || t.includes('xíc') ? '☕' : t.includes('squeeze') ? '🥤' : '💧'; };
    // detalhe de um dia do gráfico (somente leitura)
    const dia = reactive({ s: null });
    const diaDet = computed(() => {
      if (!dia.s) return null;
      const regs = r.agua.value.filter((x) => x.data === dia.s && !x.excluido).sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
      const cfg = c.value.cfgEm(dia.s), l = c.value.litros(dia.s);
      const faixas = Array.from({ length: 6 }, (_, i) => ({ rot: (i * 4) + '–' + (i * 4 + 4) + 'h', ml: 0 }));
      for (const x of regs) { const h = parseInt((x.hora || '0').slice(0, 2), 10) || 0; faixas[Math.min(5, Math.floor(h / 4))].ml += x.ml || 0; }
      const mx = Math.max(1, ...faixas.map((f) => f.ml));
      return { titulo: R.pd(dia.s).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }), regs, l, cfg, ok: l >= cfg.limiar, faixas: faixas.map((f) => ({ ...f, h: f.ml / mx * 100 })) };
    });
    const regAsc = computed(() => [...registros.value].reverse());

    async function beber(ml, nome) { await R.beber(ml); avisar(`+${ml} ml${nome ? ' (' + nome + ')' : ''}`); }
    async function desfazer() { const u = await R.desfazerAgua(); avisar(u ? `Removido: ${u.ml} ml` : 'Nada para desfazer hoje'); }

    // Recipientes: toque = registrar; segurar = editar
    const p = criarPressao();
    const ed = reactive({ aberto: false, id: null, nome: '', ml: '' });
    const editar = (x) => Object.assign(ed, { aberto: true, id: x?.id || null, nome: x?.nome || '', ml: x ? String(x.ml) : '' });
    async function salvarRec() {
      const ml = Math.round(lerNumero(ed.ml));
      if (!ed.nome.trim() || !(ml > 0)) return avisar('Informe nome e capacidade (ml)');
      const recs = [...r.cfg.value.recipientes];
      const i = recs.findIndex((x) => x.id === ed.id);
      const novo = { id: ed.id || uid(), nome: ed.nome.trim(), ml };
      if (i >= 0) recs[i] = novo; else recs.push(novo);
      await R.salvarCfgAgua({ recipientes: recs }); ed.aberto = false;
    }
    async function removerRec() {
      await R.salvarCfgAgua({ recipientes: r.cfg.value.recipientes.filter((x) => x.id !== ed.id) }); ed.aberto = false;
    }
    // Outro valor
    const outro = reactive({ aberto: false, ml: '' });
    async function confirmarOutro() {
      const ml = Math.round(lerNumero(outro.ml));
      if (!(ml > 0)) return avisar('Informe a quantidade em ml');
      outro.aberto = false; await beber(ml);
    }
    // Meta
    const cf = reactive({ aberto: false, meta: '', limiar: '', acorda: '06:00', dorme: '22:00' });
    const abrirCfg = () => Object.assign(cf, { aberto: true, meta: fmtNum(cfgH.value.meta), limiar: fmtNum(cfgH.value.limiar), acorda: r.cfg.value.acorda || '06:00', dorme: r.cfg.value.dorme || '22:00' });
    async function salvarCfg() {
      const meta = lerNumero(cf.meta), limiar = lerNumero(cf.limiar);
      if (!(meta > 0) || !(limiar > 0) || limiar > meta) return avisar('Valores inválidos (o mínimo não pode passar da meta)');
      if (!cf.acorda || !cf.dorme || cf.dorme <= cf.acorda) return avisar('Horário de dormir deve ser depois do de acordar');
      await R.salvarCfgAgua({ meta, limiar, acorda: cf.acorda, dorme: cf.dorme }); cf.aberto = false; avisar('Vale a partir de hoje');
    }
    return { dia, diaDet, R0, CIRC, anel, projecao, iconeRec, regAsc, histG, media30, linhaMedia, est, rit, recP, fmtIntervalo: R.fmtIntervalo, r, cfgH, total, status, registros, hist, linhaLimiar, beber, desfazer, p, ed, editar, salvarRec, removerRec, outro, confirmarOutro, cf, abrirCfg, salvarCfg, fmtNum };
  },
  template: `
  <div class="pilha agua-s">
    <div class="ag-topo">
      <div class="ag-anel">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <defs><linearGradient id="agGrad" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#4F9BC4"/><stop offset="1" stop-color="#9CD3E4"/></linearGradient></defs>
          <circle cx="60" cy="60" :r="R0" class="ag-trilha"></circle>
          <circle cx="60" cy="60" :r="R0" class="ag-prog" :stroke-dasharray="anel.dash" transform="rotate(-90 60 60)"></circle>
          <circle :cx="anel.mx" :cy="anel.my" r="4" class="ag-marca"></circle>
        </svg>
        <div class="ag-centro"><b class="num">{{ fmtNum(total) }} L</b><small>de {{ fmtNum(cfgH.meta) }} L · {{ anel.pct }}%</small></div>
      </div>
      <div class="ag-lado pilha-p">
        <span class="ag-status" :class="{ ok: total >= cfgH.limiar }">{{ status }}</span>
        <div class="ag-pilulas"><span>🔥 {{ est.seq }} {{ est.seq === 1 ? 'dia' : 'dias' }}</span><span v-if="est.recorde">🏆 {{ fmtNum(est.recorde) }} L</span></div>
        <small class="suave">Marcador = mínimo para concluir ({{ fmtNum(cfgH.limiar) }} L)</small>
        <button class="btn mini ag-cfg" @click="abrirCfg">Meta e horários</button>
      </div>
    </div>

    <div class="ag-ritmo" :class="rit.estado">
      <template v-if="rit.estado==='antes'"><span>{{ rit.texto }}</span></template>
      <template v-else-if="rit.estado==='meta'">
        <b>Meta batida ✓<template v-if="rit.excedente > 0.04"> · +{{ Math.round(rit.excedente * 1000) }} ml</template></b>
        <span v-if="est.recorde && total > est.recorde" class="destaque-agua">🏆 Novo recorde! Antes: {{ fmtNum(est.recorde) }} L</span>
        <span v-if="!rit.fim">Bônus até {{ fmtNum(rit.bonus) }} L · 1 {{ recP.nome.toLowerCase() }} a cada {{ fmtIntervalo(rit.intervalo) }}</span>
        <span v-if="!rit.fim" class="ag-prox">Próxima <b>{{ rit.proxima }}</b></span>
      </template>
      <template v-else>
        <div class="entre"><b>{{ rit.estado==='acima' ? 'Acima do ritmo' : rit.estado==='abaixo' ? 'Abaixo do ritmo' : rit.estado==='fim' ? 'Dia encerrado' : 'No ritmo' }}</b><span v-if="rit.estado==='acima' || rit.estado==='abaixo'" class="ag-dif">{{ rit.dif > 0 ? '+' : '−' }}{{ Math.round(Math.abs(rit.dif) * 1000) }} ml</span></div>
        <span v-if="rit.estado!=='fim'">1 {{ recP.nome.toLowerCase() }} ({{ recP.ml }} ml) a cada {{ fmtIntervalo(rit.intervalo) }} · faltam {{ rit.doses }} até {{ r.cfg.value.dorme || '22:00' }}</span>
        <span v-if="rit.estado!=='fim'" class="ag-prox">Próxima <b>{{ rit.estado==='abaixo' ? 'agora' : rit.proxima }}</b></span>
      </template>
      <small class="suave">Pela sua média, você deve terminar o dia com ~{{ fmtNum(projecao) }} L.</small>
    </div>

    <div class="ag-cols">
      <div class="pilha">
        <div class="recipientes ag-recs">
          <div v-for="x in r.cfg.value.recipientes" :key="x.id" class="ag-rec">
            <button class="recip" @click="beber(x.ml, x.nome)"><span class="ag-rec-ico">{{ iconeRec(x.nome) }}</span><b>{{ x.nome }}</b><small>{{ x.ml }} ml</small></button>
            <button class="ag-rec-ed" :aria-label="'Editar ' + x.nome" @click="editar(x)">✎</button>
          </div>
          <button class="recip tracejado" @click="outro.aberto=true; outro.ml=''"><span class="ag-rec-ico">✍️</span><b>Outro</b><small>digitar</small></button>
        </div>
        <button class="btn-link" @click="editar(null)">+ novo recipiente</button>
        <h2 class="rotulo">Hoje</h2>
        <p v-if="!regAsc.length" class="suave">Nenhum registro hoje.</p>
        <div v-else class="ag-linha">
          <span v-for="(x, i) in regAsc" :key="x.id" class="ag-reg" :class="{ auto: x.origem }"><i></i><small>{{ x.hora }}</small><b>{{ x.ml }} ml</b><button v-if="i === regAsc.length - 1" class="ag-desf" @click="desfazer" aria-label="Desfazer último">↶</button></span>
        </div>
      </div>
      <div class="pilha">
        <div class="entre"><h2 class="rotulo">Últimos 30 dias</h2><small class="suave">média {{ fmtNum(Math.round(media30 * 10) / 10) }} L</small></div>
        <div class="ag-graf">
          <em class="ag-lim" :style="{ bottom: linhaLimiar + '%' }"><span>mín. {{ fmtNum(cfgH.limiar) }} L</span></em>
          <em v-if="media30" class="ag-med" :style="{ bottom: linhaMedia + '%' }"></em>
          <div v-for="b in histG" :key="b.s" class="ag-col" :class="{ ok: b.ok, hoje: b.hoje }" :data-tip="b.tit" :aria-label="b.tit" role="button" tabindex="0" @click="dia.s = b.s" @keydown.enter="dia.s = b.s"><i :style="{ height: b.h + '%' }"></i><small>{{ b.rot }}</small></div>
        </div>
        <p class="dica ajuda">Azul = concluiu o dia · tracejado claro = mínimo · tracejado escuro = média. Toque numa barra para ver o dia.</p>
      </div>
    </div>

    <Modal v-if="diaDet" :titulo="diaDet.titulo" @fechar="dia.s = null">
      <div class="ag-dia-res"><b class="num">{{ fmtNum(diaDet.l) }} L</b><span :class="diaDet.ok ? 'ag-ok' : 'suave'">{{ diaDet.ok ? '✓ concluiu' : 'não concluiu' }} · mín. {{ fmtNum(diaDet.cfg.limiar) }} L · meta {{ fmtNum(diaDet.cfg.meta) }} L</span></div>
      <template v-if="diaDet.regs.length">
        <div class="ag-dist"><div v-for="f in diaDet.faixas" :key="f.rot" class="ag-dist-c"><small v-if="f.ml">{{ f.ml }}</small><i :style="{ height: f.h + '%' }"></i><span>{{ f.rot }}</span></div></div>
        <div class="ag-linha"><span v-for="x in diaDet.regs" :key="x.id" class="ag-reg" :class="{ auto: x.origem }"><i></i><small>{{ x.hora }}</small><b>{{ x.ml }} ml</b></span></div>
      </template>
      <p v-else class="suave">Nenhum registro neste dia.</p>
      <p class="dica ajuda">Somente visualização: registros só podem ser alterados no próprio dia.</p>
    </Modal>
    <Modal v-if="ed.aberto" :titulo="ed.id ? 'Editar recipiente' : 'Novo recipiente'" @fechar="ed.aberto=false">
      <div class="grade-2">
        <label class="campo">Nome <input v-model="ed.nome"></label>
        <label class="campo">Capacidade (ml) <input v-model="ed.ml" inputmode="numeric" autofocus></label>
      </div>
      <div class="acoes"><button v-if="ed.id" class="btn perigo" @click="removerRec">Remover</button><span class="espaco"></span>
        <button class="btn" @click="ed.aberto=false">Cancelar</button><button class="btn primario" @click="salvarRec">Salvar</button></div>
    </Modal>
    <Modal v-if="outro.aberto" titulo="Outra quantidade" @fechar="outro.aberto=false">
      <label class="campo">Quantidade (ml) <input v-model="outro.ml" inputmode="numeric" autofocus @keyup.enter="confirmarOutro"></label>
      <div class="acoes"><button class="btn" @click="outro.aberto=false">Cancelar</button><button class="btn primario" @click="confirmarOutro">Adicionar</button></div>
    </Modal>
    <Modal v-if="cf.aberto" titulo="Meta de água" @fechar="cf.aberto=false">
      <div class="grade-2">
        <label class="campo">Meta diária (L) <input v-model="cf.meta" inputmode="decimal"></label>
        <label class="campo">Concluir na rotina com (L) <input v-model="cf.limiar" inputmode="decimal"></label>
      </div>
      <div class="grade-2">
        <label class="campo">Acordo às <input type="time" v-model="cf.acorda"></label>
        <label class="campo">Durmo às <input type="time" v-model="cf.dorme"></label>
      </div>
      <p class="dica ajuda">A mudança vale de hoje em diante; o histórico não muda. O ritmo distribui a meta entre acordar e dormir, usando o primeiro recipiente da lista.</p>
      <div class="acoes"><button class="btn" @click="cf.aberto=false">Cancelar</button><button class="btn primario" @click="salvarCfg">Salvar</button></div>
    </Modal>
  </div>`
};
