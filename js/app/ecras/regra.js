// Autor: Fábio Daniel Araújo Oliveira
// Ecrã Regra e mensagens. A regra em três tamanhos (bio do Instagram, saudação do WhatsApp
// Business e texto completo para o Booksy, o Fresha ou o Google), cada uma com Copiar.
// Depois as mensagens por grupos, fechadas, com o nome, o atalho e Copiar sempre à vista.
// Abrem com um toque para mostrar o texto com as variáveis, Editar e Repor o original.
// No fim, o passo a passo para as guardar nas respostas rápidas do WhatsApp Business.

import {
  versoesDaRegra, CHAVES_MODELOS, DESCRICAO_MODELOS, MODELOS, foiEditado, aplicarAssinatura, VARIAVEIS,
} from '../../nucleo/index.js';
import { h, icone, botao, copiarTexto, campo } from '../dom.js';
import { cabecalhoCompacto, seccao } from './comum.js';
import { criarFolha } from '../folhas.js';
import { previaDaMensagem } from '../nova.js';
import { modeloParaMostrar, plural, paraLer } from '../logica.js';

// Botão Copiar, que avisa com um toast quando o texto foi copiado.
function botaoCopiar(ctx, texto, rotulo, { classe = '', iconeNome = 'copiar' } = {}) {
  const b = botao('Copiar', { classe: `botao--secundario botao--pequeno ${classe}`.trim(), iconeNome, 'aria-label': `Copiar ${rotulo}` });
  b.addEventListener('click', async () => {
    const ok = await copiarTexto(typeof texto === 'function' ? texto() : texto);
    ctx.toast(ok ? 'Texto copiado' : 'Não foi possível copiar. Selecione o texto e copie à mão.');
  });
  return b;
}

const NOMES_VARIAVEIS = {
  nome: 'primeiro nome da pessoa', dia: 'dia da marcação', hora: 'hora', servico: 'serviço', espaco: 'nome do espaço',
  horas: 'horas de aviso', adiantamento: 'valor do adiantamento', mbway: 'número MB WAY', prazo: 'prazo do adiantamento',
  ref: 'descrição do MB WAY', limite: 'até quando pode desmarcar',
};

function abrirEditar(ctx, chave) {
  const doc = ctx.loja.doc;
  const f = campo({ rotulo: 'Texto da mensagem', tipo: 'textarea', valor: modeloParaMostrar(chave, doc), atributos: { rows: 9 } });
  const lista = h('p', { class: 'campo__ajuda' }, 'Pode usar ', VARIAVEIS.map((v, i) => [
    i ? ', ' : '', h('code', {}, `{${v === 'servico' ? 'serviço' : v === 'espaco' ? 'espaço' : v}}`), ` ${NOMES_VARIAVEIS[v]}`,
  ]), '.');
  const gravar = botao('Gravar', { classe: 'botao--primario' });
  const { fechar } = criarFolha({
    titulo: DESCRICAO_MODELOS[chave].titulo,
    corpo: [f.el, lista],
    rodape: [botao('Cancelar', { classe: 'botao--secundario', 'data-fechar-folha': true }), gravar],
  });
  gravar.addEventListener('click', () => {
    const texto = f.entrada.value.trim();
    if (!texto) { f.mostrarErro('A mensagem não pode ficar vazia. Para voltar ao original, use Repor.'); return; }
    const original = aplicarAssinatura(MODELOS[chave], doc.espaco.assinatura);
    ctx.mudar((d) => {
      if (texto === original) delete d.textos[chave];
      else d.textos[chave] = texto;
    }, { texto: 'Mensagem gravada' });
    fechar();
  });
}

// As mensagens em grupos, pela ordem em que saem. Uma chave nova que não caiba em nenhum
// grupo vai para Outras, para nunca desaparecer do ecrã.
const GRUPOS_MENSAGENS = [
  { titulo: 'Confirmar a marcação', cabe: (c) => c.startsWith('confirmacao') },
  { titulo: 'Lembretes', cabe: (c) => c.startsWith('lembrete') && c !== 'lembrete_sinal' },
  { titulo: 'Adiantamento', cabe: (c) => c === 'lembrete_sinal' || c === 'sinal_recebido' },
  // Dentro do grupo, "Desmarcou a tempo" lê-se só "A tempo".
  { titulo: 'Quando desmarcam', cabe: (c) => c.startsWith('desmarcou'), prefixo: 'Desmarcou ' },
];

/**
 * Agrupa as chaves das mensagens. Devolve [{ titulo, chaves, prefixo }] sem grupos vazios.
 * prefixo é o começo dos títulos que o nome do grupo já diz.
 */
export function gruposDeMensagens(chaves = CHAVES_MODELOS) {
  const usadas = new Set();
  const grupos = GRUPOS_MENSAGENS.map((g) => {
    const doGrupo = chaves.filter((c) => !usadas.has(c) && g.cabe(c));
    doGrupo.forEach((c) => usadas.add(c));
    return { titulo: g.titulo, chaves: doGrupo, prefixo: g.prefixo ?? '' };
  });
  grupos.push({ titulo: 'Outras', chaves: chaves.filter((c) => !usadas.has(c)), prefixo: '' });
  return grupos.filter((g) => g.chaves.length);
}

/** Título de uma mensagem dentro do grupo, sem o começo que o grupo já diz. */
export function tituloNoGrupo(titulo, prefixo = '') {
  if (!prefixo || !titulo.startsWith(prefixo)) return titulo;
  const resto = titulo.slice(prefixo.length);
  return resto.charAt(0).toUpperCase() + resto.slice(1);
}

/** Uma mensagem fechada. O nome, o atalho e Copiar à vista, o texto abre com um toque. */
function linhaMensagem(ctx, chave, prefixo) {
  const { loja } = ctx;
  const doc = loja.doc;
  const d = DESCRICAO_MODELOS[chave];
  const editado = foiEditado(chave, doc.textos);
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
        h('span', { class: 'mensagem__titulo' }, tituloNoGrupo(d.titulo, prefixo)),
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

  // As mensagens, fechadas e por grupos.
  const total = CHAVES_MODELOS.length;
  corpo.append(seccao('As mensagens', total, plural(total, 'mensagem', 'mensagens')));
  corpo.append(h('p', { class: 'texto-secundario' }, 'Toque numa mensagem para a ler inteira. O que está entre chavetas é preenchido pela app em cada marcação.'));
  for (const grupo of gruposDeMensagens()) {
    corpo.append(h('section', { class: 'mensagens' },
      h('h3', { class: 'mensagens__grupo' }, grupo.titulo),
      h('ul', { class: 'mensagens__lista', role: 'list' }, grupo.chaves.map((chave) => linhaMensagem(ctx, chave, grupo.prefixo)))));
  }

  // Respostas rápidas.
  corpo.append(seccao('Respostas rápidas do WhatsApp Business'));
  corpo.append(h('p', {}, 'Para usar as mensagens sem abrir a app, guarde-as como respostas rápidas. Depois basta escrever o atalho na conversa.'));
  corpo.append(h('ol', { class: 'passo-a-passo' },
    h('li', {}, 'Toque em Copiar na mensagem que quer guardar.'),
    h('li', {}, 'Abra o WhatsApp Business e vá a Definições, depois Ferramentas para empresas, depois Respostas rápidas.'),
    h('li', {}, 'Toque em Adicionar e cole a mensagem.'),
    h('li', {}, 'No atalho escreva /adiantamento, /lembrete ou /desmarcar, conforme a mensagem.'),
    h('li', {}, paraLer('Antes de enviar, troque tudo o que está entre chavetas pelos dados da marcação. Na descrição do MB WAY pode pôr o nome e o dia, por exemplo Carla 7 dez.'))));

  return [cabecalhoCompacto('Regra e mensagens', ctx.voltarPara ?? '#hoje'), corpo];
}
