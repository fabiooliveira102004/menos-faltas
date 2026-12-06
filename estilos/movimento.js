/*
  Autor Fábio Daniel Araújo Oliveira.
  Ajudas de movimento do Menos Faltas, em módulo ES e sem dependências.
  Números que contam, vistos que se desenham, listas em escada, folha que sobe
  (abrir, fechar e arrastar pela pega), ecrãs a deslizar, toast com Desfazer e
  a abertura com o símbolo. Tudo respeita prefers-reduced-motion. O estilo
  está em movimento.css e componentes.css.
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
   Folha que sobe
   --------------------------------------------------------- */

const folhasPreparadas = new WeakSet();

/** Abre uma <dialog class="folha"> com a mola e liga a pega, o véu e o Esc. */
export function abrirFolha(folha) {
  prepararFolha(folha);
  folha.classList.remove('a-fechar', 'a-voltar');
  folha.style.removeProperty('--arrasto');
  folha.style.transform = '';
  if (!folha.open) folha.showModal();
  // O primeiro campo ou botão recebe o foco, que o showModal já trata.
}

/** Fecha a folha a descer e só depois fecha a dialog. Devolve uma promessa. */
export async function fecharFolha(folha, valor) {
  if (!folha.open || folha.classList.contains('a-fechar')) return;
  folha.classList.remove('a-voltar', 'a-arrastar');
  folha.classList.add('a-fechar');
  await esperarAnimacao(folha, 400);
  folha.close(valor);
  folha.classList.remove('a-fechar');
  folha.style.removeProperty('--arrasto');
  folha.style.transform = '';
}

function prepararFolha(folha) {
  if (folhasPreparadas.has(folha)) return;
  folhasPreparadas.add(folha);

  // Esc fecha com animação.
  folha.addEventListener('cancel', (e) => {
    e.preventDefault();
    fecharFolha(folha);
  });

  // Tocar no véu (fora da folha) fecha.
  folha.addEventListener('click', (e) => {
    if (e.target !== folha) return;
    const r = folha.getBoundingClientRect();
    const dentro = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!dentro) fecharFolha(folha);
  });

  // Botões com data-fechar-folha fecham.
  folha.addEventListener('click', (e) => {
    const botao = e.target.closest('[data-fechar-folha]');
    if (botao && folha.contains(botao)) fecharFolha(folha, botao.value || '');
  });

  // Arrastar pela pega para baixo fecha. Se não chegar, volta ao sítio com a mola.
  const pega = folha.querySelector('.folha__pega');
  if (!pega) return;

  let inicioY = 0;
  let ultimoY = 0;
  let ultimoT = 0;
  let velocidade = 0;
  let aArrastar = false;

  pega.addEventListener('pointerdown', (e) => {
    aArrastar = true;
    inicioY = ultimoY = e.clientY;
    ultimoT = performance.now();
    velocidade = 0;
    pega.setPointerCapture(e.pointerId);
    folha.classList.remove('a-voltar');
    folha.classList.add('a-arrastar');
  });

  pega.addEventListener('pointermove', (e) => {
    if (!aArrastar) return;
    const agora = performance.now();
    velocidade = (e.clientY - ultimoY) / Math.max(1, agora - ultimoT);
    ultimoY = e.clientY;
    ultimoT = agora;
    // Para cima resiste, para baixo segue o dedo.
    const dy = e.clientY - inicioY;
    const deslocamento = dy > 0 ? dy : dy / 6;
    folha.style.transform = `translateY(${deslocamento}px)`;
  });

  const largar = (e) => {
    if (!aArrastar) return;
    aArrastar = false;
    folha.classList.remove('a-arrastar');
    const dy = e.clientY - inicioY;
    if (dy > 120 || velocidade > 0.6) {
      folha.style.setProperty('--arrasto', `${Math.max(0, dy)}px`);
      folha.style.transform = '';
      fecharFolha(folha);
    } else {
      folha.classList.add('a-voltar');
      folha.style.transform = '';
    }
  };

  pega.addEventListener('pointerup', largar);
  pega.addEventListener('pointercancel', largar);

  // A pega também responde ao teclado, com Enter ou espaço a fechar.
  pega.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fecharFolha(folha);
    }
  });
}

/* ---------------------------------------------------------
   Ecrãs a deslizar
   --------------------------------------------------------- */

/**
 * Troca de ecrã com movimento.
 * atualizar é uma função (pode ser async) que muda o DOM para o ecrã novo.
 * direcao é 'frente' (entrar num subecrã), 'tras' (voltar) ou 'lado' (separadores).
 * O ecrã novo deve ter a classe ecra-atual (só um elemento de cada vez).
 * rolarParaCima volta ao topo da página depois da troca (sim, por omissão).
 */
export async function trocarEcra(atualizar, { direcao = 'frente', rolarParaCima = true } = {}) {
  const raiz = document.documentElement;
  // Instantâneo de propósito. O html tem scroll-behavior smooth e uma subida suave deixava
  // a fotografia do ecrã velho ainda rolada, e o ecrã novo entrava a meio e descia.
  const subir = () => { if (rolarParaCima) window.scrollTo({ top: 0, behavior: 'instant' }); };

  if (prefereMenosMovimento() || typeof document.startViewTransition !== 'function') {
    await atualizar();
    const novo = document.querySelector('.ecra-atual');
    if (novo && !prefereMenosMovimento()) {
      const classe = `ecra--entra-${direcao}`;
      novo.classList.remove('ecra--entra-frente', 'ecra--entra-tras', 'ecra--entra-lado');
      void novo.getBoundingClientRect();
      novo.classList.add(classe);
      esperarAnimacao(novo, 500).then(() => novo.classList.remove(classe));
    }
    subir();
    return;
  }

  raiz.dataset.direcao = direcao;
  // Nos separadores sobe-se antes de fotografar o ecrã velho. Com a lista rolada a meio, a
  // fotografia passava por cima da faixa do topo e o ecrã novo entrava torto, a descer.
  if (direcao === 'lado') subir();
  const transicao = document.startViewTransition(async () => {
    await atualizar();
    subir();
  });
  try {
    await transicao.finished;
  } finally {
    delete raiz.dataset.direcao;
  }
}

/* ---------------------------------------------------------
   Toast com Desfazer
   --------------------------------------------------------- */

let toastAtual = null;

/**
 * Mostra um toast com um botão Desfazer durante duracao milissegundos (5 s por omissão).
 * aoDesfazer corre se a dona tocar em Desfazer. aoAcabar corre se o tempo passar.
 * O texto deve ser curto e sem dois pontos, por exemplo "Marcada como Faltou".
 * Devolve uma função que fecha o toast antes do tempo.
 */
export function mostrarToast({ texto, aoDesfazer, aoAcabar, duracao = 5000, rotuloAcao = 'Desfazer', onde = document.body } = {}) {
  if (toastAtual) toastAtual.fechar(false);

  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');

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

  // O tempo conta com setTimeout e não com o fim da animação, para funcionar com menos movimento.
  const temporizador = setTimeout(() => fechar(true), duracao);
  let fechado = false;

  async function fechar(acabouOTempo) {
    if (fechado) return;
    fechado = true;
    clearTimeout(temporizador);
    if (toastAtual?.el === el) toastAtual = null;
    el.classList.add('a-sair');
    await esperarAnimacao(el, 300);
    el.remove();
    if (acabouOTempo && aoAcabar) aoAcabar();
  }

  toastAtual = { el, fechar };
  return () => fechar(false);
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
