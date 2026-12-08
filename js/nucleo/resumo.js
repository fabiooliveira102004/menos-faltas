// Autor: Fábio Daniel Araújo Oliveira
// O resumo do dia 30. A app escreve o texto para o WhatsApp do Fábio só com totais,
// sem nomes nem telefones, e termina com uma linha de código que o painel lê com lerResumo.
//
// Linha de código, versão 1
//   MF1|antes=4,12800|depois=2,4900|sinais=3,3000|inicio=2026-11-09|marcacoes=48,33|segurado=1000|dias=27
// antes e depois são "ocorrências,cêntimos perdidos" (faltas mais desmarcações em cima da hora),
// sinais é "recebidos,cêntimos" dos pré-pagamentos (o nome do campo fica, para o painel ler os resumos
// antigos). Os quatro primeiros campos são obrigatórios, os outros opcionais.

import { calcularNumeros, formatarEuros, formatarPercentagem } from './contas.js';
import { formatarDia, formatarDiaCurto } from './datas.js';

export const PREFIXO_RESUMO = 'MF1';

/**
 * Linha de código do resumo.
 * @param {ReturnType<typeof calcularNumeros>} numeros
 * @returns {string}
 */
export function linhaDoResumo(numeros) {
  const n = numeros;
  return [
    PREFIXO_RESUMO,
    `antes=${n.antes.ocorrencias},${n.antes.perdidoCent}`,
    `depois=${n.depois.ocorrencias},${n.depois.perdidoCent}`,
    `sinais=${n.depois.sinaisRecebidos},${n.depois.sinaisRecebidosCent}`,
    `inicio=${n.inicio}`,
    `marcacoes=${n.antes.marcacoes},${n.depois.marcacoes}`,
    `segurado=${n.depois.seguradoCent}`,
    `dias=${Math.max(0, n.diasDesdeInicio)}`,
  ].join('|');
}

function plural(n, um, varios) {
  return `${n} ${n === 1 ? um : varios}`;
}

function linhaDoPeriodo(t) {
  const partes = [
    plural(t.faltas, 'falta', 'faltas'),
    plural(t.desmarcacoesTarde, 'desmarcação em cima da hora', 'desmarcações em cima da hora'),
    `${formatarEuros(t.perdidoCent)} perdidos`,
  ];
  return partes.join(', ');
}

/**
 * Texto do resumo para o WhatsApp do Fábio. Só totais, sem nomes nem telefones.
 * @param {object} doc documento da dona
 * @param {Date|string} [agora]
 * @returns {string|null} null enquanto a regra não tiver dia de início
 */
export function gerarResumo(doc, agora = new Date()) {
  const n = calcularNumeros(doc, agora);
  if (!n) return null;
  const linhas = [
    'Olá Fábio. Segue o resumo do Menos Faltas.',
    n.comecou
      ? `Regra em vigor desde ${formatarDia(n.inicio)}, há ${plural(n.diasDesdeInicio, 'dia', 'dias')}.`
      : `A regra ainda não começou. Entra em vigor a ${formatarDiaCurto(n.inicio)}.`,
    `Nas quatro semanas antes, ${linhaDoPeriodo(n.antes)}.`,
    `Desde a regra, ${linhaDoPeriodo(n.depois)}, e ${formatarEuros(n.depois.seguradoCent)} em pré-pagamentos que ficaram comigo.`,
    `Pré-pagamentos recebidos, ${n.depois.sinaisRecebidos} no valor de ${formatarEuros(n.depois.sinaisRecebidosCent)}.`,
  ];
  if (n.antes.taxa !== null && n.depois.taxa !== null) {
    linhas.push(`Taxa de faltas por marcação, ${formatarPercentagem(n.antes.taxa)} antes e ${formatarPercentagem(n.depois.taxa)} depois.`);
  }
  if (n.comecou && !n.quatroSemanasPassaram) linhas.push('As quatro semanas desde a regra ainda não terminaram.');
  if (n.comecou) linhas.push(`${n.frase}.`);
  linhas.push(linhaDoResumo(n));
  return linhas.join('\n');
}

const INTEIRO = /^\d+$/;
const PAR = /^(\d+),(\d+)$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Lê a linha de código num texto colado (pode ser a mensagem inteira).
 * @param {string} texto
 * @returns {null | {
 *   versao:1, inicio:string,
 *   antes:{ocorrencias:number, perdidoCent:number},
 *   depois:{ocorrencias:number, perdidoCent:number},
 *   sinais:{recebidos:number, cent:number},
 *   marcacoes:{antes:number, depois:number}|null,
 *   seguradoCent:number|null, dias:number|null,
 *   diferencaCent:number, desceu:boolean
 * }} null se não houver linha ou se estiver estragada
 */
export function lerResumo(texto) {
  if (typeof texto !== 'string') return null;
  const linha = texto.split(/\r?\n/).map((l) => l.trim()).find((l) => l.startsWith(`${PREFIXO_RESUMO}|`));
  if (!linha) return null;

  const campos = {};
  for (const parte of linha.split('|').slice(1)) {
    const i = parte.indexOf('=');
    if (i <= 0) return null;
    const chave = parte.slice(0, i);
    if (chave in campos) return null;
    campos[chave] = parte.slice(i + 1);
  }

  const par = (v) => {
    const m = PAR.exec(v ?? '');
    return m ? [Number(m[1]), Number(m[2])] : null;
  };
  const antes = par(campos.antes);
  const depois = par(campos.depois);
  const sinais = par(campos.sinais);
  if (!antes || !depois || !sinais || !DIA.test(campos.inicio ?? '')) return null;
  const [a, m, d] = campos.inicio.split('-').map(Number);
  const data = new Date(Date.UTC(a, m - 1, d));
  if (data.getUTCMonth() !== m - 1 || data.getUTCDate() !== d) return null;

  let marcacoes = null;
  if (campos.marcacoes !== undefined) {
    const p = par(campos.marcacoes);
    if (!p) return null;
    marcacoes = { antes: p[0], depois: p[1] };
  }
  const inteiroOpcional = (v) => {
    if (v === undefined) return { ok: true, valor: null };
    return INTEIRO.test(v) ? { ok: true, valor: Number(v) } : { ok: false };
  };
  const segurado = inteiroOpcional(campos.segurado);
  const dias = inteiroOpcional(campos.dias);
  if (!segurado.ok || !dias.ok) return null;

  return {
    versao: 1,
    inicio: campos.inicio,
    antes: { ocorrencias: antes[0], perdidoCent: antes[1] },
    depois: { ocorrencias: depois[0], perdidoCent: depois[1] },
    sinais: { recebidos: sinais[0], cent: sinais[1] },
    marcacoes,
    seguradoCent: segurado.valor,
    dias: dias.valor,
    diferencaCent: antes[1] - depois[1],
    desceu: depois[1] < antes[1],
  };
}
