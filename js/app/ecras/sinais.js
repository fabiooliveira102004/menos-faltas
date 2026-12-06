// Autor: Fábio Daniel Araújo Oliveira
// Ecrã Sinais. As marcações à espera de sinal com a cliente, o dia, o valor, a referência
// e o tempo até ao prazo. As atrasadas ficam no topo com o rótulo Atrasado escrito.
// Recebi (com a opção de enviar a mensagem de sinal recebido), Lembrar o sinal e Libertar a hora.

import { formatarEuros, formatarPrazo, primeiroNome } from '../../nucleo/index.js';
import { h, icone, botao, botaoWhatsApp } from '../dom.js';
import { cabecalhoPrincipal, seccao, vazio } from './comum.js';
import { cartaoMarcacao, linkPara, registarRecebi, fecharMarcacao } from '../acoes.js';
import { sinaisPendentes, plural, semPartir } from '../logica.js';

export function ecraSinais(ctx) {
  const { loja } = ctx;
  const agora = ctx.agora();
  const pendentes = sinaisPendentes(loja.doc.marcacoes, loja.doc.regra, agora);
  const partes = [cabecalhoPrincipal(ctx, 'Sinais', pendentes.length
    ? `${plural(pendentes.length, 'sinal', 'sinais')} à espera`
    : null)];
  const corpo = h('div', { class: 'pilha' });
  partes.push(corpo);

  // Os que chegaram nesta visita ao ecrã ficam à vista, com a mensagem de sinal recebido.
  const recebidos = [...(ctx.recebidosAgora ?? [])]
    .map((id) => loja.marcacao(id))
    .filter((m) => m && m.sinal?.estado === 'recebido');
  if (recebidos.length) {
    corpo.append(seccao('Recebidos agora'));
    corpo.append(h('div', { class: 'pilha pilha--apertada' }, recebidos.map((m) => {
      const nome = primeiroNome(loja.cliente(m.clienteId)?.nome);
      return cartaoMarcacao(ctx, m, {
        mostrarDia: true,
        extra: [h('p', { class: 'cartao-marcacao__linha texto-bom' }, icone('visto', 'icone--pequeno'), `Marcação confirmada, ${formatarEuros(m.sinal.valorCent)} recebidos`)],
        acoes: [botaoWhatsApp('Enviar mensagem de sinal recebido', linkPara(ctx, 'sinal_recebido', m), {
          classe: 'botao--secundario botao--pequeno',
          'aria-label': `Enviar a ${nome} a mensagem de sinal recebido`,
        })],
      });
    })));
  }

  if (pendentes.length) {
    const cartao = ({ marcacao: m, prazo, atrasado }) => {
      const nome = primeiroNome(loja.cliente(m.clienteId)?.nome);
      const quando = prazo ? formatarPrazo(prazo, agora) : '';
      const linhaPrazo = h('p', { class: 'cartao-marcacao__linha' },
        h('strong', {}, formatarEuros(m.sinal.valorCent)),
        m.sinal.ref ? [' com a descrição ', h('span', { class: 'sem-partir' }, semPartir(m.sinal.ref))] : '',
        prazo ? h('span', { class: 'cartao-marcacao__prazo' }, icone('relogio', 'icone--pequeno'),
          atrasado ? `O prazo acabou ${quando}` : `Tem até ${quando} para enviar`) : null);
      return cartaoMarcacao(ctx, m, {
        mostrarDia: true,
        estado: atrasado ? 'atrasado' : null,
        extra: [linhaPrazo],
        acoes: [
          botao('Libertar a hora', { classe: 'botao--fantasma botao--pequeno', iconeNome: 'libertar', 'aria-label': `Libertar a hora de ${nome}`, onclick: () => fecharMarcacao(ctx, m, 'libertada') }),
          botaoWhatsApp('Lembrar o sinal', linkPara(ctx, 'lembrete_sinal', m), { classe: 'botao--secundario botao--pequeno', 'aria-label': `Lembrar o sinal a ${nome}` }),
          botao('Recebi', {
            classe: 'botao--primario botao--pequeno', iconeNome: 'visto', 'aria-label': `Recebi o sinal de ${nome}`,
            onclick: () => {
              ctx.recebidosAgora = new Set([...(ctx.recebidosAgora ?? []), m.id]);
              registarRecebi(ctx, m);
            },
          }),
        ],
      });
    };
    const atrasados = pendentes.filter((p) => p.atrasado);
    const noPrazo = pendentes.filter((p) => !p.atrasado);
    if (atrasados.length) {
      corpo.append(seccao('Atrasados', atrasados.length));
      corpo.append(h('div', { class: 'pilha pilha--apertada lista-escada' }, atrasados.map(cartao)));
    }
    if (noPrazo.length) {
      if (atrasados.length || recebidos.length) corpo.append(seccao('No prazo', noPrazo.length));
      corpo.append(h('div', { class: 'pilha pilha--apertada lista-escada' }, noPrazo.map(cartao)));
    }
  } else if (!recebidos.length) {
    corpo.append(vazio({
      iconeNome: 'sinais',
      frase: 'Não há sinais à espera',
      ajuda: loja.doc.regra.pedirA === 'ninguem'
        ? 'A sua regra não pede sinal. Pode mudar isso nas Definições.'
        : 'Quando marcar uma cliente nova, ou alguém que já faltou, o pedido de sinal fica aqui até o MB WAY chegar.',
      acoes: [botao('Nova marcação', { classe: 'botao--primario', iconeNome: 'mais', onclick: () => ctx.abrirNova() })],
    }));
  }
  return partes;
}
