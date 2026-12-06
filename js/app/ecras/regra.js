// Autor: Fábio Daniel Araújo Oliveira
// Ecrã Regra e mensagens. A regra em três tamanhos (bio do Instagram, saudação do WhatsApp
// Business e texto completo para o Booksy, o Fresha ou o Google), cada uma com Copiar.
// Depois as mensagens com as variáveis à vista, com Copiar, Editar e Repor o original,
// e o passo a passo para as guardar nas respostas rápidas do WhatsApp Business.

import {
  versoesDaRegra, CHAVES_MODELOS, DESCRICAO_MODELOS, MODELOS, foiEditado, aplicarAssinatura, VARIAVEIS,
} from '../../nucleo/index.js';
import { h, icone, botao, copiarTexto, campo } from '../dom.js';
import { cabecalhoCompacto, seccao } from './comum.js';
import { criarFolha } from '../folhas.js';
import { previaDaMensagem } from '../nova.js';
import { modeloParaMostrar } from '../logica.js';

// Botão Copiar que diz Copiado durante um bocado.
function botaoCopiar(ctx, texto, rotulo) {
  const b = botao('Copiar', { classe: 'botao--secundario botao--pequeno', iconeNome: 'copiar', 'aria-label': `Copiar ${rotulo}` });
  b.addEventListener('click', async () => {
    const ok = await copiarTexto(typeof texto === 'function' ? texto() : texto);
    ctx.toast(ok ? 'Texto copiado' : 'Não foi possível copiar. Selecione o texto e copie à mão.');
  });
  return b;
}

const NOMES_VARIAVEIS = {
  nome: 'primeiro nome da cliente', dia: 'dia da marcação', hora: 'hora', servico: 'serviço', espaco: 'nome do espaço',
  horas: 'horas de aviso', sinal: 'valor do sinal', mbway: 'número MB WAY', prazo: 'prazo do sinal', ref: 'descrição do MB WAY',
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

export function ecraRegra(ctx) {
  const { loja } = ctx;
  const doc = loja.doc;
  const versoes = versoesDaRegra(doc.regra, doc.espaco);
  const corpo = h('div', { class: 'pilha' });

  corpo.append(h('p', { class: 'texto-secundario' }, 'A regra é sua. Copie-a para onde as clientes a leem antes de marcar.'));

  // A regra em três tamanhos.
  const tamanhos = [
    { titulo: 'Para a bio do Instagram', texto: versoes.bio, rotulo: 'a regra para a bio' },
    { titulo: 'Para a saudação do WhatsApp Business', texto: versoes.saudacao, rotulo: 'a regra para a saudação' },
    { titulo: 'Para o Booksy, o Fresha ou a ficha do Google', texto: versoes.completa, rotulo: 'a regra completa' },
  ];
  corpo.append(seccao('A regra'));
  for (const t of tamanhos) {
    corpo.append(h('article', { class: 'cartao pilha pilha--apertada texto-copiar' },
      h('h3', { class: 'texto-copiar__titulo' }, t.titulo),
      h('div', { class: 'texto-copiar__texto' }, t.texto.split('\n\n').map((p) => h('p', {}, p))),
      h('div', { class: 'botoes botoes--esquerda' }, botaoCopiar(ctx, t.texto, t.rotulo))));
  }

  // As mensagens.
  corpo.append(seccao('As mensagens'));
  corpo.append(h('p', { class: 'texto-secundario' }, 'O que está entre chavetas é preenchido pela app em cada marcação.'));
  for (const chave of CHAVES_MODELOS) {
    const d = DESCRICAO_MODELOS[chave];
    const editado = foiEditado(chave, doc.textos);
    const modelo = modeloParaMostrar(chave, doc);
    const acoes = [
      botaoCopiar(ctx, () => modeloParaMostrar(chave, loja.doc), `a mensagem ${d.titulo.toLowerCase()}`),
      botao('Editar', { classe: 'botao--secundario botao--pequeno', iconeNome: 'editar', 'aria-label': `Editar ${d.titulo}`, onclick: () => abrirEditar(ctx, chave) }),
    ];
    if (editado) {
      acoes.push(botao('Repor', {
        classe: 'botao--fantasma botao--pequeno', iconeNome: 'repor', 'aria-label': `Repor o texto original de ${d.titulo}`,
        onclick: () => ctx.mudar((x) => { delete x.textos[chave]; }, { texto: 'Texto original reposto' }),
      }));
    }
    corpo.append(h('article', { class: 'cartao pilha pilha--apertada' },
      h('div', { class: 'linha linha--entre' },
        h('h3', { class: 'texto-copiar__titulo' }, d.titulo),
        h('span', { class: 'linha' },
          d.atalho ? h('span', { class: 'etiqueta etiqueta--neutra' }, icone('mensagem'), d.atalho) : null,
          editado ? h('span', { class: 'etiqueta etiqueta--neutra' }, icone('editar'), 'Editada') : null)),
      previaDaMensagem(modelo),
      h('div', { class: 'botoes botoes--esquerda' }, acoes)));
  }

  // Respostas rápidas.
  corpo.append(seccao('Respostas rápidas do WhatsApp Business'));
  corpo.append(h('div', { class: 'cartao pilha pilha--apertada' },
    h('p', {}, 'Para usar as mensagens sem abrir a app, guarde-as como respostas rápidas. Depois basta escrever o atalho na conversa com a cliente.'),
    h('ol', { class: 'passo-a-passo' },
      h('li', {}, 'Toque em Copiar na mensagem que quer guardar.'),
      h('li', {}, 'Abra o WhatsApp Business e vá a Definições, depois Ferramentas para empresas, depois Respostas rápidas.'),
      h('li', {}, 'Toque em Adicionar e cole a mensagem.'),
      h('li', {}, 'No atalho escreva /sinal, /lembrete ou /desmarcar, conforme a mensagem.'),
      h('li', {}, 'Antes de enviar, troque tudo o que está entre chavetas pelos dados da marcação. Na descrição do MB WAY pode pôr o nome da cliente e o dia, por exemplo Carla 7 dez.'))));

  return [cabecalhoCompacto('Regra e mensagens', ctx.voltarPara ?? '#hoje'), corpo];
}
