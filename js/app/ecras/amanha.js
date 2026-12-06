// Autor: Fábio Daniel Araújo Oliveira
// Ecrã Amanhã, para os 2 minutos da noite. As marcações de amanhã por hora com o estado
// do sinal e do lembrete, quantas falta lembrar, Nova marcação para amanhã, Lembrar (abre o WhatsApp com o lembrete
// e regista a hora), Confirmou, Desmarcou, e a secção Próximos dias, fechada por omissão.

import { amanha, formatarDia, formatarHora, estadoLembrete, primeiroNome } from '../../nucleo/index.js';
import { h, icone, botao, botaoWhatsApp } from '../dom.js';
import { cabecalhoPrincipal, seccao, vazio } from './comum.js';
import { cartaoMarcacao, linkPara, registarLembrete, registarConfirmou } from '../acoes.js';
import { abrirDesmarcou } from '../nova.js';
import { deAmanha, contarPorLembrar, proximosDias, plural } from '../logica.js';

export function ecraAmanha(ctx) {
  const { loja } = ctx;
  const agora = ctx.agora();
  const diaAmanha = amanha(agora);
  const lista = deAmanha(loja.doc.marcacoes, agora);
  const faltam = contarPorLembrar(lista);
  const partes = [cabecalhoPrincipal(ctx, 'Amanhã', formatarDia(diaAmanha).replace(/^./, (c) => c.toUpperCase()))];
  const corpo = h('div', { class: 'pilha' });
  partes.push(corpo);

  const botaoNova = (classe) => botao('Nova marcação para amanhã', { classe, iconeNome: 'mais', onclick: () => ctx.abrirNova({ dia: diaAmanha }) });

  if (lista.length) {
    corpo.append(h('p', { class: 'resumo-amanha', role: 'status' },
      faltam
        ? h('span', {}, h('strong', {}, `Falta lembrar ${faltam}`), lista.length === 1 ? ' cliente' : ` das ${lista.length} clientes`)
        : h('span', { class: 'texto-bom' }, icone('visto', 'icone--pequeno'), lista.length === 1 ? ' Lembrada' : ' Todas lembradas')));
    // À noite, a dona passa a agenda de papel. O botão fica logo à vista, antes da lista.
    corpo.append(h('div', { class: 'botoes' }, botaoNova('botao--secundario')));

    corpo.append(h('div', { class: 'pilha pilha--apertada lista-escada' }, lista.map((m) => {
      const estado = estadoLembrete(m);
      const nome = primeiroNome(loja.cliente(m.clienteId)?.nome);
      const acoes = [
        botao('Desmarcou', { classe: 'botao--secundario botao--pequeno', onclick: () => abrirDesmarcou(ctx, m), 'aria-label': `${nome} desmarcou` }),
      ];
      if (estado === 'por_lembrar') {
        acoes.push(botaoWhatsApp('Lembrar', linkPara(ctx, 'lembrete', m), {
          classe: 'botao--primario botao--pequeno',
          'aria-label': `Lembrar ${nome} no WhatsApp`,
          aoTocar: () => registarLembrete(ctx, m),
        }));
      } else if (estado === 'lembrada') {
        acoes.push(botao('Confirmou', { classe: 'botao--primario botao--pequeno', iconeNome: 'visto', 'aria-label': `${nome} confirmou`, onclick: () => registarConfirmou(ctx, m) }));
      }
      return cartaoMarcacao(ctx, m, { lembrete: true, acoes });
    })));
  } else {
    corpo.append(vazio({
      iconeNome: 'amanha',
      frase: 'Ainda não há marcações para amanhã',
      ajuda: 'Passe a agenda de papel em dois minutos. Depois é só tocar em Lembrar em cada uma.',
      acoes: [botaoNova('botao--primario')],
    }));
  }

  // Próximos dias, fechada por omissão. Sem nada depois de amanhã, só a frase.
  const proximos = proximosDias(loja.doc.marcacoes, agora);
  const total = proximos.reduce((s, g) => s + g.marcacoes.length, 0);
  if (!total) {
    corpo.append(seccao('Próximos dias'), h('p', { class: 'texto-secundario proximos-vazio' }, 'Não há marcações depois de amanhã.'));
    return partes;
  }
  corpo.append(h('details', { class: 'dobravel' },
    h('summary', {}, h('span', {}, 'Próximos dias', h('span', { class: 'seccao-titulo__conta' }, ` ${total}`)), icone('abrir')),
    h('div', { class: 'pilha pilha--apertada proximos' }, proximos.map((g) => h('section', { class: 'pilha pilha--apertada' },
        seccao(formatarDia(g.dia).replace(/^./, (c) => c.toUpperCase()), g.marcacoes.length, plural(g.marcacoes.length, 'marcação', 'marcações')),
        h('ul', { class: 'lista', role: 'list' }, g.marcacoes.map((m) => {
          const c = loja.cliente(m.clienteId);
          const s = loja.servico(m.servicoId);
          return h('li', {}, h('a', { class: 'lista__linha', href: `#ficha/${encodeURIComponent(m.id)}` },
            h('span', { class: 'lista__fim' }, formatarHora(m.inicio)),
            h('span', { class: 'lista__texto' }, c?.nome ?? 'Cliente apagada', h('small', {}, s?.nome ?? '')),
            icone('seta', 'lista__icone')));
        })))))));

  return partes;
}
