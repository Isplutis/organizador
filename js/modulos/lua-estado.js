// Estado do passeio em andamento (cronômetro), compartilhado entre a seção da Lua e o botão flutuante.
import { ref } from '../../lib/vue.esm-browser.prod.js';
const LS = 'luaPasseio';
const ler = () => { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch { return null; } };
export const passeio = ref(ler());
// slot: o horário da Rotina a que este passeio pertence ('' = o mais perto)
export function iniciarPasseio(slot = '') { passeio.value = { inicio: new Date().toISOString(), slot }; try { localStorage.setItem(LS, JSON.stringify(passeio.value)); } catch { /* */ } }
export function pararPasseio() { const p = passeio.value; passeio.value = null; try { localStorage.removeItem(LS); } catch { /* */ } return p; }
// toque num passeio de hoje: sai com a Lua (cronômetro); se já saiu, abre o "Voltei"
export function tocarPasseio(slot = '') { if (passeio.value) location.hash = 'lua', pedirFim.value = true; else iniciarPasseio(slot); }
export const pedirFim = ref(false); // o botão flutuante pede para a seção abrir o "Voltei"
