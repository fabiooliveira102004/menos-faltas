// Autor: Fábio Daniel Araújo Oliveira
// Service worker da app da dona. Guarda a app numa cache com versão para funcionar sem rede.
// Nunca guarda pedidos à API nem ao painel do Fábio, nem pedidos de outros sítios (wa.me).
// Os ficheiros saem da cache e atualizam-se por trás. Para obrigar a uma cache nova
// (por exemplo depois de tirar ficheiros), mude VERSAO, e as caches antigas apagam-se sozinhas.

const VERSAO = 'menos-faltas-app-v12';
const PREFIXO = 'menos-faltas-app-';

// Tudo o que a app precisa para abrir sem rede. Caminhos relativos a esta pasta.
const FICHEIROS = [
  './',
  './index.html',
  './app.css',
  './manifest.webmanifest',
  '../estilos/tokens.css',
  '../estilos/base.css',
  '../estilos/componentes.css',
  '../estilos/movimento.css',
  '../estilos/quadro.css',
  '../fontes/archivo-latin-wdth-normal.woff2',
  '../estilos/movimento.js',
  '../icones/icones.svg',
  '../icones/simbolo.svg',
  '../icones/icone.svg',
  '../icones/icone-180.png',
  '../icones/icone-192.png',
  '../icones/icone-512.png',
  '../js/nucleo/index.js',
  '../js/nucleo/ids.js',
  '../js/nucleo/telefone.js',
  '../js/nucleo/datas.js',
  '../js/nucleo/contas.js',
  '../js/nucleo/regra.js',
  '../js/nucleo/lembretes.js',
  '../js/nucleo/tipos.js',
  '../js/nucleo/sitios.js',
  '../js/nucleo/precos.js',
  '../js/nucleo/mensagens.js',
  '../js/nucleo/resumo.js',
  '../js/nucleo/armazenamento.js',
  '../js/nucleo/series.js',
  '../js/nucleo/demo.js',
  '../js/app/config.js',
  '../js/app/logica.js',
  '../js/app/loja.js',
  '../js/app/negocio.js',
  '../js/app/dom.js',
  '../js/app/folhas.js',
  '../js/app/acoes.js',
  '../js/app/vibrar.js',
  '../js/app/nova.js',
  '../js/app/demo.js',
  '../js/app/app.js',
  '../js/app/ecras/comum.js',
  '../js/app/ecras/hoje.js',
  '../js/app/ecras/agenda.js',
  '../js/app/palhetas.js',
  '../js/app/ecras/sinais.js',
  '../js/app/ecras/numeros.js',
  '../js/app/ecras/ficha.js',
  '../js/app/ecras/regra.js',
  '../js/app/ecras/definicoes.js',
  '../js/app/ecras/formularios.js',
  '../js/app/ecras/configuracao.js',
];

// Pedidos que nunca passam pela cache.
function proibido(url) {
  return /\/(api|painel)(\/|$)/.test(url.pathname);
}

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(VERSAO)
      .then((cache) => cache.addAll(FICHEIROS.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith(PREFIXO) && n !== VERSAO).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin || proibido(url)) return;

  // Abrir a app (com ?demo, ?d= ou #hoje) serve sempre a mesma página.
  if (pedido.mode === 'navigate') {
    evento.respondWith(
      fetch(pedido)
        .then((resposta) => {
          if (resposta.ok && (url.pathname.endsWith('/app/') || url.pathname.endsWith('/app/index.html'))) {
            const copia = resposta.clone();
            caches.open(VERSAO).then((cache) => cache.put('./index.html', copia));
          }
          return resposta;
        })
        .catch(() => caches.match('./index.html', { ignoreSearch: true })),
    );
    return;
  }

  // As demonstrações personalizadas vêm da rede primeiro, para estarem sempre atualizadas.
  if (/\/d\/[^/]+\.json$/.test(url.pathname)) {
    evento.respondWith(
      fetch(pedido)
        .then((resposta) => {
          if (resposta.ok) {
            const copia = resposta.clone();
            caches.open(VERSAO).then((cache) => cache.put(pedido, copia));
          }
          return resposta;
        })
        .catch(() => caches.match(pedido)),
    );
    return;
  }

  // O resto da app sai logo da cache e atualiza-se por trás, para a próxima abertura.
  // O que não estava na cache vem da rede e não se guarda.
  evento.respondWith(
    caches.open(VERSAO).then(async (cache) => {
      const guardada = await cache.match(pedido, { ignoreSearch: true });
      if (!guardada) return fetch(pedido);
      fetch(pedido)
        .then((nova) => (nova.ok ? cache.put(pedido, nova) : undefined))
        .catch(() => {});
      return guardada;
    }),
  );
});
