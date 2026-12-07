// Service Worker: rede primeiro (sempre a versão mais nova quando online),
// cache como reserva (funciona offline). Não precisa mudar versão a cada edição.
const CACHE = 'organizador';
const ARQUIVOS = [
  './', './index.html', './manifest.json', './css/estilo.css',
  './js/app.js', './js/db.js', './js/sync.js', './js/ui.js', './js/servicos/estoque-servico.js',
  './js/modulos/dashboard.js', './js/modulos/estoque.js', './js/modulos/compras.js', './js/modulos/config.js',
  './js/servicos/rotina-servico.js', './js/modulos/rotina.js', './js/modulos/rotina-semana.js', './js/modulos/rotina-historico.js',
  './js/modulos/rotina-falhas.js', './js/modulos/rotina-form.js', './js/modulos/agua.js',
  './js/modulos/rotina-atividades.js', './js/modulos/rotina-viagem.js', './js/modulos/estoque-itemform.js', './js/modulos/compras-ajustes.js', './js/modulos/compras-analise.js', './js/modulos/lua.js', './js/modulos/lua-abas.js', './js/modulos/lua-estado.js', './js/modulos/lua-flutuante.js', './js/modulos/lua-ficha.js', './js/servicos/lua-servico.js',
  './js/servicos/estudos-servico.js', './js/modulos/estudos.js', './js/modulos/cron-flutuante.js', './js/modulos/estudos-curso.js', './js/modulos/estudos-disciplina.js',
  './js/modulos/estudos-cursos.js', './js/modulos/duolingo.js', './js/modulos/unidades.js',
  './js/servicos/fin-servico.js', './js/modulos/financas.js', './js/modulos/fin-resumo.js', './js/modulos/fin-listas.js', './js/modulos/fin-lancar.js', './js/modulos/fin-config.js',
  './js/servicos/online-servico.js', './js/servicos/precos-servico.js', './js/servicos/backup-servico.js', './js/modulos/busca.js', './js/modulos/fin-assinaturas.js', './js/servicos/pessoal-servico.js', './js/modulos/estudos-metas.js', './js/modulos/estudos-leituras.js', './js/servicos/extras-servico.js', './js/servicos/pluggy-servico.js', './js/modulos/fin-banco.js', './js/modulos/fin-cartoes.js', './js/servicos/dia-servico.js', './js/modulos/dia-plano.js', './js/modulos/dia-ajustes.js', './js/servicos/limpeza-servico.js', './js/servicos/diario-servico.js', './js/modulos/plano-campos.js', './js/modulos/diario-form.js', './js/modulos/dia-revisao.js', './js/modulos/rotina-diario.js', './js/servicos/casa-servico.js', './js/modulos/casa.js', './js/modulos/casa-mais.js', './js/modulos/passos.js', './js/modulos/casa-duplicadas.js', './js/servicos/historico-compras-servico.js', './js/servicos/cdi-servico.js', './js/modulos/compras-historico.js', './js/modulos/fin-catpicker.js', './js/servicos/sono-servico.js', './js/modulos/sono.js', './js/modulos/saude.js', './js/servicos/idiomas-servico.js', './js/servicos/idiomas-rotina.js', './js/dados/gramatica-de.js', './js/modulos/duo-comum.js', './js/modulos/duo-treino.js', './js/modulos/duo-alemao.js', './js/dica-grafico.js', './lib/chess.mjs', './js/dados/xadrez-aberturas.js', './js/dados/xadrez-padroes.js', './js/servicos/xadrez-servico.js', './js/modulos/xadrez-tabuleiro.js', './js/modulos/xadrez-pecas.js', './js/modulos/xadrez.js', './js/cripto-nucleo.js', './js/servicos/cripto-servico.js', './js/modulos/fin-senha.js', './js/modulos/fin-seguranca.js', './lib/noble/chacha.js', './lib/noble/arx.js', './lib/noble/poly1305.js', './lib/noble/utils.js', './js/modulos/online.js',
  './fontes/fraunces-latin-wght-normal.woff2', './fontes/inter-latin-400-normal.woff2', './fontes/inter-latin-500-normal.woff2', './fontes/inter-latin-600-normal.woff2',
  './fontes/inter-latin-700-normal.woff2', './fontes/ibm-plex-mono-latin-500-normal.woff2', './fontes/ibm-plex-mono-latin-600-normal.woff2',
  './lib/vue.esm-browser.prod.js', './lib/dexie.mjs', './lib/geo.js', './js/modulos/viagens.js', './js/modulos/viagens-globo.js', './js/servicos/viagens-servico.js', './js/servicos/migracoes.js', './js/servicos/frentes-servico.js', './js/modulos/trabalho.js', './js/servicos/trabalho-servico.js', './js/servicos/compras-jogo.js', './js/jogo/semana-servico.js', './js/modulos/prioridades.js', './js/modulos/lore.js', './js/dados/lore-regioes.js',
  './css/abertura.css', './css/inicio.css', './css/tema.css', './css/rotina.css', './css/evolucao.css', './js/icones.js', './js/dados/frases.js', './js/jogo/config.js', './js/jogo/fontes.js', './js/jogo/motor.js', './js/jogo/jogo-servico.js', './js/jogo/turno.js', './js/jogo/radio.js', './js/jogo/chamados-servico.js', './js/jogo/chamados-lista.js', './js/jogo/lore.js', './js/jogo/rotina-2027-ui.js', './js/jogo/desafios-servico.js', './js/jogo/desafios-ui.js', './js/jogo/refugio.js', './js/jogo/mercador.js', './js/dados/desafios.js', './js/dados/tome.js', './js/modulos/estudos-2027.js', './js/modulos/estudos-evolucao.js', './js/modulos/estudos-materiais.js', './js/servicos/estudos-hub.js', './js/dados/transmissoes.js', './js/jogo/arquivo.js', './js/modulos/no-jogo.js', './js/modulos/saude-fase7.js', './js/modulos/treino.js', './js/servicos/saude-servico.js', './js/servicos/treino-servico.js', './js/servicos/metas-vivas.js', './css/jogo.css', './css/jogo-tema.css', './css/jogo-areas.css', './js/jogo/telas.js', './js/jogo/mapa.js', './js/jogo/ficha.js', './js/jogo/conquistas.js', './js/jogo/triagem.js', './js/modulos/fin-fase3.js', './js/modulos/rotina-cal.js', './js/modulos/diario-detox.js', './js/servicos/detox-servico.js', './js/servicos/fin-plano.js', './js/servicos/imagens-servico.js', './js/modulos/areas.js', './js/dados/lore-postos.js', './img/jogo/mapa-vale.webp', './img/jogo/mapa-r2.webp', './img/jogo/mapa-r3.webp', './img/jogo/mapa-r4.webp', './img/jogo/mapa-r5.webp', './img/jogo/mapa-r6.webp', './img/jogo/mapa-r7.webp', './img/jogo/mapa-r8.webp', './img/jogo/mapa-r9.webp', './img/jogo/mapa-r10.webp', './img/jogo/vale-borrado.webp', './fontes/oswald-latin-600-normal.woff2', './fontes/oswald-latin-700-normal.woff2', './img/jogo/vale.webp', './img/jogo/lua.webp', './img/jogo/lavinia.webp', './img/jogo/bernardo.webp', './js/modulos/inicio-arte.js', './img/fundo/amanhecer.webp', './img/fundo/dia.webp', './img/fundo/entardecer.webp', './img/fundo/noite.webp', './img/fundo/pc-amanhecer.webp', './img/fundo/pc-dia.webp', './img/fundo/pc-entardecer.webp', './img/fundo/pc-noite.webp', './css/abertura-cenas.css', './js/modulos/abertura.js', './img/abertura/amanhecer.svg', './img/abertura/amanhecer.webp', './img/abertura/dia.svg', './img/abertura/dia.webp', './img/abertura/entardecer.svg', './img/abertura/entardecer.webp', './img/abertura/noite.svg', './img/abertura/noite.webp', './img/abertura/pc-amanhecer.svg', './img/abertura/pc-amanhecer.webp', './img/abertura/pc-dia.svg', './img/abertura/pc-dia.webp', './img/abertura/pc-entardecer.svg', './img/abertura/pc-entardecer.webp', './img/abertura/pc-noite.svg', './img/abertura/pc-noite.webp', './icones/icone-192.png', './icones/icone-512.png'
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
