// Autor: Fábio Daniel Araújo Oliveira
// Arranque da app da dona. Lê os dados (ou gera a demonstração), monta a casca da página
// (faixa da demonstração, ecrã, barra de baixo e menu), trata da
// navegação por hash com as trocas de ecrã (a ficha a crescer da linha tocada e a página a
// voltar onde estava), do redesenho depois de cada toque (a linha que sai e as de baixo a
// subir, o foco devolvido ao sítio certo), do Desfazer de 5 segundos, da abertura com o
// símbolo, do armazenamento persistente e do service worker. O título da ficha e o menu seguem
// o negócio da dona (Aula, Sessão, e Pré-pagamentos só quando a regra os pede ou há algum por receber).

import {
  ler, gravar, documentoVazio, gerarDemo, ErroDados, CHAVE, CHAVE_DEMO, hoje, linkWhatsApp, lembretesPorMandar,
} from '../nucleo/index.js';
import {
  trocarEcra, mostrarToast, contarNumeros, abertura, prefereMenosMovimento,
} from '../../estilos/movimento.js';
import {
  h, icone, limpar, anunciar, semQuebra, botao, campo, lerFoco, alvoDoFoco, nomeDeTroca,
  origemDaFicha, chaveDaLinha, escolherLinha, parDaTroca, rolarNaTroca,
} from './dom.js';
import { criarFolha } from './folhas.js';
import { Loja } from './loja.js';
import {
  lerRota, hashDaRota, direcaoEntre, modoDaPagina, SEPARADORES, contarAtrasados, deveMostrarAbertura,
  ehIOS, precisaDeEcraPrincipal, refDaMarcacao, confirmacaoEscritaValida, PALAVRA_APAGAR,
} from './logica.js';
import { abrirNovaMarcacao, abrirRegistarFalta } from './nova.js';
import { criarFaixa, cartaoDemo, abrirExperimente, linkQueroIsto, enderecoComecar } from './demo.js';
import { ecraHoje } from './ecras/hoje.js';
import { ecraAgenda } from './ecras/agenda.js';
import { ecraSinais } from './ecras/sinais.js';
import { ecraNumeros } from './ecras/numeros.js';
import { ecraFicha } from './ecras/ficha.js';
import { ecraRegra } from './ecras/regra.js';
import { ecraDefinicoes, botaoImportar } from './ecras/definicoes.js';
import { criarConfiguracao, lerDemoPersonalizada } from './ecras/configuracao.js';
import { FABIO_WHATSAPP } from './config.js';
import { negocioDe, mostrarPrePagamentos, maiuscula } from './negocio.js';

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
  agenda: { titulo: 'Agenda', desenhar: ecraAgenda },
  sinais: { titulo: 'Pré-pagamentos', desenhar: ecraSinais },
  numeros: { titulo: 'Números', desenhar: ecraNumeros },
  // "Aula", "Sessão", "Consulta", a palavra do negócio.
  ficha: { titulo: (doc) => maiuscula(negocioDe(doc).palavras.marcacao.singular), desenhar: ecraFicha },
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

/**
 * Mostra a abertura na primeira vez do dia. Devolve verdadeiro se é a primeira vez do dia,
 * mesmo com menos movimento (sem cortina), para as listas entrarem em escada só aí.
 */
function talvezAbertura() {
  const diaDeHoje = hoje();
  const pedido = {
    demo: modo.demo,
    diaDeHoje,
    ultimoDia: guardado.ler(localStorage, CHAVE_ABERTURA),
    vistaNaSessao: guardado.ler(sessionStorage, CHAVE_ABERTURA_DEMO) === '1',
  };
  const primeiraDoDia = deveMostrarAbertura({ ...pedido, menosMovimento: false });
  const mostrar = deveMostrarAbertura({ ...pedido, menosMovimento: prefereMenosMovimento() });
  if (!mostrar) return primeiraDoDia;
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
  return primeiraDoDia;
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
  desenhoDeRegresso: false,
  recebidosAgora: null,
  voltarPara: '#hoje',
  agora: () => new Date(),
  anunciar,

  /**
   * Muda os dados com Desfazer durante 5 segundos. aoVoltar guarda o destaque para quando a
   * dona voltar do WhatsApp, para o visto se desenhar à vista dela. rotuloAcao troca o
   * Desfazer por outra palavra (Não mandei, nos toques que abrem o WhatsApp).
   * Um toque num botão do ecrã que destaca uma marcação (Confirmou, Recebi, Veio, Faltou,
   * Desmarcou) redesenha com movimento, a linha a sair e as de baixo a subir.
   */
  mudar(transformar, { texto = null, destaque = null, visto = false, aoVoltar = false, rotuloAcao, duracao } = {}) {
    const animar = Boolean(destaque) && !aoVoltar && tocouNumBotaoDoEcra();
    let r;
    try {
      transicaoPedida = animar;
      r = ctx.loja.mudar(transformar);
    } catch (e) {
      ctx.toast(e instanceof ErroDados ? e.message : 'Não foi possível gravar. O telemóvel pode estar sem espaço.');
      if (!(e instanceof ErroDados)) console.error(e);
      return null;
    } finally {
      transicaoPedida = false;
    }
    ctx.destaque = destaque ? { id: destaque, visto, aoVoltar, ate: Date.now() + 2 * 60 * 1000 } : null;
    if (texto) {
      mostrarToast({
        texto: semQuebra(texto),
        onde: zonaToast(),
        rotuloAcao,
        duracao,
        aoDesfazer: () => {
          try {
            ctx.destaque = null;
            // A linha volta ao sítio com o mesmo movimento com que saiu.
            transicaoPedida = animar;
            r.desfazer();
            anunciar('Desfeito');
          } catch (e) {
            ctx.toast(e instanceof ErroDados ? e.message : 'Não foi possível desfazer');
          } finally {
            transicaoPedida = false;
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

// O redesenho que vem a seguir é de um toque num botão do próprio ecrã.
let transicaoPedida = false;

// O clique que está a acontecer agora, apanhado antes de chegar ao botão. Só vale durante esse
// clique, para ctx.mudar saber se veio de um botão do ecrã (e não de um link do WhatsApp, de
// uma folha ou do Desfazer).
let cliqueAtual = null;
// A linha de onde a dona abriu a ficha (origemDaFicha em dom.js), para a ficha crescer a partir
// dela e voltar para lá. lista é o endereço do ecrã da linha, ficha o da ficha aberta.
let origem = null;
document.addEventListener('click', (e) => {
  cliqueAtual = e.target;
  setTimeout(() => { cliqueAtual = null; }, 0);
  const link = e.target instanceof Element ? e.target.closest('a[href^="#ficha/"]') : null;
  if (link) {
    const achada = rotaAtual ? origemDaFicha(link, principal) : null;
    origem = achada
      ? { ...achada, lista: hashDaRota(rotaAtual), ficha: hashDaRota(lerRota(achada.href)) }
      : null;
  }
}, true);

// Sem isto o Safari do iPhone não mostra o :active enquanto o dedo está pousado. Vazio de
// propósito e passivo, para nunca atrasar o rolar.
document.addEventListener('touchstart', () => {}, { passive: true });

function tocouNumBotaoDoEcra() {
  const alvo = cliqueAtual instanceof Element ? cliqueAtual : null;
  return Boolean(alvo && principal?.contains(alvo) && alvo.closest('button') && !alvo.closest('a'));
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
    separador('agenda', 'Agenda', 'calendario'),
    separador('numeros', 'Números', 'numeros'),
    h('span', { class: 'barra-baixo__indicador', 'aria-hidden': 'true' }));

  // Um popover com links e botões normais. Não é um menu do sistema (as setas não andam).
  menu = h('div', { class: 'menu', id: 'menu', popover: 'auto', 'aria-label': 'Mais opções' });
  raizApp.append(barra, menu);
  // Formulários com alterações por gravar (Definições) não se perdem quando o ecrã se redesenha.
  principal.addEventListener('input', marcarSujo);
  principal.addEventListener('change', marcarSujo);
  desenharMenu();
  prepararPopover();
  vigiarTopo();
}

function separador(nome, texto, iconeNome) {
  return h('a', { class: 'separador', href: `#${nome}`, dataset: { separador: nome } }, icone(iconeNome), texto);
}

function desenharMenu() {
  limpar(menu);
  const item = (texto, iconeNome, extra) => h(extra.href ? 'a' : 'button', {
    class: 'menu__item', ...(extra.href ? {} : { type: 'button' }), ...extra,
  }, icone(iconeNome), texto);
  const fechar = () => { try { menu.hidePopover?.(); } catch { /* já fechado */ } menu.classList.remove('menu--aberto'); };
  menu.append(
    // Só aparece quando a regra pede pré-pagamento ou há algum por receber (atualizarCasca).
    item('Pré-pagamentos', 'sinais', { href: '#sinais', onclick: fechar, dataset: { menu: 'pre-pagamentos' } }),
    item('Regra e mensagens', 'regra', { href: '#regra', onclick: fechar }),
    item('Definições', 'definicoes', { href: '#definicoes', onclick: fechar }),
    item('Registar falta', 'falta', { onclick: () => { fechar(); ctx.abrirRegistarFalta(); } }),
  );
  if (modo.demo) {
    menu.append(
      h('hr', { class: 'menu__separador' }),
      item('Experimente com o seu número', 'telemovel', { onclick: () => { fechar(); abrirExperimente(ctx); } }),
      item('Quero isto no meu negócio', 'mensagem', {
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
  const itemPrePagamentos = menu?.querySelector('[data-menu="pre-pagamentos"]');
  if (itemPrePagamentos) itemPrePagamentos.hidden = !mostrarPrePagamentos(doc);
  for (const a of barra.querySelectorAll('.separador')) {
    if (a.dataset.separador === rotaAtual?.nome) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  // No separador Hoje, quantos lembretes há por mandar e quantos pré-pagamentos passaram do prazo.
  // O número é só para os olhos. O leitor de ecrã ouve "Hoje, 5 coisas por fazer".
  const separadorHoje = barra.querySelector('[data-separador="hoje"]');
  separadorHoje.querySelectorAll('.separador__conta, .so-leitor').forEach((el) => el.remove());
  const porFazer = doc.regra.nivel === 1 ? 0
    : lembretesPorMandar(doc.marcacoes, doc.regra, ctx.agora()) + contarAtrasados(doc.marcacoes, doc.regra, ctx.agora());
  if (porFazer) {
    separadorHoje.append(
      h('span', { class: 'separador__conta', 'aria-hidden': 'true' }, String(porFazer)),
      h('span', { class: 'so-leitor' }, porFazer === 1 ? ', 1 coisa por fazer' : `, ${porFazer} coisas por fazer`));
  }
}

/* ---------------------------------------------------------
   O que fica preso em cima
   --------------------------------------------------------- */

// A faixa da demonstração fica sempre presa. O cabeçalho dos subecrãs e a linha do dia na
// Agenda prendem por baixo dela.
const PRESOS = '.cabecalho--compacto, .agenda-dia__topo';
// Acima disto (letra muito grande, telemóvel deitado) o que está preso passa a rolar.
const MAXIMO_PRESO = 0.25;

let observadorTopo = null;
let medicaoPendente = false;

/** Volta a observar a faixa, a barra de baixo e o que ficou preso no ecrã acabado de desenhar. */
function vigiarTopo() {
  if (typeof ResizeObserver !== 'function') return;
  observadorTopo ??= new ResizeObserver(pedirMedicao);
  observadorTopo.disconnect();
  if (faixa) observadorTopo.observe(faixa.el);
  if (barra) observadorTopo.observe(barra);
  for (const el of principal?.querySelectorAll(PRESOS) ?? []) observadorTopo.observe(el);
}

function pedirMedicao() {
  if (medicaoPendente) return;
  medicaoPendente = true;
  requestAnimationFrame(() => {
    medicaoPendente = false;
    medirTopo();
  });
}

/**
 * Escreve no html a altura da faixa (--topo-fixo, para o que fica preso por baixo dela), a do
 * que está preso no ecrã (--altura-presa) e a da barra de baixo com a zona segura do iPhone
 * (--fundo-fixo, que cresce com a letra). O fim do ecrã, o toast e o scroll-padding de base.css
 * usam-nas, para nada ficar escondido por trás.
 */
function medirTopo() {
  const raiz = document.documentElement;
  if (faixa?.el.isConnected) raiz.style.setProperty('--topo-fixo', `${Math.round(faixa.el.getBoundingClientRect().height)}px`);
  if (barra?.isConnected) raiz.style.setProperty('--fundo-fixo', `${Math.ceil(barra.getBoundingClientRect().height)}px`);
  const preso = Math.max(0, ...[...(principal?.querySelectorAll(PRESOS) ?? [])].map((el) => el.getBoundingClientRect().height));
  const solto = preso > innerHeight * MAXIMO_PRESO;
  raiz.classList.toggle('topo-solto', solto);
  raiz.style.setProperty('--altura-presa', `${solto ? 0 : Math.round(preso)}px`);
}

window.addEventListener('resize', pedirMedicao);

/* ---------------------------------------------------------
   Ecrãs e navegação
   --------------------------------------------------------- */

// O que cada endereço mostrou da última vez. Ao voltar a um separador sem nada ter mudado,
// as barras dos Números não voltam a crescer, os números não voltam a contar do zero e as
// listas não voltam a entrar em escada. O ecrã entra na mesma.
const ultimaVisita = new Map();

/**
 * Desenha um ecrã. Com { entrada: false } é o mesmo ecrã a redesenhar-se depois de um toque.
 * Aí os números contam a partir do valor que já mostravam (antes), em vez de piscarem e
 * recomeçarem do zero.
 * As listas só entram em escada com { escada: true }, na primeira abertura do dia. Nas trocas
 * de separador e de ecrã entram com o ecrã, de uma vez. As linhas novas sobem sozinhas na
 * troca do mesmo ecrã (movimento.css, data-direcao mesmo).
 */
function desenharRota(rota, { entrada = true, antes = null, escada = false } = {}) {
  if (rota.nome !== 'sinais') ctx.recebidosAgora = null;
  if (SEPARADORES.includes(rota.nome)) ctx.voltarPara = hashDaRota(rota);
  const visita = ultimaVisita.get(hashDaRota(rota));
  if (entrada && visita?.doc === ctx.loja.doc) {
    entrada = false;
    antes = visita.valores;
  }
  rotaAtual = rota;
  const ecra = ECRAS[rota.nome] ?? ECRAS.hoje;
  limpar(principal);
  principal.dataset.rota = rota.nome;
  principal.append(...[ecra.desenhar(ctx, rota.param)].flat());
  document.title = `${typeof ecra.titulo === 'function' ? ecra.titulo(ctx.loja.doc) : ecra.titulo}, Menos Faltas`;
  atualizarCasca();
  principal.classList.toggle('sem-entrada', !entrada);
  if (!entrada || !escada) principal.querySelectorAll('.lista-escada').forEach((el) => el.classList.remove('lista-escada'));
  if (!entrada && antes) principal.querySelectorAll('[data-contar]').forEach((el, i) => { if (antes[i] != null) el.dataset.de = antes[i]; });
  contarNumeros(principal);
  ultimaVisita.set(hashDaRota(rota), {
    doc: ctx.loja.doc,
    valores: [...principal.querySelectorAll('[data-contar]')].map((el) => el.dataset.contar),
  });
  vigiarTopo();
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

/* ---------------------------------------------------------
   O foco depois de redesenhar
   --------------------------------------------------------- */

/** Devolve o foco ao sítio equivalente do ecrã acabado de desenhar (ver lerFoco em dom.js). */
function reporFoco(foco) {
  if (!foco) return;
  const alvo = alvoDoFoco(principal, foco) ?? principal.querySelector('h1');
  if (!alvo) return;
  // Um título só recebe foco com tabindex -1, e fica fora da ordem do Tab.
  if (!alvo.matches('a[href], button, input, select, textarea, summary, [tabindex]')) alvo.setAttribute('tabindex', '-1');
  alvo.focus({ preventScroll: true });
  // Quem anda com o teclado vê sempre onde ficou o foco, fora do que está preso em cima e da
  // barra de baixo. Com o dedo, a página não salta.
  if (!foco.visivel) return;
  const estilo = getComputedStyle(document.documentElement);
  const r = alvo.getBoundingClientRect();
  if (r.top < parseFloat(estilo.scrollPaddingTop) || r.bottom > innerHeight - parseFloat(estilo.scrollPaddingBottom)) {
    alvo.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
}

/* ---------------------------------------------------------
   Redesenhar o ecrã atual
   --------------------------------------------------------- */

/**
 * Desenha outra vez o ecrã atual, mantendo o sítio e o foco.
 * dados diz que os dados mudaram. Sem isso é só o relógio (de 5 em 5 minutos, ou a app
 * a voltar ao primeiro plano), e um formulário a meio não se toca.
 * aoVoltar desenha o visto que ficou guardado para quando a dona voltasse do WhatsApp, e
 * anuncia ao leitor de ecrã o que o quadro mostra agora.
 * Depois de um toque num botão do ecrã (transicaoPedida), redesenha dentro de uma View
 * Transition, com o ecrã quieto e só as linhas a mexer (movimento.css, data-direcao mesmo).
 */
let pendente = null;
function desenharAgora({ dados = false, aoVoltar = false } = {}) {
  if (aConfigurar) return;
  const transicao = transicaoPedida;
  if (pendente) {
    pendente.dados ||= dados;
    pendente.aoVoltar ||= aoVoltar;
    pendente.transicao ||= transicao;
    return;
  }
  pendente = { dados, aoVoltar, transicao };
  // Fora do clique, para os links do WhatsApp abrirem antes de o cartão mudar.
  setTimeout(() => {
    const pedido = pendente;
    pendente = null;
    if (aConfigurar) return;
    if (sujo && !pedido.dados) return;
    if (pedido.transicao && podeAnimarNoSitio()) redesenharComMovimento(pedido);
    else redesenhar(pedido);
  }, 0);
}

function podeAnimarNoSitio() {
  return typeof document.startViewTransition === 'function'
    && !prefereMenosMovimento()
    && document.visibilityState === 'visible'
    && !document.querySelector('dialog[open]');
}

function redesenhar(pedido) {
  const y = window.scrollY;
  const foco = lerFoco(principal);
  const campos = sujo ? lerCampos() : null;
  const antes = [...principal.querySelectorAll('[data-contar]')].map((el) => el.dataset.contar);
  const voltou = pedido.aoVoltar && ctx.destaque?.aoVoltar;
  // O desenho do regresso do WhatsApp. A linha da marcação lembrada grava-se e acende agora
  // (aEsperaDoRegresso em ecras/agenda.js), e não no desenho de quando a dona estava a sair.
  ctx.desenhoDeRegresso = Boolean(voltou);
  try {
    desenharRota(rotaAtual ?? lerRota(location.hash), { entrada: false, antes });
  } finally {
    ctx.desenhoDeRegresso = false;
  }
  if (campos) reporCampos(campos);
  if (voltou) ctx.destaque = null;
  window.scrollTo({ top: y, behavior: 'instant' });
  reporFoco(foco);
  // De volta do WhatsApp, o quadro já passou para a pessoa seguinte. O leitor de ecrã ouve-o.
  const aAnunciar = voltou ? principal.querySelector('[data-anunciar]')?.dataset.anunciar : null;
  if (aAnunciar) ctx.anunciar(aAnunciar);
}

function redesenharComMovimento(pedido) {
  const raiz = document.documentElement;
  raiz.dataset.direcao = 'mesmo';
  nomearBlocos();
  const transicao = document.startViewTransition(() => {
    redesenhar(pedido);
    nomearBlocos();
  });
  transicao.ready.catch(() => {});
  transicao.finished.catch(() => {}).finally(() => {
    if (raiz.dataset.direcao === 'mesmo') delete raiz.dataset.direcao;
    esquecerNomes();
  });
}

// Os blocos do ecrã sem nome próprio (o cartão da demonstração, o aviso da cópia) ganham um
// durante a troca, para subirem com os grupos em vez de saltarem de uma vez para o sítio novo.
// Dois blocos com o mesmo nome estragavam a troca, por isso um nome repetido fica de fora.
const NOMEADOS = 'data-nome-troca';

function nomearBlocos() {
  const blocos = [...principal.querySelectorAll(':scope > .pilha > *')]
    .filter((el) => getComputedStyle(el).viewTransitionName === 'none');
  const chaves = blocos.map((el) => nomeDeTroca('b', el.getAttribute('aria-labelledby') || el.getAttribute('aria-label') || el.className || el.tagName));
  blocos.forEach((el, i) => {
    if (chaves.indexOf(chaves[i]) !== chaves.lastIndexOf(chaves[i])) return;
    el.style.viewTransitionName = chaves[i];
    el.setAttribute(NOMEADOS, '');
  });
}

function esquecerNomes() {
  for (const el of principal.querySelectorAll(`[${NOMEADOS}]`)) {
    el.style.viewTransitionName = '';
    el.removeAttribute(NOMEADOS);
  }
}

/** As alterações do formulário foram gravadas (ou deitadas fora). */
ctx.formularioGravado = () => { sujo = false; };

// A altura de onde a dona entrou no subecrã, para voltar lá (rolarNaTroca em dom.js).
let memoriaRolar = null;

/**
 * A linha e o topo da ficha que crescem um para o outro nesta troca, para trocarEcra. Ao
 * abrir, da linha tocada para o topo da ficha. Ao voltar, do topo da ficha para a mesma linha
 * no ecrã redesenhado, se estiver à vista (trocarEcra confirma).
 */
function parDaFicha(de, para) {
  const qual = parDaTroca({ de, para, origem });
  if (!qual) return null;
  // Uma linha da Agenda (hora, quem, estado) liga à linha da marcação na ficha, com a hora e o
  // estado nos mesmos sítios. As outras (nome e detalhe) ligam ao nome no topo da ficha.
  const qualTopo = origem.chave.classe === 'agenda-linha' ? 'linha' : 'cliente';
  const topo = () => principal.querySelector(`[data-topo-ficha="${qualTopo}"]`);
  // Uma linha do chão claro viaja com o fundo do chão, nos dois sentidos. As do quadro escuro
  // não, que lá um retângulo claro abria um buraco no quadro.
  const fundo = !origem.linha.closest?.('.painel');
  if (qual === 'abrir' && origem.linha.isConnected) return { velho: origem.linha, novo: topo, fundo };
  if (qual === 'voltar' && topo()) {
    const { chave } = origem;
    return {
      fundo,
      velho: topo(),
      novo: () => {
        const linhas = [...principal.querySelectorAll(`.${CSS.escape(chave.classe)}[data-id]`)];
        return linhas[escolherLinha(linhas.map(chaveDaLinha), chave)] ?? null;
      },
    };
  }
  return null;
}

async function aoMudarHash() {
  if (aConfigurar) return;
  const nova = lerRota(location.hash);
  // A direção vai tal como vem (frente, tras, lado, e na Agenda dia-frente e dia-tras) para o
  // html[data-direcao] que escolhe o movimento.
  const direcao = direcaoEntre(rotaAtual, nova);
  sujo = false;
  if (!location.hash) history.replaceState(null, '', `${location.pathname}${location.search}#hoje`);
  // Entre dias da Agenda o ecrã é o mesmo. O foco fica na seta ou no dia em que a dona tocou.
  const mesmoEcra = rotaAtual?.nome === nova.nome && nova.nome === 'agenda';
  const foco = mesmoEcra ? lerFoco(principal) : null;
  const de = rotaAtual ? hashDaRota(rotaAtual) : null;
  const para = hashDaRota(nova);
  const rolar = rolarNaTroca(memoriaRolar, {
    direcao, de, para, y: window.scrollY,
    entreSeparadores: SEPARADORES.includes(rotaAtual?.nome) && SEPARADORES.includes(nova.nome),
  });
  memoriaRolar = rolar.memoria;
  const par = mesmoEcra ? null : parDaFicha(de, para);
  // Quem volta da ficha com o teclado, para a altura onde estava, fica no link da linha de onde
  // saiu. O título lá de cima ficava fora do ecrã e o Tab seguinte puxava a página para o topo.
  const comTeclado = direcao === 'tras' && typeof rolar.rolarPara === 'number' && Boolean(lerFoco(principal)?.visivel);
  await trocarEcra(() => {
    desenharRota(nova);
    if (foco) reporFoco(foco);
  }, { direcao, rolarPara: rolar.rolarPara, par });
  if (foco) return;
  const linha = comTeclado ? linkAVista(par?.novo?.()) : null;
  (linha ?? principal.querySelector('h1'))?.focus({ preventScroll: true });
}

/**
 * O link para a ficha dentro da linha, se estiver à vista, fora do que está preso em cima e da
 * barra de baixo. Sem linha, ou com ela fora de vista, devolve null e o foco fica no título.
 */
function linkAVista(linha) {
  const link = linha?.matches?.('a[href^="#ficha/"]') ? linha : linha?.querySelector?.('a[href^="#ficha/"]');
  if (!link) return null;
  const estilo = getComputedStyle(document.documentElement);
  const r = link.getBoundingClientRect();
  const aVista = r.height > 0
    && r.top >= parseFloat(estilo.scrollPaddingTop)
    && r.bottom <= innerHeight - parseFloat(estilo.scrollPaddingBottom);
  return aVista ? link : null;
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
  const primeiraDoDia = talvezAbertura();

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
  desenharRota(lerRota(location.hash), { escada: primeiraDoDia });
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

