// Autor: Fábio Daniel Araújo Oliveira
// Ecrã Regra e mensagens. A regra em três tamanhos (bio do Instagram, saudação do WhatsApp
// Business e texto completo para o Booksy, o Fresha ou o Google), cada uma com Copiar.
// Depois as mensagens por grupos, fechadas, com o nome, o atalho e Copiar sempre à vista.
// Abrem com um toque para mostrar o texto com as variáveis, Editar e Repor o original.
// No fim, o passo a passo para as guardar nas respostas rápidas do WhatsApp Business.
// As mensagens são as do negócio da dona. Nas explicações há também as que vão para a mãe ou o
// pai, num grupo à parte, e os títulos usam a palavra do negócio (Confirmar a aula).

import {
  versoesDaRegra, CHAVES_MODELOS, foiEditado, aplicarAssinatura, VARIAVEIS_A_VISTA,
  modeloOriginal, variaveisDoNegocio, DESCRICAO_VARIAVEIS, chavesDoNegocio, descricaoDaMensagem, ehDaFamilia,
} from '../../nucleo/index.js';
import { h, icone, botao, copiarTexto, campo } from '../dom.js';
import { cabecalhoCompacto, seccao } from './comum.js';
import { criarFolha } from '../folhas.js';
import { previaDaMensagem } from '../nova.js';
import { modeloParaMostrar, plural, paraLer } from '../logica.js';
import { negocioDe, artigoDe } from '../negocio.js';

// Botão Copiar, que avisa com um toast quando o texto foi copiado.
function botaoCopiar(ctx, texto, rotulo, { classe = '', iconeNome = 'copiar' } = {}) {
  const b = botao('Copiar', { classe: `botao--secundario botao--pequeno ${classe}`.trim(), iconeNome, 'aria-label': `Copiar ${rotulo}` });
  b.addEventListener('click', async () => {
    const ok = await copiarTexto(typeof texto === 'function' ? texto() : texto);
    ctx.toast(ok ? 'Texto copiado' : 'Não foi possível copiar. Selecione o texto e copie à mão.');
  });
  return b;
}


function abrirEditar(ctx, chave) {
  const doc = ctx.loja.doc;
  const f = campo({ rotulo: 'Texto da mensagem', tipo: 'textarea', valor: modeloParaMostrar(chave, doc), atributos: { rows: 9 } });
  // As variáveis que fazem sentido neste negócio ({morada} só com moradas, {aluno} só nas explicações).
  const lista = h('p', { class: 'campo__ajuda' }, 'Pode usar ', variaveisDoNegocio(doc.espaco).map((v, i) => [
    i ? ', ' : '', h('code', {}, `{${VARIAVEIS_A_VISTA[v] ?? v}}`), ` ${DESCRICAO_VARIAVEIS[v]}`,
  ]), '.');
  const gravar = botao('Gravar', { classe: 'botao--primario' });
  const { fechar } = criarFolha({
    titulo: descricaoDaMensagem(chave).titulo,
    corpo: [f.el, lista],
    rodape: [botao('Cancelar', { classe: 'botao--secundario', 'data-fechar-folha': true }), gravar],
  });
  gravar.addEventListener('click', () => {
    const texto = f.entrada.value.trim();
    if (!texto) { f.mostrarErro('A mensagem não pode ficar vazia. Para voltar ao original, use Repor.'); return; }
    const original = aplicarAssinatura(modeloOriginal(chave, doc.espaco), doc.espaco.assinatura);
    ctx.mudar((d) => {
      if (texto === original) delete d.textos[chave];
      else d.textos[chave] = texto;
    }, { texto: 'Mensagem gravada' });
    fechar();
  });
}

// O fim do título das mensagens para a mãe ou o pai, que o nome do grupo já diz.
const SUFIXO_DA_FAMILIA = ', para a mãe ou o pai';

// As mensagens em grupos, pela ordem em que saem. Uma chave nova que não caiba em nenhum
// grupo vai para Outras, para nunca desaparecer do ecrã. As da mãe ou do pai ficam todas no
// grupo delas, no fim, e escolhem-se primeiro, para nenhuma cair nos grupos de cima.
const GRUPOS_MENSAGENS = [
  { titulo: (p) => `Confirmar ${artigoDe(p)} ${p.singular}`, cabe: (c) => c.startsWith('confirmacao') },
  { titulo: 'Lembretes', cabe: (c) => c.startsWith('lembrete') && c !== 'lembrete_sinal' },
  { titulo: 'Pré-pagamento', cabe: (c) => c === 'lembrete_sinal' || c === 'sinal_recebido' },
  // Dentro do grupo, "Desmarcou a tempo" lê-se só "A tempo".
  { titulo: 'Quando desmarcam', cabe: (c) => c.startsWith('desmarcou'), prefixo: 'Desmarcou ' },
];
const GRUPO_DA_FAMILIA = { titulo: 'Para a mãe ou o pai', cabe: (c) => ehDaFamilia(c), sufixo: SUFIXO_DA_FAMILIA };

/**
 * Agrupa as chaves das mensagens. Devolve [{ titulo, chaves, prefixo, sufixo }] sem grupos vazios.
 * prefixo e sufixo são o começo e o fim dos títulos que o nome do grupo já diz. marcacao é a
 * palavra do negócio para o primeiro grupo (Confirmar a aula).
 * @param {string[]} [chaves]
 * @param {{marcacao?:{singular:string, genero:'m'|'f'}}} [opcoes]
 */
export function gruposDeMensagens(chaves = CHAVES_MODELOS, { marcacao = { singular: 'marcação', genero: 'f' } } = {}) {
  const usadas = new Set(chaves.filter((c) => GRUPO_DA_FAMILIA.cabe(c)));
  const grupos = GRUPOS_MENSAGENS.map((g) => {
    const doGrupo = chaves.filter((c) => !usadas.has(c) && g.cabe(c));
    doGrupo.forEach((c) => usadas.add(c));
    return { titulo: typeof g.titulo === 'function' ? g.titulo(marcacao) : g.titulo, chaves: doGrupo, prefixo: g.prefixo ?? '', sufixo: '' };
  });
  grupos.push({ titulo: 'Outras', chaves: chaves.filter((c) => !usadas.has(c)), prefixo: '', sufixo: '' });
  grupos.push({ titulo: GRUPO_DA_FAMILIA.titulo, chaves: chaves.filter((c) => GRUPO_DA_FAMILIA.cabe(c)), prefixo: '', sufixo: GRUPO_DA_FAMILIA.sufixo });
  return grupos.filter((g) => g.chaves.length);
}

/** Título de uma mensagem dentro do grupo, sem o começo nem o fim que o grupo já diz. */
export function tituloNoGrupo(titulo, prefixo = '', sufixo = '') {
  let t = titulo;
  if (sufixo && t.endsWith(sufixo)) t = t.slice(0, -sufixo.length);
  if (!prefixo || !t.startsWith(prefixo)) return t;
  const resto = t.slice(prefixo.length);
  return resto.charAt(0).toUpperCase() + resto.slice(1);
}

/** Uma mensagem fechada. O nome, o atalho e Copiar à vista, o texto abre com um toque. */
function linhaMensagem(ctx, chave, prefixo, sufixo = '') {
  const { loja } = ctx;
  const doc = loja.doc;
  const d = descricaoDaMensagem(chave);
  const editado = foiEditado(chave, doc.textos, doc.espaco);
  const acoes = [
    botao('Editar', { classe: 'botao--secundario botao--pequeno', iconeNome: 'editar', 'aria-label': `Editar ${d.titulo}`, onclick: () => abrirEditar(ctx, chave) }),
  ];
  if (editado) {
    acoes.push(botao('Repor o original', {
      classe: 'botao--fantasma botao--pequeno', iconeNome: 'repor', 'aria-label': `Repor o texto original de ${d.titulo}`,
      onclick: () => ctx.mudar((x) => { delete x.textos[chave]; }, { texto: 'Texto original reposto' }),
    }));
  }
  const marcas = [
    d.atalho ? h('span', { class: 'atalho' }, h('span', { class: 'so-leitor' }, 'atalho '), d.atalho) : null,
    editado ? h('span', { class: 'estado estado--neutro' }, 'Editada') : null,
  ].filter(Boolean);
  return h('li', { class: 'mensagem' },
    h('details', { class: 'mensagem__dobra' },
      h('summary', { class: 'mensagem__cabeca' },
        icone('abrir', 'mensagem__seta'),
        h('span', { class: 'mensagem__titulo' }, tituloNoGrupo(d.titulo, prefixo, sufixo)),
        marcas.length ? h('span', { class: 'mensagem__marcas' }, marcas) : null),
      h('div', { class: 'mensagem__corpo pilha pilha--apertada' },
        previaDaMensagem(modeloParaMostrar(chave, doc)),
        h('div', { class: 'botoes botoes--esquerda' }, acoes))),
    botaoCopiar(ctx, () => modeloParaMostrar(chave, loja.doc), `a mensagem ${d.titulo.toLowerCase()}`, { classe: 'mensagem__copiar', iconeNome: null }));
}

export function ecraRegra(ctx) {
  const { loja } = ctx;
  const doc = loja.doc;
  const versoes = versoesDaRegra(doc.regra, doc.espaco);
  const corpo = h('div', { class: 'pilha regra' });

  corpo.append(h('p', { class: 'texto-secundario' }, 'A regra é sua. Copie-a para onde a leem antes de marcar.'));

  // A regra em três tamanhos, sem cartões, separados por um filete.
  const tamanhos = [
    { titulo: 'Para a bio do Instagram', texto: versoes.bio, rotulo: 'a regra para a bio' },
    { titulo: 'Para a saudação do WhatsApp Business', texto: versoes.saudacao, rotulo: 'a regra para a saudação' },
    { titulo: 'Para o Booksy, o Fresha ou a ficha do Google', texto: versoes.completa, rotulo: 'a regra completa' },
  ];
  corpo.append(seccao('A regra'));
  corpo.append(h('div', { class: 'textos-regra' }, tamanhos.map((t) => h('article', { class: 'texto-copiar' },
    h('h3', { class: 'texto-copiar__titulo' }, t.titulo),
    // No ecrã, "MB WAY" e "devolvo-o" não se partem ao meio. O texto copiado fica como está.
    h('div', { class: 'texto-copiar__texto' }, t.texto.split('\n\n').map((p) => h('p', {}, paraLer(p)))),
    h('div', { class: 'botoes botoes--esquerda' }, botaoCopiar(ctx, t.texto, t.rotulo))))));

  // As mensagens, fechadas e por grupos. Nas explicações também as da mãe ou do pai.
  const negocio = negocioDe(doc);
  const chaves = chavesDoNegocio(doc.espaco);
  const total = chaves.length;
  corpo.append(seccao('As mensagens', total, plural(total, 'mensagem', 'mensagens')));
  corpo.append(h('p', { class: 'texto-secundario' }, `Toque numa mensagem para a ler inteira. O que está entre chavetas é preenchido pela app em cada ${negocio.palavras.marcacao.singular}.`));
  for (const grupo of gruposDeMensagens(chaves, { marcacao: negocio.palavras.marcacao })) {
    corpo.append(h('section', { class: 'mensagens' },
      h('h3', { class: 'mensagens__grupo' }, grupo.titulo),
      grupo.sufixo ? h('p', { class: 'texto-legenda mensagens__nota' }, 'Saem estas quando a ficha tem a mãe ou o pai a receber as mensagens.') : null,
      h('ul', { class: 'mensagens__lista', role: 'list' }, grupo.chaves.map((chave) => linhaMensagem(ctx, chave, grupo.prefixo, grupo.sufixo)))));
  }

  // Respostas rápidas.
  corpo.append(seccao('Respostas rápidas do WhatsApp Business'));
  corpo.append(h('p', {}, 'Para usar as mensagens sem abrir a app, guarde-as como respostas rápidas. Depois basta escrever o atalho na conversa.'));
  corpo.append(h('ol', { class: 'passo-a-passo' },
    h('li', {}, 'Toque em Copiar na mensagem que quer guardar.'),
    h('li', {}, 'Abra o WhatsApp Business e vá a Definições, depois Ferramentas para empresas, depois Respostas rápidas.'),
    h('li', {}, 'Toque em Adicionar e cole a mensagem.'),
    h('li', {}, 'No atalho escreva /pré-pagamento, /lembrete ou /desmarcar, conforme a mensagem.'),
    h('li', {}, paraLer('Antes de enviar, troque tudo o que está entre chavetas pelos dados da marcação. Na descrição do MB WAY pode pôr o nome e o dia, por exemplo Carla 7 dez.'))));

  return [cabecalhoCompacto('Regra e mensagens', ctx.voltarPara ?? '#hoje'), corpo];
}
