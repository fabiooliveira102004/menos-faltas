// Autor: Fábio Daniel Araújo Oliveira
// Peças comuns aos ecrãs. Cabeçalho principal (com a marca e o menu), cabeçalho compacto
// dos subecrãs (com Voltar), título de secção e estado vazio com frase e botão.

import { h, icone } from '../dom.js';

/** Cabeçalho dos quatro separadores, com o nome do espaço e o botão do menu. */
export function cabecalhoPrincipal(ctx, titulo, sub = null) {
  const nome = ctx.loja.doc.espaco.nome || 'Menos Faltas';
  return h('header', { class: 'cabecalho' },
    h('div', { class: 'cabecalho__barra' },
      h('span', { class: 'marca' },
        h('img', { class: 'simbolo', src: '../icones/simbolo.svg', alt: '', width: 28, height: 28, style: '--tamanho-simbolo: 28px' }),
        h('span', { class: 'marca__nome' }, nome)),
      h('div', { class: 'cabecalho__acoes' },
        h('button', {
          class: 'botao-icone', type: 'button', 'aria-label': 'Mais opções', popovertarget: 'menu',
          'aria-haspopup': 'true', 'aria-controls': 'menu',
        }, icone('menu')))),
    h('h1', { class: 'cabecalho__titulo', tabindex: '-1' }, titulo),
    sub ? h('p', { class: 'cabecalho__sub' }, sub) : null);
}

/** Cabeçalho dos subecrãs (Ficha, Regra e mensagens, Definições), com o título ao centro. */
export function cabecalhoCompacto(titulo, voltarPara = '#hoje', rotuloVoltar = 'Voltar') {
  return h('header', { class: 'cabecalho cabecalho--compacto' },
    h('div', { class: 'cabecalho__barra' },
      h('a', { class: 'botao-icone', href: voltarPara, 'aria-label': rotuloVoltar, 'data-voltar': true }, icone('voltar')),
      h('h1', { class: 'cabecalho__titulo', tabindex: '-1' }, titulo),
      h('span', { class: 'cabecalho__espaco', 'aria-hidden': 'true' })));
}

/** Título de secção com contador opcional. */
export function seccao(titulo, conta = null, rotuloConta = null) {
  return h('h2', { class: 'seccao-titulo' }, titulo,
    conta !== null ? h('span', { class: 'seccao-titulo__conta', 'aria-label': rotuloConta ?? String(conta) }, String(conta)) : null);
}

/** Estado vazio, sempre com uma frase útil e um botão. */
export function vazio({ iconeNome, frase, ajuda, acoes = [] }) {
  return h('div', { class: 'vazio lista-escada' },
    h('div', { class: 'vazio__desenho' }, icone(iconeNome)),
    h('p', { class: 'vazio__frase' }, frase),
    ajuda ? h('p', { class: 'vazio__ajuda' }, ajuda) : null,
    acoes.length ? h('div', { class: 'vazio__acoes' }, acoes) : null);
}
