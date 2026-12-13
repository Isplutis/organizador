// Dicas que somem (v2.11.0, pedido de 13/12): todo texto de ajuda (.dica.ajuda: explicações fixas, não avisos nem conteúdo) aparece até você tocar nele ("entendi");
// depois vira só "ⓘ dica" — toque para reler. Guardado no aparelho. Os números do texto não entram na chave
// (a mesma dica com valores diferentes conta como já vista).
const CHAVE = 'dicasVistas';
const vistas = new Set((() => { try { return JSON.parse(localStorage.getItem(CHAVE)) || []; } catch { return []; } })());
const chave = (el) => (el.textContent || '').replace(/\d+([.,]\d+)?/g, '#').replace(/\s+/g, ' ').trim().slice(0, 80);
function preparar(el) {
  if (el.dataset.dk) return;
  const k = chave(el); if (!k) return;
  el.dataset.dk = k; el.tabIndex = 0; el.setAttribute('role', 'button');
  el.classList.add(vistas.has(k) ? 'dica-vista' : 'dica-nova');
  el.setAttribute('aria-label', vistas.has(k) ? 'Dica. Toque para ler' : (el.textContent || '') + '. Toque para marcar como entendida');
}
function tocar(el) {
  if (el.classList.contains('dica-nova')) { vistas.add(el.dataset.dk); try { localStorage.setItem(CHAVE, JSON.stringify([...vistas])); } catch { /* */ } el.classList.replace('dica-nova', 'dica-vista'); el.setAttribute('aria-label', 'Dica. Toque para ler'); }
  else el.classList.toggle('dica-aberta');
}
export function instalarDicasSomem() {
  const varrer = (raiz) => raiz.querySelectorAll?.('.dica.ajuda:not([data-dk])').forEach(preparar);
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches('.dica.ajuda')) preparar(n); varrer(n); } }).observe(document.body, { childList: true, subtree: true });
  varrer(document);
  const alvo = (e) => e.target.closest?.('.dica[data-dk]');
  document.addEventListener('click', (e) => { const el = alvo(e); if (el && !e.target.closest('a, button, input, select, label')) tocar(el); });
  document.addEventListener('keydown', (e) => { const el = alvo(e); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tocar(el); } });
}
