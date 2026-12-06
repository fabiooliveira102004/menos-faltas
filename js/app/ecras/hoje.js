// Autor: Fábio Daniel Araújo Oliveira
// Ecrã Hoje, o de entrada. Faltas e euros perdidos desde a regra, aviso da cópia de
// segurança, sinais atrasados, Nova marcação, Veio ou faltou? (marcações passadas sem
// resultado, com Veio, Faltou e Desmarcou), as marcações de hoje e Registar falta.

import {
  totaisDoPeriodo, formatarDia, formatarDiaCurto, hoje as diaDeHoje, formatarEuros,
} from '../../nucleo/index.js';
import { h, icone, botao } from '../dom.js';
import { cabecalhoPrincipal, seccao, vazio } from './comum.js';
import { cartaoMarcacao, botoesDeFecho, registarRecebi } from '../acoes.js';
import { porFechar, deHoje, contarAtrasados, avisoCopia, diasDesdeCopia, plural } from '../logica.js';

export function ecraHoje(ctx) {
  const { loja } = ctx;
  const doc = loja.doc;
  const agora = ctx.agora();
  const partes = [cabecalhoPrincipal(ctx, 'Hoje', formatarDia(agora).replace(/^./, (c) => c.toUpperCase()))];
  const corpo = h('div', { class: 'pilha' });
  partes.push(corpo);

  // Topo com os números desde a regra.
  const inicio = doc.regra.inicio;
  if (inicio && inicio <= diaDeHoje(agora)) {
    const t = totaisDoPeriodo({ perdas: doc.perdas, marcacoes: doc.marcacoes, periodo: { inicio, fim: null } });
    corpo.append(h('section', { class: 'topo-hoje', 'aria-label': 'Desde o início da regra' },
      h('div', { class: 'numeros-par' },
        h('div', { class: 'numero-grande numero-grande--medio' },
          h('p', { class: 'numero-grande__valor' }, h('data', { value: String(t.ocorrencias), 'data-contar': String(t.ocorrencias) }, String(t.ocorrencias))),
          h('p', { class: 'numero-grande__legenda' }, legendaFaltas(t))),
        h('div', { class: 'numero-grande numero-grande--medio' },
          h('p', { class: 'numero-grande__valor' },
            h('data', { value: String(t.perdidoCent / 100), 'data-contar': String(t.perdidoCent), 'data-formato': 'euros-sem-simbolo' }, formatarEuros(t.perdidoCent).replace(' €', '')),
            h('span', { class: 'numero-grande__unidade' }, '€')),
          h('p', { class: 'numero-grande__legenda' }, `perdidos desde ${formatarDiaCurto(inicio)}`))),
    ));
  } else if (inicio) {
    corpo.append(h('div', { class: 'aviso' }, icone('calendario', 'aviso__icone'),
      h('div', { class: 'aviso__texto' },
        h('p', { class: 'aviso__titulo' }, `A regra começa a ${formatarDiaCurto(inicio)}`),
        h('p', {}, 'Até lá, os números contam como as quatro semanas antes.'))));
  }

  // Cópia de segurança antiga, discreta.
  if (avisoCopia(doc, agora)) {
    const dias = diasDesdeCopia(doc, agora);
    corpo.append(h('div', { class: 'aviso aviso--discreto', role: 'note' },
      icone('escudo', 'aviso__icone'),
      h('div', { class: 'aviso__texto' },
        h('p', {}, dias === null ? 'Ainda não fez nenhuma cópia de segurança.' : `A última cópia de segurança tem ${dias} dias.`)),
      h('a', { class: 'botao botao--fantasma botao--pequeno aviso__acao', href: '#definicoes' }, 'Fazer cópia')));
  }

  // Sinais atrasados.
  const atrasados = contarAtrasados(doc.marcacoes, doc.regra, agora);
  if (atrasados) {
    corpo.append(h('div', { class: 'aviso aviso--atencao a-entrar', role: 'status' },
      icone('relogio', 'aviso__icone'),
      h('div', { class: 'aviso__texto' },
        h('p', { class: 'aviso__titulo' }, atrasados === 1 ? '1 sinal atrasado' : `${atrasados} sinais atrasados`),
        h('p', {}, `Passou o prazo de ${doc.regra.prazoSinalHoras} horas.`)),
      h('a', { class: 'botao botao--fantasma botao--pequeno aviso__acao', href: '#sinais' }, 'Ver sinais')));
  }

  const abertas = porFechar(doc.marcacoes, agora);
  const deHojeLista = deHoje(doc.marcacoes, agora);
  const nivel1 = doc.regra.nivel === 1;
  const botaoFalta = (classe) => botao('Registar falta', { classe, iconeNome: 'falta', onclick: () => ctx.abrirRegistarFalta() });
  const botaoNova = (classe) => botao('Nova marcação', { classe, iconeNome: 'mais', onclick: () => ctx.abrirNova({ dia: diaDeHoje(agora) }) });

  if (!abertas.length && !deHojeLista.length) {
    corpo.append(vazio({
      iconeNome: 'hoje',
      frase: 'Não há marcações para hoje',
      ajuda: nivel1
        ? 'Quando uma cliente faltar, toque em Registar falta. O valor vem do serviço e conta logo nos Números.'
        : 'As marcações de hoje aparecem aqui. Quando acabarem, um toque diz se a cliente veio ou faltou.',
      acoes: nivel1 ? [botaoFalta('botao--primario')] : [botaoNova('botao--primario'), botaoFalta('botao--secundario')],
    }));
    if (ctx.demo) corpo.append(ctx.cartaoDemo());
    return partes;
  }

  // A ação principal do ecrã, à vista logo ao abrir, sem nada por cima das marcações.
  corpo.append(h('div', { class: 'botoes botoes--hoje' }, nivel1 ? botaoFalta('botao--primario') : botaoNova('botao--primario')));

  // Marcações que já passaram e ainda não têm resultado.
  if (abertas.length) {
    corpo.append(seccao('Veio ou faltou?', abertas.length, plural(abertas.length, 'marcação por fechar', 'marcações por fechar')));
    corpo.append(h('div', { class: 'pilha pilha--apertada lista-escada' },
      abertas.map((m) => cartaoMarcacao(ctx, m, { estado: 'por-fechar', mostrarDia: true, acoes: [botoesDeFecho(ctx, m)] }))));
  }

  // As marcações de hoje. A secção aparece sempre, mesmo vazia, para se saber que hoje não há.
  if (!deHojeLista.length) {
    corpo.append(seccao('Hoje'), h('p', { class: 'texto-secundario' }, 'Hoje não há marcações.'));
  } else {
    corpo.append(seccao('Hoje', deHojeLista.length, plural(deHojeLista.length, 'marcação', 'marcações')));
    corpo.append(h('div', { class: 'pilha pilha--apertada lista-escada' }, deHojeLista.map((m) => {
      const acoes = [];
      if (!m.resultado && m.sinal?.estado === 'pedido') {
        acoes.push(botao('Recebi o sinal', { classe: 'botao--primario botao--pequeno', iconeNome: 'sinais', onclick: () => registarRecebi(ctx, m) }));
      }
      return cartaoMarcacao(ctx, m, {
        lembrete: !m.resultado, acoes, estado: m.resultado ? 'fechado' : null,
      });
    })));
  }

  // Registar falta, sempre à mão no fim da lista.
  if (!nivel1) corpo.append(h('div', { class: 'botoes' }, botaoFalta('botao--secundario')));

  if (ctx.demo) corpo.append(ctx.cartaoDemo());
  return partes;
}

// "2 faltas desde a regra", ou "2 faltas e desmarcações" quando há desmarcações em cima da hora,
// como os Números as contam à parte.
function legendaFaltas(t) {
  if (t.desmarcacoesTarde) return t.ocorrencias === 1 ? 'desmarcação em cima da hora desde a regra' : 'faltas e desmarcações desde a regra';
  return t.ocorrencias === 1 ? 'falta desde a regra' : 'faltas desde a regra';
}
