// Autor: Fábio Daniel Araújo Oliveira
// Arranque da app da dona. Lê os dados (ou gera a demonstração), monta a casca da página
// (faixa da demonstração, ecrã, barra de baixo e menu), trata da
// navegação por hash com os ecrãs a deslizar, do Desfazer de 5 segundos, da abertura com
// o símbolo, do armazenamento persistente e do service worker.

import {
  ler, gravar, documentoVazio, gerarDemo, ErroDados, CHAVE, CHAVE_DEMO, hoje, linkWhatsApp,
} from '../nucleo/index.js';
import {
  trocarEcra, mostrarToast, contarNumeros, abertura, prefereMenosMovimento,
} from '../../estilos/movimento.js';
import { h, icone, limpar, anunciar, semQuebra, botao, campo } from './dom.js';
import { criarFolha } from './folhas.js';
import { Loja } from './loja.js';
import {
  lerRota, hashDaRota, direcaoEntre, modoDaPagina, SEPARADORES, contarAtrasados, deveMostrarAbertura,
  ehIOS, precisaDeEcraPrincipal, refDaMarcacao, confirmacaoEscritaValida, PALAVRA_APAGAR,
} from './logica.js';
import { abrirNovaMarcacao, abrirRegistarFalta } from './nova.js';
import { criarFaixa, cartaoDemo, abrirExperimente, linkQueroIsto, enderecoComecar } from './demo.js';
import { ecraHoje } from './ecras/hoje.js';
import { ecraAmanha } from './ecras/amanha.js';
import { ecraSinais } from './ecras/sinais.js';
import { ecraNumeros } from './ecras/numeros.js';
import { ecraFicha } from './ecras/ficha.js';
import { ecraRegra } from './ecras/regra.js';
import { ecraDefinicoes, botaoImportar } from './ecras/definicoes.js';
import { criarConfiguracao, lerDemoPersonalizada } from './ecras/configuracao.js';
import { FABIO_WHATSAPP } from './config.js';

// A app só aceita ser mostrada dentro de uma página do próprio site (o telemóvel da montra).
// Metida num iframe de outro site, não arranca, para ninguém a pôr por baixo de outra página.
function emolduradaPorOutroSite() {
  if (window.top === window.self) return false;
  try {
    return window.top.location.origin !== window.location.origin;
  } catch {
    return true;
  }
}

const ECRAS = {
  hoje: { titulo: 'Hoje', desenhar: ecraHoje },
  amanha: { titulo: 'Amanhã', desenhar: ecraAmanha },
  sinais: { titulo: 'Sinais', desenhar: ecraSinais },
  numeros: { titulo: 'Números', desenhar: ecraNumeros },
  ficha: { titulo: 'Marcação', desenhar: ecraFicha },
  regra: { titulo: 'Regra e mensagens', desenhar: ecraRegra },
  definicoes: { titulo: 'Definições', desenhar: ecraDefinicoes },
};

const CHAVE_ABERTURA = 'menos-faltas.abertura';
const CHAVE_ABERTURA_DEMO = 'menos-faltas.abertura-demo';

const modo = modoDaPagina(location.search);
const raizApp = document.getElementById('app');

// Acesso ao armazenamento sem rebentar em modo privado antigo.
const guardado = {
  ler(storage, chave) { try { return storage.getItem(chave); } catch { return null; } },
  gravar(storage, chave, valor) { try { storage.setItem(chave, valor); } catch { /* sem espaço ou proibido */ } },
};

/* ---------------------------------------------------------
   Abertura com o símbolo a formar-se
   --------------------------------------------------------- */

function talvezAbertura() {
  const diaDeHoje = hoje();
  const mostrar = deveMostrarAbertura({
    demo: modo.demo,
    diaDeHoje,
    ultimoDia: guardado.ler(localStorage, CHAVE_ABERTURA),
    vistaNaSessao: guardado.ler(sessionStorage, CHAVE_ABERTURA_DEMO) === '1',
    menosMovimento: prefereMenosMovimento(),
  });
  if (!mostrar) return;
  if (modo.demo) guardado.gravar(sessionStorage, CHAVE_ABERTURA_DEMO, '1');
  else guardado.gravar(localStorage, CHAVE_ABERTURA, diaDeHoje);

  const svg = '<svg class="simbolo" viewBox="0 0 64 64" fill="none" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">'
    + '<path class="simbolo__traco" pathLength="1" stroke="#141614" d="M10 44V27a6.5 6.5 0 0 1 13 0v17V27a6.5 6.5 0 0 1 13 0v10"/>'
    + '<path class="simbolo__fecho" pathLength="1" stroke="#12b76a" d="M36 37l6 7 13-19"/></svg>';
  const cortina = h('div', { class: 'abertura', 'aria-hidden': 'true' });
  cortina.innerHTML = svg; // desenho fixo, sem dados da dona
  cortina.append(h('p', { class: 'abertura__nome' }, 'Menos Faltas'));
  document.body.prepend(cortina);
  abertura({ umaVezPorSessao: false });
}

/* ---------------------------------------------------------
   Contexto partilhado pelos ecrãs
   --------------------------------------------------------- */

const ctx = {
  loja: null,
  demo: modo.demo,
  demoPersonalizada: false,
  codigoDemo: modo.codigo,
  numeroExperimente: '',
  destaque: null,
  recebidosAgora: null,
  voltarPara: '#hoje',
  agora: () => new Date(),
  anunciar,

  /**
   * Muda os dados com Desfazer durante 5 segundos. aoVoltar guarda o destaque para quando a
   * dona voltar do WhatsApp, para o visto se desenhar à vista dela.
   */
  mudar(transformar, { texto = null, destaque = null, visto = false, aoVoltar = false } = {}) {
    let r;
    try {
      r = ctx.loja.mudar(transformar);
    } catch (e) {
      ctx.toast(e instanceof ErroDados ? e.message : 'Não foi possível gravar. O telemóvel pode estar sem espaço.');
      if (!(e instanceof ErroDados)) console.error(e);
      return null;
    }
    ctx.destaque = destaque ? { id: destaque, visto, aoVoltar, ate: Date.now() + 2 * 60 * 1000 } : null;
    if (texto) {
      mostrarToast({
        texto: semQuebra(texto),
        onde: zonaToast(),
        aoDesfazer: () => {
          try {
            ctx.destaque = null;
            r.desfazer();
            anunciar('Desfeito');
          } catch (e) {
            ctx.toast(e instanceof ErroDados ? e.message : 'Não foi possível desfazer');
          }
        },
      });
    }
    return r;
  },

  /** Aviso curto, sem Desfazer. */
  toast(texto) {
    mostrarToast({ texto: semQuebra(texto), onde: zonaToast(), duracao: 4000 });
  },

  navegar(hash) {
    if (location.hash === hash) desenharAgora({ dados: true });
    else location.hash = hash;
  },

  abrirNova(opcoes = {}) {
    abrirNovaMarcacao(ctx, opcoes);
  },

  abrirRegistarFalta() {
    abrirRegistarFalta(ctx);
  },

  cartaoDemo: () => cartaoDemo(ctx),

  definirNumeroExperimente(n) {
    ctx.numeroExperimente = n;
    faixa?.desenhar();
    desenharAgora({ dados: true });
  },

  /** Depois de Apagar tudo. */
  recomecar() {
    if (modo.demo) location.reload();
    else location.replace('./');
  },
};

function zonaToast() {
  return document.getElementById('zona-toast') ?? document.body;
}

/* ---------------------------------------------------------
   Casca da página
   --------------------------------------------------------- */

let faixa = null;
let principal = null;
let barra = null;
let menu = null;
let rotaAtual = null;
let aConfigurar = false;

function montarCasca() {
  limpar(raizApp);
  if (modo.demo) {
    faixa = criarFaixa(ctx);
    raizApp.append(faixa.el);
    document.body.classList.add('com-faixa');
  }
  principal = h('main', { class: 'ecra ecra-atual', id: 'conteudo', tabindex: '-1' });
  raizApp.append(principal);

  barra = h('nav', { class: 'barra-baixo', 'aria-label': 'Principal' },
    separador('hoje', 'Hoje', 'hoje'),
    separador('amanha', 'Amanhã', 'amanha'),
    separador('sinais', 'Sinais', 'sinais'),
    separador('numeros', 'Números', 'numeros'),
    h('span', { class: 'barra-baixo__indicador', 'aria-hidden': 'true' }));

  menu = h('div', { class: 'menu', id: 'menu', popover: 'auto', role: 'menu', 'aria-label': 'Mais opções' });
  raizApp.append(barra, menu);
  // Formulários com alterações por gravar (Definições) não se perdem quando o ecrã se redesenha.
  principal.addEventListener('input', marcarSujo);
  principal.addEventListener('change', marcarSujo);
  desenharMenu();
  prepararPopover();
}

function separador(nome, texto, iconeNome) {
  return h('a', { class: 'separador', href: `#${nome}`, dataset: { separador: nome } }, icone(iconeNome), texto);
}

function desenharMenu() {
  limpar(menu);
  const item = (texto, iconeNome, extra) => h(extra.href ? 'a' : 'button', {
    class: 'menu__item', role: 'menuitem', ...(extra.href ? {} : { type: 'button' }), ...extra,
  }, icone(iconeNome), texto);
  const fechar = () => { try { menu.hidePopover?.(); } catch { /* já fechado */ } menu.classList.remove('menu--aberto'); };
  menu.append(
    item('Regra e mensagens', 'regra', { href: '#regra', onclick: fechar }),
    item('Definições', 'definicoes', { href: '#definicoes', onclick: fechar }),
    item('Registar falta', 'falta', { onclick: () => { fechar(); ctx.abrirRegistarFalta(); } }),
  );
  if (modo.demo) {
    menu.append(
      h('hr', { class: 'menu__separador' }),
      item('Experimente com o seu número', 'telemovel', { onclick: () => { fechar(); abrirExperimente(ctx); } }),
      item('Quero isto no meu estúdio', 'mensagem', {
        href: linkQueroIsto(ctx.demoPersonalizada ? ctx.loja.doc.espaco.nome : null), target: '_blank', rel: 'noopener noreferrer', onclick: fechar,
      }),
      item('Já falei com o Fábio, configurar agora', 'seta', { href: enderecoComecar(ctx.codigoDemo), target: '_top' }),
    );
    if (!FABIO_WHATSAPP) menu.append(h('p', { class: 'menu__nota' }, 'O WhatsApp abre para escolher o contacto do Fábio.'));
  }
}

// Navegadores sem popover abrem e fecham o menu com uma classe.
function prepararPopover() {
  if (typeof HTMLElement !== 'undefined' && 'popover' in HTMLElement.prototype) return;
  menu.removeAttribute('popover');
  menu.hidden = true;
  document.addEventListener('click', (e) => {
    const botaoMenu = e.target.closest('[popovertarget="menu"]');
    if (botaoMenu) {
      menu.hidden = !menu.hidden;
      botaoMenu.setAttribute('aria-expanded', String(!menu.hidden));
      if (!menu.hidden) menu.querySelector('.menu__item')?.focus();
      return;
    }
    if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true;
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu.hidden = true; });
  menu.hidePopover = () => { menu.hidden = true; };
}

function atualizarCasca() {
  const doc = ctx.loja.doc;
  barra.hidden = aConfigurar;
  for (const a of barra.querySelectorAll('.separador')) {
    if (a.dataset.separador === rotaAtual?.nome) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  // Contador dos sinais atrasados no separador Sinais.
  const sinais = barra.querySelector('[data-separador="sinais"]');
  sinais.querySelector('.separador__conta')?.remove();
  const atrasados = contarAtrasados(doc.marcacoes, doc.regra, ctx.agora());
  if (atrasados) sinais.append(h('span', { class: 'separador__conta', 'aria-label': atrasados === 1 ? '1 atrasado' : `${atrasados} atrasados` }, String(atrasados)));
}

/* ---------------------------------------------------------
   Ecrãs e navegação
   --------------------------------------------------------- */

/**
 * Desenha um ecrã. Com { entrada: false } é o mesmo ecrã a redesenhar-se depois de um toque.
 * Aí a lista não volta a entrar em escada e os números contam a partir do valor que já
 * mostravam (antes), em vez de piscarem e recomeçarem do zero.
 */
function desenharRota(rota, { entrada = true, antes = null } = {}) {
  if (rota.nome !== 'sinais') ctx.recebidosAgora = null;
  if (SEPARADORES.includes(rota.nome)) ctx.voltarPara = hashDaRota(rota);
  rotaAtual = rota;
  const ecra = ECRAS[rota.nome] ?? ECRAS.hoje;
  limpar(principal);
  principal.dataset.rota = rota.nome;
  principal.append(...[ecra.desenhar(ctx, rota.param)].flat());
  document.title = `${ecra.titulo}, Menos Faltas`;
  atualizarCasca();
  principal.classList.toggle('sem-entrada', !entrada);
  if (!entrada) {
    principal.querySelectorAll('.lista-escada').forEach((el) => el.classList.remove('lista-escada'));
    if (antes) principal.querySelectorAll('[data-contar]').forEach((el, i) => { if (antes[i] != null) el.dataset.de = antes[i]; });
  }
  contarNumeros(principal);
  // O destaque de um toque que abriu o WhatsApp fica para quando a dona voltar.
  const d = ctx.destaque;
  if (!d?.aoVoltar || Date.now() > d.ate) ctx.destaque = null;
}

// Campos mexidos e ainda não gravados no ecrã atual (Definições).
let sujo = false;
function marcarSujo(e) {
  if (e.target.matches?.('input:not([type="file"]):not([role="switch"]), select, textarea')) sujo = true;
}

// Valores dos campos do ecrã, pela ordem em que aparecem, para os repor depois de redesenhar.
function lerCampos() {
  return [...principal.querySelectorAll('input:not([type="file"]), select, textarea')]
    .map((c) => (c.type === 'radio' || c.type === 'checkbox' ? c.checked : c.value));
}

function reporCampos(valores) {
  const campos = [...principal.querySelectorAll('input:not([type="file"]), select, textarea')];
  if (campos.length !== valores.length) return;
  campos.forEach((c, i) => {
    if (c.type === 'radio' || c.type === 'checkbox') c.checked = valores[i];
    else c.value = valores[i];
  });
}

/**
 * Desenha outra vez o ecrã atual, sem transição, mantendo o sítio e o foco.
 * dados diz que os dados mudaram. Sem isso é só o relógio (de 5 em 5 minutos, ou a app
 * a voltar ao primeiro plano), e um formulário a meio não se toca.
 * aoVoltar desenha o visto que ficou guardado para quando a dona voltasse do WhatsApp.
 */
let pendente = null;
function desenharAgora({ dados = false, aoVoltar = false } = {}) {
  if (aConfigurar) return;
  if (pendente) {
    pendente.dados ||= dados;
    pendente.aoVoltar ||= aoVoltar;
    return;
  }
  pendente = { dados, aoVoltar };
  // Fora do clique, para os links do WhatsApp abrirem antes de o cartão mudar.
  setTimeout(() => {
    const pedido = pendente;
    pendente = null;
    if (aConfigurar) return;
    if (sujo && !pedido.dados) return;
    const y = window.scrollY;
    const ativo = document.activeElement;
    const idCartao = ativo?.closest?.('[data-id]')?.dataset.id;
    const focoDentro = principal.contains(ativo);
    const campos = sujo ? lerCampos() : null;
    const antes = [...principal.querySelectorAll('[data-contar]')].map((el) => el.dataset.contar);
    desenharRota(rotaAtual ?? lerRota(location.hash), { entrada: false, antes });
    if (campos) reporCampos(campos);
    if (pedido.aoVoltar && ctx.destaque?.aoVoltar) ctx.destaque = null;
    window.scrollTo({ top: y });
    if (focoDentro) {
      const alvo = (idCartao && principal.querySelector(`[data-id="${CSS.escape(idCartao)}"] :is(.cartao-marcacao__acoes .botao, .cartao-marcacao__abrir)`))
        || principal.querySelector('h1');
      alvo?.focus({ preventScroll: true });
    }
  }, 0);
}

/** As alterações do formulário foram gravadas (ou deitadas fora). */
ctx.formularioGravado = () => { sujo = false; };

async function aoMudarHash() {
  if (aConfigurar) return;
  const nova = lerRota(location.hash);
  const direcao = direcaoEntre(rotaAtual, nova);
  sujo = false;
  if (!location.hash) history.replaceState(null, '', `${location.pathname}${location.search}#hoje`);
  await trocarEcra(() => desenharRota(nova), { direcao });
  principal.querySelector('h1')?.focus({ preventScroll: true });
}

/* ---------------------------------------------------------
   Arranque
   --------------------------------------------------------- */

function mostrarDadosEstragados(erro) {
  ctx.loja = new Loja({ storage: localStorage, doc: documentoVazio(), demo: false });
  aConfigurar = true;
  montarCasca();
  barra.hidden = true;
  const ajuda = linkWhatsApp(FABIO_WHATSAPP, 'Olá Fábio. O Menos Faltas diz que os dados não se conseguem ler. Pode ajudar?');
  principal.append(h('div', { class: 'pilha config' },
    h('h1', { class: 'config__titulo' }, 'Os dados não se conseguem ler'),
    h('div', { class: 'aviso aviso--atencao', role: 'alert' }, icone('aviso', 'aviso__icone'),
      h('div', { class: 'aviso__texto' }, h('p', { class: 'aviso__titulo' }, erro.message),
        h('p', {}, 'Nada foi apagado.'))),
    h('div', { class: 'botoes' }, botaoImportar(ctx, { classe: 'botao--primario', depois: () => { history.replaceState(null, '', `${location.pathname}#hoje`); location.reload(); } })),
    h('h2', { class: 'seccao-titulo' }, 'Sem cópia de segurança'),
    h('p', { class: 'texto-secundario' }, 'Guarde os dados como estão e mande-os ao Fábio, que tenta recuperá-los. Só depois, se for preciso, recomece do zero.'),
    h('div', { class: 'pilha pilha--apertada' },
      botao('Guardar os dados estragados', { classe: 'botao--secundario', iconeNome: 'exportar', onclick: guardarDadosEstragados }),
      h('a', { class: 'botao botao--secundario', href: ajuda, target: '_blank', rel: 'noopener noreferrer' }, icone('mensagem'), 'Pedir ajuda ao Fábio'),
      botao('Recomeçar do zero', { classe: 'botao--perigo', iconeNome: 'apagar', onclick: abrirRecomecar }))));
}

// Descarrega o texto guardado tal como está, para se tentar recuperar à mão.
function guardarDadosEstragados() {
  let texto = '';
  try { texto = localStorage.getItem(CHAVE) ?? ''; } catch { texto = ''; }
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain' }));
  const a = h('a', { href: url, download: `menos-faltas-dados-estragados-${hoje()}.txt`, hidden: true });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function abrirRecomecar() {
  const f = campo({ rotulo: `Escreva ${PALAVRA_APAGAR} para confirmar`, atributos: { autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' } });
  const sim = botao('Recomeçar do zero', { classe: 'botao--perigo', disabled: true });
  f.entrada.addEventListener('input', () => { sim.disabled = !confirmacaoEscritaValida(f.entrada.value); });
  criarFolha({
    titulo: 'Recomeçar do zero',
    corpo: [h('p', {}, 'Os dados estragados são apagados deste telemóvel e a app volta à configuração. Guarde-os antes, se ainda não o fez.'), f.el],
    rodape: [botao('Cancelar', { classe: 'botao--secundario', 'data-fechar-folha': true }), sim],
  });
  sim.addEventListener('click', () => {
    if (!confirmacaoEscritaValida(f.entrada.value)) return;
    try { localStorage.removeItem(CHAVE); } catch { /* sem acesso */ }
    location.replace(`${location.pathname}`);
  });
}

function iniciarConfiguracao() {
  aConfigurar = true;
  atualizarCasca();
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const config = criarConfiguracao(ctx, {
    comecar: modo.comecar,
    ecraPrincipal: precisaDeEcraPrincipal({ ios: ehIOS(navigator.userAgent, navigator.maxTouchPoints), standalone }),
    aoAcabar: (doc, { importado }) => {
      aConfigurar = false;
      pedirArmazenamentoPersistente();
      history.replaceState(null, '', `${location.pathname}${importado ? '#hoje' : '#regra'}`);
      rotaAtual = null;
      trocarEcra(() => desenharRota(lerRota(location.hash)), { direcao: 'frente' });
      if (!importado) ctx.toast('Tudo pronto. Copie a regra para a bio e para o WhatsApp Business.');
    },
  });
  config.montar(principal);
  document.title = 'Configuração, Menos Faltas';
}

function pedirArmazenamentoPersistente() {
  if (modo.demo) return;
  navigator.storage?.persist?.().catch(() => {});
}

async function arrancar() {
  talvezAbertura();

  if (modo.demo) {
    // A demonstração volta sempre ao início, com as datas relativas a hoje.
    const personalizada = modo.codigo ? await lerDemoPersonalizada(modo.codigo) : null;
    ctx.demoPersonalizada = Boolean(personalizada);
    if (!personalizada) ctx.codigoDemo = null;
    const doc = gerarDemo({ agora: ctx.agora(), personalizada });
    descricoesLegiveis(doc);
    try { gravar(localStorage, doc, CHAVE_DEMO); } catch { /* a demonstração funciona só em memória */ }
    ctx.loja = new Loja({ storage: armazenamentoSeguro(localStorage), doc, demo: true });
  } else {
    let doc;
    try {
      doc = ler(localStorage);
    } catch (e) {
      if (e instanceof ErroDados) { mostrarDadosEstragados(e); return; }
      doc = null;
    }
    ctx.loja = new Loja({ storage: localStorage, doc: doc ?? documentoVazio(), demo: false });
    if (!doc) {
      montarCasca();
      ligarEventos();
      iniciarConfiguracao();
      return;
    }
    pedirArmazenamentoPersistente();
  }

  montarCasca();
  ligarEventos();
  // Na app real, a ?comecar= já não interessa depois de configurada.
  if (modo.comecar !== null && !modo.demo) history.replaceState(null, '', `${location.pathname}${location.hash || '#hoje'}`);
  if (!location.hash) history.replaceState(null, '', `${location.pathname}${location.search}#hoje`);
  desenharRota(lerRota(location.hash));
}

// Eventos ligados uma só vez. Durante a configuração, os ecrãs não se desenham.
function ligarEventos() {
  ctx.loja.ouvir(() => desenharAgora({ dados: true }));
  window.addEventListener('hashchange', aoMudarHash);
  registarServiceWorker();
  // À meia-noite, ou quando a app volta ao primeiro plano, os dias mudam.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') desenharAgora({ aoVoltar: true }); });
  setInterval(() => { if (document.visibilityState === 'visible' && !document.querySelector('dialog[open]')) desenharAgora(); }, 5 * 60 * 1000);
}

// Na demonstração, a descrição do MB WAY é o nome da cliente e o dia ("Carla 7 dez"),
// como numa marcação feita na app, e não um código que parece de burla.
function descricoesLegiveis(doc) {
  const usadas = [];
  for (const m of doc.marcacoes) {
    if (!m.sinal?.ref) continue;
    const nome = doc.clientes.find((c) => c.id === m.clienteId)?.nome;
    m.sinal.ref = refDaMarcacao(nome, m.inicio, usadas);
    usadas.push(m.sinal.ref);
  }
}

// Na demonstração, se o armazenamento falhar, os dados ficam em memória.
function armazenamentoSeguro(storage) {
  const memoria = new Map();
  return {
    getItem: (k) => { try { return storage.getItem(k); } catch { return memoria.get(k) ?? null; } },
    setItem: (k, v) => { try { storage.setItem(k, v); } catch { memoria.set(k, v); } },
    removeItem: (k) => { try { storage.removeItem(k); } catch { memoria.delete(k); } },
  };
}

function registarServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('./sw.js').catch(() => { /* sem rede na primeira visita */ });
}

// Mudança de dados noutro separador (por exemplo a app aberta duas vezes).
window.addEventListener('storage', (e) => {
  if (!ctx.loja || modo.demo || e.key !== ctx.loja.chave || aConfigurar) return;
  try {
    const doc = ler(localStorage);
    if (doc) { ctx.loja.doc = doc; desenharAgora({ dados: true }); }
  } catch { /* fica com o que tem */ }
});

// O atalho Saltar para o conteúdo, sem mexer no hash da navegação.
document.querySelector('.saltar-conteudo')?.addEventListener('click', (e) => {
  e.preventDefault();
  principal?.focus();
});

// trocarEcra (estilos/movimento.js) não apanha a promessa ready da transição. Quando um toque
// rápido começa outra transição, a anterior é saltada e essa promessa falha sem ninguém a ouvir.
// O ecrã muda na mesma, por isso o erro cala-se aqui.
window.addEventListener('unhandledrejection', (e) => {
  if (e.reason?.name === 'AbortError' && /transition/i.test(e.reason?.message ?? '')) e.preventDefault();
});

const arranque = emolduradaPorOutroSite()
  ? Promise.resolve(limpar(raizApp).append(h('div', { class: 'ecra pilha' }, h('p', {}, 'O Menos Faltas abre-se no seu próprio separador.'),
    h('a', { class: 'botao botao--primario', href: location.href, target: '_blank', rel: 'noopener' }, 'Abrir o Menos Faltas'))))
  : arrancar();
arranque.catch((e) => {
  console.error(e);
  limpar(raizApp).append(h('div', { class: 'ecra' }, h('div', { class: 'aviso aviso--atencao', role: 'alert' },
    icone('aviso', 'aviso__icone'),
    h('div', { class: 'aviso__texto' }, h('p', { class: 'aviso__titulo' }, 'A app não arrancou'), h('p', {}, 'Feche e abra outra vez. Os dados guardados não foram tocados.')))));
});

