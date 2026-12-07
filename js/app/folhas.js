// Autor: Fábio Daniel Araújo Oliveira
// Folhas que sobem (bottom sheets) criadas na hora, e a confirmação genérica.
// A folha sobe e desce com o CSS de movimento.css, sem ressalto. Arrastada pela pega ou pelo
// cabeçalho, segue o dedo um para um, com o véu a clarear, e ao largar acaba de fechar ou volta
// ao sítio com a mola ligeira, a partir da velocidade do dedo. A mola e as contas do dedo são
// funções puras, testadas sem página. Ao fechar, a folha deixa logo de ser modal e desce por
// cima da página, para a dona poder tocar no que está por baixo sem esperar pelo fim da descida.

import { prefereMenosMovimento } from '../../estilos/movimento.js';
import { h, icone, novoIdDom } from './dom.js';

/* ---------------------------------------------------------
   A mola e o dedo, sem página
   --------------------------------------------------------- */

/** A mola de ressalto ligeiro da pesquisa, a de --mola-ligeira. Amortecimento 0,8 e rigidez 380, passa 1,5 % do alvo. */
export const MOLA_LIGEIRA = Object.freeze({ amortecimento: 0.8, rigidez: 380 });

/** Sem ressalto e curta, para quem pede menos movimento. Assenta em cerca de 150 ms. */
export const MOLA_SECA = Object.freeze({ amortecimento: 1, rigidez: 2400 });

// Abaixo disto a mola parou (meio píxel e 20 px por segundo).
const PARADA_PX = 0.5;
const PARADA_PX_S = 20;

/**
 * As posições de uma mola amortecida, uma por fotograma, de 'de' até 'para'.
 * A velocidade é a do dedo ao largar, em px/ms e positiva para baixo, e a mola continua dela.
 * Com pararAoChegar acaba no primeiro fotograma que passa do alvo, para uma folha que sai do ecrã
 * não ficar a abanar lá fora.
 * @param {{de:number, para:number, velocidade?:number, mola?:{amortecimento:number, rigidez:number}, passo?:number, limite?:number, pararAoChegar?:boolean}} p
 * @returns {{posicoes:number[], duracao:number}} as posições em px e a duração em ms
 */
export function simularMola({ de, para, velocidade = 0, mola = MOLA_LIGEIRA, passo = 1000 / 60, limite = 1200, pararAoChegar = false }) {
  const w = Math.sqrt(mola.rigidez);
  const z = Math.min(1, Math.max(0, mola.amortecimento));
  const x0 = de - para;
  const v0 = velocidade * 1000;
  if (Math.abs(x0) < PARADA_PX && (pararAoChegar || Math.abs(v0) < PARADA_PX_S)) return { posicoes: [para], duracao: 0 };

  // A solução exata da mola com massa 1. Devolve o desvio ao alvo (px) e a velocidade (px/s).
  const estado = (t) => {
    if (z < 1) {
      const a = z * w;
      const wd = w * Math.sqrt(1 - z * z);
      const b = (v0 + a * x0) / wd;
      const e = Math.exp(-a * t);
      const c = Math.cos(wd * t);
      const s = Math.sin(wd * t);
      return [e * (x0 * c + b * s), e * (v0 * c - (a * b + wd * x0) * s)];
    }
    const b = v0 + w * x0;
    const e = Math.exp(-w * t);
    return [(x0 + b * t) * e, (v0 - w * b * t) * e];
  };

  const lado = Math.sign(x0);
  const posicoes = [de];
  for (let i = 1; i * passo <= limite; i++) {
    const [x, v] = estado((i * passo) / 1000);
    if (pararAoChegar && x * lado <= 0) break;
    if (!pararAoChegar && Math.abs(x) < PARADA_PX && Math.abs(v) < PARADA_PX_S) break;
    posicoes.push(Math.round((para + x) * 100) / 100);
  }
  posicoes.push(para);
  return { posicoes, duracao: (posicoes.length - 1) * passo };
}

/**
 * A velocidade do dedo em px/ms, pelas últimas amostras {y, t} (t em ms). Conta só os últimos
 * 80 ms antes da última amostra, e dá zero se o dedo parou antes de largar.
 * @param {{y:number, t:number}[]} amostras
 * @param {number} [agora] o momento em que o dedo largou
 */
export function velocidadeDoDedo(amostras, agora = amostras.at(-1)?.t ?? 0, janela = 80) {
  const ultima = amostras.at(-1);
  if (!ultima || agora - ultima.t > janela) return 0;
  let i = amostras.length - 1;
  while (i > 0 && ultima.t - amostras[i - 1].t <= janela) i -= 1;
  // Com uma só amostra na janela, serve a anterior, se não for muito velha.
  if (i === amostras.length - 1 && i > 0 && ultima.t - amostras[i - 1].t <= janela * 2) i -= 1;
  const dt = ultima.t - amostras[i].t;
  return dt > 0 ? (ultima.y - amostras[i].y) / dt : 0;
}

/**
 * Ao largar, a folha fecha se o dedo a atirou para baixo, ou se já desceu o bastante sem ser
 * atirada para cima. Numa folha baixa basta menos. puxado é o que o dedo a fez descer. Apanhada
 * ainda a subir, um toque parado não a fecha, por muito que lhe faltasse para chegar ao sítio.
 * @param {{deslocamento:number, velocidade:number, altura:number, puxado?:number}} p px, px/ms, px e px
 */
export function deveFechar({ deslocamento, velocidade, altura, puxado = deslocamento }) {
  if (velocidade > 0.5) return true;
  if (velocidade < -0.3 || puxado < 10) return false;
  const limiar = Math.min(120, altura * 0.35);
  return deslocamento + velocidade * 100 > limiar;
}

/**
 * Para baixo a folha segue o dedo um para um. Para cima resiste cada vez mais e nunca sobe
 * mais do que o limite, que fica por baixo do prolongamento branco da folha.
 */
export function comResistencia(deslocamento, limite = 48) {
  if (deslocamento >= 0) return deslocamento;
  return -limite * (1 - 1 / (1 - (deslocamento * 0.55) / limite));
}

/** O véu clareia à medida que a folha desce. 1 com a folha no sítio, 0 com ela fora do ecrã. */
export function opacidadeDoVeu(deslocamento, altura) {
  if (!(altura > 0)) return 1;
  return Math.min(1, Math.max(0, 1 - deslocamento / altura));
}

/* ---------------------------------------------------------
   Tokens lidos do CSS
   --------------------------------------------------------- */

/**
 * O valor de um token de tokens.css (por exemplo uma curva), ou a reserva se não existir.
 * @param {string} nome com os dois hífenes
 * @param {string} reserva
 */
export function lerToken(nome, reserva) {
  if (typeof getComputedStyle !== 'function' || typeof document === 'undefined') return reserva;
  return getComputedStyle(document.documentElement).getPropertyValue(nome).trim() || reserva;
}

/* ---------------------------------------------------------
   Abrir, fechar e arrastar
   --------------------------------------------------------- */

// As animações de JavaScript (a mola) que estão a mexer cada folha.
const emCurso = new WeakMap();

function pararMovimento(folha) {
  for (const a of emCurso.get(folha) ?? []) a.cancel();
  emCurso.delete(folha);
}

// O deslocamento que se vê agora, com a entrada ou a mola que estiver a correr.
function deslocamentoAtual(folha) {
  const t = getComputedStyle(folha).transform;
  if (!t || t === 'none') return 0;
  try {
    return new DOMMatrixReadOnly(t).m42;
  } catch {
    return 0;
  }
}

const passosDaMola = (posicoes) => posicoes.map((y) => ({ transform: `translateY(${y}px)` }));

/**
 * Fecha a folha. Deixa logo de ser modal (o foco volta ao sítio e a página aceita toques) e
 * desce por cima da página com o véu a clarear, numa caixa à parte. Sem velocidade desce em
 * 200 ms (movimento.css), com a velocidade do dedo continua com a mola ligeira.
 * A promessa cumpre-se logo que a folha deixa de ser modal.
 * @param {HTMLDialogElement} folha
 * @param {string} [valor] o returnValue
 * @param {{velocidade?:number|null}} [opcoes]
 */
export function fecharFolha(folha, valor = '', { velocidade = null } = {}) {
  if (!folha.open || folha.classList.contains('a-sair')) return Promise.resolve();
  const y = deslocamentoAtual(folha);
  const altura = folha.offsetHeight || 1;
  pararMovimento(folha);

  const veu = h('div', { class: 'folha__veu', 'aria-hidden': 'true' });
  veu.style.opacity = opacidadeDoVeu(y, altura).toFixed(3);
  folha.before(veu);

  const comMola = velocidade !== null && !prefereMenosMovimento() && typeof folha.animate === 'function';
  folha.classList.remove('a-arrastar');
  folha.classList.add('a-sair');
  if (!comMola) folha.classList.add('a-fechar');
  folha.style.setProperty('--arrasto', `${y}px`);
  folha.style.transform = `translateY(${y}px)`;
  // Primeiro fecha, para o foco voltar ao botão que abriu a folha. Depois nada lá dentro se toca.
  folha.close(valor);
  folha.inert = true;

  let feito = false;
  const acabar = () => {
    if (feito) return;
    feito = true;
    folha.remove();
    veu.remove();
  };
  if (comMola) {
    const { posicoes, duracao } = simularMola({ de: y, para: altura, velocidade, pararAoChegar: true });
    const tempo = { duration: Math.max(1, duracao), easing: 'linear', fill: 'forwards' };
    veu.style.animation = 'none';
    folha.animate(passosDaMola(posicoes), tempo).finished.then(acabar, acabar);
    veu.animate([{ opacity: veu.style.opacity }, { opacity: 0 }], tempo);
    setTimeout(acabar, duracao + 500);
  } else {
    folha.addEventListener('animationend', (e) => { if (e.target === folha) acabar(); });
    // Rede de segurança, caso a animação não chegue a correr (página escondida, por exemplo).
    setTimeout(acabar, 700);
  }
  return Promise.resolve();
}

// Depois de largar sem fechar, volta ao sítio com a mola, a partir da velocidade do dedo.
function voltarAoSitio(folha, de, velocidade) {
  folha.style.transform = '';
  folha.style.removeProperty('--folha-veu');
  if (typeof folha.animate !== 'function') return;
  const mola = prefereMenosMovimento() ? MOLA_SECA : MOLA_LIGEIRA;
  const { posicoes, duracao } = simularMola({ de, para: 0, velocidade: prefereMenosMovimento() ? 0 : velocidade, mola });
  if (!duracao) return;
  const a = folha.animate(passosDaMola(posicoes), { duration: duracao, easing: 'linear' });
  emCurso.set(folha, [a]);
  a.finished.then(() => { if (emCurso.get(folha)?.[0] === a) emCurso.delete(folha); }, () => {});
}

// Liga o Esc, o toque no véu, os botões com data-fechar-folha e o arrastar.
function ligarGestos(folha) {
  // Um arrasto que acaba fora da folha não conta como toque no véu.
  let acabouDeArrastar = false;
  let gesto = null;

  folha.addEventListener('cancel', (e) => {
    e.preventDefault();
    fecharFolha(folha);
  });

  folha.addEventListener('click', (e) => {
    if (acabouDeArrastar) return;
    if (e.target === folha) {
      const r = folha.getBoundingClientRect();
      const dentro = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!dentro) fecharFolha(folha);
      return;
    }
    const botao = e.target.closest('[data-fechar-folha]');
    if (botao && folha.contains(botao)) fecharFolha(folha, botao.value || '');
  });

  const pousar = (e) => {
    if (gesto || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    // O X e os outros controlos do cabeçalho respondem ao toque, não se arrastam.
    if (e.target.closest('button, a, input, select, textarea, [tabindex="0"]')) return;
    if (!folha.open || folha.classList.contains('a-sair')) return;
    const base = deslocamentoAtual(folha);
    pararMovimento(folha);
    // assente desliga a entrada para sempre, para não voltar a correr quando o arrasto acabar.
    folha.classList.add('assente', 'a-arrastar');
    folha.style.transform = `translateY(${base}px)`;
    gesto = { id: e.pointerId, inicio: e.clientY, base, y: base, moveu: false, altura: folha.offsetHeight || 1, amostras: [{ y: e.clientY, t: e.timeStamp }] };
    // Com o dedo preso à pega, o arrasto continua mesmo que saia dela.
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* um ponteiro que já não existe */ }
  };

  const mover = (e) => {
    if (!gesto || e.pointerId !== gesto.id) return;
    const dy = e.clientY - gesto.inicio;
    if (Math.abs(dy) > 3) gesto.moveu = true;
    gesto.y = comResistencia(gesto.base + dy);
    gesto.amostras.push({ y: e.clientY, t: e.timeStamp });
    if (gesto.amostras.length > 8) gesto.amostras.shift();
    folha.style.transform = `translateY(${gesto.y}px)`;
    folha.style.setProperty('--folha-veu', opacidadeDoVeu(gesto.y, gesto.altura).toFixed(3));
  };

  const largar = (e) => {
    if (!gesto || e.pointerId !== gesto.id) return;
    const g = gesto;
    gesto = null;
    folha.classList.remove('a-arrastar');
    if (g.moveu) {
      acabouDeArrastar = true;
      setTimeout(() => { acabouDeArrastar = false; }, 0);
    }
    const cancelado = e.type === 'pointercancel';
    const velocidade = cancelado ? 0 : velocidadeDoDedo(g.amostras, e.timeStamp);
    if (!cancelado && deveFechar({ deslocamento: g.y, velocidade, altura: g.altura, puxado: g.y - g.base })) {
      fecharFolha(folha, '', { velocidade });
    } else {
      voltarAoSitio(folha, g.y, velocidade);
    }
  };

  for (const alvo of folha.querySelectorAll('.folha__pega, .folha__cabecalho')) {
    alvo.addEventListener('pointerdown', pousar);
    alvo.addEventListener('pointermove', mover);
    alvo.addEventListener('pointerup', largar);
    alvo.addEventListener('pointercancel', largar);
  }
}

// O que pode receber o foco dentro de uma folha.
const FOCAVEIS = 'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/**
 * O primeiro campo ou botão à vista dentro de um elemento. Num grupo de rádios fica o marcado,
 * como faria a tecla Tab.
 * @param {HTMLElement} raiz
 * @returns {HTMLElement|null}
 */
export function primeiroFocavel(raiz) {
  const el = [...raiz.querySelectorAll(FOCAVEIS)].find((x) => !x.closest('[hidden]')) ?? null;
  if (el?.type === 'radio' && !el.checked) {
    const marcado = [...raiz.querySelectorAll('input[type="radio"]:checked')].find((x) => x.name === el.name);
    if (marcado) return marcado;
  }
  return el;
}

/**
 * Cria e abre uma folha. A folha sai do DOM quando acaba de descer.
 * O foco vai para o primeiro campo ou botão do corpo (ou para foco, se vier), nunca para a pega.
 * @param {object} p
 * @param {string} p.titulo
 * @param {Node[]} p.corpo
 * @param {Node[]} [p.rodape]
 * @param {(valor:string) => void} [p.aoFechar] corre logo que a folha deixa de ser modal
 * @param {string} [p.classe] classe extra
 * @param {HTMLElement} [p.foco] o que recebe o foco quando a folha abre
 * @returns {{folha:HTMLDialogElement, corpo:HTMLElement, rodape:HTMLElement|null, fechar:(valor?:string)=>Promise<void>}}
 */
export function criarFolha({ titulo, corpo = [], rodape = null, aoFechar, classe = '', foco = null }) {
  const id = novoIdDom('folha');
  const corpoEl = h('div', { class: 'folha__corpo pilha' }, corpo);
  const rodapeEl = rodape ? h('footer', { class: 'folha__rodape' }, rodape) : null;
  const tituloEl = h('h2', { class: 'folha__titulo', id: `${id}-titulo`, tabindex: '-1' }, titulo);
  const folha = h('dialog', { class: `folha ${classe}`.trim(), 'aria-labelledby': `${id}-titulo` },
    // A pega é só para o dedo. O botão Fechar faz o mesmo para o teclado e o leitor de ecrã.
    h('div', { class: 'folha__pega', 'aria-hidden': 'true' }),
    h('header', { class: 'folha__cabecalho' },
      tituloEl,
      h('button', { class: 'botao-icone', type: 'button', 'aria-label': 'Fechar', 'data-fechar-folha': true }, icone('fechar'))),
    corpoEl,
    rodapeEl);
  document.body.append(folha);
  folha.addEventListener('close', () => {
    // Fechada por outro caminho (um segundo Esc que o navegador já não deixa cancelar), sai logo.
    if (!folha.classList.contains('a-sair')) folha.remove();
    if (aoFechar) aoFechar(folha.returnValue);
  });
  ligarGestos(folha);
  folha.showModal();
  // O showModal deu o foco ao primeiro que encontrou. Passa para o que interessa, sem rolar.
  // Sem nada para tocar no corpo, ou com uma mensagem longa para editar (que abriria logo o
  // teclado por cima dela), o foco fica no título, que o leitor de ecrã lê primeiro.
  const primeiro = foco ?? primeiroFocavel(corpoEl);
  const alvo = !primeiro || (primeiro.tagName === 'TEXTAREA' && !foco) ? tituloEl : primeiro;
  alvo.focus({ preventScroll: true });
  return { folha, corpo: corpoEl, rodape: rodapeEl, fechar: (valor = '') => fecharFolha(folha, valor) };
}

/**
 * Pede confirmação numa folha. Resolve com true se a dona tocar no botão de confirmar.
 * O foco começa no botão de não fazer nada, para um Enter sem querer não apagar.
 * @param {object} p
 * @param {string} p.titulo
 * @param {string|Node|(string|Node)[]} p.texto
 * @param {string} p.sim texto do botão de confirmar
 * @param {string} [p.nao]
 * @param {boolean} [p.perigo] botão vermelho, para apagar
 * @returns {Promise<boolean>}
 */
export function confirmar({ titulo, texto, sim, nao = 'Cancelar', perigo = false }) {
  return new Promise((resolver) => {
    const paragrafos = (Array.isArray(texto) ? texto : [texto]).map((t) => (t instanceof Node ? t : h('p', {}, t)));
    const botaoNao = h('button', { type: 'button', class: 'botao botao--secundario', 'data-fechar-folha': true, value: 'nao' }, nao);
    criarFolha({
      titulo,
      corpo: paragrafos,
      rodape: [
        botaoNao,
        h('button', { type: 'button', class: `botao ${perigo ? 'botao--perigo' : 'botao--primario'}`, 'data-fechar-folha': true, value: 'sim' }, sim),
      ],
      foco: botaoNao,
      aoFechar: (valor) => resolver(valor === 'sim'),
    });
  });
}
