// Autor: Fábio Daniel Araújo Oliveira
// Quando lembrar cada marcação. O primeiro lembrete sai uns dias antes, e sempre antes de acabar o
// prazo para desmarcar, para a pessoa ainda poder desmarcar a tempo e a dona ainda dar a hora a
// outra pessoa. Na véspera, só quem ainda não respondeu recebe um segundo lembrete. Assim cada
// marcação custa um toque, e só as que estão em risco custam dois.

import { paraData, diaLisboa, somarDias, diasEntre, somarHoras, hoje as hojeDe } from './datas.js';

/** Dias antes da marcação em que sai o primeiro lembrete, se nada for escolhido. */
export const LEMBRAR_DIAS_ANTES_PADRAO = 2;
/** O primeiro lembrete pode sair de 1 (véspera) a 7 dias antes. */
export const LEMBRAR_DIAS_ANTES_MAXIMO = 7;
/**
 * Marcações feitas a menos destas horas do início já levaram a confirmação há pouco.
 * Não precisam de lembrete.
 */
export const HORAS_SEM_LEMBRETE = 24;
/**
 * O primeiro lembrete deve chegar pelo menos estas horas antes do fim do prazo para desmarcar,
 * para a pessoa ler a mensagem e ainda desmarcar a tempo.
 */
export const FOLGA_ANTES_DO_PRAZO_H = 6;
// Para a conta, o lembrete sai às 18h00 do dia certo e a marcação é ao meio-dia.
const HORAS_DO_LEMBRETE_AO_MEIO_DIA = 6;

const opcoes = (regra = {}) => ({
  dias: Number.isInteger(regra.lembrarDiasAntes) ? regra.lembrarDiasAntes : LEMBRAR_DIAS_ANTES_PADRAO,
  segundo: regra.segundoLembrete !== false,
  horasAviso: Number.isInteger(regra.horasAviso) ? regra.horasAviso : 24,
});

/**
 * O momento em que acaba o prazo para desmarcar sem perder o pré-pagamento (o início menos as horas de aviso).
 * @param {{inicio:string}} marcacao
 * @param {object} regra
 * @returns {Date}
 */
export function limiteParaDesmarcar(marcacao, regra) {
  return somarHoras(marcacao.inicio, -opcoes(regra).horasAviso);
}

/**
 * O dia (AAAA-MM-DD) em que a dona deve mandar o primeiro lembrete, ou null se a marcação não
 * precisa de lembrete (foi marcada há pouco e a confirmação chega).
 * Marcada depois do dia certo, passa para a véspera. Marcada já na véspera, não leva lembrete.
 * @param {{inicio:string, criadaEm?:string}} marcacao
 * @param {object} regra
 * @returns {string|null}
 */
export function diaDoPrimeiroLembrete(marcacao, regra) {
  const { dias } = opcoes(regra);
  const diaMarcacao = diaLisboa(marcacao.inicio);
  const vespera = somarDias(diaMarcacao, -1);
  const certo = somarDias(diaMarcacao, -dias);
  if (!marcacao.criadaEm) return certo;
  const horasDeAntecedencia = (paraData(marcacao.inicio).getTime() - paraData(marcacao.criadaEm).getTime()) / 3600000;
  if (horasDeAntecedencia < HORAS_SEM_LEMBRETE) return null;
  const diaCriada = diaLisboa(marcacao.criadaEm);
  if (diaCriada < certo) return certo;
  if (diaCriada < vespera) return vespera;
  return null;
}

/**
 * Em que ponto está o lembrete de uma marcação.
 * - fechada, a marcação já tem resultado ou já começou
 * - sem_lembrete, marcada há pouco, a confirmação chega
 * - cedo, ainda não é dia de lembrar
 * - primeiro, é dia (ou já passou o dia) de mandar o primeiro lembrete
 * - a_espera, lembrada, à espera da resposta
 * - segundo, lembrada antes da véspera, sem resposta, e já é véspera ou o próprio dia
 * - confirmou
 * @param {object} marcacao
 * @param {object} regra
 * @param {Date|string} [agora]
 * @returns {'fechada'|'sem_lembrete'|'cedo'|'primeiro'|'a_espera'|'segundo'|'confirmou'}
 */
export function faseDoLembrete(marcacao, regra, agora = new Date()) {
  if (marcacao.resultado) return 'fechada';
  if (paraData(marcacao.inicio).getTime() <= paraData(agora).getTime()) return 'fechada';
  const l = marcacao.lembrete ?? {};
  if (l.confirmadoEm) return 'confirmou';
  const diaHoje = hojeDe(agora);
  const vespera = somarDias(diaLisboa(marcacao.inicio), -1);
  if (l.enviadoEm) {
    const { segundo } = opcoes(regra);
    const enviadoAntesDaVespera = diaLisboa(l.enviadoEm) < vespera;
    if (segundo && enviadoAntesDaVespera && !l.segundoEm && diaHoje >= vespera) return 'segundo';
    return 'a_espera';
  }
  const dia = diaDoPrimeiroLembrete(marcacao, regra);
  if (!dia) return 'sem_lembrete';
  return diaHoje >= dia ? 'primeiro' : 'cedo';
}

/**
 * As marcações por fase, para o ecrã Lembrar. Só as que ainda não começaram e não estão fechadas.
 * Cada lista vem por ordem de início.
 * @param {object[]} marcacoes
 * @param {object} regra
 * @param {Date|string} [agora]
 * @returns {{primeiros:object[], segundos:object[], aEspera:object[], confirmadas:object[], cedo:object[]}}
 */
export function lembretesDoDia(marcacoes, regra, agora = new Date()) {
  const r = { primeiros: [], segundos: [], aEspera: [], confirmadas: [], cedo: [] };
  const ordenadas = [...marcacoes].sort((a, b) => paraData(a.inicio).getTime() - paraData(b.inicio).getTime());
  for (const m of ordenadas) {
    const fase = faseDoLembrete(m, regra, agora);
    if (fase === 'primeiro') r.primeiros.push(m);
    else if (fase === 'segundo') r.segundos.push(m);
    else if (fase === 'a_espera') r.aEspera.push(m);
    else if (fase === 'confirmou') r.confirmadas.push(m);
    else if (fase === 'cedo') r.cedo.push(m);
  }
  return r;
}

/**
 * A fila dos lembretes a mandar hoje, pela ordem em que a dona os manda, a marcação mais próxima
 * primeiro. Cada entrada diz se é o primeiro lembrete ou o segundo (a quem não respondeu).
 * @param {object[]} marcacoes
 * @param {object} regra
 * @param {Date|string} [agora]
 * @returns {{marcacao:object, qual:'primeiro'|'segundo'}[]}
 */
export function filaDeLembretes(marcacoes, regra, agora = new Date()) {
  const { primeiros, segundos } = lembretesDoDia(marcacoes, regra, agora);
  return [
    ...segundos.map((marcacao) => ({ marcacao, qual: 'segundo' })),
    ...primeiros.map((marcacao) => ({ marcacao, qual: 'primeiro' })),
  ].sort((a, b) => paraData(a.marcacao.inicio).getTime() - paraData(b.marcacao.inicio).getTime());
}

/** Quantos lembretes a dona tem para mandar hoje (primeiros e segundos). */
export function lembretesPorMandar(marcacoes, regra, agora = new Date()) {
  const { primeiros, segundos } = lembretesDoDia(marcacoes, regra, agora);
  return primeiros.length + segundos.length;
}

/**
 * Diz se, com esta regra, o primeiro lembrete chega a tempo de a pessoa desmarcar dentro do prazo.
 * Conta um lembrete às 18h00 para uma marcação ao meio-dia, com 6 horas de folga para ler e responder.
 * Com 24 horas para desmarcar e o lembrete na véspera, não chega. Com 12 horas, chega.
 * @param {object} regra
 * @returns {boolean}
 */
export function lembreteChegaATempo(regra) {
  const { dias, horasAviso } = opcoes(regra);
  const horasEntreLembreteEMarcacao = dias * 24 - HORAS_DO_LEMBRETE_AO_MEIO_DIA;
  return horasEntreLembreteEMarcacao - horasAviso >= FOLGA_ANTES_DO_PRAZO_H;
}

/**
 * Os dias antes que chegam a tempo para estas horas de aviso, o mínimo que cumpre lembreteChegaATempo.
 * Para 12 horas é a véspera, para 24 horas são 2 dias, para 48 horas são 3.
 * @param {number} horasAviso
 * @returns {number}
 */
export function diasAntesRecomendados(horasAviso) {
  for (let d = 1; d <= LEMBRAR_DIAS_ANTES_MAXIMO; d += 1) {
    if (lembreteChegaATempo({ lembrarDiasAntes: d, horasAviso })) return d;
  }
  return LEMBRAR_DIAS_ANTES_MAXIMO;
}

/**
 * Diz se o prazo para desmarcar já passou neste momento (lembrete mandado tarde).
 * @param {object} marcacao
 * @param {object} regra
 * @param {Date|string} [agora]
 */
export function prazoParaDesmarcarPassou(marcacao, regra, agora = new Date()) {
  return paraData(agora).getTime() >= limiteParaDesmarcar(marcacao, regra).getTime();
}

/** Texto curto de quando sai o primeiro lembrete, para a ficha e para a lista. "lembrar quinta-feira" */
export function quandoLembrar(marcacao, regra, agora = new Date()) {
  const dia = diaDoPrimeiroLembrete(marcacao, regra);
  if (!dia) return null;
  const dif = diasEntre(hojeDe(agora), dia);
  return { dia, emDias: dif };
}
