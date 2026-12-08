// Autor: Fábio Daniel Araújo Oliveira
// Ajudas pequenas para construir a página sem innerHTML. Elementos, ícones SVG,
// copiar texto, anúncios para o leitor de ecrã, campos de formulário com erro e o foco
// devolvido ao sítio certo depois de o ecrã se redesenhar.
// Todo o texto entra como texto, nunca como HTML, porque os nomes vêm da dona.

import { semPartirPrePagamento } from './logica.js';

const SVG = 'http://www.w3.org/2000/svg';
const ICONES = '../icones/icones.svg';

/**
 * Cria um elemento. h('button', { class: 'botao', onclick: fn }, 'Texto', outroElemento)
 * Atributos especiais. class, text, dataset (objeto), style (texto), on<evento> (funções).
 * false, null e undefined nos filhos ignoram-se, e as listas espalham-se.
 */
export function h(tag, atributos = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = semQuebra(v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string' && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  juntar(el, filhos);
  return el;
}

/**
 * Junta o número à unidade com um espaço que não parte ("10 €" nunca fica com o € sozinho na linha)
 * e não deixa pré-pagamento partir no hífen. Só para o ecrã, nunca no texto que vai para o WhatsApp.
 */
export function semQuebra(texto) {
  return semPartirPrePagamento(String(texto).replace(/(\d) (€|%|h\b)/g, '$1\u00a0$2'));
}

function juntar(el, filhos) {
  for (const f of filhos.flat(Infinity)) {
    if (f === null || f === undefined || f === false) continue;
    el.append(f instanceof Node ? f : document.createTextNode(semQuebra(f)));
  }
}

/** Ícone da coleção, sempre escondido do leitor de ecrã (o texto ao lado diz o que é). */
export function icone(nome, classe = '') {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', `icone ${classe}`.trim());
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `${ICONES}#i-${nome}`);
  svg.append(use);
  return svg;
}

/** Botão com ícone e texto. */
export function botao(texto, { classe = 'botao--secundario', iconeNome = null, ...resto } = {}) {
  return h('button', { type: 'button', class: `botao ${classe}`, ...resto }, iconeNome ? icone(iconeNome) : null, texto);
}

/**
 * Link do WhatsApp com aspeto de botão. Abre noutro separador (no telemóvel, a app do WhatsApp).
 * aoTocar corre antes de o link abrir, por exemplo para registar a hora do lembrete.
 */
export function botaoWhatsApp(texto, href, { classe = 'botao--secundario', iconeNome = 'mensagem', aoTocar, ...resto } = {}) {
  const a = h('a', {
    class: `botao ${classe}`, href, target: '_blank', rel: 'noopener noreferrer', ...resto,
  }, iconeNome ? icone(iconeNome) : null, texto);
  if (aoTocar) a.addEventListener('click', (e) => aoTocar(e, a));
  return a;
}

/** Etiqueta de estado, sempre com ícone e texto. */
export function etiqueta({ classe, texto, icone: nome }) {
  return h('span', { class: `etiqueta ${classe}` }, icone(nome), texto);
}

/** Esvazia um elemento. */
export function limpar(el) {
  while (el.firstChild) el.firstChild.remove();
  return el;
}

let contador = 0;
/** Identificador único para ligar rótulos e campos. */
export function novoIdDom(prefixo = 'c') {
  contador += 1;
  return `${prefixo}-${contador}`;
}

/**
 * Campo de formulário com rótulo, ajuda e erro.
 * @returns {{el:HTMLElement, entrada:HTMLElement, mostrarErro:(t:string|null)=>void}}
 */
export function campo({ rotulo, tipo = 'text', valor = '', ajuda = null, opcional = false, sufixo = null, prefixoIcone = null, atributos = {}, entrada: entradaDada = null }) {
  const id = novoIdDom('campo');
  const idAjuda = `${id}-ajuda`;
  const idErro = `${id}-erro`;
  const entrada = entradaDada ?? h(tipo === 'textarea' ? 'textarea' : 'input', {
    class: 'campo__entrada', id, ...(tipo === 'textarea' ? {} : { type: tipo }), ...atributos,
  });
  entrada.id = id;
  if (!entrada.classList.contains('campo__entrada')) entrada.classList.add('campo__entrada');
  if (valor !== null && valor !== undefined && entrada.tagName !== 'SELECT') entrada.value = valor;
  const rotuloEl = h('label', { class: 'campo__rotulo', for: id }, rotulo, opcional ? h('span', { class: 'campo__opcional' }, ' (opcional)') : null);
  const ajudaEl = ajuda ? h('p', { class: 'campo__ajuda', id: idAjuda }, ajuda) : null;
  const erroEl = h('p', { class: 'campo__erro', id: idErro, hidden: true });
  if (ajudaEl) entrada.setAttribute('aria-describedby', idAjuda);
  const corpo = sufixo || prefixoIcone
    ? h('div', { class: 'campo__grupo' }, prefixoIcone ? icone(prefixoIcone, 'campo__prefixo') : null, entrada, sufixo ? h('span', { class: 'campo__sufixo' }, sufixo) : null)
    : entrada;
  const el = h('div', { class: 'campo' }, rotuloEl, corpo, ajudaEl, erroEl);
  const mostrarErro = (texto) => {
    if (texto) {
      limpar(erroEl).append(icone('aviso'), texto);
      erroEl.hidden = false;
      el.classList.add('campo--erro');
      entrada.setAttribute('aria-invalid', 'true');
      entrada.setAttribute('aria-describedby', [ajudaEl ? idAjuda : '', idErro].join(' ').trim());
    } else {
      erroEl.hidden = true;
      el.classList.remove('campo--erro');
      entrada.removeAttribute('aria-invalid');
      if (ajudaEl) entrada.setAttribute('aria-describedby', idAjuda);
      else entrada.removeAttribute('aria-describedby');
    }
  };
  return { el, entrada, mostrarErro };
}

/**
 * Grupo de escolhas (rádios com aspeto de botão).
 * @param {{rotulo:string, nome:string, opcoes:{valor:string, texto:string, extra?:string}[], valor?:string, rolar?:boolean, aoMudar?:(v:string)=>void}} p
 */
export function escolhas({ rotulo, nome, opcoes, valor = null, rolar = false, aoMudar, tipo = 'radio' }) {
  const fs = h('fieldset', { class: rolar ? 'grupo-escolhas' : 'escolhas' }, h('legend', { class: 'campo__rotulo' }, rotulo));
  // A linha que desliza fica numa caixa à parte, porque um fieldset que rola estraga a legenda.
  const caixa = rolar ? h('div', { class: 'escolhas escolhas--rolar' }) : fs;
  if (rolar) fs.append(caixa);
  for (const o of opcoes) {
    const input = h('input', { type: tipo, name: nome, value: o.valor });
    if (o.valor === valor) input.checked = true;
    if (aoMudar) input.addEventListener('change', () => aoMudar(o.valor));
    caixa.append(h('label', { class: 'escolha' }, input, h('span', {}, o.texto), o.extra ? h('span', { class: 'escolha__extra' }, o.extra) : null));
  }
  return fs;
}

/** Valor marcado num grupo de rádios. */
export function valorEscolhido(raiz, nome) {
  return raiz.querySelector(`input[name="${nome}"]:checked`)?.value ?? null;
}

/**
 * Copia texto para a área de transferência. Usa a API moderna e, se falhar,
 * o método antigo com uma caixa de texto escondida.
 * @returns {Promise<boolean>}
 */
export async function copiarTexto(texto) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // Continua para o método antigo.
  }
  const area = h('textarea', { readonly: true, style: 'position:fixed;opacity:0;top:0;left:0' });
  area.value = texto;
  document.body.append(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

/** Anuncia um texto ao leitor de ecrã pela zona viva escondida da página. */
export function anunciar(texto) {
  const zona = document.getElementById('anuncios');
  if (!zona) return;
  zona.textContent = '';
  setTimeout(() => { zona.textContent = texto; }, 50);
}

/* ---------------------------------------------------------
   O foco depois de redesenhar
   --------------------------------------------------------- */

// Os botões (Confirmou, Recebi, Veio...) contam-se à parte dos outros alvos de foco.
const BOTOES = 'button:not([disabled]), a.botao[href]';
const OUTROS = 'a[href]:not(.botao), summary, input, select, textarea';

/**
 * Decide para onde vai o foco, só com números, para se poder testar sem página.
 * candidatos vem por ordem de preferência. O primeiro é o sítio onde estava o foco e os
 * outros as secções vizinhas. Cada um diz se ainda existe e quantos elementos do mesmo tipo
 * tem. Devolve { chave, indice } (o da mesma posição, ou o último se a linha que saiu era a
 * última), { chave, titulo: true } (o título, se ficou sem nenhum ou se é uma vizinha) ou null.
 * @param {number} posicao
 * @param {{chave:string, existe:boolean, total:number}[]} candidatos
 */
export function escolherFoco(posicao, candidatos) {
  for (const [i, c] of candidatos.entries()) {
    if (!c.existe) continue;
    if (i === 0 && c.total > 0 && posicao >= 0) return { chave: c.chave, indice: Math.min(posicao, c.total - 1) };
    return { chave: c.chave, titulo: true };
  }
  return null;
}

/**
 * Onde está o foco antes de redesenhar. Guarda o sítio (a section pelo aria-labelledby, senão
 * a caixa com aria-label ou data-id mais perto), a posição do elemento entre os do mesmo tipo
 * nesse sítio e as secções vizinhas, para o caso de a secção desaparecer.
 * @returns {object|null} null se o foco não está dentro de raiz
 */
export function lerFoco(raiz, ativo = document.activeElement) {
  if (!ativo || ativo === raiz || !raiz.contains(ativo)) return null;
  const tipo = ativo.matches(BOTOES) ? BOTOES : OUTROS;
  const seccao = ativo.closest('section[aria-labelledby]');
  let caixa = seccao ?? ativo.parentElement?.closest('[aria-label], [data-id]');
  if (caixa && !raiz.contains(caixa)) caixa = null;
  let sitio = null;
  if (seccao) sitio = { atributo: 'aria-labelledby', valor: seccao.getAttribute('aria-labelledby') };
  else if (caixa?.hasAttribute('aria-label')) sitio = { atributo: 'aria-label', valor: caixa.getAttribute('aria-label') };
  else if (caixa) sitio = { atributo: 'data-id', valor: caixa.getAttribute('data-id') };
  const seccoes = [...raiz.querySelectorAll('section[aria-labelledby]')].map((el) => el.getAttribute('aria-labelledby'));
  const i = seccao ? seccoes.indexOf(sitio.valor) : -1;
  return {
    noQuadro: Boolean(ativo.closest('.painel')),
    // Com o anel de foco à vista, a dona anda com o teclado.
    visivel: anelVisivel(ativo),
    id: ativo.id || null,
    sitio,
    // Primeiro as de baixo, que sobem para o lugar da que saiu, e depois as de cima.
    vizinhas: i < 0 ? [] : [...seccoes.slice(i + 1), ...seccoes.slice(0, i).reverse()],
    tipo,
    posicao: caixa ? [...caixa.querySelectorAll(tipo)].indexOf(ativo) : -1,
  };
}

// Browsers antigos não conhecem :focus-visible. Aí conta como teclado.
function anelVisivel(el) {
  try { return el.matches(':focus-visible'); } catch { return true; }
}

/**
 * O elemento que recebe o foco depois de redesenhar, ou null se nada serve (fica o título do
 * ecrã). O botão principal do quadro se o foco estava no quadro, senão o mesmo id, senão o
 * elemento da mesma posição no mesmo sítio, senão o título da secção ou de uma vizinha.
 */
export function alvoDoFoco(raiz, foco) {
  if (!foco) return null;
  if (foco.noQuadro) {
    const quadro = raiz.querySelector('.painel');
    if (quadro) return quadro.querySelector('.painel__botao') ?? quadro.querySelector('h2');
  }
  if (foco.id) {
    const mesmo = raiz.querySelector(`#${CSS.escape(foco.id)}`);
    if (mesmo) return mesmo;
  }
  if (!foco.sitio) return null;
  const sitios = [foco.sitio, ...foco.vizinhas.map((valor) => ({ atributo: 'aria-labelledby', valor }))];
  const caixas = sitios.map(({ atributo, valor }) => raiz.querySelector(
    `${atributo === 'aria-labelledby' ? 'section' : ''}[${atributo}="${CSS.escape(valor)}"]`));
  const listas = caixas.map((c) => (c ? [...c.querySelectorAll(foco.tipo)] : []));
  const escolha = escolherFoco(foco.posicao, caixas.map((c, i) => ({ chave: String(i), existe: Boolean(c), total: listas[i].length })));
  if (!escolha) return null;
  const n = Number(escolha.chave);
  if (!escolha.titulo) return listas[n][escolha.indice];
  // O título de uma secção é o elemento do aria-labelledby.
  return sitios[n].atributo === 'aria-labelledby' ? caixas[n].querySelector(`#${CSS.escape(sitios[n].valor)}`) : null;
}

/**
 * Nome para view-transition-name a partir de um texto qualquer ("Demonstração" dá
 * "b-demonstracao"). Só letras sem acento, algarismos e hífenes, e nunca começa por algarismo.
 */
export function nomeDeTroca(prefixo, texto) {
  const limpo = String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `${prefixo}-${limpo || 'bloco'}`;
}

/* ---------------------------------------------------------
   A linha que cresce até à ficha e o sítio onde a dona estava
   --------------------------------------------------------- */

/**
 * O que distingue uma linha de outra com a mesma marcação. A classe, o id e a lista onde
 * está, porque a mesma pessoa pode estar em dois grupos do Hoje (no quadro e em Por fechar).
 */
export function chaveDaLinha(linha) {
  const lista = linha?.parentElement;
  return {
    classe: linha?.classList?.[0] ?? '',
    id: linha?.dataset?.id ?? null,
    lista: [lista?.className ?? '', lista?.closest?.('[aria-labelledby]')?.getAttribute('aria-labelledby') ?? ''].join(' ').trim(),
  };
}

/**
 * A linha de onde se abriu a ficha, a partir do elemento tocado. Devolve null se o toque não
 * foi num link para a ficha dentro de uma linha do ecrã (dentro).
 */
export function origemDaFicha(alvo, dentro) {
  const link = alvo?.closest?.('a[href^="#ficha/"]');
  const linha = link?.closest('.agenda-linha, .tarefa, li');
  if (!linha || !dentro?.contains(linha)) return null;
  return { href: link.getAttribute('href'), linha, chave: chaveDaLinha(linha) };
}

/**
 * Entre várias linhas (as chaves de chaveDaLinha), a que corresponde à procurada. Mesma
 * classe e mesmo id, e de preferência na mesma lista. -1 se nenhuma serve.
 */
export function escolherLinha(chaves, procurada) {
  let melhor = -1;
  chaves.forEach((c, i) => {
    if (!procurada || c.id !== procurada.id || c.classe !== procurada.classe) return;
    if (melhor === -1 || (c.lista === procurada.lista && chaves[melhor].lista !== procurada.lista)) melhor = i;
  });
  return melhor;
}

/**
 * Se uma troca de ecrã liga uma linha à ficha. 'abrir' quando a ficha abre a partir da linha
 * tocada, 'voltar' quando a dona volta da ficha para o ecrã de onde a abriu, e null nas
 * outras. de e para são os endereços dos ecrãs, origem é { ficha, lista } (o endereço da
 * ficha aberta e o do ecrã da linha).
 */
export function parDaTroca({ de, para, origem }) {
  if (!origem?.ficha || !origem?.lista || !de || !para) return null;
  if (de === origem.lista && para === origem.ficha) return 'abrir';
  if (de === origem.ficha && para === origem.lista) return 'voltar';
  return null;
}

/**
 * Onde fica a página depois de uma troca de ecrã. Ao entrar num subecrã guarda-se a altura
 * do ecrã de onde se saiu. Ao voltar para esse mesmo ecrã a página regressa a essa altura,
 * para a dona continuar onde estava (e a ficha poder voltar à linha). Nas outras trocas a
 * página vai ao topo (rolarPara null). Uma troca entre separadores esquece a altura.
 * Devolve a memória nova e a altura para onde rolar.
 */
export function rolarNaTroca(memoria, { direcao, de, para, y, entreSeparadores = false }) {
  if (direcao === 'frente') return { memoria: { de, y }, rolarPara: null };
  if (direcao === 'tras') return { memoria: null, rolarPara: memoria && memoria.de === para ? memoria.y : null };
  if (entreSeparadores) return { memoria: null, rolarPara: null };
  return { memoria, rolarPara: null };
}
