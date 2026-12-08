// Autor: Fábio Daniel Araújo Oliveira
// As contas em euros. Perdas de cada falta (preço menos o sinal retido), totais das
// quatro semanas antes e depois da regra, euros que os sinais seguraram, sinais recebidos,
// taxa de faltas por marcação e a frase-resumo dos Números. Tudo em cêntimos inteiros.

import { diaLisboa, isoLisboa, noPeriodo, periodos, diasDesde, DIAS_DO_PERIODO } from './datas.js';
import { novoId } from './ids.js';

/** Resultados de uma marcação que registam uma perda. */
export const TIPOS_DE_PERDA = ['faltou', 'desmarcou_tarde'];

/** Abaixo deste número de marcações a taxa de faltas não se mostra (fica null). */
export const MINIMO_MARCACOES_PARA_TAXA = 10;

// Resultados que contam como marcação que "aconteceu" para a taxa de faltas.
const CONTAM_PARA_TAXA = new Set(['veio', 'faltou', 'desmarcou_tarde']);


/**
 * Euros sem o símbolo, como se escrevem em português. 1000 dá "10", 1050 dá "10,50",
 * 115000 dá "1 150". É o que entra em "{pré-pagamento} €".
 * @param {number} cent
 * @returns {string}
 */
export function formatarValor(cent) {
  const negativo = cent < 0;
  const abs = Math.abs(Math.round(cent));
  const euros = Math.floor(abs / 100);
  const resto = abs % 100;
  const milhares = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const texto = resto === 0 ? milhares : `${milhares},${String(resto).padStart(2, '0')}`;
  return negativo ? `-${texto}` : texto;
}

/**
 * Euros com o símbolo, "10 €", "10,50 €", "1 150 €".
 * @param {number} cent
 * @returns {string}
 */
export function formatarEuros(cent) {
  return `${formatarValor(cent)} €`;
}

/**
 * Percentagem com uma casa decimal e vírgula, "7,7%". null dá "".
 * @param {number|null} fracao entre 0 e 1
 */
export function formatarPercentagem(fracao) {
  if (fracao === null || fracao === undefined || Number.isNaN(fracao)) return '';
  const v = Math.round(fracao * 1000) / 10;
  return `${String(v).replace('.', ',')}%`;
}

/**
 * Sinal que fica retido numa falta, que é o sinal recebido dessa marcação.
 * @param {object} marcacao
 * @returns {number} cêntimos
 */
export function sinalRetidoCent(marcacao) {
  const s = marcacao?.sinal;
  if (!s || s.estado !== 'recebido') return 0;
  return Math.max(0, Math.round(s.valorCent || 0));
}

/**
 * Perda de uma marcação a que a cliente faltou ou desmarcou em cima da hora.
 * @param {object} marcacao
 * @returns {{valorCent:number, sinalRetidoCent:number}}
 */
export function calcularPerda(marcacao) {
  const preco = Math.max(0, Math.round(marcacao?.precoCent || 0));
  const retido = Math.min(preco, sinalRetidoCent(marcacao));
  return { valorCent: preco - retido, sinalRetidoCent: retido };
}

/**
 * Cria o registo de uma perda (o esquema de "perdas" da especificação).
 * @param {object} p
 * @param {string} p.data momento ou dia da falta
 * @param {'faltou'|'desmarcou_tarde'} p.tipo
 * @param {number} p.valorCent
 * @param {number} [p.sinalRetidoCent]
 * @param {string|null} [p.servicoId]
 * @param {string|null} [p.clienteId]
 * @param {string|null} [p.marcacaoId]
 * @param {'marcacao'|'rapida'|'historico'} p.origem
 * @param {() => string} [p.gerarId]
 */
export function criarPerda({
  data, tipo, valorCent, sinalRetidoCent: retido = 0,
  servicoId = null, clienteId = null, marcacaoId = null, origem, gerarId = novoId,
}) {
  if (!TIPOS_DE_PERDA.includes(tipo)) throw new TypeError(`Tipo de perda inválido: ${tipo}`);
  return {
    id: gerarId(),
    data,
    tipo,
    valorCent: Math.max(0, Math.round(valorCent)),
    sinalRetidoCent: Math.max(0, Math.round(retido)),
    servicoId,
    clienteId,
    marcacaoId,
    origem,
  };
}

/**
 * Falta registada à pressa, que não estava na app (Registar falta) ou tirada da agenda
 * das quatro semanas anteriores (origem "historico"). O valor é o preço do serviço.
 * @param {object} p
 * @param {{id:string, precoCent:number}} p.servico
 * @param {string} p.data dia ou momento
 * @param {'faltou'|'desmarcou_tarde'} [p.tipo]
 * @param {'rapida'|'historico'} [p.origem]
 * @param {string|null} [p.clienteId]
 * @param {number} [p.valorCent] para corrigir o valor à mão
 */
export function perdaRapida({
  servico, data, tipo = 'faltou', origem = 'rapida', clienteId = null, valorCent, gerarId = novoId,
}) {
  return criarPerda({
    data,
    tipo,
    valorCent: valorCent ?? servico.precoCent,
    sinalRetidoCent: 0,
    servicoId: servico.id,
    clienteId,
    marcacaoId: null,
    origem,
    gerarId,
  });
}

/**
 * Fecha uma marcação com um resultado. Devolve a marcação nova (não altera a original)
 * e a perda, quando o resultado é faltou ou desmarcou_tarde.
 * @param {object} marcacao
 * @param {'veio'|'faltou'|'desmarcou_tarde'|'desmarcou_a_tempo'|'libertada'} resultado
 * @param {Date|string} [agora]
 * @param {() => string} [gerarId]
 * @returns {{marcacao:object, perda:object|null}}
 */
export function registarResultado(marcacao, resultado, agora = new Date(), gerarId = novoId) {
  const nova = { ...marcacao, resultado, fechadaEm: isoLisboa(agora) };
  if (!TIPOS_DE_PERDA.includes(resultado)) return { marcacao: nova, perda: null };
  const { valorCent, sinalRetidoCent: retido } = calcularPerda(marcacao);
  const perda = criarPerda({
    data: marcacao.inicio,
    tipo: resultado,
    valorCent,
    sinalRetidoCent: retido,
    servicoId: marcacao.servicoId ?? null,
    clienteId: marcacao.clienteId ?? null,
    marcacaoId: marcacao.id ?? null,
    origem: 'marcacao',
    gerarId,
  });
  return { marcacao: nova, perda };
}

/**
 * Totais de um período. Usado nas duas colunas dos Números e no topo de Hoje
 * (com um período sem fim, desde o início da regra).
 * @param {object} p
 * @param {object[]} p.perdas
 * @param {object[]} [p.marcacoes]
 * @param {{inicio:string, fim?:string|null}} p.periodo
 * @param {number|null} [p.marcacoesConhecidas] marcações do período sabidas de fora da app
 *   (regra.marcacoesAntes para o período antes). Se vier, substitui a contagem das marcações.
 * @param {boolean} [p.antesDaRegra] é a coluna das quatro semanas antes. As faltas tiradas da
 *   agenda na configuração (origem historico) contam sempre aqui, seja qual for a data, e nunca
 *   contam nos outros períodos, mesmo que a dona escolha um dia de início anterior a elas.
 * Os sinais recebidos contam-se pela data de recebidoEm. Um sinal recebido com recebidoEm null
 * passou de outra marcação e não conta duas vezes. Se essa marcação faltar, o sinal conta como
 * retido (seguradoCent), porque fica de facto com a dona.
 */
export function totaisDoPeriodo({ perdas = [], marcacoes = [], periodo, marcacoesConhecidas = null, antesDaRegra = false }) {
  const doPeriodo = perdas.filter((p) => (p.origem === 'historico' ? antesDaRegra : noPeriodo(p.data, periodo)));
  const faltas = doPeriodo.filter((p) => p.tipo === 'faltou').length;
  const desmarcacoesTarde = doPeriodo.filter((p) => p.tipo === 'desmarcou_tarde').length;
  const perdidoCent = doPeriodo.reduce((s, p) => s + (p.valorCent || 0), 0);
  const seguradoCent = doPeriodo.reduce((s, p) => s + (p.sinalRetidoCent || 0), 0);

  // Um sinal recebido sem recebidoEm veio de uma marcação desmarcada a tempo (sinalInicial com
  // transitado) e já foi contado nessa marcação, por isso não conta outra vez.
  const recebidos = marcacoes.filter((m) => m.sinal?.recebidoEm
    && (m.sinal.estado === 'recebido' || m.sinal.estado === 'devolvido')
    && noPeriodo(m.sinal.recebidoEm, periodo));
  const sinaisRecebidosCent = recebidos.reduce((s, m) => s + (m.sinal.valorCent || 0), 0);

  let numMarcacoes;
  if (typeof marcacoesConhecidas === 'number') {
    numMarcacoes = marcacoesConhecidas;
  } else {
    const naApp = marcacoes.filter((m) => CONTAM_PARA_TAXA.has(m.resultado) && noPeriodo(m.inicio, periodo)).length;
    // As faltas registadas à pressa eram marcações que não estavam na app.
    const fora = doPeriodo.filter((p) => p.origem !== 'marcacao').length;
    numMarcacoes = naApp + fora;
  }
  const ocorrencias = faltas + desmarcacoesTarde;
  const taxa = numMarcacoes >= MINIMO_MARCACOES_PARA_TAXA ? Math.min(1, ocorrencias / numMarcacoes) : null;

  return {
    faltas,
    desmarcacoesTarde,
    ocorrencias,
    perdidoCent,
    seguradoCent,
    sinaisRecebidos: recebidos.length,
    sinaisRecebidosCent,
    marcacoes: numMarcacoes,
    taxa,
  };
}

/**
 * Frase por cima das colunas dos Números, sem ponto final.
 * "Perdeu menos 79 € do que nas quatro semanas antes"
 * @param {number} antesCent
 * @param {number} depoisCent
 */
export function fraseComparacao(antesCent, depoisCent) {
  const dif = antesCent - depoisCent;
  if (antesCent === 0 && depoisCent === 0) return 'Não perdeu nada em faltas, nem antes nem depois da regra';
  if (dif > 0) return `Perdeu menos ${formatarEuros(dif)} do que nas quatro semanas antes`;
  if (dif < 0) return `Perdeu mais ${formatarEuros(-dif)} do que nas quatro semanas antes`;
  return 'Perdeu o mesmo que nas quatro semanas antes';
}

/** Versão curta para o fim da animação das barras, "Menos 79 €", "Mais 20 €" ou "Igual". */
export function fraseCurta(antesCent, depoisCent) {
  const dif = antesCent - depoisCent;
  if (dif > 0) return `Menos ${formatarEuros(dif)}`;
  if (dif < 0) return `Mais ${formatarEuros(-dif)}`;
  return 'Igual';
}

/** Frase dos Números enquanto a regra ainda não começou, sem ponto final. */
export const FRASE_ANTES_DO_INICIO = 'Ainda não há comparação, porque a regra ainda não começou';

/**
 * Tudo o que o ecrã Números precisa, a partir do documento da dona.
 * Devolve null enquanto a regra não tiver dia de início. Com o início no futuro (comecou falso)
 * não há comparação, a diferença fica 0 e a frase diz quando começa.
 * @param {object} doc documento guardado (regra, perdas, marcacoes)
 * @param {Date|string} [agora]
 */
export function calcularNumeros(doc, agora = new Date()) {
  const inicio = doc?.regra?.inicio;
  if (!inicio) return null;
  const per = periodos(inicio);
  const perdas = doc.perdas || [];
  const marcacoes = doc.marcacoes || [];
  const antes = totaisDoPeriodo({
    perdas, marcacoes, periodo: per.antes, marcacoesConhecidas: doc.regra.marcacoesAntes ?? 0, antesDaRegra: true,
  });
  const depois = totaisDoPeriodo({ perdas, marcacoes, periodo: per.depois });
  const dias = diasDesde(inicio, agora);
  const comecou = dias >= 0;
  return {
    inicio: diaLisboa(inicio),
    periodos: per,
    diasDesdeInicio: dias,
    comecou,
    quatroSemanasPassaram: dias >= DIAS_DO_PERIODO,
    antes,
    depois,
    diferencaCent: comecou ? antes.perdidoCent - depois.perdidoCent : 0,
    desceu: comecou && depois.perdidoCent < antes.perdidoCent,
    frase: comecou ? fraseComparacao(antes.perdidoCent, depois.perdidoCent) : FRASE_ANTES_DO_INICIO,
    fraseCurta: comecou ? fraseCurta(antes.perdidoCent, depois.perdidoCent) : '',
  };
}
