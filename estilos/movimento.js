/*
  Autor Fábio Daniel Araújo Oliveira.
  Ajudas de movimento do Menos Faltas, em módulo ES e sem dependências.
  Números que contam, vistos que se desenham, listas em escada, trocas de ecrã (com a
  linha que cresce até à ficha), toast com Desfazer e a abertura com o símbolo. As folhas
  que sobem abrem e fecham só em js/app/folhas.js. Tudo respeita prefers-reduced-motion.
  O estilo está em movimento.css e componentes.css.
*/

const consultaMenosMovimento = typeof matchMedia === 'function'
  ? matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false };

/** Verdadeiro se a pessoa pediu menos movimento no sistema. */
export function prefereMenosMovimento() {
  return consultaMenosMovimento.matches;
}

/* ---------------------------------------------------------
   Números que contam
   --------------------------------------------------------- */

// Os milhares separam-se sempre com espaço, também nos números de 4 algarismos
// ("1 234"), como formatarValor no núcleo. O Intl pt-PT não separa esses.
function agrupar(inteiro) {
  const sinal = inteiro < 0 ? '-' : '';
  return sinal + String(Math.abs(inteiro)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/**
 * Formata um valor para mostrar.
 * formato 'inteiro' (por omissão) mostra 4, 1 234 ou 12 345.
 * formato 'euros' recebe cêntimos e mostra 128 €, 1 234 € ou 12,50 €.
 * formato 'euros-sem-simbolo' faz o mesmo sem o €, para quando a unidade está noutro elemento.
 */
export function formatarNumero(valor, formato = 'inteiro', final = valor) {
  if (formato === 'euros' || formato === 'euros-sem-simbolo') {
    // Se o valor final tem cêntimos, mostra sempre duas casas, para não saltar a largura.
    const comCentimos = Math.round(final) % 100 !== 0;
    const cent = Math.round(valor);
    let texto;
    if (comCentimos) {
      const abs = Math.abs(cent);
      texto = `${cent < 0 ? '-' : ''}${agrupar(Math.floor(abs / 100))},${String(abs % 100).padStart(2, '0')}`;
    } else {
      texto = agrupar(Math.round(cent / 100));
    }
    return formato === 'euros' ? `${texto} €` : texto;
  }
  return agrupar(Math.round(valor));
}

// Desacelera no fim, como a curva --curva-saida.
const desacelerar = (t) => 1 - Math.pow(1 - t, 4);

/**
 * Faz um elemento contar de um valor até outro.
 * Lê data-contar (valor final), data-de (início, 0 por omissão) e data-formato.
 * Devolve uma promessa que se cumpre quando acaba.
 */
export function contarNumero(el, opcoes = {}) {
  const ate = Number(opcoes.ate ?? el.dataset.contar ?? 0);
  const de = Number(opcoes.de ?? el.dataset.de ?? 0);
  const formato = opcoes.formato ?? el.dataset.formato ?? 'inteiro';
  const duracao = opcoes.duracao ?? 900;

  if (prefereMenosMovimento() || duracao <= 0 || de === ate) {
    el.textContent = formatarNumero(ate, formato, ate);
    return Promise.resolve();
  }

  // O leitor de ecrã ouve só o valor final.
  el.setAttribute('aria-label', formatarNumero(ate, formato, ate));
  const inicio = performance.now();

  return new Promise((resolver) => {
    const passo = (agora) => {
      const t = Math.min(1, (agora - inicio) / duracao);
      const atual = de + (ate - de) * desacelerar(t);
      el.textContent = formatarNumero(t === 1 ? ate : atual, formato, ate);
      if (t < 1) {
        requestAnimationFrame(passo);
      } else {
        el.removeAttribute('aria-label');
        resolver();
      }
    };
    requestAnimationFrame(passo);
  });
}

/**
 * Conta todos os [data-contar] dentro de raiz, cada um quando aparece no ecrã.
 * Pode chamar-se outra vez depois de desenhar um ecrã novo.
 */
export function contarNumeros(raiz = document) {
  const alvos = [...raiz.querySelectorAll('[data-contar]')];
  if (!alvos.length) return;

  if (typeof IntersectionObserver !== 'function') {
    alvos.forEach((el) => contarNumero(el));
    return;
  }

  const observador = new IntersectionObserver((entradas) => {
    for (const entrada of entradas) {
      if (!entrada.isIntersecting) continue;
      observador.unobserve(entrada.target);
      contarNumero(entrada.target);
    }
  }, { threshold: 0.4 });

  for (const el of alvos) {
    // Mostra já o zero formatado, para a largura não saltar quando começa.
    el.textContent = formatarNumero(Number(el.dataset.de ?? 0), el.dataset.formato, Number(el.dataset.contar));
    observador.observe(el);
  }
}

/* ---------------------------------------------------------
   Vistos que se desenham
   --------------------------------------------------------- */

const SVG = 'http://www.w3.org/2000/svg';

/**
 * Põe um visto a desenhar-se dentro de alvo (ou repete-o se já lá estiver).
 * Com { circulo: true } desenha primeiro um círculo à volta.
 * Com { grande: true } usa o tamanho de confirmação (56 px, verde-tinta).
 */
export function desenharVisto(alvo, { circulo = false, grande = false, rotulo } = {}) {
  let svg = alvo.querySelector(':scope > .visto-desenho');
  if (svg) svg.remove();

  svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.classList.add('visto-desenho');
  if (circulo) svg.classList.add('visto-desenho--circulo');
  if (grande) svg.classList.add('visto-desenho--grande');

  if (rotulo) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', rotulo);
  } else {
    svg.setAttribute('aria-hidden', 'true');
  }

  if (circulo) {
    const c = document.createElementNS(SVG, 'circle');
    c.setAttribute('cx', '12');
    c.setAttribute('cy', '12');
    c.setAttribute('r', '10');
    c.setAttribute('pathLength', '1');
    // Começa em cima e roda no sentido dos ponteiros.
    c.setAttribute('transform', 'rotate(-90 12 12)');
    svg.append(c);
  }

  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', circulo ? 'M7.5 12.25l3 3 6-6.25' : 'M5 12.5l4.5 4.5L19 7.5');
  p.setAttribute('pathLength', '1');
  svg.append(p);

  alvo.append(svg);
  return svg;
}

/** Desenha de novo todos os .visto-desenho já presentes em raiz. */
export function desenharVistos(raiz = document) {
  raiz.querySelectorAll('.visto-desenho').forEach(repetirAnimacao);
}

/* ---------------------------------------------------------
   Utilitários de animação
   --------------------------------------------------------- */

/** Recomeça as animações CSS de um elemento e dos filhos SVG. */
export function repetirAnimacao(el) {
  const alvos = [el, ...el.querySelectorAll('path, circle')];
  for (const a of alvos) a.style.animation = 'none';
  void el.getBoundingClientRect(); // obriga o browser a aplicar o 'none'
  for (const a of alvos) a.style.animation = '';
}

/** Espera pelo fim da animação de um elemento, com um limite para nunca ficar preso. */
export function esperarAnimacao(el, limite = 800) {
  return new Promise((resolver) => {
    let feito = false;
    const acabar = () => {
      if (feito) return;
      feito = true;
      el.removeEventListener('animationend', aoAcabar);
      resolver();
    };
    const aoAcabar = (e) => { if (e.target === el) acabar(); };
    el.addEventListener('animationend', aoAcabar);
    setTimeout(acabar, prefereMenosMovimento() ? 0 : limite);
  });
}

/* ---------------------------------------------------------
   Lista em escada
   --------------------------------------------------------- */

/** Dá a cada filho o seu --i e faz a lista entrar outra vez em escada. */
export function escada(lista) {
  lista.classList.add('lista-escada');
  [...lista.children].forEach((filho, i) => {
    filho.style.setProperty('--i', String(i));
    filho.style.animation = 'none';
  });
  void lista.getBoundingClientRect();
  [...lista.children].forEach((filho) => { filho.style.animation = ''; });
}

/** Tira um item da lista com a animação de saída e depois remove-o. */
export async function tirarDaLista(item) {
  item.classList.add('a-sair');
  await esperarAnimacao(item, 400);
  item.remove();
}

/* ---------------------------------------------------------
   Trocas de ecrã
   --------------------------------------------------------- */

// Conta as trocas, para uma troca cortada a meio não apagar a direção da que veio a seguir.
let trocas = 0;

// As trocas entre ecrãs (as outras são as do mesmo ecrã, como mesmo e os dias da Agenda).
const ENTRE_ECRAS = new Set(['frente', 'tras', 'lado']);

/**
 * Verdadeiro se a caixa (de getBoundingClientRect) se vê pelo menos em parte entre cima e
 * baixo. Serve para a ficha só voltar à linha de onde saiu se a linha estiver à vista.
 */
export function caixaAVista(caixa, { cima = 0, baixo = Infinity } = {}) {
  if (!caixa || !(caixa.height > 0)) return false;
  return caixa.bottom > cima && caixa.top < baixo;
}

// Tira a marca da linha que cresce até à ficha, a desta troca ou a de uma troca cortada.
function desmarcarPar(elementos) {
  for (const el of elementos) if (el?.dataset) delete el.dataset.par;
}

// A View Transition de trocarEcra que ainda corre. Enquanto corre, o browser entrega os toques ao
// html e não ao ecrã novo, e um toque seguido (Agenda e logo Números, quinta e logo sexta) perdia-se.
// Por isso o pousar do dedo acaba-a já. O ecrã novo está no sítio, o browser procura outra vez o
// que está debaixo do dedo e o toque cai lá. Guardada aqui e não em document.activeViewTransition,
// que o Safari 18 não tem e que também apanhava a troca do mesmo ecrã (app.js), que fica de fora
// para um segundo toque nunca cair no botão que sobe para debaixo do dedo.
let trocaEmCurso = null;
let acabarAoTocarLigado = false;

function acabarAoTocar() {
  if (acabarAoTocarLigado || typeof document.addEventListener !== 'function') return;
  acabarAoTocarLigado = true;
  document.addEventListener('pointerdown', () => {
    try { trocaEmCurso?.skipTransition(); } catch { /* já tinha acabado */ }
  }, { capture: true, passive: true });
}

/**
 * Troca de ecrã com movimento.
 * atualizar é uma função (pode ser async) que muda o DOM para o ecrã novo.
 * direcao é 'frente' (entrar num subecrã), 'tras' (voltar), 'lado' (separadores), 'mesmo'
 * (o mesmo ecrã depois de um toque) ou uma das dos dias da Agenda.
 * O ecrã novo deve ter a classe ecra-atual (só um elemento de cada vez).
 * rolarParaCima volta ao topo da página depois da troca (sim, por omissão). rolarPara, um
 * número, volta a essa altura (o sítio onde a dona estava antes de entrar no subecrã).
 * par liga um elemento do ecrã velho a um do novo, que cresce de um para o outro (a linha
 * e a ficha). par.velho é o elemento de agora, par.novo uma função que encontra o outro
 * depois de atualizar. Sem o outro à vista, a troca é a de sempre. Com par.fundo, a caixa que
 * viaja leva o fundo do chão (html[data-par-fundo], movimento.css), para a linha nunca se ler
 * por cima do texto do ecrã que aparece ou se apaga.
 * Com menos movimento as trocas entre ecrãs passam a um desvanecimento curto, e as outras
 * acontecem logo. Um dedo que pousa durante a troca acaba-a, para o toque cair no ecrã novo.
 */
export async function trocarEcra(atualizar, { direcao = 'frente', rolarParaCima = true, rolarPara = null, par = null } = {}) {
  const raiz = document.documentElement;
  const vez = ++trocas;
  const menos = prefereMenosMovimento();
  const entreEcras = ENTRE_ECRAS.has(direcao);
  // Instantâneo de propósito. O html tem scroll-behavior smooth e uma subida suave deixava
  // a fotografia do ecrã velho ainda rolada, e o ecrã novo entrava a meio e descia.
  const rolar = () => {
    if (typeof rolarPara === 'number') window.scrollTo({ top: rolarPara, behavior: 'instant' });
    else if (rolarParaCima) window.scrollTo({ top: 0, behavior: 'instant' });
  };

  if (typeof document.startViewTransition !== 'function' || (menos && !entreEcras)) {
    await atualizar();
    rolar();
    const novo = document.querySelector('.ecra-atual');
    if (novo && entreEcras) {
      const classe = menos ? 'ecra--entra-desvanece' : `ecra--entra-${direcao}`;
      novo.classList.remove('ecra--entra-frente', 'ecra--entra-tras', 'ecra--entra-lado', 'ecra--entra-desvanece');
      void novo.getBoundingClientRect();
      novo.classList.add(classe);
      esperarAnimacao(novo, 500).then(() => novo.classList.remove(classe));
    }
    return;
  }

  // A linha que cresce até à ficha. Marca-se antes da fotografia do ecrã velho.
  const marcados = [];
  const comPar = Boolean(par?.velho) && !menos && entreEcras;
  if (comPar) {
    // Uma troca cortada a meio pode ter deixado marcas. Dois nomes iguais estragavam esta.
    desmarcarPar(document.querySelectorAll?.('[data-par]') ?? []);
    par.velho.dataset.par = '';
    marcados.push(par.velho);
    raiz.dataset.par = 'par';
    if (par.fundo) raiz.dataset.parFundo = '';
    else delete raiz.dataset.parFundo;
  } else {
    delete raiz.dataset.par;
    delete raiz.dataset.parFundo;
  }

  raiz.dataset.direcao = direcao;
  const transicao = document.startViewTransition(async () => {
    await atualizar();
    rolar();
    if (!comPar) return;
    const novo = par.novo?.();
    const alto = window.innerHeight || Infinity;
    if (novo && caixaAVista(novo.getBoundingClientRect(), { baixo: alto })) {
      novo.dataset.par = '';
      marcados.push(novo);
    } else {
      raiz.dataset.par = 'so-velho';
    }
  });
  // Dois toques seguidos nos separadores (ou o telemóvel a rodar) cortam a transição a meio.
  // O ecrã novo já lá está, por isso não é um erro.
  transicao.ready.catch(() => {});
  trocaEmCurso = transicao;
  acabarAoTocar();
  try {
    await transicao.finished;
  } finally {
    if (trocaEmCurso === transicao) trocaEmCurso = null;
    // Só apaga a direção e as marcas se ainda forem desta troca, e não de uma que começou
    // entretanto.
    if (vez === trocas) {
      if (raiz.dataset.direcao === direcao) delete raiz.dataset.direcao;
      delete raiz.dataset.par;
      delete raiz.dataset.parFundo;
      desmarcarPar(marcados);
    }
  }
}

/* ---------------------------------------------------------
   Toast com Desfazer
   --------------------------------------------------------- */

let toastAtual = null;

// Ao voltar à app, o toast entra outra vez este tempo depois, para as palhetas rodarem primeiro.
const ATRASO_DO_REGRESSO = 300;

/**
 * Contagem decrescente que se pode parar e retomar, por vários motivos ao mesmo tempo
 * (o dedo em cima, o foco lá dentro, a página escondida). Só corre sem motivo nenhum.
 * agendar, desmarcar e agora vêm por parâmetro para os testes não precisarem de relógio.
 * @param {number} duracao em milissegundos
 * @param {() => void} aoAcabar
 */
export function contagem(duracao, aoAcabar, { agendar = setTimeout, desmarcar = clearTimeout, agora = () => performance.now() } = {}) {
  let restante = duracao;
  let inicio = 0;
  let id = null;
  let acabou = false;
  const motivos = new Set();

  const correr = () => {
    if (acabou || id !== null || motivos.size) return;
    inicio = agora();
    id = agendar(() => {
      id = null;
      acabou = true;
      aoAcabar();
    }, restante);
  };
  const suspender = () => {
    if (id === null) return;
    desmarcar(id);
    id = null;
    restante = Math.max(0, restante - (agora() - inicio));
  };

  correr();
  return {
    /** Pára por um motivo. Só volta a correr quando todos os motivos saírem. */
    parar(motivo) { motivos.add(motivo); suspender(); },
    retomar(motivo) { motivos.delete(motivo); correr(); },
    /** Volta ao tempo todo, sem mexer nos motivos. */
    recomecar() { suspender(); restante = duracao; correr(); },
    cancelar() { suspender(); acabou = true; },
    get restante() { return id === null ? restante : Math.max(0, restante - (agora() - inicio)); },
    get parado() { return id === null; },
  };
}

/**
 * Diz se duas caixas (de getBoundingClientRect) se cruzam, nem que seja um píxel.
 * @param {{top:number, bottom:number, left:number, right:number}} a
 * @param {{top:number, bottom:number, left:number, right:number}} b
 */
export function caixasCruzam(a, b) {
  if (!a || !b) return false;
  return a.top < b.bottom && b.top < a.bottom && a.left < b.right && b.left < a.right;
}

/**
 * Onde fica o toast. Em baixo, logo acima da barra, como sempre. Se aí tapar o alvo (o Lembrar do
 * quadro do Hoje, com a letra grande ou num ecrã baixo), em cima, se lá não o tapar.
 * @param {{embaixo:object, emCima?:object|null, alvo?:object|null}} caixas
 * @returns {'baixo'|'cima'}
 */
export function lugarDoToast({ embaixo, emCima = null, alvo = null }) {
  if (!alvo || !caixasCruzam(embaixo, alvo)) return 'baixo';
  return emCima && !caixasCruzam(emCima, alvo) ? 'cima' : 'baixo';
}

// A caixa do toast no sítio dele, sem o deslize da entrada que estiver a correr.
function caixaNoSitio(el) {
  const r = el.getBoundingClientRect();
  const t = getComputedStyle(el).transform;
  let dy = 0;
  try { dy = t && t !== 'none' ? new DOMMatrixReadOnly(t).m42 : 0; } catch { dy = 0; }
  return { top: r.top - dy, bottom: r.bottom - dy, left: r.left, right: r.right };
}

/**
 * Mostra um toast com um botão Desfazer durante duracao milissegundos (5 s por omissão).
 * aoDesfazer corre se a dona tocar em Desfazer (ou no rotuloAcao, por exemplo Não mandei).
 * aoAcabar corre se o tempo passar.
 * O tempo pára enquanto o dedo ou o foco estão no toast e enquanto a página está escondida,
 * por exemplo com a dona no WhatsApp. Quando ela volta, o toast entra outra vez logo a seguir
 * às palhetas e o tempo recomeça do princípio.
 * O texto deve ser curto e sem dois pontos, por exemplo "Marcada como Faltou".
 * evitar é o seletor do que o toast nunca tapa, por omissão [data-nao-tapar] (o Lembrar do quadro
 * do Hoje, que a dona quer tocar quando volta do WhatsApp). Se em baixo o tapava, o toast fica em
 * cima, sem rolar a página. Vê-se quando aparece e quando entra outra vez no regresso.
 * Devolve uma função que fecha o toast antes do tempo.
 */
export function mostrarToast({
  texto, aoDesfazer, aoAcabar, duracao = 5000, rotuloAcao = 'Desfazer', onde = document.body, evitar = '[data-nao-tapar]',
} = {}) {
  if (toastAtual) toastAtual.fechar(false);

  const el = document.createElement('div');
  el.className = 'toast';
  // Dentro de uma zona viva (o #zona-toast da app) a frase já é lida. Fora dela, o toast avisa
  // sozinho. Nas duas, a frase arriscava ser lida duas vezes.
  if (!onde.closest?.('[aria-live]')) {
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
  }

  const p = document.createElement('p');
  p.className = 'toast__texto';
  p.textContent = texto;
  el.append(p);

  if (aoDesfazer) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast__acao';
    b.textContent = rotuloAcao;
    b.addEventListener('click', () => {
      fechar(false);
      aoDesfazer();
    });
    el.append(b);
  }

  const tempo = document.createElement('span');
  tempo.className = 'toast__tempo';
  tempo.setAttribute('aria-hidden', 'true');
  tempo.style.animationDuration = `${duracao}ms`;
  el.append(tempo);

  onde.append(el);
  marcarToastAberto(el);

  const arrumar = () => {
    el.classList.remove('toast--em-cima');
    const alvo = evitar ? document.querySelector(evitar) : null;
    if (!alvo) return;
    const caixaAlvo = alvo.getBoundingClientRect();
    const embaixo = caixaNoSitio(el);
    if (!caixasCruzam(embaixo, caixaAlvo)) return;
    el.classList.add('toast--em-cima');
    const lugar = lugarDoToast({ embaixo, emCima: caixaNoSitio(el), alvo: caixaAlvo });
    el.classList.toggle('toast--em-cima', lugar === 'cima');
  };
  arrumar();

  // O tempo conta com setTimeout e não com o fim da animação, para funcionar com menos movimento.
  const relogio = contagem(duracao, () => fechar(true));
  let fechado = false;
  let regresso = null;

  const parar = (motivo) => {
    relogio.parar(motivo);
    el.classList.add('toast--parado');
  };
  const retomar = (motivo) => {
    relogio.retomar(motivo);
    if (!relogio.parado) el.classList.remove('toast--parado');
  };

  el.addEventListener('pointerenter', () => parar('dedo'));
  el.addEventListener('pointerleave', () => retomar('dedo'));
  el.addEventListener('focusin', () => parar('foco'));
  el.addEventListener('focusout', (e) => { if (!el.contains(e.relatedTarget)) retomar('foco'); });

  function aoMudarVisibilidade() {
    clearTimeout(regresso);
    if (document.visibilityState !== 'visible') {
      parar('escondida');
      el.classList.add('toast--a-espera');
      return;
    }
    regresso = setTimeout(() => {
      if (fechado) return;
      el.classList.remove('toast--a-espera');
      // O quadro já rodou para a pessoa seguinte. O toast entra onde não tapa o Lembrar dela.
      arrumar();
      // Entra outra vez e a linha volta a estar cheia. Só o nome da animação muda, para a
      // duração própria da linha (posta acima) não se perder.
      for (const a of [el, tempo]) a.style.animationName = 'none';
      void el.getBoundingClientRect();
      for (const a of [el, tempo]) a.style.animationName = '';
      relogio.recomecar();
      retomar('escondida');
    }, prefereMenosMovimento() ? 0 : ATRASO_DO_REGRESSO);
  }
  document.addEventListener('visibilitychange', aoMudarVisibilidade);
  if (document.visibilityState === 'hidden') aoMudarVisibilidade();

  async function fechar(acabouOTempo) {
    if (fechado) return;
    fechado = true;
    relogio.cancelar();
    clearTimeout(regresso);
    document.removeEventListener('visibilitychange', aoMudarVisibilidade);
    if (toastAtual?.el === el) {
      toastAtual = null;
      document.documentElement.classList.remove('com-toast');
    }
    el.classList.add('a-sair');
    // A saída dura 75 ms. O limite só serve se o animationend nunca chegar.
    await esperarAnimacao(el, 200);
    el.remove();
    if (acabouOTempo && aoAcabar) aoAcabar();
  }

  toastAtual = { el, fechar };
  return () => fechar(false);
}

// Com um toast aberto, o fim do ecrã e o foco ganham o lugar dele (base.css), para nada
// ficar escondido por baixo.
function marcarToastAberto(el) {
  const raiz = document.documentElement;
  raiz.classList.add('com-toast');
  const altura = Math.ceil(el.getBoundingClientRect().height);
  if (altura) raiz.style.setProperty('--altura-toast', `${altura + 12}px`);
}

/* ---------------------------------------------------------
   Abertura com o símbolo a formar-se
   --------------------------------------------------------- */

/**
 * Tira a cortina .abertura do DOM quando a animação acaba.
 * A cortina desaparece sozinha só com CSS. Isto só a limpa do DOM.
 * Com { umaVezPorSessao: true }, não volta a aparecer até fechar o separador.
 */
export function abertura({ umaVezPorSessao = true } = {}) {
  const el = document.querySelector('.abertura');
  if (!el) return Promise.resolve();

  const chave = 'menos-faltas.abertura-vista';
  let jaVista = false;
  try {
    jaVista = umaVezPorSessao && sessionStorage.getItem(chave) === '1';
    sessionStorage.setItem(chave, '1');
  } catch {
    // Sem sessionStorage (modo privado antigo), mostra sempre.
  }

  if (jaVista || prefereMenosMovimento()) {
    el.remove();
    return Promise.resolve();
  }

  return new Promise((resolver) => {
    const acabar = () => {
      el.remove();
      resolver();
    };
    el.addEventListener('animationend', (e) => {
      if (e.target === el && e.animationName === 'abertura-sai') acabar();
    });
    // Limite de segurança, caso o evento não chegue.
    setTimeout(() => { if (el.isConnected) acabar(); }, 2500);
  });
}
