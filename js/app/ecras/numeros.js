// Autor: Fábio Daniel Araújo Oliveira
// Ecrã Números. A frase simples por cima, as barras que crescem, as duas colunas (quatro
// semanas antes e desde a regra), a taxa de faltas quando há marcações suficientes,
// Enviar resumo ao Fábio (só totais) e as faltas uma a uma, com Corrigir.

import {
  calcularNumeros, gerarResumo, linkWhatsApp, formatarEuros, formatarDiaCurto,
  DIAS_DO_PERIODO, noPeriodo, paraData, somarDias,
} from '../../nucleo/index.js';
import { h, icone, botaoWhatsApp } from '../dom.js';
import { cabecalhoPrincipal, seccao, vazio } from './comum.js';
import { abrirCorrigirFalta } from '../nova.js';
import { plural, frequenciaDeFaltas } from '../logica.js';

// Antes disto, a comparação com quatro semanas inteiras não quer dizer nada.
const DIAS_PARA_COMPARAR = 7;
import { FABIO_WHATSAPP } from '../config.js';

// Uma métrica com as duas barras. O maior dos dois valores enche a barra toda.
function metrica(nome, antes, depois, formatar, rotuloDepois) {
  const maior = Math.max(antes, depois, 1);
  const barra = (rotulo, valor, depoisDaRegra) => h('div', { class: `comparacao__barra${depoisDaRegra ? ' comparacao__barra--depois' : ''}` },
    h('span', { class: 'comparacao__rotulo' }, rotulo),
    h('span', { class: 'comparacao__trilho', 'aria-hidden': 'true' }, h('span', { class: 'comparacao__enchimento', style: `--valor: ${(valor / maior).toFixed(3)}` })),
    h('span', { class: 'comparacao__numero' }, formatar(valor)));
  return h('div', { class: 'comparacao__metrica' },
    h('p', { class: 'comparacao__nome' }, nome),
    barra('4 semanas antes', antes, false),
    barra(rotuloDepois, depois, true));
}

function coluna(titulo, t, bom) {
  const dd = (valor, melhor) => h('dd', { class: melhor ? 'texto-bom' : null }, valor);
  const linhas = [
    ['Faltas', String(t.faltas), bom && t.faltas < bom.faltas],
    ['Desmarcações em cima da hora', String(t.desmarcacoesTarde), bom && t.desmarcacoesTarde < bom.desmarcacoesTarde],
    ['Euros perdidos', formatarEuros(t.perdidoCent), bom && t.perdidoCent < bom.perdidoCent],
    ['Pagos pelos sinais retidos', formatarEuros(t.seguradoCent), bom && t.seguradoCent > 0],
    ['Sinais recebidos', t.sinaisRecebidos ? `${plural(t.sinaisRecebidos, 'sinal', 'sinais')}, ${formatarEuros(t.sinaisRecebidosCent)}` : '0', bom && t.sinaisRecebidos > 0],
  ];
  if (t.taxa !== null) linhas.push(['Quantas vezes faltam', frequenciaDeFaltas(t.taxa), bom && bom.taxa !== null && t.taxa < bom.taxa]);
  return h('section', { class: 'colunas__coluna' },
    h('h3', { class: 'colunas__titulo' }, titulo),
    h('dl', { class: 'colunas__lista' }, linhas.map(([nome, valor, melhor]) => h('div', {}, h('dt', {}, nome), dd(valor, melhor)))));
}

export function ecraNumeros(ctx) {
  const { loja } = ctx;
  const doc = loja.doc;
  const agora = ctx.agora();
  const n = calcularNumeros(doc, agora);
  const partes = [cabecalhoPrincipal(ctx, 'Números', n ? `Regra desde ${formatarDiaCurto(n.inicio)}` : null)];
  const corpo = h('div', { class: 'pilha' });
  partes.push(corpo);

  if (!n) {
    corpo.append(vazio({
      iconeNome: 'numeros',
      frase: 'Falta o dia de início da regra',
      ajuda: 'Os números comparam as quatro semanas antes da regra com as quatro semanas desde a regra. Escolha o dia nas Definições.',
      acoes: [h('a', { class: 'botao botao--primario', href: '#definicoes' }, 'Abrir as Definições')],
    }));
    return partes;
  }

  // Frase por cima, com o número a contar. Nos primeiros dias não se compara, para não
  // mostrar a verde uma vitória que é só falta de dias.
  const cedo = n.comecou && n.diasDesdeInicio < DIAS_PARA_COMPARAR;
  const dif = Math.abs(n.diferencaCent);
  const frase = h('p', { class: 'frase-resultado' });
  if (cedo) {
    frase.append('Ainda é cedo para comparar.');
  } else if (n.diferencaCent > 0) {
    frase.append(n.comecou && !n.quatroSemanasPassaram ? 'Até agora, perdeu menos ' : 'Perdeu menos ', h('span', { class: 'frase-resultado__numero' },
      h('data', { value: String(dif / 100), 'data-contar': String(dif), 'data-formato': 'euros' }, formatarEuros(dif))), ' do que nas quatro semanas antes.');
  } else {
    frase.append(`${n.frase}.`);
  }
  corpo.append(frase);

  if (!n.comecou) {
    corpo.append(h('div', { class: 'aviso' }, icone('calendario', 'aviso__icone'),
      h('div', { class: 'aviso__texto' }, h('p', {}, `A regra começa a ${formatarDiaCurto(n.inicio)}. Até lá só conta a coluna de antes.`))));
  } else if (!n.quatroSemanasPassaram) {
    const faltam = DIAS_DO_PERIODO - n.diasDesdeInicio;
    corpo.append(h('div', { class: 'aviso' }, icone('relogio', 'aviso__icone'),
      h('div', { class: 'aviso__texto' },
        h('p', { class: 'aviso__titulo' }, `Ainda ${faltam === 1 ? 'falta 1 dia' : `faltam ${faltam} dias`} para as quatro semanas`),
        h('p', {}, 'A comparação fica justa quando as quatro semanas desde a regra passarem.'))));
  }

  // Depois das quatro semanas, a coluna fecha. O que vem depois conta em Hoje, não aqui.
  const ultimoDia = somarDias(n.periodos.depois.fim, -1);
  if (n.quatroSemanasPassaram) {
    corpo.append(h('div', { class: 'aviso' }, icone('calendario', 'aviso__icone'),
      h('div', { class: 'aviso__texto' },
        h('p', { class: 'aviso__titulo' }, `A comparação fechou a ${formatarDiaCurto(ultimoDia)}`),
        h('p', {}, 'Compara as quatro semanas antes com as quatro semanas desde a regra. As faltas depois disso contam em Hoje, mas não aqui.'))));
  }
  const rotuloDepois = n.quatroSemanasPassaram ? '4 semanas depois' : 'Desde a regra';

  corpo.append(h('div', { class: cedo ? 'comparacao comparacao--cedo' : 'comparacao' },
    metrica('Euros perdidos', n.antes.perdidoCent, n.depois.perdidoCent, formatarEuros, rotuloDepois),
    metrica('Faltas e desmarcações em cima da hora', n.antes.ocorrencias, n.depois.ocorrencias, String, rotuloDepois)));

  corpo.append(h('div', { class: 'colunas' },
    coluna('4 semanas antes', n.antes, null),
    coluna(n.quatroSemanasPassaram ? '4 semanas desde a regra' : 'Desde a regra', n.depois, cedo ? null : n.antes)));

  if (n.antes.taxa === null || n.depois.taxa === null) {
    corpo.append(h('p', { class: 'texto-legenda' }, 'Quantas vezes faltam aparece quando houver pelo menos 10 marcações em cada coluna.'));
  }

  // Resumo para o Fábio, só com totais. Na demonstração não faz sentido, e antes de a regra
  // começar ainda não há nada para resumir.
  if (!ctx.demo && n.comecou) {
    const numeroFabio = doc.espaco.whatsappDoFabio || FABIO_WHATSAPP;
    const resumo = gerarResumo(doc, agora);
    corpo.append(seccao('Ao dia 30'));
    corpo.append(h('div', { class: 'cartao pilha pilha--apertada' },
      h('p', {}, 'O resumo leva só os totais, sem nomes nem telefones das clientes.'),
      botaoWhatsApp('Enviar resumo ao Fábio', linkWhatsApp(numeroFabio, resumo), { classe: 'botao--primario botao--largo' }),
      numeroFabio ? null : h('p', { class: 'texto-legenda' }, 'Escreva o número do Fábio nas Definições. Sem ele, o WhatsApp abre para escolher a conversa.')));
  }

  // As faltas uma a uma.
  const perdas = [...doc.perdas]
    .filter((p) => noPeriodo(p.data, n.periodos.antes) || noPeriodo(p.data, { inicio: n.inicio, fim: null }))
    .sort((a, b) => paraData(b.data) - paraData(a.data));
  corpo.append(h('details', { class: 'dobravel' },
    h('summary', {}, h('span', {}, 'Ver as faltas uma a uma', h('span', { class: 'seccao-titulo__conta' }, ` ${perdas.length}`)), icone('abrir')),
    perdas.length
      ? h('ul', { class: 'lista', role: 'list' }, perdas.map((p) => {
        const servico = loja.servico(p.servicoId);
        const cliente = p.clienteId ? loja.cliente(p.clienteId) : null;
        const antes = noPeriodo(p.data, n.periodos.antes);
        const depois = !antes && !noPeriodo(p.data, n.periodos.depois);
        const tipo = p.tipo === 'faltou' ? 'Faltou' : 'Desmarcou em cima da hora';
        const quando = antes ? 'antes da regra' : depois ? 'depois das quatro semanas, não conta na comparação' : null;
        const detalhe = [formatarDiaCurto(p.data), servico?.nome, cliente?.nome, quando].filter(Boolean).join(', ');
        return h('li', {}, h('button', { type: 'button', class: 'lista__linha', onclick: () => abrirCorrigirFalta(ctx, p), 'aria-label': `Corrigir, ${tipo}, ${detalhe}, ${formatarEuros(p.valorCent)}` },
          h('span', { class: 'lista__texto' }, `${tipo}, ${formatarEuros(p.valorCent)}`, h('small', {}, detalhe)),
          icone('editar', 'lista__icone')));
      }))
      : h('p', { class: 'texto-secundario proximos-vazio' }, 'Ainda não há faltas registadas.')));

  if (ctx.demo) corpo.append(ctx.cartaoDemo());
  return partes;
}
