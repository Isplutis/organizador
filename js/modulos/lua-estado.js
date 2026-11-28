// Estado do passeio em andamento (cronômetro), compartilhado entre a seção da Lua e o botão flutuante.
import { ref } from '../../lib/vue.esm-browser.prod.js';
const LS = 'luaPasseio';
const ler = () => { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch { return null; } };
export const passeio = ref(ler());
export function iniciarPasseio() { passeio.value = { inicio: new Date().toISOString() }; try { localStorage.setItem(LS, JSON.stringify(passeio.value)); } catch { /* */ } }
export function pararPasseio() { const p = passeio.value; passeio.value = null; try { localStorage.removeItem(LS); } catch { /* */ } return p; }
export const pedirFim = ref(false); // o botão flutuante pede para a seção abrir o "Voltei"
