// Autor: Fábio Daniel Araújo Oliveira
// Ajudas pequenas para construir a página sem innerHTML. Elementos, ícones SVG,
// copiar texto, anúncios para o leitor de ecrã e campos de formulário com erro.
// Todo o texto entra como texto, nunca como HTML, porque os nomes vêm da dona.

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

/** Junta o número à unidade com um espaço que não parte ("10 €" nunca fica com o € sozinho na linha). */
export function semQuebra(texto) {
  return String(texto).replace(/(\d) (€|%|h\b)/g, '$1\u00a0$2');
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
