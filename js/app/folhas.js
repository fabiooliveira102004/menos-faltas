// Autor: Fábio Daniel Araújo Oliveira
// Folhas que sobem (bottom sheets) criadas na hora, e a confirmação genérica.
// Usa abrirFolha e fecharFolha do sistema de desenho, para a mola e o arrastar pela pega.

import { abrirFolha, fecharFolha } from '../../estilos/movimento.js';
import { h, icone, novoIdDom } from './dom.js';

/**
 * Cria e abre uma folha. A folha sai do DOM quando fecha.
 * @param {object} p
 * @param {string} p.titulo
 * @param {Node[]} p.corpo
 * @param {Node[]} [p.rodape]
 * @param {(valor:string) => void} [p.aoFechar]
 * @param {string} [p.classe] classe extra
 * @returns {{folha:HTMLDialogElement, corpo:HTMLElement, rodape:HTMLElement|null, fechar:(valor?:string)=>Promise<void>}}
 */
export function criarFolha({ titulo, corpo = [], rodape = null, aoFechar, classe = '' }) {
  const id = novoIdDom('folha');
  const corpoEl = h('div', { class: 'folha__corpo pilha' }, corpo);
  const rodapeEl = rodape ? h('footer', { class: 'folha__rodape' }, rodape) : null;
  const folha = h('dialog', { class: `folha ${classe}`.trim(), 'aria-labelledby': `${id}-titulo` },
    h('div', { class: 'folha__pega', role: 'button', tabindex: '0', 'aria-label': 'Fechar' }),
    h('header', { class: 'folha__cabecalho' },
      h('h2', { class: 'folha__titulo', id: `${id}-titulo` }, titulo),
      h('button', { class: 'botao-icone', type: 'button', 'aria-label': 'Fechar', 'data-fechar-folha': true }, icone('fechar'))),
    corpoEl,
    rodapeEl);
  document.body.append(folha);
  folha.addEventListener('close', () => {
    const valor = folha.returnValue;
    folha.remove();
    if (aoFechar) aoFechar(valor);
  });
  abrirFolha(folha);
  return { folha, corpo: corpoEl, rodape: rodapeEl, fechar: (valor = '') => fecharFolha(folha, valor) };
}

/**
 * Pede confirmação numa folha. Resolve com true se a dona tocar no botão de confirmar.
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
    criarFolha({
      titulo,
      corpo: paragrafos,
      rodape: [
        h('button', { type: 'button', class: 'botao botao--secundario', 'data-fechar-folha': true, value: 'nao' }, nao),
        h('button', { type: 'button', class: `botao ${perigo ? 'botao--perigo' : 'botao--primario'}`, 'data-fechar-folha': true, value: 'sim' }, sim),
      ],
      aoFechar: (valor) => resolver(valor === 'sim'),
    });
  });
}
