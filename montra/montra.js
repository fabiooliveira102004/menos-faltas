// Autor: Fábio Daniel Araújo Oliveira
// Comportamento da montra do Menos Faltas. A calculadora das faltas em euros (o mês
// em palhetas, como o quadro da app, e o ano a contar), os números dos passos que
// rodam ao entrar, o movimento ao descer, a app dentro do telemóvel desenhado (só
// carrega quando chega ao ecrã e, num telemóvel, fica só a ver), os botões Falar com
// o Fábio e Quero experimentar 30 dias e os contactos extra do Fábio. Sem cookies e
// sem enviar nada a lado nenhum. Tudo respeita prefers-reduced-motion.

import { prefereMenosMovimento } from '../estilos/movimento.js';
import { palhetas } from '../js/app/palhetas.js';
import { formatarValor } from '../js/nucleo/contas.js';
import { normalizarTelefone } from '../js/nucleo/telefone.js';
import { linkWhatsApp } from '../js/nucleo/mensagens.js';
import { FABIO_WHATSAPP, FABIO_INSTAGRAM, FABIO_LINKEDIN, FABIO_EMAIL } from './config.js';

/** Meses de trabalho num ano, porque um é de férias. */
export const MESES_DE_TRABALHO = 11;

const LIMITE_FALTAS = 60;
const LIMITE_PRECO_EUROS = 500;

/* ---------------------------------------------------------
   Contas da calculadora (puras, sem DOM)
   --------------------------------------------------------- */

/**
 * Lê o que a pessoa escreveu num campo numérico. Aceita vírgula ou ponto.
 * Devolve um número entre 0 e limite, ou 0 se estiver vazio ou for lixo.
 */
export function lerNumero(texto, limite) {
  const n = Number(String(texto ?? '').trim().replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, limite);
}

/**
 * Perda em cêntimos inteiros, por mês e em 11 meses de trabalho.
 * @param {number} faltas faltas e desmarcações em cima da hora no último mês
 * @param {number} precoEuros preço médio do serviço, em euros
 */
export function calcularPerda(faltas, precoEuros) {
  const seguro = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
  const n = Math.round(seguro(faltas));
  const precoCent = Math.round(seguro(precoEuros) * 100);
  const mesCent = n * precoCent;
  return { mesCent, anoCent: mesCent * MESES_DE_TRABALHO };
}

/**
 * Euros sem o símbolo, com os milhares separados como no núcleo e no painel
 * (115500 dá "1 155"). Na montra o espaço é inseparável, para o número nunca se
 * partir entre duas linhas. Se o valor final tem cêntimos, mostra sempre duas
 * casas, para a largura não saltar enquanto conta. Se não tem, arredonda ao euro.
 * @param {number} cent valor a mostrar
 * @param {number} [finalCent] valor onde a contagem vai acabar
 */
export function formatarValorMontra(cent, finalCent = cent) {
  const comCentimos = Math.round(finalCent) % 100 !== 0;
  const valor = comCentimos ? Math.round(cent) : Math.round(cent / 100) * 100;
  let texto = formatarValor(valor);
  if (comCentimos && !texto.includes(',')) texto += ',00';
  return texto.replace(/ /g, '\u00a0');
}

/** Euros com o símbolo, "1 155 €", com espaços inseparáveis como no resto da montra. */
export function formatarEurosMontra(cent, finalCent = cent) {
  return `${formatarValorMontra(cent, finalCent)}\u00a0€`;
}

/** Nunca menos de três palhetas no número do mês, para o quadro não mudar de tamanho a cada toque. */
export const PALHETAS_MINIMAS = 3;

/**
 * O número do mês como vai para as palhetas, sem o símbolo, com espaços normais (cada um é
 * uma palheta vazia) e quantas palhetas leva. 10500 dá "105" em 3, 115550 dá "1 155,50" em 8.
 * @param {number} cent
 */
export function textoDasPalhetas(cent) {
  const texto = formatarValorMontra(cent).replace(/\u00a0/g, ' ');
  return { texto, celulas: Math.max(PALHETAS_MINIMAS, texto.length) };
}

/**
 * Quanto tempo uma volta das palhetas demora, em milissegundos, com uma folga. Segue as contas
 * de js/app/palhetas.js (55 ms por letra, 32 ms de escada e até seis letras por célula), para a
 * volta seguinte só começar depois de esta acabar e nunca saltar para trás.
 * @param {number} celulas
 */
export function duracaoDaVolta(celulas) {
  return Math.max(0, celulas - 1) * 32 + 6 * 55 + 40;
}

/* ---------------------------------------------------------
   Números que contam e que se podem interromper
   --------------------------------------------------------- */

const desacelerar = (t) => 1 - Math.pow(1 - t, 4);

// Cada elemento guarda o valor que está a mostrar e a animação em curso,
// para que uma nova conta parta de onde a anterior ia e nunca haja duas ao mesmo tempo.
const estadoContagem = new WeakMap();

function contarAte(el, ateCent, duracao = 900) {
  const estado = estadoContagem.get(el) ?? { atual: 0, pedido: 0 };
  cancelAnimationFrame(estado.pedido);
  el.value = String(Math.round(ateCent / 100));

  const de = estado.atual;
  if (prefereMenosMovimento() || de === ateCent) {
    estado.atual = ateCent;
    el.textContent = formatarValorMontra(ateCent);
    estadoContagem.set(el, estado);
    return;
  }

  const inicio = performance.now();
  const passo = (agora) => {
    const t = Math.min(1, (agora - inicio) / duracao);
    estado.atual = t === 1 ? ateCent : Math.round(de + (ateCent - de) * desacelerar(t));
    el.textContent = formatarValorMontra(estado.atual, ateCent);
    if (t < 1) estado.pedido = requestAnimationFrame(passo);
  };
  estado.pedido = requestAnimationFrame(passo);
  estadoContagem.set(el, estado);
}

/* ---------------------------------------------------------
   O mês em palhetas
   --------------------------------------------------------- */

const CHAVE_MES = 'montra-mes';
const CLASSE_MES = 'palhetas--numero';

/**
 * Põe o número do mês nas palhetas, a rodar a partir do que lá estava. Os toques seguidos
 * no mais e no menos juntam-se numa só volta, e uma volta nunca começa a meio de outra.
 */
function criarQuadroDoMes(alvo) {
  let espera = 0;
  let livreEm = 0;
  let pedido = null;

  // O quadro sabe quantas palhetas há, para as encolher e ao € com números compridos.
  const contar = (celulas) => alvo.parentElement?.style.setProperty('--celulas-mes', String(celulas));

  const mostrar = () => {
    espera = 0;
    const { texto, celulas } = pedido;
    contar(celulas);
    alvo.replaceChildren(palhetas(CHAVE_MES, texto, { celulas, classe: CLASSE_MES, aDireita: true }));
    livreEm = performance.now() + (prefereMenosMovimento() ? 0 : duracaoDaVolta(celulas));
  };

  return {
    /** Palhetas vazias do tamanho certo, à espera da primeira volta. */
    preparar(cent) {
      const { celulas } = textoDasPalhetas(cent);
      contar(celulas);
      alvo.replaceChildren(palhetas(CHAVE_MES, '', { celulas, classe: CLASSE_MES, aDireita: true }));
    },
    /** logo, a primeira volta, sem esperar que a pessoa pare de mexer. */
    mudar(cent, { logo = false } = {}) {
      pedido = textoDasPalhetas(cent);
      clearTimeout(espera);
      if (logo) {
        mostrar();
        return;
      }
      espera = setTimeout(mostrar, Math.max(160, livreEm - performance.now()));
    },
  };
}

/* ---------------------------------------------------------
   Calculadora
   --------------------------------------------------------- */

// Valores que a pessoa pôs, para o texto do contacto. Nulo até mexer na calculadora.
let valoresDaPessoa = null;

function iniciarCalculadora() {
  const form = document.getElementById('calculadora');
  if (!form) return;

  const campoFaltas = form.querySelector('#calc-faltas');
  const campoPreco = form.querySelector('#calc-preco');
  const resAno = form.querySelector('#res-ano');
  const leitor = form.querySelector('#res-leitor');
  const quadroMes = criarQuadroDoMes(form.querySelector('#res-mes'));

  let esperaLeitor = 0;
  let primeiraVez = true;

  const atualizar = ({ mexeu = false } = {}) => {
    const faltas = lerNumero(campoFaltas.value, LIMITE_FALTAS);
    const preco = lerNumero(campoPreco.value, LIMITE_PRECO_EUROS);
    const { mesCent, anoCent } = calcularPerda(faltas, preco);

    quadroMes.mudar(mesCent, { logo: primeiraVez });
    contarAte(resAno, anoCent, primeiraVez ? 1100 : 700);
    primeiraVez = false;

    if (mexeu) {
      valoresDaPessoa = { faltas: Math.round(faltas), preco };
      atualizarContacto();
    }

    // O leitor de ecrã ouve só o resultado final, depois de a pessoa parar de escrever.
    clearTimeout(esperaLeitor);
    esperaLeitor = setTimeout(() => {
      leitor.textContent = `Perdeu ${formatarEurosMontra(mesCent)} no último mês, `
        + `${formatarEurosMontra(anoCent)} em ${MESES_DE_TRABALHO} meses de trabalho.`;
    }, mexeu ? 700 : 0);
  };

  // Os botões de menos e mais.
  form.querySelectorAll('[data-passo]').forEach((botao) => {
    botao.addEventListener('click', () => {
      const atual = Math.round(lerNumero(campoFaltas.value, LIMITE_FALTAS));
      const novo = Math.min(LIMITE_FALTAS, Math.max(0, atual + Number(botao.dataset.passo)));
      campoFaltas.value = String(novo);
      atualizar({ mexeu: true });
    });
  });

  form.addEventListener('input', () => atualizar({ mexeu: true }));
  form.addEventListener('submit', (e) => e.preventDefault());

  // Ao sair do campo, mostra o valor já arrumado (sem negativos nem acima do limite)
  // e, se passou do limite, diz qual é na ajuda do campo.
  const campos = [
    [campoFaltas, LIMITE_FALTAS, `O máximo aqui é ${LIMITE_FALTAS} faltas.`],
    [campoPreco, LIMITE_PRECO_EUROS, `O máximo aqui é ${LIMITE_PRECO_EUROS}\u00a0€.`],
  ];
  for (const [campo, limite, avisoLimite] of campos) {
    const ajuda = document.getElementById(campo.getAttribute('aria-describedby'));
    const ajudaOriginal = ajuda?.textContent ?? '';
    campo.addEventListener('change', () => {
      if (campo.value.trim() === '') return;
      const escrito = Number(campo.value.trim().replace(',', '.'));
      const n = lerNumero(campo.value, limite);
      campo.value = campo === campoFaltas
        ? String(Math.round(n))
        : String(Math.round(n * 100) / 100).replace('.', ',');
      if (ajuda) ajuda.textContent = escrito > limite ? avisoLimite : ajudaOriginal;
    });
  }

  // A primeira volta das palhetas e a primeira conta do ano só começam quando o quadro
  // está à vista. Até lá ficam as palhetas vazias e o ano a zero. Com menos movimento,
  // mostra logo os valores.
  if (prefereMenosMovimento() || typeof IntersectionObserver !== 'function') {
    atualizar();
    return;
  }
  quadroMes.preparar(calcularPerda(lerNumero(campoFaltas.value, LIMITE_FALTAS),
    lerNumero(campoPreco.value, LIMITE_PRECO_EUROS)).mesCent);
  resAno.textContent = formatarValorMontra(0);
  const observador = new IntersectionObserver((entradas) => {
    if (!entradas.some((e) => e.isIntersecting)) return;
    observador.disconnect();
    atualizar();
  }, { threshold: 0.5 });
  observador.observe(form.querySelector('.calculadora__quadro'));
}

/* ---------------------------------------------------------
   Movimento ao descer
   --------------------------------------------------------- */

// O que fazer quando um bloco é revelado, além de ganhar a classe.
const aoRevelar = new WeakMap();

function revelar(el) {
  el.classList.add('revelado');
  aoRevelar.get(el)?.();
}

function iniciarRevelar() {
  const alvos = [...document.querySelectorAll('[data-revelar]')];
  if (!alvos.length) return;

  if (prefereMenosMovimento() || typeof IntersectionObserver !== 'function') {
    alvos.forEach(revelar);
    return;
  }

  // Começa a revelar um pouco antes de o bloco entrar no ecrã, para que, ao descer
  // depressa, nunca se veja um espaço vazio à espera da animação.
  const observador = new IntersectionObserver((entradas) => {
    for (const entrada of entradas) {
      if (!entrada.isIntersecting) continue;
      revelar(entrada.target);
      observador.unobserve(entrada.target);
    }
  }, { threshold: 0, rootMargin: '0px 0px 10% 0px' });

  alvos.forEach((el) => observador.observe(el));
}

/**
 * Os números dos passos são palhetas que rodam do vazio até ao algarismo quando o passo
 * entra no ecrã. Sem JavaScript fica a palheta escrita no HTML.
 */
function iniciarPassos() {
  document.querySelectorAll('.passo-montra').forEach((passo, i) => {
    const alvo = passo.querySelector('.passo-montra__numero');
    if (!alvo) return;
    const chave = `montra-passo-${i + 1}`;
    const numero = String(i + 1);
    const opcoes = { celulas: 1, classe: 'palhetas--numero' };
    alvo.replaceChildren(palhetas(chave, '', opcoes));
    aoRevelar.set(passo, () => alvo.replaceChildren(palhetas(chave, numero, opcoes)));
  });
}

// O filete por baixo do topo aparece quando a página desce.
function iniciarTopo() {
  const topo = document.querySelector('.topo');
  if (!topo) return;
  let pedido = 0;
  const ver = () => {
    pedido = 0;
    topo.classList.toggle('topo--desceu', window.scrollY > 8);
  };
  window.addEventListener('scroll', () => {
    if (!pedido) pedido = requestAnimationFrame(ver);
  }, { passive: true });
  ver();
}

/* ---------------------------------------------------------
   A app dentro do telemóvel
   --------------------------------------------------------- */

/** Largura para que a app foi desenhada. O iframe tem sempre esta largura e é reduzido. */
const LARGURA_APP = 390;

/** A partir desta largura toca-se na app dentro do desenho. Abaixo, o desenho abre a demonstração. */
const ECRA_LARGO = '(min-width: 880px)';

function iniciarTelemovel() {
  const janela = document.querySelector('.telemovel__janela');
  const app = document.querySelector('.telemovel__app');
  const espera = document.querySelector('.telemovel__espera');
  if (!janela || !app) return;

  const ajustar = () => {
    const largura = janela.clientWidth;
    if (!largura) return;
    janela.style.setProperty('--escala', String(largura / LARGURA_APP));
  };

  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(ajustar).observe(janela);
  } else {
    window.addEventListener('resize', ajustar);
  }
  ajustar();

  // Num telemóvel a app fica só a ver, fora do foco e do leitor de ecrã. O botão
  // Ver a demonstração, por baixo, abre-a em ecrã inteiro.
  const largo = window.matchMedia?.(ECRA_LARGO);
  const soVer = () => {
    const ver = !(largo?.matches ?? true);
    app.inert = ver;
    if (ver) app.setAttribute('tabindex', '-1');
    else app.removeAttribute('tabindex');
  };
  largo?.addEventListener?.('change', soVer);
  soVer();

  // Quando a app carrega, o aviso de espera sai de baixo dela.
  app.addEventListener('load', () => {
    if (espera) espera.hidden = !!app.getAttribute('src');
  });

  // A demonstração só carrega quando o telemóvel chega perto do ecrã, para a dona ver
  // o quadro da app rodar para a primeira pessoa.
  const carregar = () => {
    if (!app.getAttribute('src') && app.dataset.src) app.setAttribute('src', app.dataset.src);
  };
  if (typeof IntersectionObserver !== 'function') {
    carregar();
    return;
  }
  const observador = new IntersectionObserver((entradas) => {
    if (!entradas.some((e) => e.isIntersecting)) return;
    observador.disconnect();
    carregar();
  }, { threshold: 0, rootMargin: '0px 0px 10% 0px' });
  observador.observe(document.querySelector('.telemovel') ?? janela);
}

/* ---------------------------------------------------------
   Falar com o Fábio
   --------------------------------------------------------- */

/**
 * Frase pronta para o WhatsApp do Fábio.
 * @param {'saber-mais'|'experimentar'} intencao o que a pessoa quer
 */
function textoDoContacto(intencao = 'saber-mais') {
  const fecho = intencao === 'experimentar'
    ? 'Queria experimentar os 30 dias no meu negócio.'
    : 'Queria saber mais.';
  if (!valoresDaPessoa || valoresDaPessoa.faltas === 0) {
    return `Olá Fábio. Vi a página do Menos Faltas. ${fecho}`;
  }
  const { faltas, preco } = valoresDaPessoa;
  const faltasTexto = faltas === 1 ? '1 falta ou desmarcação' : `${faltas} faltas ou desmarcações`;
  const precoTexto = preco > 0
    ? `, num serviço de ${formatarEurosMontra(Math.round(preco * 100))} em média`
    : '';
  return `Olá Fábio. Vi a página do Menos Faltas. No último mês tive ${faltasTexto} em cima da hora`
    + `${precoTexto}. ${fecho}`;
}

// Verdadeiro quando há Instagram, LinkedIn ou email preenchidos em config.js.
let temOutrosContactos = false;

function atualizarContacto() {
  const botao = document.getElementById('falar-com-fabio');
  const nota = document.getElementById('contacto-nota');
  const experimentar = document.getElementById('quero-experimentar');
  const numero = normalizarTelefone(FABIO_WHATSAPP);

  // Quero experimentar 30 dias abre logo o WhatsApp com a frase pronta.
  // Sem número, desce até ao contacto, onde estão as outras formas de falar.
  if (experimentar) {
    if (numero) {
      experimentar.setAttribute('href', linkWhatsApp(numero, textoDoContacto('experimentar')));
      experimentar.setAttribute('target', '_blank');
      experimentar.setAttribute('rel', 'noopener');
    } else {
      experimentar.setAttribute('href', '#contacto');
      experimentar.removeAttribute('target');
    }
  }

  if (!botao) return;
  if (!numero) {
    // Sem número, nunca um link partido. Se houver outro contacto, o botão sai e
    // ficam só os outros. Se não houver nenhum, fica desligado e a nota explica.
    botao.setAttribute('aria-disabled', 'true');
    botao.setAttribute('href', '#contacto');
    botao.removeAttribute('target');
    botao.hidden = temOutrosContactos;
    if (nota) nota.hidden = temOutrosContactos;
    return;
  }

  botao.hidden = false;
  botao.removeAttribute('aria-disabled');
  botao.removeAttribute('aria-describedby');
  botao.setAttribute('href', linkWhatsApp(numero, textoDoContacto()));
  botao.setAttribute('target', '_blank');
  botao.setAttribute('rel', 'noopener');
  if (nota) nota.hidden = true;
}

/**
 * Liga um elemento a uma lista de contactos extra (Instagram, LinkedIn, email),
 * só com os que estão preenchidos em config.js. Sem nenhum, fica escondido.
 * Em Quem faz isto o email não entra, porque não serve para confirmar quem é.
 */
function preencherLigacoes(alvo, introducao, { comEmail = true } = {}) {
  if (!alvo) return false;
  const utilizador = String(FABIO_INSTAGRAM ?? '').trim().replace(/^@/, '');
  const linkedin = String(FABIO_LINKEDIN ?? '').trim();
  const email = String(FABIO_EMAIL ?? '').trim();

  const ligacoes = [];
  if (/^[A-Za-z0-9._]{1,30}$/.test(utilizador)) {
    ligacoes.push(['no ', `https://www.instagram.com/${utilizador}/`, `Instagram (@${utilizador})`, true]);
  }
  if (/^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(linkedin)) {
    ligacoes.push(['no ', linkedin, 'LinkedIn', true]);
  }
  if (comEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    ligacoes.push(['por email, em ', `mailto:${email}`, email, false]);
  }
  if (!ligacoes.length) {
    alvo.hidden = true;
    return false;
  }

  alvo.replaceChildren(document.createTextNode(introducao));
  ligacoes.forEach(([prefixo, href, texto, fora], i) => {
    if (i > 0) alvo.append(document.createTextNode(i === ligacoes.length - 1 ? ' e ' : ', '));
    alvo.append(document.createTextNode(prefixo));
    const a = document.createElement('a');
    a.href = href;
    a.textContent = texto;
    if (fora) {
      a.target = '_blank';
      a.rel = 'noopener';
    }
    alvo.append(a);
  });
  alvo.append(document.createTextNode('.'));
  alvo.hidden = false;
  return true;
}

function iniciarContacto() {
  preencherLigacoes(document.getElementById('quem-ligacoes'), 'Pode confirmar quem sou ', { comEmail: false });
  temOutrosContactos = preencherLigacoes(
    document.getElementById('contacto-outros'),
    normalizarTelefone(FABIO_WHATSAPP) ? 'Se preferir, fale comigo ' : 'Fale comigo ',
  );
  // Sem WhatsApp mas com outro contacto, o título não promete o WhatsApp.
  const titulo = document.getElementById('contacto-titulo');
  if (titulo && temOutrosContactos && !normalizarTelefone(FABIO_WHATSAPP)) titulo.textContent = 'Falamos?';

  const botao = document.getElementById('falar-com-fabio');
  if (!botao) return;

  if (FABIO_WHATSAPP && !normalizarTelefone(FABIO_WHATSAPP)) {
    console.warn('Menos Faltas. FABIO_WHATSAPP em js/app/config.js não é um telemóvel português válido.');
  } else if (!FABIO_WHATSAPP) {
    console.info('Menos Faltas. Falta pôr o número do Fábio em js/app/config.js (FABIO_WHATSAPP).');
  }

  // Desligado, o toque não faz nada (nem salta para o topo da secção).
  botao.addEventListener('click', (e) => {
    if (botao.getAttribute('aria-disabled') === 'true') e.preventDefault();
  });

  atualizarContacto();
}

/* ---------------------------------------------------------
   Arranque
   --------------------------------------------------------- */

function arrancar() {
  iniciarPassos();
  iniciarRevelar();
  iniciarTopo();
  iniciarCalculadora();
  iniciarTelemovel();
  iniciarContacto();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', arrancar, { once: true });
  } else {
    arrancar();
  }
}
