// Imagens personalizadas (troféus e metas). A foto é reduzida (lado maior 900 px, WebP/JPEG ~100 KB) e guardada
// no aparelho e no Google Drive com o resto dos dados. Link: guarda só o endereço (a imagem carrega da internet).
import { ref, computed } from '../../lib/vue.esm-browser.prod.js';
import { db, vivo, agora } from '../db.js';
import { Modal, avisar } from '../ui.js';

export const imagensVivas = () => vivo(async () => Object.fromEntries((await db.jImagens.toArray()).filter((x) => !x.excluido && x.src).map((x) => [x.id, x.src])), {});

export function reduzir(arquivo, lado = 900) {
  return new Promise((ok, erro) => {
    const url = URL.createObjectURL(arquivo), img = new Image();
    img.onload = () => {
      const k = Math.min(1, lado / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      let d = c.toDataURL('image/webp', 0.78); if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/jpeg', 0.8);
      if (d.length > 400000) d = c.toDataURL('image/jpeg', 0.6); // nunca mais que ~300 KB
      ok(d);
    };
    img.onerror = () => { URL.revokeObjectURL(url); erro(new Error('Não deu para ler essa imagem')); };
    img.src = url;
  });
}
export async function salvarImagem(id, src) { await db.jImagens.put({ id, src, excluido: false, atualizadoEm: agora() }); }
export async function removerImagem(id) { const x = await db.jImagens.get(id); if (x) await db.jImagens.put({ ...x, src: '', excluido: true, atualizadoEm: agora() }); }

// Seletor: galeria, câmera ou link. Props: chave ('trofeu:x' | 'meta:x'), titulo, temImagem
export const ImagemPicker = {
  components: { Modal },
  props: { chave: String, titulo: { type: String, default: 'Trocar a imagem' }, temImagem: Boolean },
  emits: ['fechar'],
  setup(props, { emit }) {
    const link = ref(''), modoLink = ref(false), ocupado = ref(false);
    const gal = ref(null), cam = ref(null);
    async function arquivo(e) {
      const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
      ocupado.value = true;
      try { await salvarImagem(props.chave, await reduzir(f)); avisar('Imagem salva'); emit('fechar'); } catch (x) { avisar(x.message); } finally { ocupado.value = false; }
    }
    async function salvarLink() {
      const u = link.value.trim(); if (!/^https:\/\/\S+$/i.test(u)) return avisar('Cole um link que comece com https://');
      await salvarImagem(props.chave, u); avisar('Imagem salva'); emit('fechar');
    }
    async function voltar() { await removerImagem(props.chave); avisar('Voltou à imagem do jogo'); emit('fechar'); }
    return { link, modoLink, ocupado, gal, cam, arquivo, salvarLink, voltar };
  },
  template: `
  <Modal :titulo="titulo" @fechar="$emit('fechar')">
    <div class="img-op">
      <button :disabled="ocupado" @click="gal.click()"><b>Escolher da galeria</b><small>foto do celular ou do PC</small></button>
      <button :disabled="ocupado" @click="cam.click()"><b>Tirar foto agora</b><small>abre a câmera</small></button>
      <button :disabled="ocupado" @click="modoLink = !modoLink"><b>Colar um link</b><small>imagem da internet (Pinterest, site…)</small></button>
    </div>
    <input ref="gal" type="file" accept="image/*" hidden @change="arquivo">
    <input ref="cam" type="file" accept="image/*" capture="environment" hidden @change="arquivo">
    <div v-if="modoLink" class="acoes" style="flex-wrap:wrap"><input v-model="link" type="url" placeholder="https://…" style="flex:1;min-width:200px" aria-label="Link da imagem"><button class="btn primario" @click="salvarLink">Usar link</button></div>
    <p class="dica">{{ ocupado ? 'Reduzindo a foto…' : 'A foto é reduzida (cerca de 100 KB) e guardada no aparelho e no seu Google Drive.' }}</p>
    <div class="acoes"><button v-if="temImagem" class="btn" @click="voltar">Voltar à imagem do jogo</button><span class="espaco"></span><button class="btn" @click="$emit('fechar')">Fechar</button></div>
  </Modal>`
};
