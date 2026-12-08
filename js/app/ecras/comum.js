// Autor: Fábio Daniel Araújo Oliveira
// Peças comuns aos ecrãs. Cabeçalho principal (com a marca e o menu), cabeçalho compacto
// dos subecrãs (com Voltar), título de secção e estado vazio com frase e botão.

import { h, icone } from '../dom.js';
import { negocioDe } from '../negocio.js';

/**
 * Cabeçalho dos separadores, com o nome do espaço e o botão do menu. sub vai por baixo do
 * título, em texto ou já feito (o Hoje passa uma ligação para a agenda de hoje). Com nova,
 * junta à esquerda do menu o botão Nova marcação, só com o ícone.
 */
export function cabecalhoPrincipal(ctx, titulo, sub = null, { nova = false } = {}) {
  const nome = ctx.loja.doc.espaco.nome || 'Menos Faltas';
  return h('header', { class: 'cabecalho' },
    h('div', { class: 'cabecalho__barra' },
      h('span', { class: 'marca' },
        h('img', { class: 'simbolo', src: '../icones/simbolo.svg', alt: '', width: 28, height: 28, style: '--tamanho-simbolo: 28px' }),
        h('span', { class: 'marca__nome' }, nome)),
      h('div', { class: 'cabecalho__acoes' },
        // "Nova aula", "Nova sessão", na palavra do negócio.
        nova ? h('button', {
          class: 'botao-icone cabecalho__nova', type: 'button', 'aria-label': negocioDe(ctx.loja.doc).textos.nova, onclick: () => ctx.abrirNova({}),
        }, icone('mais')) : null,
        h('button', {
          class: 'botao-icone', type: 'button', 'aria-label': 'Mais opções', popovertarget: 'menu', 'aria-controls': 'menu',
        }, icone('menu')))),
    h('h1', { class: 'cabecalho__titulo', tabindex: '-1' }, titulo),
    typeof sub === 'string' ? h('p', { class: 'cabecalho__sub' }, sub) : sub);
}

/** Cabeçalho dos subecrãs (Ficha, Regra e mensagens, Definições), com o título ao centro. */
export function cabecalhoCompacto(titulo, voltarPara = '#hoje', rotuloVoltar = 'Voltar') {
  return h('header', { class: 'cabecalho cabecalho--compacto' },
    h('div', { class: 'cabecalho__barra' },
      h('a', { class: 'botao-icone', href: voltarPara, 'aria-label': rotuloVoltar, 'data-voltar': true }, icone('voltar')),
      h('h1', { class: 'cabecalho__titulo', tabindex: '-1' }, titulo),
      h('span', { class: 'cabecalho__espaco', 'aria-hidden': 'true' })));
}

/**
 * Título de secção, a mesma peça dos grupos do Hoje. Título na letra do quadro, contador em
 * palheta e filete de tinta por baixo. O leitor de ecrã ouve o contador por extenso
 * (rotuloConta, por exemplo "3 marcações"), e não o número solto.
 */
export function seccao(titulo, conta = null, rotuloConta = null) {
  return h('h2', { class: 'seccao-titulo' }, titulo,
    conta !== null ? [
      h('span', { class: 'seccao-titulo__conta', 'aria-hidden': 'true' }, String(conta)),
      h('span', { class: 'so-leitor' }, `, ${rotuloConta ?? conta}`),
    ] : null);
}

/**
 * Estado vazio, sempre com uma frase útil e um botão. Como o dia vazio da Agenda, um parágrafo
 * à esquerda debaixo do filete, com a frase na letra do quadro. Os ecrãs que ainda passam
 * iconeNome podem continuar, o vazio já não desenha ícone.
 */
export function vazio({ frase, ajuda, acoes = [] }) {
  return h('div', { class: 'vazio lista-escada' },
    h('p', { class: 'vazio__frase' }, frase),
    ajuda ? h('p', { class: 'vazio__ajuda' }, ajuda) : null,
    acoes.length ? h('div', { class: 'vazio__acoes' }, acoes) : null);
}
