// Service Worker. Código: rede primeiro (sempre a versão mais nova quando online), cache como reserva offline.
// Imagens: cache primeiro (não mudam dentro de uma versão). Trocou uma imagem mantendo o nome? Mude o CACHE.
const CACHE = 'depois-da-queda-2.54.0';
// Sem estes o app não abre offline: se um falhar, a instalação falha.
const ARQUIVOS = [
  './', './index.html', './manifest.json',
  './css/estilo.css', './css/evolucao.css', './css/inicio.css', './css/jogo-areas.css', './css/jogo-tema.css', './css/jogo.css', './css/pixel.css', './css/financas.css', './css/diario.css', './css/rotina.css',
  './fontes/alegreya-latin-400-italic.woff2', './fontes/alegreya-latin-400-normal.woff2', './fontes/alegreya-latin-700-normal.woff2', './fontes/caveat-latin-600-normal.woff2', './fontes/im-fell-english-sc-latin-400-normal.woff2',
  './css/taverna.css', './css/tema.css', './fontes/fraunces-latin-wght-normal.woff2', './fontes/ibm-plex-mono-latin-500-normal.woff2',
  './fontes/ibm-plex-mono-latin-600-normal.woff2', './fontes/inter-latin-400-normal.woff2', './fontes/inter-latin-500-normal.woff2',
  './fontes/inter-latin-600-normal.woff2', './fontes/inter-latin-700-normal.woff2', './js/app.js', './js/cripto-nucleo.js', './js/dados/desafios.js',
  './js/dados/lore-postos.js', './js/dados/lore-regioes.js', './js/dados/mapas-pos.js', './js/dados/taverneiro.js', './js/dados/tome.js', './js/dados/transmissoes.js',
  './js/db.js', './js/dica-grafico.js', './js/dicas.js', './js/icones.js', './js/jogo/arquivo.js', './js/jogo/cena.js', './js/jogo/chamados-lista.js',
  './js/jogo/chamados-servico.js', './js/jogo/config.js', './js/jogo/conquistas.js', './js/jogo/desafios-servico.js', './js/jogo/desafios-ui.js', './js/jogo/ficha.js',
  './js/jogo/fontes.js', './js/jogo/jogo-servico.js', './js/jogo/logbook.js', './js/jogo/lore.js', './js/jogo/mapa.js', './js/jogo/momentos.js', './js/jogo/motor.js',
  './js/jogo/radio-gerenciar.js', './js/jogo/radio-prazos.js', './js/jogo/radio-proximos.js', './js/jogo/radio.js', './js/jogo/refugio.js', './js/jogo/rotina-2027-ui.js',
  './js/jogo/semana-servico.js', './js/jogo/taverna.js', './js/jogo/taverneiro.js', './js/jogo/telas.js', './js/jogo/turno.js',
  './js/modulos/abertura.js', './js/modulos/agua.js', './js/modulos/aj-ui.js', './js/modulos/areas.js', './js/modulos/avisos-topo.js', './js/modulos/busca.js',
  './js/modulos/cadeado.js', './js/modulos/casa-duplicadas.js', './js/modulos/casa.js', './js/modulos/checar-rotina.js', './js/modulos/clima.js',
  './js/modulos/comeco-2027.js', './js/modulos/compras-ajustes.js', './js/modulos/compras-analise.js', './js/modulos/compras-historico.js', './js/modulos/compras.js', './js/modulos/config.js',
  './js/modulos/cron-flutuante.js', './js/modulos/dia-ajustes.js', './js/modulos/dia-plano.js', './js/modulos/dia-revisao.js', './js/modulos/diario-detox.js',
  './js/modulos/duo-alemao.js', './js/modulos/duo-comum.js', './js/modulos/duo-hoje.js', './js/modulos/duo-ofensiva.js', './js/modulos/estoque-itemform.js',
  './js/modulos/estoque.js', './js/modulos/estudos-curso.js', './js/modulos/estudos-cursos.js', './js/modulos/estudos-disciplina.js', './js/modulos/pos-foco.js', './js/modulos/pos-grafico.js', './js/modulos/estudos-leituras.js',
  './js/modulos/estudos-metas.js', './js/modulos/estudos.js',
 
  './js/modulos/fin-agora.js', './js/modulos/fin-ajustes.js', './js/modulos/fin-gastos.js', './js/modulos/fin-janelas.js', './js/modulos/fin-plano.js',
  './js/modulos/fin-proximos.js', './js/modulos/fin-banco.js', './js/servicos/banco-conta.js', './js/servicos/banco-servico.js', './js/modulos/fin-refugio.js', './js/modulos/fin-resumo.js', './js/servicos/resumo-servico.js', './js/modulos/fin-ui.js', './js/servicos/fin-conta.js', './js/modulos/fin-seguranca.js',
  './js/modulos/fin-senha.js', './js/modulos/financas.js', './js/modulos/futebol.js', './js/modulos/lavinia.js', './js/modulos/lore.js', './js/modulos/lua-abas.js',
  './js/modulos/lua-estado.js', './js/modulos/lua-ficha.js', './js/modulos/lua-flutuante.js', './js/modulos/lua.js', './js/modulos/no-jogo.js',
  './js/modulos/notificacoes.js', './js/modulos/online.js', './js/modulos/passos.js', './js/modulos/plano-campos.js', './js/modulos/prioridades.js',
  './js/modulos/refugio-lazer.js', './js/modulos/rotina-atividades.js', './js/modulos/rotina-cal.js', './js/modulos/rotina-form.js', './js/modulos/rotina-painel.js',
  './js/modulos/rotina-semana.js', './js/modulos/rotina-sem7.js', './js/servicos/passos-servico.js', './js/modulos/rotina-viagem.js', './js/modulos/rotina.js', './js/modulos/saude-fase7.js', './js/modulos/saude.js',
  './js/modulos/saude-relogio.js', './js/modulos/graf-saude.js', './js/modulos/splash.js', './js/modulos/trabalho-agenda.js', './js/modulos/trabalho.js', './js/modulos/treino.js', './js/modulos/unidades.js',
  './js/modulos/viagens-globo.js', './js/modulos/viagens-roteiro.js', './js/modulos/viagens.js', './js/modulos/xadrez-tabuleiro.js', './js/modulos/xadrez.js',
  './js/servicos/backup-servico.js', './js/servicos/casa-servico.js', './js/servicos/clima-servico.js', './js/servicos/comeco-servico.js', './js/servicos/compras-jogo.js',
  './js/servicos/cripto-servico.js', './js/servicos/detox-servico.js', './js/servicos/dia-servico.js', './js/servicos/estoque-servico.js', './js/servicos/estudos-hub.js',
  './js/servicos/estudos-servico.js', './js/servicos/extras-servico.js', './js/servicos/fin-servico.js', './js/servicos/frentes-servico.js',
  './js/servicos/folgas.js', './js/servicos/futebol-servico.js', './js/servicos/historico-compras-servico.js', './js/servicos/idiomas-servico.js', './js/servicos/imagens-servico.js',
  './js/servicos/lavinia-servico.js', './js/servicos/limpeza-servico.js', './js/servicos/lua-servico.js', './js/servicos/metas-vivas.js', './js/servicos/migracoes.js',
  './js/servicos/notif-servico.js', './js/servicos/online-servico.js', './js/servicos/pessoal-servico.js',
  './js/servicos/precos-servico.js', './js/servicos/rotina-servico.js', './js/servicos/saude-servico.js', './js/servicos/sono-servico.js', './js/servicos/relogio-servico.js', './js/servicos/estresse-leitor.js',
  './js/servicos/natacao.js', './js/servicos/trabalho-servico.js', './js/servicos/treino-servico.js', './js/servicos/viagens-servico.js', './js/servicos/xadrez-servico.js', './js/sync.js',
  './js/ui.js', './lib/chess.mjs', './lib/dexie.mjs', './lib/geo.js', './lib/noble/arx.js', './lib/noble/chacha.js', './lib/noble/poly1305.js', './lib/noble/utils.js',
  './lib/vue.esm-browser.prod.js'
];
// Essenciais do visual: se uma falhar, a instalação continua. Postos, mapas, névoa e o resto entram no cache quando aparecem na tela.
const IMAGENS = [
  './img/diario/a-metas.webp', './img/diario/a-rotina.webp', './img/diario/a-viagens.webp', './img/diario/couro.webp', './img/diario/l-correndo.webp', './img/diario/l-dormindo.webp', './img/diario/l-sentada.webp', './img/diario/mesa.webp', './img/diario/papel-manha.webp', './img/diario/papel-noite.webp', './img/diario/s-detox.webp', './img/diario/s-refugio.webp', './img/diario/s-viagens.webp',
  './img/cena/refugio-base-amanhecer.webp', './img/cena/refugio-base-dia.webp', './img/cena/refugio-base-entardecer.webp', './img/cena/refugio-base-noite.webp',
  './img/jogo/bernardo-feliz.webp', './img/jogo/bernardo.webp', './img/jogo/lavinia-feliz.webp', './img/jogo/lavinia.webp', './img/jogo/lua.webp',
  './img/lua/alerta.webp', './img/lua/correndo.webp', './img/lua/curiosa.webp', './img/lua/deitada.webp', './img/lua/dormindo.webp', './img/lua/sentada.webp',
  './img/ui/ia-alemao.png', './img/ui/ia-casa.png', './img/ui/ia-clima.png', './img/ui/ia-cursos.png', './img/ui/ia-detox.png', './img/ui/ia-financas.png',
  './img/ui/ia-futebol.png', './img/ui/ia-hobbies.png', './img/ui/ia-lavinia.png', './img/ui/ia-lore.png', './img/ui/ia-lua.png', './img/ui/ia-mais.png',
  './img/ui/ia-metas.png', './img/ui/ia-pos.png', './img/ui/ia-rotina.png', './img/ui/ia-saude.png', './img/ui/ia-trabalho.png', './img/ui/ia-treino.png',
  './img/ui/ia-viagens.png', './img/ui/ia-xadrez.png', './img/ui/ic-agua.png', './img/ui/ic-combustivel.png', './img/ui/ic-comida.png', './img/ui/ic-conhecimento.png',
  './img/ui/ic-ficha.png', './img/ui/ic-laco.png', './img/ui/ic-mapa.png', './img/ui/ic-mochila.png', './img/ui/ic-radio.png', './img/ui/ic-refugio.png',
  './img/ui/ic-sucata.png', './img/ui/ic-taverna.png', './img/ui/moldura-madeira.png', './icones/apple-180.png', './icones/favicon-32.png', './icones/icone-192.png',
  './icones/icone-512.png', './icones/icone-maskable-192.png', './icones/icone-maskable-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => { await c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: 'no-cache' }))); await Promise.allSettled(IMAGENS.map((f) => c.add(f))); }).then(() => self.skipWaiting()));
});
// apaga só o cache antigo do app; o cache 'notif' (lembretes) fica
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k === 'organizador' || (k.startsWith('depois-da-queda-') && k !== CACHE)).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const imagem = /\/(img|icones)\//.test(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), guardado = () => cache.match(e.request, { ignoreSearch: true });
    if (imagem) { const g = await guardado(); if (g) return g; }
    const rede = fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    rede.catch(() => { /* tratado abaixo */ });
    try {
      // código: espera a rede no máximo 2,5 s; depois usa o cache
      return await (imagem ? rede : Promise.race([rede, new Promise((_, rej) => setTimeout(() => rej('lento'), 2500))]));
    } catch {
      const g = await guardado(); if (g) return g;
      try { return await rede; } catch { return (e.request.mode === 'navigate' && await cache.match('./index.html')) || Response.error(); }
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
