// Estado do passeio em andamento (cronômetro) e do registro do passeio, compartilhado entre a Lua, a Rotina, o Rádio e a pílula flutuante.
import { ref } from '../../lib/vue.esm-browser.prod.js';
const LS = 'luaPasseio';
const ler = () => { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch { return null; } };
export const passeio = ref(ler());
// slot: o horário da Rotina a que este passeio pertence ('' = o mais perto)
export function iniciarPasseio(slot = '') { passeio.value = { inicio: new Date().toISOString(), slot }; try { localStorage.setItem(LS, JSON.stringify(passeio.value)); } catch { /* */ } }
export function pararPasseio() { const p = passeio.value; passeio.value = null; try { localStorage.removeItem(LS); } catch { /* */ } return p; }
// v2.57.0: o registro (Voltei / já saí) abre por cima da tela em que você está, sem ir para a Lua
export const registro = ref(null);
export function abrirPasseio(crono = false, slot = '', data = '') { registro.value = { crono: crono && !!passeio.value, slot, data }; }
// toque num passeio de hoje: sai com a Lua (cronômetro); se já saiu, abre o "Voltei"
export function tocarPasseio(slot = '') { if (passeio.value) abrirPasseio(true); else iniciarPasseio(slot); }
