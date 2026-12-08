// Autor: Fábio Daniel Araújo Oliveira
// Ecrã Números. Em cima, a frase do momento (quando a comparação fica pronta, ou o resultado
// depois de fechada), as barras dos euros perdidos e das faltas, Todos os números numa tabela
// que se abre, as faltas uma a uma em linhas como as da Agenda (com Corrigir) e, depois das
// quatro semanas, Enviar resumo ao Fábio (só totais). No primeiro dia, sem nada para comparar,
// fica só a frase e o dia em que a comparação fica pronta. As linhas dos pré-pagamentos só
// aparecem quando a regra os pede ou houve algum, e as frases usam a palavra do negócio (aulas).

import {
  calcularNumeros, gerarResumo, linkWhatsApp, formatarEuros, formatarDiaCurto,
  DIAS_DO_PERIODO, noPeriodo, paraData, somarDias, diaLisboa, MESES,
} from '../../nucleo/index.js';
import { h, icone, botaoWhatsApp } from '../dom.js';
import { cabecalhoPrincipal, seccao, vazio } from './comum.js';
import { abrirCorrigirFalta } from '../nova.js';
import { plural } from '../logica.js';
import { negocioDe } from '../negocio.js';
import { FABIO_WHATSAPP } from '../config.js';

// Antes disto, a comparação com quatro semanas inteiras não quer dizer nada.
export const DIAS_PARA_COMPARAR = 7;

/**
 * Em que altura está a regra, para os Números saberem o que dizer.
 * 'antes' ainda não começou, 'cedo' começou há menos de DIAS_PARA_COMPARAR dias,
 * 'a-decorrer' até às quatro semanas, 'fechada' depois delas.
 */
export function faseDosNumeros(n) {
  if (!n.comecou) return 'antes';
  if (n.diasDesdeInicio < DIAS_PARA_COMPARAR) return 'cedo';
  if (!n.quatroSemanasPassaram) return 'a-decorrer';
  return 'fechada';
}

/** O dia em que a comparação fica pronta, "amanhã" ou "a 6 de janeiro". */
export function quandoFicaPronta(n) {
  const faltam = DIAS_DO_PERIODO - n.diasDesdeInicio;
  return faltam === 1 ? 'amanhã' : `a ${formatarDiaCurto(n.periodos.depois.fim)}`;
}

/** Quantas vezes faltam, curto para caber numa coluna, "1 em 12", "8 em 10", "Nenhuma" ou "Todas". */
export function frequenciaCurta(taxa) {
  if (taxa === null || taxa === undefined) return '';
  if (taxa <= 0) return 'Nenhuma';
  if (taxa >= 1) return 'Todas';
  // Acima de metade, "1 em N" arredonda mal (80 % dava todas). Fica em dez, sem chegar a todas.
  if (taxa > 0.5) return `${Math.min(9, Math.round(taxa * 10))} em 10`;
  return `1 em ${Math.round(1 / taxa)}`;
}

// Uma métrica com as duas barras. O maior dos dois valores enche a barra toda.
function metrica(nome, antes, depois, formatar, rotuloDepois) {
  const maior = Math.max(antes, depois, 1);
  const barra = (rotulo, valor, depoisDaRegra) => h('div', { class: `comparacao__barra${depoisDaRegra ? ' comparacao__barra--depois' : ''}` },
    h('span', { class: 'comparacao__rotulo' }, rotulo),
    h('span', { class: 'comparacao__trilho', 'aria-hidden': 'true' }, h('span', { class: 'comparacao__enchimento', style: `--valor: ${(valor / maior).toFixed(3)}` })),
    h('span', { class: 'comparacao__numero' }, formatar(valor)));
  return h('div', { class: 'comparacao__metrica' },
    h('h2', { class: 'comparacao__nome' }, nome),
    barra('4 semanas antes', antes, false),
    barra(rotuloDepois, depois, true));
}

/**
 * As linhas dos pré-pagamentos entram na tabela? Quando a regra os pede, ou quando houve algum
 * recebido antes ou depois (pedido só desta vez, ou com a regra de antes). Numa barbearia que só
 * manda lembretes, três linhas de zeros não dizem nada.
 */
export function comPrePagamentosNaTabela(n, regra) {
  if (regra?.pedirA && regra.pedirA !== 'ninguem') return true;
  return [n.antes, n.depois].some((p) => p.sinaisRecebidos > 0 || p.sinaisRecebidosCent > 0 || p.seguradoCent > 0);
}

// Os números todos, uma linha por medida, antes e depois lado a lado. As cabeças são curtas para
// as colunas caberem a 360 px com a letra grande.
function tabela(n, comparar, { prePagamentos = true } = {}) {
  const a = n.antes;
  const d = n.depois;
  const linhas = [
    ['Faltas', String(a.faltas), String(d.faltas), d.faltas < a.faltas],
    ['Desmarcações em cima da hora', String(a.desmarcacoesTarde), String(d.desmarcacoesTarde), d.desmarcacoesTarde < a.desmarcacoesTarde],
  ];
  if (prePagamentos) {
    linhas.push(
      ['Pré-pagamentos recebidos', String(a.sinaisRecebidos), String(d.sinaisRecebidos), d.sinaisRecebidos > 0],
      ['Valor dos pré-pagamentos', formatarEuros(a.sinaisRecebidosCent), formatarEuros(d.sinaisRecebidosCent), d.sinaisRecebidosCent > 0],
      ['Pré-pagamentos que ficaram consigo', formatarEuros(a.seguradoCent), formatarEuros(d.seguradoCent), d.seguradoCent > 0],
    );
  }
  if (a.taxa !== null && d.taxa !== null) {
    linhas.push(['Quantas vezes faltam', frequenciaCurta(a.taxa), frequenciaCurta(d.taxa), d.taxa < a.taxa]);
  }
  return h('table', { class: 'tabela-numeros' },
    h('thead', {}, h('tr', {},
      h('th', { scope: 'col' }, h('span', { class: 'so-leitor' }, 'Medida')),
      h('th', { scope: 'col' }, 'Antes'),
      h('th', { scope: 'col' }, 'Depois'))),
    h('tbody', {}, linhas.map(([nome, antes, depois, melhor]) => h('tr', {},
      h('th', { scope: 'row' }, nome),
      h('td', {}, antes),
      h('td', { class: comparar && melhor ? 'texto-bom' : null }, depois)))));
}

// Uma falta, como uma linha da Agenda. O dia na coluna da hora, quem e o serviço ao meio e o
// estado à direita. A linha toda abre o Corrigir.
function linhaFalta(ctx, p, n) {
  const { loja } = ctx;
  const servico = loja.servico(p.servicoId);
  const cliente = p.clienteId ? loja.cliente(p.clienteId) : null;
  const antes = noPeriodo(p.data, n.periodos.antes);
  const fora = !antes && !noPeriodo(p.data, n.periodos.depois);
  const emCima = p.tipo !== 'faltou';
  const nome = cliente?.nome ?? (p.clienteId ? 'Dados apagados' : servico?.nome ?? 'Falta registada');
  const detalhe = [
    p.clienteId ? servico?.nome : null,
    formatarEuros(p.valorCent),
    emCima ? 'em cima da hora' : null,
    antes ? 'antes da regra' : fora ? 'fora da comparação' : null,
  ].filter(Boolean).join(', ');
  const estado = emCima ? 'Desmarcou' : 'Faltou';
  const dia = diaLisboa(p.data);
  return h('li', {}, h('button', {
    type: 'button', class: 'falta-linha', onclick: () => abrirCorrigirFalta(ctx, p),
    'aria-label': `Corrigir, ${estado}${emCima ? ' em cima da hora' : ''}, ${formatarDiaCurto(p.data)}, ${nome}, ${detalhe}`,
  },
  h('span', { class: 'falta-linha__dia', 'aria-hidden': 'true' },
    h('span', { class: 'falta-linha__numero' }, String(Number(dia.slice(8)))),
    h('span', { class: 'falta-linha__mes' }, MESES[Number(dia.slice(5, 7)) - 1].slice(0, 3))),
  h('span', { class: 'falta-linha__quem' },
    h('span', { class: 'falta-linha__nome' }, nome),
    h('span', { class: 'falta-linha__detalhe' }, detalhe)),
  h('span', { class: 'estado estado--mau' }, estado)));
}

// Uma secção que abre e fecha, com o título do tamanho dos grupos e o contador em palheta.
function dobravel(titulo, conta, rotuloConta, conteudo) {
  return h('details', { class: 'dobravel dobravel--grupo' },
    h('summary', {},
      h('span', { class: 'dobravel__titulo' }, titulo,
        conta !== null ? [
          h('span', { class: 'seccao-titulo__conta', 'aria-hidden': 'true' }, String(conta)),
          h('span', { class: 'so-leitor' }, `, ${rotuloConta}`),
        ] : null),
      icone('abrir')),
    h('div', { class: 'dobravel__corpo' }, conteudo));
}

// A diferença em euros, com o número a contar.
function numeroQueConta(dif) {
  return h('span', { class: 'frase-resultado__numero' },
    h('data', { value: String(dif / 100), 'data-contar': String(dif), 'data-formato': 'euros' }, formatarEuros(dif)));
}

export function ecraNumeros(ctx) {
  const { loja } = ctx;
  const doc = loja.doc;
  const agora = ctx.agora();
  const n = calcularNumeros(doc, agora);
  const partes = [cabecalhoPrincipal(ctx, 'Números', n ? `Regra desde ${formatarDiaCurto(n.inicio)}` : null)];
  const corpo = h('div', { class: 'pilha numeros-ecra' });
  partes.push(corpo);

  if (!n) {
    corpo.append(vazio({
      frase: 'Falta o dia de início da regra',
      ajuda: 'Os números comparam as quatro semanas antes da regra com as quatro semanas desde a regra. Escolha o dia nas Definições.',
      acoes: [h('a', { class: 'botao botao--primario', href: '#definicoes' }, 'Abrir as Definições')],
    }));
    return partes;
  }

  const fase = faseDosNumeros(n);
  const dif = Math.abs(n.diferencaCent);
  const semNada = n.antes.ocorrencias === 0 && n.depois.ocorrencias === 0;

  // A frase de cima diz o que se sabe. Antes das quatro semanas a diferença é provisória e fica
  // por baixo, em letra normal. Só com a comparação fechada o resultado passa a ser o título.
  const frase = h('p', { class: 'frase-resultado' });
  const abaixo = h('p', { class: 'numeros-ecra__nota' });
  if (fase === 'antes') {
    frase.append(`A regra começa a ${formatarDiaCurto(n.inicio)}.`);
    abaixo.append('Até lá, só contam as quatro semanas antes.');
  } else if (fase === 'cedo') {
    frase.append('Ainda é cedo para comparar.');
    abaixo.append(`A primeira comparação fica pronta ${quandoFicaPronta(n)}. As faltas que registar até lá aparecem aqui.`);
  } else if (fase === 'a-decorrer') {
    frase.append(`A comparação fica pronta ${quandoFicaPronta(n)}.`);
    if (n.diferencaCent > 0) abaixo.append('Até agora, perdeu menos ', numeroQueConta(dif), ' do que nas quatro semanas antes.');
    else abaixo.append(`Até agora, ${n.frase.charAt(0).toLowerCase()}${n.frase.slice(1)}.`);
  } else {
    if (n.diferencaCent > 0) frase.append('Perdeu menos ', numeroQueConta(dif), ' do que nas quatro semanas antes.');
    else frase.append(`${n.frase}.`);
    const ultimoDia = somarDias(n.periodos.depois.fim, -1);
    abaixo.append(`A comparação fechou a ${formatarDiaCurto(ultimoDia)}. As faltas que vierem depois já não entram nestas contas.`);
  }
  corpo.append(h('div', { class: 'numeros-ecra__topo' }, frase, abaixo));

  // No primeiro dia, sem faltas nem antes nem depois, não há barras de zeros nem tabelas vazias.
  const cedo = fase === 'antes' || fase === 'cedo';
  if (cedo && semNada) {
    if (ctx.demo) corpo.append(ctx.cartaoDemo());
    return partes;
  }

  const rotuloDepois = fase === 'fechada' ? '4 semanas depois' : 'Desde a regra';
  corpo.append(h('div', { class: cedo ? 'comparacao comparacao--cedo' : 'comparacao' },
    metrica('Euros perdidos', n.antes.perdidoCent, n.depois.perdidoCent, formatarEuros, rotuloDepois),
    metrica('Faltas e desmarcações em cima da hora', n.antes.ocorrencias, n.depois.ocorrencias, String, rotuloDepois)));

  // Os outros números ficam fechados, abrem-se quando a dona quiser.
  const marcacoes = negocioDe(doc).palavras.marcacao.plural;
  const nota = n.antes.taxa === null || n.depois.taxa === null
    ? h('p', { class: 'texto-legenda' }, `Quantas vezes faltam aparece quando houver pelo menos 10 ${marcacoes} antes e depois da regra.`)
    : null;
  const listas = h('div', { class: 'numeros-ecra__dobraveis' },
    dobravel('Todos os números', null, null, [tabela(n, !cedo, { prePagamentos: comPrePagamentosNaTabela(n, doc.regra) }), nota]));

  // As faltas uma a uma, das mais recentes para as mais antigas.
  const perdas = [...doc.perdas]
    .filter((p) => noPeriodo(p.data, n.periodos.antes) || noPeriodo(p.data, { inicio: n.inicio, fim: null }))
    .sort((a, b) => paraData(b.data) - paraData(a.data));
  if (perdas.length) {
    listas.append(dobravel('As faltas uma a uma', perdas.length, plural(perdas.length, 'falta', 'faltas'), [
      h('p', { class: 'texto-legenda' }, 'Toque numa falta para a corrigir.'),
      h('ol', { class: 'faltas', role: 'list' }, perdas.map((p) => linhaFalta(ctx, p, n))),
    ]));
  }
  corpo.append(listas);

  // Resumo para o Fábio, só com totais e só quando as quatro semanas passaram, que é quando
  // serve. Na demonstração não faz sentido.
  if (!ctx.demo && fase === 'fechada') {
    const numeroFabio = doc.espaco.whatsappDoFabio || FABIO_WHATSAPP;
    const resumo = gerarResumo(doc, agora);
    corpo.append(seccao('Ao dia 30'));
    corpo.append(h('div', { class: 'pilha pilha--apertada' },
      h('p', {}, 'O resumo leva só os totais, sem nomes nem telefones.'),
      botaoWhatsApp('Enviar resumo ao Fábio', linkWhatsApp(numeroFabio, resumo), { classe: 'botao--primario botao--largo' }),
      numeroFabio ? null : h('p', { class: 'texto-legenda' }, 'Escreva o número do Fábio nas Definições. Sem ele, o WhatsApp abre para escolher a conversa.')));
  }

  if (ctx.demo) corpo.append(ctx.cartaoDemo());
  return partes;
}
