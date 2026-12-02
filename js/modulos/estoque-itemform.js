// Compras › cadastro/edição de item do estoque (usado no Estoque e nos Ajustes).
import { reactive, computed, watch } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, fmtNum, lerNumero } from '../db.js';
import { avisar, Modal, confirmar } from '../ui.js';
import * as S from '../servicos/estoque-servico.js';
import { SeletorUnidade } from './unidades.js';

export const corCat = (c) => c?.hue != null ? `hsl(${c.hue}, 70%, 62%)` : '#FFA94D';
export const emoCat = (c) => c?.emoji || '📦';

export default {
  components: { Modal, SeletorUnidade },
  props: { item: Object, saldo: Number },
  emits: ['fechar'],
  setup(props, { emit }) {
    const itens = vivo(() => db.itens.filter((i) => !i.excluido).toArray(), []);
    const cats = vivo(() => db.categorias.filter((c) => !c.excluido).toArray(), []);
    const tops = computed(() => cats.value.filter((c) => !c.paiId).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
    const it = props.item || {};
    const form = reactive({ id: it.id || null, nome: it.nome || '', marca: it.marca || '', locais: [...(it.locais || [])], contQtd: it.conteudo?.qtd ? String(it.conteudo.qtd).replace('.', ',') : '', contUn: it.conteudo?.un || 'g', categoriaId: it.categoriaId || '', subId: it.subId || '', novaCat: '', novaSub: '', unidade: it.unidade || 'un',
      saldo: it.id ? fmtNum(props.saldo || 0) : '0', repo: fmtNum(it.qtdReposicaoPadrao || 1), passo: fmtNum(it.passoBaixa || 1) });
    const subs = computed(() => cats.value.filter((c) => c.paiId && c.paiId === form.categoriaId).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
    watch(() => form.categoriaId, () => { if (form.subId && form.subId !== '__nova' && !subs.value.some((s) => s.id === form.subId)) form.subId = ''; });
    async function salvar() {
      const saldo = lerNumero(form.saldo), repo = lerNumero(form.repo), passo = lerNumero(form.passo);
      if (!form.nome.trim()) return avisar('Informe o nome');
      if (!form.unidade.trim()) return avisar('Informe a unidade');
      if (!(saldo >= 0)) return avisar('Saldo inválido');
      if (!(repo > 0) || !(passo > 0)) return avisar('Reposição e passo devem ser maiores que zero');
      if (itens.value.some((i) => i.id !== form.id && i.nome.toLowerCase() === form.nome.trim().toLowerCase())) return avisar('Já existe um item com esse nome');
      let categoriaId = form.categoriaId || null, subId = form.subId || null;
      if (categoriaId === '__nova') { if (!form.novaCat.trim()) return avisar('Informe o nome da nova categoria'); categoriaId = await S.salvarCategoria(null, form.novaCat, { paiId: null }); subId = null; }
      if (subId === '__nova') { if (!form.novaSub.trim()) return avisar('Informe o nome da subcategoria'); subId = await S.salvarCategoria(null, form.novaSub, { paiId: categoriaId }); }
      await S.salvarItem({ id: form.id, nome: form.nome, marca: form.marca, locais: form.locais, conteudo: lerNumero(form.contQtd) > 0 ? { qtd: lerNumero(form.contQtd), un: form.contUn } : null, categoriaId, subId, unidade: form.unidade, saldo, qtdReposicaoPadrao: repo, passoBaixa: passo });
      avisar('Item salvo'); emit('fechar');
    }
    async function excluir() {
      if (!(await confirmar({ titulo: 'Excluir item', texto: `Excluir “${form.nome}” do estoque? O histórico de movimentos é mantido.`, ok: 'Excluir', perigo: true }))) return;
      await S.excluirItem(form.id); avisar('Item excluído'); emit('fechar');
    }
    return { form, tops, subs, salvar, excluir, emoCat };
  },
  template: `
  <Modal :titulo="form.id ? 'Editar item' : 'Novo item'" @fechar="$emit('fechar')">
    <label class="campo">Nome <input v-model="form.nome" autofocus></label>
    <div class="grade-2">
      <label class="campo">Categoria <select v-model="form.categoriaId"><option value="">Sem categoria</option><option v-for="c in tops" :key="c.id" :value="c.id">{{ emoCat(c) }} {{ c.nome }}</option><option value="__nova">+ Nova categoria…</option></select></label>
      <label class="campo">Subcategoria <select v-model="form.subId" :disabled="!form.categoriaId || form.categoriaId==='__nova'"><option value="">— nenhuma —</option><option v-for="s in subs" :key="s.id" :value="s.id">{{ s.nome }}</option><option v-if="form.categoriaId && form.categoriaId!=='__nova'" value="__nova">+ Nova subcategoria…</option></select></label>
    </div>
    <label v-if="form.categoriaId==='__nova'" class="campo">Nome da nova categoria <input v-model="form.novaCat"></label>
    <label v-if="form.subId==='__nova'" class="campo">Nome da nova subcategoria <input v-model="form.novaSub"></label>
    <div class="grade-2">
      <label class="campo">Marca <small class="suave">(opcional)</small> <input v-model="form.marca" placeholder="Ex.: Itambé"></label>
      <label class="campo">Unidade <SeletorUnidade v-model="form.unidade"></SeletorUnidade></label>
      <label class="campo">Conteúdo de 1 {{ form.unidade || 'un' }} <small class="suave">(opcional)</small><span class="cm-cont"><input v-model="form.contQtd" inputmode="decimal" placeholder="Ex.: 170"><select v-model="form.contUn"><option v-for="u in ['g','kg','ml','L']" :key="u" :value="u">{{ u }}</option></select></span></label>
      <label class="campo">Saldo atual <input v-model="form.saldo" inputmode="decimal"></label>
      <label class="campo">Reposição padrão <input v-model="form.repo" inputmode="decimal"></label>
      <label class="campo">Passo de baixa <input v-model="form.passo" inputmode="decimal"></label>
    </div>
    <div class="acoes"><button v-if="form.id" class="btn perigo" @click="excluir">Excluir</button><span class="espaco"></span><button class="btn" @click="$emit('fechar')">Cancelar</button><button class="btn primario" @click="salvar">Salvar</button></div>
  </Modal>`
};
