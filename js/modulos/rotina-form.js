// Cadastro/edição de atividade da Rotina.
import { reactive, computed } from '../../lib/vue.esm-browser.prod.js';
import { avisar, confirmar } from '../ui.js';
import * as R from '../servicos/rotina-servico.js';
import { loreSugerida } from '../jogo/lore.js';
import { AREAS } from '../jogo/config.js';
import { areaDe } from '../jogo/fontes.js';

const LETRAS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export default {
  props: { atividade: Object, voltar: { type: String, default: 'Rotina' } },
  emits: ['fechar'],
  setup(props, { emit }) {
    const a = props.atividade?.id ? props.atividade : null;
    const v = a ? R.versaoEm(a.versoes, R.hojeStr()) || a.versoes[a.versoes.length - 1] : null;
    const hor = v?.horarios || {};
    const dias = [0, 1, 2, 3, 4, 5, 6].map((d) => !!hor[d] || !a);
    const lista = (d) => (hor[d] || []).filter(Boolean);
    const unicos = new Set([0, 1, 2, 3, 4, 5, 6].filter((d) => hor[d]).map((d) => lista(d).join(',')));
    const f = reactive({
      nome: a?.nome || '', tipo: a?.tipo || 'fixo', modoHora: a?.modoHora || 'ate', vezes: v?.vezes || 1, dias,
      aleatoria: !!v?.aleatoria, outraPessoa: a?.outraPessoa || '', temOutra: !!a?.outraPessoa,
      temAgua: (a?.aguaMl || 0) > 0, aguaMl: String(a?.aguaMl || 500),
      cor: a ? R.corDe(a) : R.PASTEIS[0], jogoNome: a?.jogoNome || '', jogoLore: a?.jogoLore || '', jogoArea: a?.jogoArea || '', noite: a?.noite || '',
      mesmo: unicos.size <= 1,
      horarios: [...(lista([0, 1, 2, 3, 4, 5, 6].find((d) => hor[d]) ?? 0))],
      porDia: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [...lista(d)]]))
    });
    const ehAgua = !!a?.agua;
    const resumo = computed(() => {
      const n = f.dias.filter(Boolean).length;
      return n === 7 ? 'Todos os dias' : n === 0 ? 'Nenhum dia selecionado' : R.DIAS.filter((_, i) => f.dias[i]).join(', ');
    });
    const diasSel = computed(() => [1, 2, 3, 4, 5, 6, 0].filter((d) => f.dias[d]));
    const lst = (arr) => (arr.length <= 1 ? arr.join('') : arr.slice(0, -1).join(', ') + ' e ' + arr[arr.length - 1]);
    const previa = computed(() => {
      if (ehAgua) return '';
      if (f.tipo === 'semanal') { const n = parseInt(f.vezes, 10) || 0; return f.aleatoria ? `O app sorteia ${n} dia${n > 1 ? 's' : ''} por semana; você só descobre no próprio dia.` : `Aparece em “Nesta semana” com meta de ${n}x por semana.`; }
      const ds = diasSel.value; if (!ds.length) return 'Escolha pelo menos um dia.';
      const nomeDias = ds.length === 7 ? 'todos os dias' : lst(ds.map((d) => R.DIAS[d].slice(0, 3).toLowerCase()));
      const pre = f.modoHora === 'ate' ? 'até' : 'às';
      if (f.mesmo) { const hs = limpa(f.horarios); return hs.length ? `${nomeDias[0].toUpperCase() + nomeDias.slice(1)} ${pre} ${lst(hs)}` + (hs.length > 1 ? ` (${hs.length} marcações por dia).` : '.') : `${nomeDias[0].toUpperCase() + nomeDias.slice(1)}, sem horário (1 marcação por dia).`; }
      return ds.map((d) => { const hs = limpa(f.porDia[d]); return R.DIAS[d].slice(0, 3) + ' ' + (hs.length ? pre + ' ' + lst(hs) : 'sem horário'); }).join(' · ') + '.';
    });
    // jogo: sugestão de nome/lore/área pelo nome da atividade
    const areaAuto = computed(() => areaDe({ id: a?.id || '', a: { ...(a || {}), nome: f.nome, jogoArea: '' } }));
    const sugestao = computed(() => loreSugerida(f.nome, areaAuto.value));
    const sugerir = () => { const x = sugestao.value; f.jogoNome = x.jogoNome; f.jogoLore = x.jogoLore; f.jogoArea = x.jogoArea; };
    const add = (arr) => arr.push('');
    const rem = (arr, i) => arr.splice(i, 1);
    const limpa = (arr) => [...new Set(arr.filter(Boolean))].sort();

    async function salvar() {
      if (!f.nome.trim()) return avisar('Informe o nome');
      // sem nome/lore no jogo: usa a sugestão (toda atividade tem lore)
      if (!f.jogoNome.trim() || !f.jogoLore.trim()) { const x = sugestao.value; if (!f.jogoNome.trim()) f.jogoNome = x.jogoNome; if (!f.jogoLore.trim()) f.jogoLore = x.jogoLore; }
      const dados = { id: a?.id, nome: f.nome, tipo: f.tipo, modoHora: f.modoHora, outraPessoa: f.temOutra ? f.outraPessoa : '', aguaMl: f.temAgua ? parseInt(f.aguaMl, 10) : 0,
        jogoNome: f.jogoNome.trim(), jogoLore: f.jogoLore.trim(), jogoArea: f.jogoArea || '', noite: f.noite || '', cor: f.cor };
      if (f.temAgua && !(parseInt(f.aguaMl, 10) > 0)) return avisar('Informe os ml de água');
      if (f.temOutra && !f.outraPessoa.trim()) return avisar('Informe o nome da outra pessoa');
      if (!ehAgua) {
        if (f.tipo === 'semanal') {
          const n = parseInt(f.vezes, 10);
          if (!(n >= 1 && n <= 7)) return avisar('Vezes por semana: de 1 a 7');
          dados.vezes = n; dados.aleatoria = f.aleatoria;
        } else {
          if (!diasSel.value.length) return avisar('Selecione pelo menos um dia');
          dados.horarios = {};
          for (const d of diasSel.value) dados.horarios[d] = limpa(f.mesmo ? f.horarios : f.porDia[d]);
        }
      }
      await R.salvarAtividade(dados);
      avisar(a ? 'Alteração vale de hoje em diante' : 'Atividade criada');
      emit('fechar');
    }
    async function desativar() {
      if (!(await confirmar({ titulo: `Pausar “${a.nome}”?`, texto: 'Ela sai da rotina a partir de hoje. O histórico fica guardado e você pode reativar nos Ajustes.', ok: 'Pausar' }))) return;
      await R.desativar(a.id); avisar('Atividade pausada'); emit('fechar');
    }
    return { sugestao, sugerir, areaAuto, AREAS, previa, a, f, ehAgua, resumo, diasSel, add, rem, salvar, desativar, LETRAS, DIAS: R.DIAS, R };
  },
  template: `
  <div class="pilha aj aj-form">
    <button class="btn-voltar" @click="$emit('fechar')">‹ {{ voltar }}</button>
    <div class="aj-cab"><div><h2>{{ a ? a.nome : 'Nova atividade' }}</h2><small class="suave">{{ a ? 'Editar atividade' : 'Cadastro na Rotina' }}</small></div></div>
    <label class="campo">Nome <input v-model="f.nome" :autofocus="!a" placeholder="Ex.: Ler 10 páginas"></label>
    <fieldset class="campo hb-cores"><legend>Cor do hábito</legend><button v-for="c in R.PASTEIS" :key="c" type="button" :aria-label="'Cor ' + c" :aria-pressed="f.cor === c" :style="{ background: c }" @click="f.cor = c"></button></fieldset>
    <p v-if="ehAgua" class="dica">Água é diária e concluída automaticamente. Meta e recipientes ficam em Saúde › Água.</p>
    <template v-else>
      <section class="aj-card">
        <h3>Quando</h3>
        <div v-if="!a" class="abas-seg dois">
          <button :class="{ ativo: f.tipo==='fixo' }" @click="f.tipo='fixo'">Dias fixos</button>
          <button :class="{ ativo: f.tipo==='semanal' }" @click="f.tipo='semanal'">X vezes/semana</button>
        </div>
        <template v-if="f.tipo==='fixo'">
          <div class="dias-alarme">
            <button v-for="(l, i) in LETRAS" :key="i" :class="{ on: f.dias[i] }" @click="f.dias[i]=!f.dias[i]" :aria-label="DIAS[i]" :aria-pressed="f.dias[i]">{{ l }}</button>
          </div>
          <small class="suave">{{ resumo }}</small>
        </template>
        <template v-else>
          <label class="entre"><span>Meta: vezes por semana</span><input v-model="f.vezes" inputmode="numeric" class="qtd"></label>
          <label class="entre"><span>Aleatória (surpresa)</span><input type="checkbox" v-model="f.aleatoria" class="check-g"></label>
          <p v-if="f.aleatoria" class="dica">Até 3x: nunca em dias seguidos e sem intervalo grande (ex.: 3x → seg, qui, sáb). 4x ou mais: dias seguidos são permitidos. Mudanças valem a partir da próxima semana.</p>
          <p v-else class="dica">Pode fazer mais vezes; conta falha se a semana fechar (sábado) abaixo da meta.</p>
        </template>
      </section>

      <section v-if="f.tipo==='fixo'" class="aj-card">
        <div class="entre"><h3>Horários <small class="suave">(opcional)</small></h3>
          <div class="abas-seg dois curto"><button :class="{ ativo: f.modoHora==='as' }" @click="f.modoHora='as'">às</button><button :class="{ ativo: f.modoHora==='ate' }" @click="f.modoHora='ate'">até</button></div>
        </div>
        <label class="entre"><span>Mesmo horário em todos os dias</span><input type="checkbox" v-model="f.mesmo" class="check-g"></label>
        <div v-if="f.mesmo" class="horarios">
          <span v-for="(h, i) in f.horarios" :key="i" class="hora-item"><input type="time" v-model="f.horarios[i]"><button class="btn-x" @click="rem(f.horarios, i)" aria-label="Remover horário">×</button></span>
          <button class="btn-tracejado mini" @click="add(f.horarios)">+ horário</button>
        </div>
        <template v-else>
          <div v-for="d in diasSel" :key="d" class="dia-hor">
            <span class="nome-dia">{{ DIAS[d] }}</span>
            <div class="horarios">
              <span v-for="(h, i) in f.porDia[d]" :key="i" class="hora-item"><input type="time" v-model="f.porDia[d][i]"><button class="btn-x" @click="rem(f.porDia[d], i)" aria-label="Remover horário">×</button></span>
              <button class="btn-tracejado mini" @click="add(f.porDia[d])">+</button>
            </div>
          </div>
        </template>
      </section>

      <section class="aj-card">
        <h3>Extras</h3>
        <label class="entre"><span>Outra pessoa pode fazer</span><input type="checkbox" v-model="f.temOutra" class="check-g"></label>
        <label v-if="f.temOutra" class="campo">Nome da pessoa <input v-model="f.outraPessoa" placeholder="Ex.: Mãe"></label>
        <p v-if="f.temOutra" class="dica">Aparece um 3º botão com a inicial. Conta como feita.</p>
        <label class="entre"><span>Ao concluir, somar água</span><input type="checkbox" v-model="f.temAgua" class="check-g"></label>
        <label v-if="f.temAgua" class="entre"><span>Quantidade (ml)</span><input v-model="f.aguaMl" inputmode="numeric" class="qtd"></label>
      </section>
      <section class="aj-card">
        <h3>No jogo (Depois da Queda)</h3>
        <p class="dica">Toda atividade tem nome e lore. Se deixar em branco, uso a sugestão: <b>{{ sugestao.jogoNome }}</b>.</p>
        <label class="campo">Nome no jogo <input v-model="f.jogoNome" :placeholder="sugestao.jogoNome"></label>
        <label class="campo">Lore <textarea v-model="f.jogoLore" rows="2" :placeholder="sugestao.jogoLore"></textarea></label>
        <label class="campo">Área <select v-model="f.jogoArea"><option value="">Automática ({{ AREAS[areaAuto]?.nome }})</option><option v-for="(x, k) in AREAS" :key="k" :value="k">{{ x.nome }} ({{ x.rnome }})</option></select></label>
        <label class="campo">Se o trabalho estender <select v-model="f.noite"><option value="">Não muda</option><option value="estudo">É o estudo da noite (encolhe)</option><option value="fogueira">É o tempo com a Lavinia (protegido)</option><option value="fim">É o fim do trabalho (vai para a hora em que parei)</option></select></label>
        <button type="button" class="btn" @click="sugerir">Usar a sugestão</button>
      </section>

      <div class="aj-previa"><b>Vai aparecer:</b> {{ previa }}<template v-if="a"> Vale de hoje em diante; o histórico não muda.</template></div>
    </template>
    <div class="acoes">
      <button v-if="a && !ehAgua && !a.desativadoEm" class="btn perigo" @click="desativar">Pausar</button>
      <span class="espaco"></span>
      <button class="btn" @click="$emit('fechar')">Cancelar</button>
      <button class="btn primario" @click="salvar">Salvar</button>
    </div>
  </div>`
};
