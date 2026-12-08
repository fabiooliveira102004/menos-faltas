// Autor: Fábio Daniel Araújo Oliveira
// As aulas e as sessões que se repetem todas as semanas (explicações, treino, consultas semanais).
// Uma série é um conjunto de marcações com o mesmo serieId, uma por semana, à mesma hora de Lisboa,
// até ao dia que a dona escolhe. Não há registo à parte da série, ela vive nas marcações. Cada
// marcação fecha-se sozinha (Veio, Faltou, Desmarcou), e desmarcar uma aula mexe só nessa, as
// outras continuam marcadas. Para acabar com as próximas há pararSerie.

import { novoId } from './ids.js';
import {
  paraData, diaLisboa, horaLisboa, somarDias, dataDeLisboa, diaDaSemana, formatarDiaCurto, DIAS_DA_SEMANA,
} from './datas.js';
import { criarMarcacao } from './armazenamento.js';

/** Uma série nunca passa deste número de marcações (um ano de semanas). */
export const MAXIMO_DA_SERIE = 52;

// Resultados que libertam a hora, para as sobreposições.
const LIBERTAM_A_HORA = new Set(['desmarcou_a_tempo', 'desmarcou_tarde', 'libertada']);

/**
 * Os inícios de uma série semanal, do primeiro até ao dia ate (inclusive), à mesma hora de relógio
 * em Lisboa (também quando muda a hora de verão).
 * @param {object} p
 * @param {Date|string} p.inicio a primeira marcação
 * @param {string} p.ate dia "AAAA-MM-DD", a última pode calhar nesse dia
 * @param {number} [p.cadaDias] 7 por omissão (todas as semanas), 14 de 15 em 15 dias
 * @param {number} [p.maximo]
 * @returns {Date[]}
 */
export function datasDaSerie({ inicio, ate, cadaDias = 7, maximo = MAXIMO_DA_SERIE }) {
  const primeiroDia = diaLisboa(inicio);
  const hora = horaLisboa(inicio);
  const ultimoDia = diaLisboa(ate);
  const datas = [];
  for (let dia = primeiroDia; dia <= ultimoDia && datas.length < maximo; dia = somarDias(dia, cadaDias)) {
    datas.push(dataDeLisboa(dia, hora));
  }
  return datas;
}

/**
 * Cria as marcações de uma série, todas com o mesmo serieId, o mesmo serviço, preço e sítio.
 * O pré-pagamento (sinal) vai só na primeira. As outras ficam sem ele (nao_pedido), e nada o volta a
 * pedir sozinho, nem depois de uma falta a meio da série. Pedir em cada uma ao mandar o lembrete é
 * desenho novo, à espera do sim do Fábio.
 * @param {object} p
 * @param {string} p.clienteId
 * @param {object} p.servico
 * @param {{nome:string|null, precoCent:number}} [p.preco]
 * @param {string|null} [p.sitioId]
 * @param {Date|string} p.inicio
 * @param {string} p.ate
 * @param {number} [p.cadaDias]
 * @param {object} [p.sinal] o da primeira marcação, de sinalInicial
 * @param {Date|string} [p.agora]
 * @param {() => string} [p.gerarId]
 * @returns {{serieId:string, marcacoes:object[]}}
 */
export function criarSerie({
  clienteId, servico, preco, sitioId = null, inicio, ate, cadaDias = 7, sinal, agora = new Date(), gerarId = novoId,
}) {
  const serieId = gerarId();
  const marcacoes = datasDaSerie({ inicio, ate, cadaDias }).map((d, i) => criarMarcacao({
    clienteId, servico, preco, sitioId, serieId, inicio: d, sinal: i === 0 ? sinal : undefined, agora, gerarId,
  }));
  return { serieId, marcacoes };
}

/** As marcações de uma série, por ordem. */
export function marcacoesDaSerie(marcacoes, serieId) {
  if (!serieId) return [];
  return marcacoes.filter((m) => m.serieId === serieId).sort((a, b) => paraData(a.inicio) - paraData(b.inicio));
}

/** As marcações da série ainda por fechar que começam depois de agora (ou de um dia escolhido). */
export function proximasDaSerie(marcacoes, serieId, agora = new Date()) {
  const t = paraData(agora).getTime();
  return marcacoesDaSerie(marcacoes, serieId).filter((m) => m.resultado === null && paraData(m.inicio).getTime() >= t);
}

/**
 * Como vai uma série, para a ficha. Quantas tem, quantas já aconteceram (veio), quantas faltou,
 * quantas se desmarcaram, quantas já começaram e ainda não têm resultado (porFechar) e quantas
 * estão por vir, com a próxima e a última.
 */
export function resumoDaSerie(marcacoes, serieId, agora = new Date()) {
  const todas = marcacoesDaSerie(marcacoes, serieId);
  const porVir = proximasDaSerie(marcacoes, serieId, agora);
  const t = paraData(agora).getTime();
  return {
    total: todas.length,
    vieram: todas.filter((m) => m.resultado === 'veio').length,
    faltou: todas.filter((m) => m.resultado === 'faltou').length,
    desmarcadas: todas.filter((m) => m.resultado === 'desmarcou_a_tempo' || m.resultado === 'desmarcou_tarde' || m.resultado === 'libertada').length,
    porFechar: todas.filter((m) => m.resultado === null && paraData(m.inicio).getTime() < t).length,
    porVir: porVir.length,
    proxima: porVir[0] ?? null,
    ultima: todas.at(-1) ?? null,
  };
}

/**
 * Acabar com uma série a partir de um momento (a pessoa deixou de vir). Devolve os identificadores
 * das marcações por fechar que começam nesse momento ou depois, para se apagarem. As que já
 * aconteceram ou já se fecharam ficam, para os Números. A ficha corta a partir do maior de dois
 * momentos, agora ou um minuto depois do início da aula aberta, para nunca apagar uma que já passou.
 * @returns {string[]}
 */
export function pararSerie(marcacoes, serieId, desde = new Date()) {
  return proximasDaSerie(marcacoes, serieId, desde).map((m) => m.id);
}

/**
 * Onde corta o Não repetir mais aberto na ficha de uma aula. Agora, ou um minuto depois do início
 * dessa aula se ela ainda vier, o que for mais tarde. Assim ficam essa aula e as que já passaram.
 * @param {{inicio:string}} marcacao a da ficha
 * @param {Date|string} [agora]
 * @returns {Date}
 */
export function inicioDoCorte(marcacao, agora = new Date()) {
  return new Date(Math.max(paraData(agora).getTime(), paraData(marcacao.inicio).getTime() + 60000));
}

/**
 * Para onde vai o pré-pagamento de uma aula da série desmarcada a tempo. A primeira aula seguinte da
 * mesma série, ainda por fechar e sem pré-pagamento (nunca por cima de um que já tenha). null se a
 * marcação não for de uma série, não tiver o pré-pagamento recebido com descrição, ou não houver
 * nenhuma. A descrição (ref) passa com ele, e por isso sinalPorUsar deixa de o ver por usar.
 * @param {object[]} marcacoes
 * @param {object} marcacao a desmarcada
 * @returns {object|null}
 */
export function proximaParaOPrePagamento(marcacoes, marcacao) {
  const s = marcacao?.sinal;
  if (!marcacao?.serieId || s?.estado !== 'recebido' || !(s.valorCent > 0) || !s.ref) return null;
  const depois = paraData(marcacao.inicio).getTime() + 1;
  return proximasDaSerie(marcacoes, marcacao.serieId, new Date(depois))
    .find((m) => m.id !== marcacao.id && (m.sinal?.estado ?? 'nao_pedido') === 'nao_pedido') ?? null;
}

/**
 * Datas de uma série que calham por cima de outra marcação ainda de pé.
 * @param {Date[]} datas de datasDaSerie
 * @param {number} duracaoMin
 * @param {object[]} marcacoes as que já estão guardadas
 * @returns {{inicio:Date, com:object[]}[]}
 */
export function conflitosDaSerie(datas, duracaoMin, marcacoes) {
  const deP = marcacoes.filter((m) => !LIBERTAM_A_HORA.has(m.resultado));
  return datas.map((d) => {
    const a = paraData(d).getTime();
    const b = a + duracaoMin * 60000;
    const com = deP.filter((m) => {
      const ma = paraData(m.inicio).getTime();
      return ma < b && ma + (m.duracaoMin || 0) * 60000 > a;
    });
    return { inicio: d, com };
  }).filter((c) => c.com.length);
}

// O dia da semana no plural, com o artigo, "todas as quintas", "todos os sábados".
function todosOsDias(inicio) {
  const n = diaDaSemana(diaLisboa(inicio));
  const nome = DIAS_DA_SEMANA[n].replace('-feira', '');
  return n === 0 || n === 6 ? `todos os ${nome}s` : `todas as ${nome}s`;
}

/** "Repetir todas as quintas", "Repetir todos os sábados". */
export function textoDaRepeticao(inicio) {
  return `Repetir ${todosOsDias(inicio)}`;
}

/** "Todas as quintas, até 18 de dezembro, 3 aulas", com a palavra do negócio. */
export function textoDaSerie({ inicio, ate, cadaDias = 7, palavra = { singular: 'marcação', plural: 'marcações' } }) {
  const n = datasDaSerie({ inicio, ate, cadaDias }).length;
  const quando = cadaDias === 7 ? todosOsDias(inicio) : `de ${cadaDias} em ${cadaDias} dias`;
  const texto = `${quando}, até ${formatarDiaCurto(ate)}, ${n} ${n === 1 ? palavra.singular : palavra.plural}`;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
