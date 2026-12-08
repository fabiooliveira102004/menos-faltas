// Autor: Fábio Daniel Araújo Oliveira
// Datas na hora de Lisboa, formatadas em português de Portugal ("sábado, 12 de dezembro",
// "15h30", nunca "15:30"), mais os cálculos de dias e dos períodos de 4 semanas.
//
// Convenções do projeto
// - Um dia é texto "AAAA-MM-DD" (dia de calendário em Lisboa).
// - Um momento é texto ISO com o desvio de Lisboa, "2026-12-07T09:30:00+00:00".
// - Todas as funções aceitam Date, texto ISO, texto "AAAA-MM-DD" ou milissegundos.

export const FUSO = 'Europe/Lisbon';

export const DIAS_DA_SEMANA = [
  'domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado',
];

export const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

/** Duração de cada período de comparação (antes e depois da regra), em dias. */
export const DIAS_DO_PERIODO = 28;

const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;
const SO_DIA = /^(\d{4})-(\d{2})-(\d{2})$/;

const formatador = new Intl.DateTimeFormat('en-GB', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const dois = (n) => String(n).padStart(2, '0');

/**
 * Converte qualquer entrada aceite num Date. "AAAA-MM-DD" é a meia-noite desse dia em Lisboa.
 * @param {Date|string|number} valor
 * @returns {Date}
 */
export function paraData(valor) {
  if (valor instanceof Date) return new Date(valor.getTime());
  if (typeof valor === 'number') return new Date(valor);
  if (typeof valor === 'string') {
    if (SO_DIA.test(valor)) return dataDeLisboa(valor, '00:00');
    const d = new Date(valor);
    if (!Number.isNaN(d.getTime())) return d;
  }
  throw new TypeError(`Data inválida: ${String(valor)}`);
}

/**
 * Diz se o valor é uma data que se consegue ler.
 * @param {unknown} valor
 * @returns {boolean}
 */
export function dataValida(valor) {
  try {
    return !Number.isNaN(paraData(/** @type {any} */ (valor)).getTime());
  } catch {
    return false;
  }
}

/**
 * Partes de um momento tal como se leem num relógio em Lisboa.
 * @param {Date|string|number} valor
 * @returns {{ano:number, mes:number, dia:number, hora:number, minuto:number, segundo:number, diaSemana:number}}
 *   mes de 1 a 12, diaSemana de 0 (domingo) a 6 (sábado)
 */
export function partesLisboa(valor) {
  const d = paraData(valor);
  const p = {};
  for (const parte of formatador.formatToParts(d)) p[parte.type] = parte.value;
  const ano = Number(p.year);
  const mes = Number(p.month);
  const dia = Number(p.day);
  return {
    ano,
    mes,
    dia,
    hora: Number(p.hour),
    minuto: Number(p.minute),
    segundo: Number(p.second),
    diaSemana: new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay(),
  };
}

/**
 * Diferença entre a hora de Lisboa e UTC nesse momento, em minutos (0 no inverno, 60 no verão).
 * @param {Date|string|number} valor
 * @returns {number}
 */
export function desvioLisboaMin(valor) {
  const d = paraData(valor);
  const p = partesLisboa(d);
  const comoUtc = Date.UTC(p.ano, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo);
  const semMs = Math.floor(d.getTime() / 1000) * 1000;
  return Math.round((comoUtc - semMs) / 60000);
}

/**
 * Momento a partir de um dia e de uma hora de relógio em Lisboa.
 * @param {string} dia "AAAA-MM-DD"
 * @param {string|number} [hora] "15:30", "15h30" ou minutos desde a meia-noite
 * @returns {Date}
 */
export function dataDeLisboa(dia, hora = '00:00') {
  const m = SO_DIA.exec(dia);
  if (!m) throw new TypeError(`Dia inválido: ${String(dia)}`);
  let minutos;
  if (typeof hora === 'number') {
    minutos = hora;
  } else {
    const h = /^(\d{1,2})[:h](\d{2})$/.exec(String(hora).trim());
    if (!h) throw new TypeError(`Hora inválida: ${String(hora)}`);
    minutos = Number(h[1]) * 60 + Number(h[2]);
  }
  const palpite = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, minutos);
  // O desvio de Lisboa depende do próprio momento, por isso confirma-se duas vezes.
  const primeiro = desvioLisboaMin(new Date(palpite));
  let t = palpite - primeiro * 60000;
  const segundo = desvioLisboaMin(new Date(t));
  if (segundo !== primeiro) t = palpite - segundo * 60000;
  return new Date(t);
}

/**
 * Dia de calendário em Lisboa.
 * @param {Date|string|number} valor
 * @returns {string} "AAAA-MM-DD"
 */
export function diaLisboa(valor) {
  if (typeof valor === 'string' && SO_DIA.test(valor)) return valor;
  const p = partesLisboa(valor);
  return `${p.ano}-${dois(p.mes)}-${dois(p.dia)}`;
}

/**
 * Hora de relógio em Lisboa no formato técnico dos campos de formulário.
 * @param {Date|string|number} valor
 * @returns {string} "09:30" (não é para mostrar, para isso há formatarHora)
 */
export function horaLisboa(valor) {
  const p = partesLisboa(valor);
  return `${dois(p.hora)}:${dois(p.minuto)}`;
}

/**
 * Texto ISO com o desvio de Lisboa, o formato em que se guardam os momentos.
 * @param {Date|string|number} [valor] por omissão, agora
 * @returns {string} "2026-12-07T09:30:00+00:00"
 */
export function isoLisboa(valor = new Date()) {
  const d = paraData(valor);
  const p = partesLisboa(d);
  const desvio = desvioLisboaMin(d);
  const sinal = desvio >= 0 ? '+' : '-';
  const abs = Math.abs(desvio);
  return `${p.ano}-${dois(p.mes)}-${dois(p.dia)}T${dois(p.hora)}:${dois(p.minuto)}:${dois(p.segundo)}`
    + `${sinal}${dois(Math.floor(abs / 60))}:${dois(abs % 60)}`;
}

/**
 * Soma (ou subtrai) dias de calendário a um dia.
 * @param {string|Date|number} dia
 * @param {number} n
 * @returns {string} "AAAA-MM-DD"
 */
export function somarDias(dia, n) {
  const [a, m, d] = diaLisboa(dia).split('-').map(Number);
  const t = new Date(Date.UTC(a, m - 1, d + n));
  return `${t.getUTCFullYear()}-${dois(t.getUTCMonth() + 1)}-${dois(t.getUTCDate())}`;
}

/**
 * Dias de calendário entre dois dias (b menos a).
 * @param {string|Date|number} a
 * @param {string|Date|number} b
 * @returns {number}
 */
export function diasEntre(a, b) {
  const [a1, m1, d1] = diaLisboa(a).split('-').map(Number);
  const [a2, m2, d2] = diaLisboa(b).split('-').map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / DIA_MS);
}

/** Horas entre dois momentos (b menos a), com casas decimais. */
export function horasEntre(a, b) {
  return (paraData(b).getTime() - paraData(a).getTime()) / HORA_MS;
}

/** Soma horas a um momento. */
export function somarHoras(valor, horas) {
  return new Date(paraData(valor).getTime() + horas * HORA_MS);
}

/** Dia de hoje em Lisboa. */
export function hoje(agora = new Date()) {
  return diaLisboa(agora);
}

/** Dia de amanhã em Lisboa. */
export function amanha(agora = new Date()) {
  return somarDias(diaLisboa(agora), 1);
}

/** Dia de ontem em Lisboa. */
export function ontem(agora = new Date()) {
  return somarDias(diaLisboa(agora), -1);
}

/**
 * Meia-noite em Lisboa do dia desse momento.
 * @returns {Date}
 */
export function inicioDoDia(valor = new Date()) {
  return dataDeLisboa(diaLisboa(valor), '00:00');
}

/**
 * Próximo dia da semana a contar de amanhã (6 = sábado). Se hoje for sábado, dá o seguinte.
 * @param {number} diaSemana 0 domingo a 6 sábado
 * @returns {string} "AAAA-MM-DD"
 */
export function proximoDiaDaSemana(diaSemana, agora = new Date()) {
  const atual = partesLisboa(agora).diaSemana;
  let falta = (diaSemana - atual + 7) % 7;
  if (falta === 0) falta = 7;
  return somarDias(diaLisboa(agora), falta);
}

/** Atalho para o botão sábado da nova marcação. */
export function proximoSabado(agora = new Date()) {
  return proximoDiaDaSemana(6, agora);
}

/** Diz se dois momentos caem no mesmo dia em Lisboa. */
export function mesmoDia(a, b) {
  return diaLisboa(a) === diaLisboa(b);
}

// Formatação para mostrar e para as mensagens.

/** "sábado, 12 de dezembro" */
export function formatarDia(valor) {
  const p = partesLisboa(valor);
  return `${DIAS_DA_SEMANA[p.diaSemana]}, ${p.dia} de ${MESES[p.mes - 1]}`;
}

/** "12 de dezembro" */
export function formatarDiaCurto(valor) {
  const p = partesLisboa(valor);
  return `${p.dia} de ${MESES[p.mes - 1]}`;
}

/** "12 de dezembro de 2026" */
export function formatarDiaComAno(valor) {
  const p = partesLisboa(valor);
  return `${p.dia} de ${MESES[p.mes - 1]} de ${p.ano}`;
}

/** "15h30", "9h05", "15h00". Nunca "15:30". */
export function formatarHora(valor) {
  const p = partesLisboa(valor);
  return `${p.hora}h${dois(p.minuto)}`;
}

/** "sábado, 12 de dezembro, às 15h30" */
export function formatarDiaHora(valor) {
  return `${formatarDia(valor)}, às ${formatarHora(valor)}`;
}

/**
 * Dia relativo a hoje, para listas e prazos. "hoje", "amanhã", "ontem" ou "sábado, 12 de dezembro".
 */
export function formatarDiaRelativo(valor, agora = new Date()) {
  const dif = diasEntre(diaLisboa(agora), diaLisboa(valor));
  if (dif === 0) return 'hoje';
  if (dif === 1) return 'amanhã';
  if (dif === -1) return 'ontem';
  return formatarDia(valor);
}

/**
 * O dia numa palavra curta para listas, "hoje", "amanhã", "quarta" (até seis dias à frente)
 * ou "15 de dezembro". Nunca "quarta-feira, 9 de dezembro", que não cabe numa linha.
 */
export function formatarDiaPerto(valor, agora = new Date()) {
  const dif = diasEntre(diaLisboa(agora), diaLisboa(valor));
  if (dif === 0) return 'hoje';
  if (dif === 1) return 'amanhã';
  if (dif === -1) return 'ontem';
  if (dif > 1 && dif < 7) return DIAS_DA_SEMANA[diaDaSemana(valor)].replace('-feira', '');
  return formatarDiaCurto(valor);
}

/** Dia da semana de um dia em Lisboa, 0 ao domingo, 6 ao sábado. */
export function diaDaSemana(valor) {
  const [a, m, d] = diaLisboa(valor).split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

/** Os sete dias da semana (de segunda a domingo) que contém o dia dado. */
export function diasDaSemana(dia) {
  const segunda = somarDias(dia, -((diaDaSemana(dia) + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => somarDias(segunda, i));
}

/**
 * Prazo do pré-pagamento para a mensagem, "hoje às 21h00", "amanhã às 13h00"
 * ou "terça-feira, 8 de dezembro, às 13h00".
 */
export function formatarPrazo(prazo, agora = new Date()) {
  const relativo = formatarDiaRelativo(prazo, agora);
  if (relativo === 'hoje' || relativo === 'amanhã' || relativo === 'ontem') {
    return `${relativo} às ${formatarHora(prazo)}`;
  }
  return formatarDiaHora(prazo);
}

/**
 * Tempo que falta até um momento, em texto curto. "faltam 3 h", "faltam 40 min",
 * "passou há 2 h". Para a lista dos Pré-pagamentos.
 */
export function formatarTempoAte(momento, agora = new Date()) {
  const min = Math.round((paraData(momento).getTime() - paraData(agora).getTime()) / 60000);
  const abs = Math.abs(min);
  let quanto;
  if (abs < 60) quanto = `${abs} min`;
  else if (abs < 48 * 60) quanto = `${Math.floor(abs / 60)} h`;
  else quanto = `${Math.floor(abs / (24 * 60))} dias`;
  return min >= 0 ? `faltam ${quanto}` : `passou há ${quanto}`;
}

/**
 * Há quanto tempo foi um dia, em palavras, para a última vez de uma pessoa e as faltas antigas.
 * "hoje", "ontem", "há 5 dias", "há 1 semana", "há 11 dias", "há 3 semanas", "há 2 meses".
 * As semanas certas dizem-se em semanas até às quatro, o resto em dias até às quatro semanas,
 * depois em semanas até dois meses e daí em diante em meses.
 * @param {Date|string|number} valor
 * @param {Date|string|number} [agora]
 */
export function haQuantoTempo(valor, agora = new Date()) {
  const d = diasEntre(diaLisboa(valor), diaLisboa(agora));
  if (d <= 0) return 'hoje';
  if (d === 1) return 'ontem';
  if (d < 28 && d % 7 !== 0) return `há ${d} dias`;
  if (d < 60) {
    const semanas = Math.round(d / 7);
    return `há ${semanas} ${semanas === 1 ? 'semana' : 'semanas'}`;
  }
  const meses = Math.round(d / 30);
  return `há ${meses} ${meses === 1 ? 'mês' : 'meses'}`;
}

// Períodos de comparação.

/**
 * Os dois períodos de 4 semanas à volta do início da regra. O dia "fim" não conta (intervalo [inicio, fim)).
 * @param {string|Date} inicioRegra dia em que a regra entrou em vigor
 * @returns {{antes:{inicio:string, fim:string}, depois:{inicio:string, fim:string}}}
 */
export function periodos(inicioRegra) {
  const inicio = diaLisboa(inicioRegra);
  return {
    antes: { inicio: somarDias(inicio, -DIAS_DO_PERIODO), fim: inicio },
    depois: { inicio, fim: somarDias(inicio, DIAS_DO_PERIODO) },
  };
}

/**
 * Diz se um momento (ou dia) cai dentro de um período [inicio, fim). Sem fim, vale até sempre.
 * @param {Date|string|number} valor
 * @param {{inicio:string, fim?:string|null}} periodo
 */
export function noPeriodo(valor, periodo) {
  const dia = diaLisboa(valor);
  if (dia < periodo.inicio) return false;
  if (periodo.fim && dia >= periodo.fim) return false;
  return true;
}

/** Dias desde o início da regra até hoje (0 no próprio dia). */
export function diasDesde(dia, agora = new Date()) {
  return diasEntre(dia, diaLisboa(agora));
}
