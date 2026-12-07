// Autor: Fábio Daniel Araújo Oliveira
// As palhetas do quadro de partidas. Um texto curto (quantos lembretes faltam, o nome de quem
// vem a seguir) desenhado em células, como nos quadros das estações. Quando o texto muda, cada
// célula roda por umas letras até chegar à nova, em escada. Os números descem (ou sobem) um
// algarismo de cada vez, para se lerem. A volta só conta como vista se a página esteve à vista
// do princípio ao fim: quem toca em Lembrar sai para o WhatsApp e, ao voltar, vê o quadro a
// rodar para a pessoa seguinte. Na primeira abertura do dia espera pela cortina, para o quadro
// ser a primeira coisa que se mexe. O leitor de ecrã lê o texto normal, as células ficam
// escondidas. Com reduzir movimento, o texto troca logo.

import { h } from './dom.js';

const RODA = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const PASSO_MS = 55;            // tempo de cada letra a cair
const ESCADA_MS = 32;           // atraso entre uma célula e a seguinte
const PASSO_NUMERO_MS = 110;    // os números descem mais devagar, para a descida se ler
const QUEDA_MS = 2 * PASSO_MS;  // a última queda de cada célula, para o quadro assentar
const PASSOS_NUMERO = 4;        // no máximo, os últimos algarismos antes do certo
// Os contadores dos grupos mudam muitas vezes por dia. Rodam secos, com passos curtos e no
// máximo dois algarismos, para um mais ou menos um acabar em 110 ms.
const PASSO_RAPIDO_MS = 80;
const PASSOS_RAPIDOS = 2;
const ESPERA_ABERTURA_MS = 1200;

// O texto que a dona já viu em cada quadro, por chave. Fica entre desenhos do ecrã.
const vistos = new Map();

const reduzir = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Põe o texto em maiúsculas e do tamanho certo, com espaços à direita (ou à esquerda, nos números). */
// Conta por letras e não por unidades de código, para um carácter fora do comum nunca partir
// em dois e desalinhar as células.
function encher(texto, celulas, aDireita) {
  const letras = Array.from(String(texto).toLocaleUpperCase('pt-PT')).slice(0, celulas);
  const vazias = Array(Math.max(0, celulas - letras.length)).fill(' ');
  return aDireita ? [...vazias, ...letras] : [...letras, ...vazias];
}

const iguais = (a, b) => a.length === b.length && a.every((c, i) => c === b[i]);

/**
 * Um quadro de palhetas.
 * Quando vai rodar, o elemento leva data-volta com quantos milissegundos a volta dura, e
 * aoRodar(ms) corre no momento em que a volta começa mesmo (à vista e depois da cortina).
 * @param {string} chave  o mesmo quadro entre desenhos, por exemplo 'lembretes-numero'
 * @param {string} texto
 * @param {{celulas?:number, classe?:string, aDireita?:boolean, semVoltaInicial?:boolean,
 *   rapida?:boolean, aoRodar?:(ms:number)=>void}} [opcoes]  semVoltaInicial mostra logo o texto da
 *   primeira vez, rapida é a volta seca dos contadores pequenos
 */
export function palhetas(chave, texto, {
  celulas = String(texto).length, classe = '', aDireita = false, semVoltaInicial = false, rapida = false, aoRodar = null,
} = {}) {
  const alvo = encher(texto, celulas, aDireita);
  const antes = vistos.get(chave);
  const de = antes === undefined ? Array(celulas).fill(' ') : encher(antes.join('').trim(), celulas, aDireita);
  const letras = [];
  const cels = alvo.map((_, i) => {
    const letra = h('span', { class: 'palheta__letra' }, de[i]);
    letras.push(letra);
    return h('span', { class: 'palheta' }, letra);
  });
  const el = h('span', { class: `palhetas ${classe}`.trim(), 'aria-hidden': 'true', style: `--celulas: ${celulas}` }, cels);

  if (iguais(de, alvo) || reduzir() || (semVoltaInicial && antes === undefined)) {
    letras.forEach((l, i) => { l.textContent = alvo[i]; });
    vistos.set(chave, alvo);
    return el;
  }
  const plano = planoDaVolta(de, alvo, { rapida });
  el.dataset.volta = String(plano.fim);
  quandoAVista(() => rodar(el, letras, plano, alvo, chave, aoRodar));
  return el;
}

/** Corre fn no próximo desenho com a página à vista e sem a cortina da abertura por cima. */
function quandoAVista(fn) {
  const correr = () => depoisDaAbertura(() => requestAnimationFrame(fn));
  if (document.visibilityState === 'visible') {
    correr();
    return;
  }
  const aoVoltar = () => {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', aoVoltar);
    correr();
  };
  document.addEventListener('visibilitychange', aoVoltar);
}

/**
 * Com a cortina da primeira abertura do dia no ecrã, espera que ela comece a sair (a animação
 * abertura-sai), para a volta acontecer enquanto a cortina se desfaz. Nunca espera mais de 1,2 s.
 */
function depoisDaAbertura(fn) {
  const cortina = document.querySelector('.abertura');
  if (!cortina) {
    fn();
    return;
  }
  let feito = false;
  const uma = () => {
    if (feito) return;
    feito = true;
    cortina.removeEventListener('animationstart', aoComecar);
    fn();
  };
  const aoComecar = (e) => { if (e.animationName === 'abertura-sai') uma(); };
  cortina.addEventListener('animationstart', aoComecar);
  setTimeout(uma, faltaParaAbrir(cortina));
}

/** Quanto falta para a cortina começar a sair, pela própria animação. Sem ela, o limite. */
function faltaParaAbrir(cortina) {
  const animacao = cortina.getAnimations?.().find((a) => a.animationName === 'abertura-sai');
  const tempo = animacao?.effect?.getComputedTiming?.();
  if (typeof tempo?.localTime !== 'number' || typeof tempo?.delay !== 'number') return ESPERA_ABERTURA_MS;
  return Math.max(0, Math.min(ESPERA_ABERTURA_MS, tempo.delay - tempo.localTime));
}

const ehNumero = (celulas) => celulas.every((c) => c === ' ' || (c >= '0' && c <= '9'));
const valorDe = (celulas) => Number(celulas.join('').trim() || 0);

/**
 * As letras de uma célula com texto, até chegar à nova. Avança na roda a partir da antiga, aos
 * saltos, e nunca mostra a letra certa antes de aterrar.
 */
export function passosDaLetra(de, para, i) {
  if (de === para) return [];
  const n = 3 + (i % 3);
  const inicio = Math.max(0, RODA.indexOf(de));
  const passos = [];
  for (let k = 1; k <= n; k += 1) {
    const c = RODA[(inicio + k * 5 + i) % RODA.length];
    passos.push(c === para ? RODA[(RODA.indexOf(c) + 1) % RODA.length] : c);
  }
  return [...passos, para];
}

/**
 * Os algarismos de uma célula com um número, um de cada vez, a descer (5, 4) ou a subir
 * (Desfazer, marcação nova). Uma célula que aparece conta a partir do 0 e uma que desaparece
 * desce até ao 0 e apaga-se. Só os últimos passos (4, ou os que se pedirem), e o algarismo certo é
 * sempre o último.
 */
export function passosDoAlgarismo(de, para, sobe, maximo = PASSOS_NUMERO) {
  if (de === para) return [];
  const caminho = [];
  if (para === ' ') {
    for (let d = Number(de) - 1; d >= 0; d -= 1) caminho.push(String(d));
    caminho.push(' ');
  } else if (de === ' ') {
    for (let d = 0; d <= Number(para); d += 1) caminho.push(String(d));
  } else {
    let d = Number(de);
    while (String(d) !== para) {
      d = (d + (sobe ? 1 : 9)) % 10;
      caminho.push(String(d));
    }
  }
  return caminho.slice(-maximo);
}

/**
 * O plano da volta de um quadro, de um texto para outro (listas de células). Cada célula tem
 * as letras que mostra, quando cada uma cai e quanto tempo demora. fim é quando a última
 * célula assenta, em milissegundos. rapida é a volta seca dos contadores dos grupos.
 * @returns {{celulas:{letra:string, quando:number, duracao:number}[][], fim:number}}
 */
export function planoDaVolta(de, alvo, { rapida = false } = {}) {
  const numeros = ehNumero(de) && ehNumero(alvo);
  const sobe = numeros && valorDe(alvo) >= valorDe(de);
  const secos = numeros && rapida;
  const passo = secos ? PASSO_RAPIDO_MS : numeros ? PASSO_NUMERO_MS : PASSO_MS;
  let fim = 0;
  const celulas = alvo.map((para, i) => {
    const letras = numeros
      ? passosDoAlgarismo(de[i], para, sobe, secos ? PASSOS_RAPIDOS : PASSOS_NUMERO)
      : passosDaLetra(de[i], para, i);
    return letras.map((letra, k) => {
      const quando = i * ESCADA_MS + k * passo;
      const duracao = k === letras.length - 1 ? QUEDA_MS : passo;
      fim = Math.max(fim, quando + duracao);
      return { letra, quando, duracao };
    });
  });
  return { celulas, fim };
}

function rodar(el, letras, plano, alvo, chave, aoRodar) {
  // O ecrã já foi redesenhado e este quadro saiu. O novo quadro começa do que foi visto.
  if (!el.isConnected) return;
  let escondeu = false;
  const aoEsconder = () => { if (document.visibilityState !== 'visible') escondeu = true; };
  document.addEventListener('visibilitychange', aoEsconder);
  aoRodar?.(plano.fim);

  letras.forEach((letra, i) => {
    for (const { letra: c, quando, duracao } of plano.celulas[i]) {
      setTimeout(() => {
        letra.textContent = c;
        // A palheta cai de cima e acende. Só transform e opacity.
        letra.animate?.([
          { transform: 'perspective(140px) rotateX(-72deg)', opacity: 0.55 },
          { transform: 'none', opacity: 1 },
        ], { duration: duracao, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' });
      }, quando);
    }
  });

  setTimeout(() => {
    document.removeEventListener('visibilitychange', aoEsconder);
    // Só fica como visto se a dona esteve a olhar. Senão roda outra vez quando voltar.
    if (!escondeu && el.isConnected) vistos.set(chave, alvo);
  }, plano.fim + 20);
}

/**
 * O nome que cabe no quadro. O nome todo se couber, senão o primeiro e o último, depois o
 * primeiro com a inicial do último, e por fim só o primeiro cortado.
 */
export function nomeNoQuadro(nome, celulas) {
  const partes = String(nome ?? '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '';
  const inteiro = partes.join(' ');
  if (inteiro.length <= celulas) return inteiro;
  const [primeiro] = partes;
  const ultimo = partes.at(-1);
  if (partes.length > 1 && `${primeiro} ${ultimo}`.length <= celulas) return `${primeiro} ${ultimo}`;
  if (partes.length > 1 && `${primeiro} ${ultimo[0]}.`.length <= celulas) return `${primeiro} ${ultimo[0]}.`;
  return primeiro.slice(0, celulas);
}

/** Diz se o quadro mostra o nome inteiro ou só parte dele. */
export function nomeCortado(nome, celulas) {
  const inteiro = String(nome ?? '').trim().split(/\s+/).filter(Boolean).join(' ');
  return nomeNoQuadro(nome, celulas) !== inteiro;
}
