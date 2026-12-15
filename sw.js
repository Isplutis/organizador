// Service Worker: rede primeiro (sempre a versão mais nova quando online),
// cache como reserva (funciona offline). Não precisa mudar versão a cada edição.
const CACHE = 'organizador';
const ARQUIVOS = [
  './', './index.html', './manifest.json', './css/estilo.css', './js/app.js', './js/db.js', './js/sync.js', './js/ui.js', './js/servicos/estoque-servico.js',
  './js/modulos/estoque.js', './js/modulos/compras.js', './js/modulos/config.js', './js/servicos/rotina-servico.js', './js/modulos/rotina.js', './js/modulos/rotina-semana.js',
  './js/modulos/rotina-form.js', './js/modulos/agua.js', './js/modulos/rotina-atividades.js', './js/modulos/rotina-viagem.js', './js/modulos/estoque-itemform.js',
  './js/modulos/compras-ajustes.js', './js/modulos/compras-analise.js', './js/modulos/lua.js', './js/modulos/lua-abas.js', './js/modulos/lua-estado.js',
  './js/modulos/lua-flutuante.js', './js/modulos/lua-ficha.js', './js/servicos/lua-servico.js', './js/servicos/lavinia-servico.js', './js/modulos/lavinia.js', './js/modulos/trabalho-agenda.js', './js/modulos/fin-contas.js', './js/modulos/fin-gasto.js', './js/modulos/fin-fixas.js', './js/modulos/checar-rotina.js', './js/servicos/estudos-servico.js', './js/modulos/estudos.js',
  './js/modulos/cron-flutuante.js', './js/modulos/estudos-curso.js', './js/modulos/estudos-disciplina.js', './js/modulos/estudos-cursos.js', './js/modulos/unidades.js',
  './js/servicos/fin-servico.js', './js/modulos/financas.js', './js/modulos/fin-resumo.js', './js/modulos/fin-listas.js', './js/modulos/fin-lancar.js',
  './js/modulos/fin-config.js', './js/servicos/online-servico.js', './js/servicos/precos-servico.js', './js/servicos/backup-servico.js', './js/modulos/busca.js',
  './js/modulos/fin-assinaturas.js', './js/servicos/pessoal-servico.js', './js/modulos/estudos-metas.js', './js/modulos/estudos-leituras.js', './js/servicos/extras-servico.js',
  './js/servicos/pluggy-servico.js', './js/modulos/fin-banco.js', './js/modulos/fin-cartoes.js', './js/servicos/dia-servico.js', './js/modulos/dia-plano.js',
  './js/modulos/dia-ajustes.js', './js/servicos/limpeza-servico.js', './js/modulos/plano-campos.js', './js/modulos/dia-revisao.js', './js/servicos/casa-servico.js',
  './js/modulos/casa.js', './js/modulos/passos.js', './js/modulos/casa-duplicadas.js', './js/servicos/historico-compras-servico.js',
  './js/servicos/cdi-servico.js', './js/modulos/compras-historico.js', './js/modulos/fin-catpicker.js', './js/servicos/sono-servico.js', './js/modulos/sono.js',
  './js/modulos/saude.js', './js/servicos/idiomas-servico.js', './js/modulos/duo-comum.js', './js/modulos/duo-alemao.js', './js/dica-grafico.js', './lib/chess.mjs',
  './js/servicos/xadrez-servico.js', './js/modulos/xadrez-tabuleiro.js', './js/modulos/xadrez.js', './js/cripto-nucleo.js', './js/servicos/cripto-servico.js',
  './js/modulos/fin-senha.js', './js/modulos/fin-seguranca.js', './lib/noble/chacha.js', './lib/noble/arx.js', './lib/noble/poly1305.js', './lib/noble/utils.js',
  './js/modulos/online.js', './fontes/fraunces-latin-wght-normal.woff2', './fontes/inter-latin-400-normal.woff2', './fontes/inter-latin-500-normal.woff2',
  './fontes/inter-latin-600-normal.woff2', './fontes/inter-latin-700-normal.woff2', './fontes/ibm-plex-mono-latin-500-normal.woff2',
  './fontes/ibm-plex-mono-latin-600-normal.woff2', './lib/vue.esm-browser.prod.js', './lib/dexie.mjs', './lib/geo.js', './js/modulos/viagens.js', './js/modulos/viagens-globo.js',
  './js/servicos/viagens-servico.js', './js/servicos/migracoes.js', './js/servicos/frentes-servico.js', './js/modulos/trabalho.js', './js/servicos/trabalho-servico.js',
  './js/servicos/compras-jogo.js', './js/jogo/semana-servico.js', './js/modulos/prioridades.js', './js/modulos/lore.js', './js/jogo/momentos.js', './js/modulos/splash.js',
  './img/postos/p0.webp', './img/postos/p1.webp', './img/postos/p2.webp', './img/postos/p3.webp', './img/postos/p4.webp', './img/postos/p5.webp', './img/postos/p6.webp',
  './img/postos/p7.webp', './img/postos/p8.webp', './img/postos/p9.webp', './img/postos/p10.webp', './img/postos/p11.webp', './img/postos/p12.webp', './img/postos/p13.webp',
  './img/postos/p14.webp', './img/postos/p15.webp', './img/postos/p16.webp', './img/postos/p17.webp', './img/postos/p18.webp', './img/postos/p19.webp', './img/postos/p20.webp',
  './img/postos/p21.webp', './img/postos/p22.webp', './img/postos/p23.webp', './img/postos/p24.webp', './img/postos/p25.webp', './img/postos/p26.webp', './img/postos/p27.webp',
  './img/postos/p28.webp', './img/postos/p29.webp', './img/postos/p30.webp', './img/postos/p31.webp', './img/postos/p32.webp', './img/postos/p33.webp', './img/postos/p34.webp',
  './img/postos/p35.webp', './img/postos/p36.webp', './img/postos/p37.webp', './img/postos/p38.webp', './img/postos/p39.webp', './img/postos/p40.webp', './img/postos/p41.webp',
  './img/postos/p42.webp', './img/postos/p43.webp', './img/postos/p44.webp', './img/postos/p45.webp', './img/postos/p46.webp', './img/postos/p47.webp', './img/postos/p48.webp',
  './img/postos/p49.webp', './img/postos/p50.webp', './img/postos/p51.webp', './img/postos/p52.webp', './img/postos/p53.webp', './img/postos/p54.webp', './img/postos/p55.webp',
  './img/postos/p56.webp', './img/postos/p57.webp', './img/postos/p58.webp', './img/postos/p59.webp', './img/postos/p60.webp', './img/postos/p61.webp', './img/postos/p62.webp',
  './img/postos/p63.webp', './img/postos/p64.webp', './img/postos/p65.webp', './img/postos/p66.webp', './img/postos/p67.webp', './img/postos/p68.webp', './img/postos/p69.webp',
  './img/postos/p70.webp', './img/postos/p71.webp', './img/postos/p72.webp', './img/postos/p73.webp', './img/postos/p74.webp', './img/postos/p75.webp', './img/postos/p76.webp',
  './img/postos/p77.webp', './img/postos/p78.webp', './img/postos/p79.webp', './img/postos/p80.webp', './img/postos/p81.webp', './img/postos/p82.webp', './img/postos/p83.webp',
  './img/postos/p84.webp', './img/postos/p85.webp', './img/postos/p86.webp', './img/postos/p87.webp', './img/postos/p88.webp', './img/postos/p89.webp', './img/postos/p90.webp',
  './img/postos/p91.webp', './img/postos/p92.webp', './img/postos/p93.webp', './img/postos/p94.webp', './img/postos/p95.webp', './img/postos/p96.webp', './img/postos/p97.webp',
  './img/postos/p98.webp', './img/postos/p99.webp', './img/jogo/cena-r1-amanhecer.webp', './img/jogo/cena-r1-amanhecer-borrado.webp', './img/jogo/cena-r1-dia.webp',
  './img/jogo/cena-r1-dia-borrado.webp', './img/jogo/cena-r1-entardecer.webp', './img/jogo/cena-r1-entardecer-borrado.webp', './img/jogo/cena-r1-noite.webp',
  './img/jogo/cena-r1-noite-borrado.webp', './img/jogo/cena-r2-amanhecer.webp', './img/jogo/cena-r2-amanhecer-borrado.webp', './img/jogo/cena-r2-dia.webp',
  './img/jogo/cena-r2-dia-borrado.webp', './img/jogo/cena-r2-entardecer.webp', './img/jogo/cena-r2-entardecer-borrado.webp', './img/jogo/cena-r2-noite.webp',
  './img/jogo/cena-r2-noite-borrado.webp', './img/jogo/cena-r3-amanhecer.webp', './img/jogo/cena-r3-amanhecer-borrado.webp', './img/jogo/cena-r3-dia.webp',
  './img/jogo/cena-r3-dia-borrado.webp', './img/jogo/cena-r3-entardecer.webp', './img/jogo/cena-r3-entardecer-borrado.webp', './img/jogo/cena-r3-noite.webp',
  './img/jogo/cena-r3-noite-borrado.webp', './img/jogo/cena-r4-amanhecer.webp', './img/jogo/cena-r4-amanhecer-borrado.webp', './img/jogo/cena-r4-dia.webp',
  './img/jogo/cena-r4-dia-borrado.webp', './img/jogo/cena-r4-entardecer.webp', './img/jogo/cena-r4-entardecer-borrado.webp', './img/jogo/cena-r4-noite.webp',
  './img/jogo/cena-r4-noite-borrado.webp', './img/jogo/cena-r5-amanhecer.webp', './img/jogo/cena-r5-amanhecer-borrado.webp', './img/jogo/cena-r5-dia.webp',
  './img/jogo/cena-r5-dia-borrado.webp', './img/jogo/cena-r5-entardecer.webp', './img/jogo/cena-r5-entardecer-borrado.webp', './img/jogo/cena-r5-noite.webp',
  './img/jogo/cena-r5-noite-borrado.webp', './img/jogo/cena-r6-amanhecer.webp', './img/jogo/cena-r6-amanhecer-borrado.webp', './img/jogo/cena-r6-dia.webp',
  './img/jogo/cena-r6-dia-borrado.webp', './img/jogo/cena-r6-entardecer.webp', './img/jogo/cena-r6-entardecer-borrado.webp', './img/jogo/cena-r6-noite.webp',
  './img/jogo/cena-r6-noite-borrado.webp', './img/jogo/cena-r7-amanhecer.webp', './img/jogo/cena-r7-amanhecer-borrado.webp', './img/jogo/cena-r7-dia.webp',
  './img/jogo/cena-r7-dia-borrado.webp', './img/jogo/cena-r7-entardecer.webp', './img/jogo/cena-r7-entardecer-borrado.webp', './img/jogo/cena-r7-noite.webp',
  './img/jogo/cena-r7-noite-borrado.webp', './img/jogo/cena-r8-amanhecer.webp', './img/jogo/cena-r8-amanhecer-borrado.webp', './img/jogo/cena-r8-dia.webp',
  './img/jogo/cena-r8-dia-borrado.webp', './img/jogo/cena-r8-entardecer.webp', './img/jogo/cena-r8-entardecer-borrado.webp', './img/jogo/cena-r8-noite.webp',
  './img/jogo/cena-r8-noite-borrado.webp', './img/jogo/cena-r9-amanhecer.webp', './img/jogo/cena-r9-amanhecer-borrado.webp', './img/jogo/cena-r9-dia.webp',
  './img/jogo/cena-r9-dia-borrado.webp', './img/jogo/cena-r9-entardecer.webp', './img/jogo/cena-r9-entardecer-borrado.webp', './img/jogo/cena-r9-noite.webp',
  './img/jogo/cena-r9-noite-borrado.webp', './img/jogo/cena-r10-amanhecer.webp', './img/jogo/cena-r10-amanhecer-borrado.webp', './img/jogo/cena-r10-dia.webp',
  './img/jogo/cena-r10-dia-borrado.webp', './img/jogo/cena-r10-entardecer.webp', './img/jogo/cena-r10-entardecer-borrado.webp', './img/jogo/cena-r10-noite.webp',
  './img/jogo/cena-r10-noite-borrado.webp', './img/abertura/r1-amanhecer.webp', './img/abertura/r1-dia.webp', './img/abertura/r1-entardecer.webp', './img/abertura/r1-noite.webp',
  './img/abertura/r1-pc-amanhecer.webp', './img/abertura/r1-pc-dia.webp', './img/abertura/r1-pc-entardecer.webp', './img/abertura/r1-pc-noite.webp', './js/jogo/logbook.js',
  './img/jogo/cena-r2.webp', './img/jogo/cena-r3.webp', './img/jogo/cena-r4.webp', './img/jogo/cena-r5.webp', './img/jogo/cena-r6.webp',
  './img/jogo/cena-r7.webp', './img/jogo/cena-r8.webp', './img/jogo/cena-r9.webp', './img/jogo/cena-r10.webp', './img/jogo/cena-r2-borrado.webp',
  './img/jogo/cena-r3-borrado.webp', './img/jogo/cena-r4-borrado.webp', './img/jogo/cena-r5-borrado.webp', './img/jogo/cena-r6-borrado.webp', './img/jogo/cena-r7-borrado.webp',
  './img/jogo/cena-r8-borrado.webp', './img/jogo/cena-r9-borrado.webp', './img/jogo/cena-r10-borrado.webp', './img/abertura/r2-amanhecer.webp', './img/abertura/r2-dia.webp',
  './img/abertura/r2-entardecer.webp', './img/abertura/r2-noite.webp', './img/abertura/r2-pc-amanhecer.webp', './img/abertura/r2-pc-dia.webp',
  './img/abertura/r2-pc-entardecer.webp', './img/abertura/r2-pc-noite.webp', './img/abertura/r3-amanhecer.webp', './img/abertura/r3-dia.webp', './img/abertura/r3-entardecer.webp',
  './img/abertura/r3-noite.webp', './img/abertura/r3-pc-amanhecer.webp', './img/abertura/r3-pc-dia.webp', './img/abertura/r3-pc-entardecer.webp',
  './img/abertura/r3-pc-noite.webp', './img/abertura/r4-amanhecer.webp', './img/abertura/r4-dia.webp', './img/abertura/r4-entardecer.webp', './img/abertura/r4-noite.webp',
  './img/abertura/r4-pc-amanhecer.webp', './img/abertura/r4-pc-dia.webp', './img/abertura/r4-pc-entardecer.webp', './img/abertura/r4-pc-noite.webp',
  './img/abertura/r5-amanhecer.webp', './img/abertura/r5-dia.webp', './img/abertura/r5-entardecer.webp', './img/abertura/r5-noite.webp', './img/abertura/r5-pc-amanhecer.webp',
  './img/abertura/r5-pc-dia.webp', './img/abertura/r5-pc-entardecer.webp', './img/abertura/r5-pc-noite.webp', './img/abertura/r6-amanhecer.webp', './img/abertura/r6-dia.webp',
  './img/abertura/r6-entardecer.webp', './img/abertura/r6-noite.webp', './img/abertura/r6-pc-amanhecer.webp', './img/abertura/r6-pc-dia.webp',
  './img/abertura/r6-pc-entardecer.webp', './img/abertura/r6-pc-noite.webp', './img/abertura/r7-amanhecer.webp', './img/abertura/r7-dia.webp', './img/abertura/r7-entardecer.webp',
  './img/abertura/r7-noite.webp', './img/abertura/r7-pc-amanhecer.webp', './img/abertura/r7-pc-dia.webp', './img/abertura/r7-pc-entardecer.webp',
  './img/abertura/r7-pc-noite.webp', './img/abertura/r8-amanhecer.webp', './img/abertura/r8-dia.webp', './img/abertura/r8-entardecer.webp', './img/abertura/r8-noite.webp',
  './img/abertura/r8-pc-amanhecer.webp', './img/abertura/r8-pc-dia.webp', './img/abertura/r8-pc-entardecer.webp', './img/abertura/r8-pc-noite.webp',
  './img/abertura/r9-amanhecer.webp', './img/abertura/r9-dia.webp', './img/abertura/r9-entardecer.webp', './img/abertura/r9-noite.webp', './img/abertura/r9-pc-amanhecer.webp',
  './img/abertura/r9-pc-dia.webp', './img/abertura/r9-pc-entardecer.webp', './img/abertura/r9-pc-noite.webp', './img/abertura/r10-amanhecer.webp', './img/abertura/r10-dia.webp',
  './img/abertura/r10-entardecer.webp', './img/abertura/r10-noite.webp', './img/abertura/r10-pc-amanhecer.webp', './img/abertura/r10-pc-dia.webp',
  './img/abertura/r10-pc-entardecer.webp', './img/abertura/r10-pc-noite.webp', './js/dados/lore-regioes.js', './css/inicio.css', './css/tema.css', './css/rotina.css',
  './css/evolucao.css', './js/icones.js', './js/jogo/config.js', './js/jogo/fontes.js', './js/jogo/motor.js', './js/jogo/jogo-servico.js', './js/jogo/turno.js',
  './js/jogo/radio.js', './js/jogo/radio-proximos.js', './js/jogo/radio-prazos.js', './js/jogo/chamados-servico.js', './js/jogo/chamados-lista.js', './js/jogo/radio-gerenciar.js', './js/modulos/notificacoes.js',
  './js/modulos/duo-ofensiva.js', './js/modulos/duo-hoje.js', './js/servicos/notif-servico.js', './js/jogo/lore.js',
  './js/jogo/rotina-2027-ui.js', './js/jogo/desafios-servico.js', './js/jogo/desafios-ui.js', './js/jogo/refugio.js', './js/jogo/taverna.js', './js/jogo/taverneiro.js', './js/dados/taverneiro.js', './js/dados/desafios.js',
  './js/dados/tome.js', './js/servicos/estudos-hub.js', './js/dados/transmissoes.js', './js/jogo/arquivo.js', './js/modulos/no-jogo.js', './js/modulos/saude-fase7.js',
  './js/modulos/treino.js', './js/servicos/saude-servico.js', './js/servicos/treino-servico.js', './js/servicos/metas-vivas.js', './css/jogo.css', './css/jogo-tema.css',
  './css/jogo-areas.css', './css/taverna.css', './fontes/caveat-latin-700-normal.woff2', './js/jogo/telas.js', './js/jogo/mapa.js', './js/jogo/ficha.js', './js/jogo/conquistas.js', './js/jogo/triagem.js', './js/modulos/fin-fase3.js',
  './js/modulos/rotina-cal.js', './js/modulos/diario-detox.js', './js/servicos/detox-servico.js', './js/servicos/fin-plano.js', './js/servicos/imagens-servico.js',
  './js/modulos/areas.js', './js/dados/lore-postos.js', './img/jogo/mapa-vale.webp', './img/jogo/mapa-r2.webp', './img/jogo/mapa-r3.webp', './img/jogo/mapa-r4.webp',
  './img/jogo/mapa-r5.webp', './img/jogo/mapa-r6.webp', './img/jogo/mapa-r7.webp', './img/jogo/mapa-r8.webp', './img/jogo/mapa-r9.webp', './img/jogo/mapa-r10.webp',
  './img/jogo/vale-borrado.webp', './fontes/oswald-latin-600-normal.woff2', './fontes/oswald-latin-700-normal.woff2', './img/jogo/vale.webp', './img/jogo/lua.webp',
  './img/jogo/lavinia.webp', './img/jogo/bernardo.webp', './img/fundo/amanhecer.webp', './img/fundo/dia.webp', './img/fundo/entardecer.webp', './img/fundo/noite.webp',
  './img/fundo/pc-amanhecer.webp', './img/fundo/pc-dia.webp', './img/fundo/pc-entardecer.webp', './img/fundo/pc-noite.webp', './js/modulos/abertura.js', './icones/icone-192.png',
  './icones/icone-512.png', './js/dicas.js', './js/jogo/mapa3d-kit.js', './js/jogo/mapa3d.js', './js/modulos/aj-ui.js', './js/modulos/avisos-topo.js', './js/modulos/cadeado.js',
  './js/modulos/clima.js', './js/modulos/futebol.js', './js/modulos/refugio-lazer.js',
  './js/modulos/rotina-painel.js', './js/modulos/viagens-roteiro.js', './js/servicos/clima-servico.js', './js/servicos/futebol-servico.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      // espera a rede no máximo 2,5 s; depois usa o cache
      const rede = fetch(e.request, { cache: 'no-cache' }); // sempre confere com o servidor se há versão nova
      const resp = await Promise.race([rede, new Promise((_, rej) => setTimeout(() => rej('lento'), 2500))]);
      if (resp.ok) cache.put(e.request, resp.clone());
      return resp;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) || (await cache.match('./index.html')) || Response.error();
    }
  })());
});

// ---------- Notificações (v2.5.1): o servidor manda um push vazio; aqui buscamos o texto dos lembretes devidos ----------
async function lerNotifCache(k, padrao) { try { const r = await (await caches.open('notif')).match('./' + k); return r ? await r.json() : padrao; } catch { return padrao; } }
async function gravarNotifCache(k, v) { await (await caches.open('notif')).put('./' + k, new Response(JSON.stringify(v))); }
async function mostrarDevidos(dados) {
  const cfg = await lerNotifCache('notif-cfg', null), vistos = await lerNotifCache('notif-vistos', []);
  let itens = [];
  // v2.5.4: o servidor manda o texto cifrado no próprio push; só busca em /push/devidos se vier vazio
  try { const j = dados && dados.json(); if (Array.isArray(j?.itens)) itens = j.itens; } catch { /* push sem texto */ }
  if (!itens.length) try {
    if (cfg?.url) { const r = await fetch(cfg.url + '/push/devidos', { headers: { 'X-Chave': cfg.chave || '' } }); if (r.ok) itens = (await r.json()).itens || []; }
  } catch { /* sem rede */ }
  const novos = itens.filter((x) => !vistos.includes(x.id));
  if (!novos.length) {
    // o navegador exige mostrar algo a cada push: só cai aqui se a busca falhar
    if (!itens.length) return self.registration.showNotification('Depois da Queda', { body: 'Lembrete do rádio: abra o app para ver.', tag: 'lembrete', icon: './icones/icone-192.png', data: { url: 'refugio' } });
    return;
  }
  for (const x of novos) await self.registration.showNotification(x.titulo || 'Depois da Queda', { body: x.corpo || '', tag: x.id, icon: './icones/icone-192.png', data: { url: x.url || 'refugio' } });
  await gravarNotifCache('notif-vistos', [...vistos, ...novos.map((x) => x.id)].slice(-200));
  // v2.6.0: com o app aberto, o lembrete também aparece como aviso dentro do app
  for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ tipo: 'lembrete', itens: novos.map((x) => ({ titulo: x.titulo, corpo: x.corpo, url: x.url })) });
}
self.addEventListener('push', (e) => e.waitUntil(mostrarDevidos(e.data)));
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const destino = new URL('./#' + (e.notification.data?.url || 'refugio'), self.registration.scope).href;
  e.waitUntil((async () => {
    const abas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of abas) if (c.url.startsWith(self.registration.scope)) { await c.focus(); try { await c.navigate(destino); } catch { /* */ } return; }
    await self.clients.openWindow(destino);
  })());
});
