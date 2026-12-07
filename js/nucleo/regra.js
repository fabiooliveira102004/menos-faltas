// Autor: Fábio Daniel Araújo Oliveira
// A regra de faltas. Decide se se pede sinal e porquê (com o sinal que passa de uma marcação
// desmarcada a tempo e o limite das 3 horas), calcula o valor (arredondado ao euro, mínimo 5 €),
// vê se uma desmarcação foi a tempo ou em cima da hora, calcula o prazo do sinal e gera a
// descrição que a pessoa põe no MB WAY. Os motivos são curtos e neutros, servem a qualquer
// negócio (quem marca pode ser cliente, aluno ou paciente) e aparecem na Nova marcação e na ficha.

import {
  paraData, somarHoras, formatarDiaCurto, formatarHora, isoLisboa, partesLisboa, diaLisboa, somarDias, dataDeLisboa, MESES,
} from './datas.js';
import { formatarEuros } from './contas.js';

/** Valores que a configuração propõe. */
export const REGRA_PADRAO = Object.freeze({
  sinalTipo: 'fixo',
  sinalValor: 1000,
  pedirA: 'novas_e_faltosas',
  horasAviso: 24,
  prazoSinalHoras: 24,
  inicio: null,
  marcacoesAntes: 0,
  nivel: 2,
  // O primeiro lembrete sai tantos dias antes, e na véspera vai um segundo a quem não respondeu.
  lembrarDiasAntes: 2,
  segundoLembrete: true,
});

export const SINAL_TIPOS = ['fixo', 'percentagem'];
export const PEDIR_A = ['novas_e_faltosas', 'todas', 'ninguem'];
export const NIVEIS = [1, 2, 3];

/** Sinal mínimo, 5 €. */
export const SINAL_MINIMO_CENT = 500;

// O prazo do sinal nunca passa de duas horas antes da marcação, e dá sempre pelo menos uma hora.
const FOLGA_ANTES_DA_MARCACAO_H = 2;
const PRAZO_MINIMO_H = 1;
// O prazo cai sempre na hora certa ou na meia hora, e de noite (depois das 22h00 e antes das 9h00)
// passa para as 22h00 da noite anterior, para a dona não ter de ver o banco de madrugada.
const MEIA_HORA_MS = 30 * 60 * 1000;
const ULTIMA_HORA_DA_NOITE = '22:00';
const PRIMEIRA_HORA_DA_MANHA = 9;
/** Abaixo destas horas entre o pedido e o prazo, a app avisa a dona de que o prazo é curto. */
export const PRAZO_CURTO_H = 3;
/**
 * Abaixo destas horas até à marcação não se pede sinal, porque não haveria prazo. O prazo acaba
 * duas horas antes da marcação e dura pelo menos uma hora.
 */
export const HORAS_MINIMAS_PARA_SINAL = FOLGA_ANTES_DA_MARCACAO_H + PRAZO_MINIMO_H;

// Letras e algarismos que não se confundem ao ler (sem 0/O, 1/I/L, 2/Z, 5/S, 8/B).
const ALFABETO_REF = 'ACDEFGHJKMNPQRTUVWXY34679';

/**
 * Valor do sinal para um serviço. Fixo (cêntimos) ou percentagem do preço, arredondado
 * ao euro, nunca abaixo de 5 € nem acima do preço do serviço.
 * @param {object} regra
 * @param {number} precoCent
 * @returns {number} cêntimos
 */
export function valorDoSinal(regra, precoCent) {
  const r = { ...REGRA_PADRAO, ...regra };
  const bruto = r.sinalTipo === 'percentagem'
    ? (Math.max(0, precoCent) * Number(r.sinalValor)) / 100
    : Number(r.sinalValor);
  let valor = Math.round(bruto / 100) * 100;
  valor = Math.max(SINAL_MINIMO_CENT, valor);
  if (precoCent > 0) valor = Math.min(valor, precoCent);
  return valor;
}

/**
 * O que se sabe de uma cliente pelas marcações e perdas guardadas.
 * As vindas e as faltas calculam-se, não se guardam.
 * @param {string} clienteId
 * @param {object[]} marcacoes
 * @param {object[]} [perdas]
 * @returns {{vindas:number, faltas:number, desmarcacoesTarde:number, nova:boolean, faltosa:boolean,
 *   ultimaFalta: {data:string, tipo:'faltou'|'desmarcou_tarde'}|null}}
 */
export function historicoCliente(clienteId, marcacoes = [], perdas = []) {
  const suas = marcacoes.filter((m) => m.clienteId === clienteId);
  const vindas = suas.filter((m) => m.resultado === 'veio').length;

  // Faltas pelas perdas e pelas marcações, sem contar duas vezes a mesma marcação.
  const ocorrencias = new Map();
  for (const m of suas) {
    if (m.resultado === 'faltou' || m.resultado === 'desmarcou_tarde') {
      ocorrencias.set(`m:${m.id}`, { data: m.inicio, tipo: m.resultado });
    }
  }
  for (const p of perdas) {
    if (p.clienteId !== clienteId) continue;
    const chave = p.marcacaoId ? `m:${p.marcacaoId}` : `p:${p.id}`;
    if (!ocorrencias.has(chave)) ocorrencias.set(chave, { data: p.data, tipo: p.tipo });
  }
  const lista = [...ocorrencias.values()]
    .sort((a, b) => paraData(a.data).getTime() - paraData(b.data).getTime());

  return {
    vindas,
    faltas: lista.filter((o) => o.tipo === 'faltou').length,
    desmarcacoesTarde: lista.filter((o) => o.tipo === 'desmarcou_tarde').length,
    nova: vindas === 0,
    faltosa: lista.length > 0,
    ultimaFalta: lista.length > 0 ? lista[lista.length - 1] : null,
  };
}

function motivoDaFalta(ultima) {
  const dia = formatarDiaCurto(ultima.data);
  return ultima.tipo === 'faltou' ? `faltou a ${dia}` : `desmarcou em cima da hora a ${dia}`;
}

const porInicio = (a, b) => paraData(a.inicio).getTime() - paraData(b.inicio).getTime();

/**
 * Sinal pago numa marcação desmarcada a tempo que ainda não passou para outra.
 * Fica para a próxima marcação da mesma cliente, que o recebe com a mesma ref.
 * @param {string|null|undefined} clienteId
 * @param {object[]} marcacoes
 * @returns {object|null} a marcação desmarcada com o sinal (a mais recente, se houver várias)
 */
export function sinalPorUsar(clienteId, marcacoes = []) {
  if (!clienteId) return null;
  const usadas = new Set(marcacoes
    .filter((m) => m.clienteId === clienteId && m.resultado !== 'desmarcou_a_tempo' && m.sinal?.ref)
    .map((m) => m.sinal.ref));
  return marcacoes
    .filter((m) => m.clienteId === clienteId && m.resultado === 'desmarcou_a_tempo'
      && m.sinal?.estado === 'recebido' && m.sinal.valorCent > 0 && !usadas.has(m.sinal.ref))
    .sort(porInicio)
    .at(-1) ?? null;
}

/**
 * Decide se esta marcação pede sinal e porquê.
 * - Um sinal pago numa marcação desmarcada a tempo passa para esta (vem em transitado), em
 *   qualquer regra, porque o dinheiro já está com a dona.
 * - Com inicio, uma marcação daqui a menos de HORAS_MINIMAS_PARA_SINAL horas não pede sinal,
 *   porque não haveria prazo para ele chegar.
 * @param {object} p
 * @param {object|null} p.cliente quem marca (null ou sem id é a primeira vez)
 * @param {object} p.regra
 * @param {number} p.precoCent preço do serviço escolhido
 * @param {object[]} [p.marcacoes] todas as marcações guardadas
 * @param {object[]} [p.perdas] todas as perdas guardadas
 * @param {Date|string|null} [p.inicio] início da marcação nova, para o limite das 3 horas
 * @param {Date|string} [p.agora]
 * @returns {{pedir:boolean, valorCent:number, motivo:string, texto:string, transitado?:object}}
 *   motivo curto ("primeira vez") e texto para a letra grande ("Pedir adiantamento de 10 €, primeira vez"),
 *   transitado é a marcação desmarcada de onde vem o sinal
 */
export function decidirSinal({ cliente, regra, precoCent, marcacoes = [], perdas = [], inicio = null, agora = new Date() }) {
  const r = { ...REGRA_PADRAO, ...regra };

  const anterior = sinalPorUsar(cliente?.id, marcacoes);
  if (anterior) {
    const quando = anterior.sinal.recebidoEm ? ` a ${formatarDiaCurto(anterior.sinal.recebidoEm)}` : '';
    return {
      pedir: false,
      valorCent: 0,
      motivo: 'adiantamento já pago',
      texto: `Adiantamento já pago, ${formatarEuros(anterior.sinal.valorCent)} recebidos${quando}, de uma marcação desmarcada a tempo`,
      transitado: anterior,
    };
  }

  const decisao = decisaoDaRegra({ cliente, r, precoCent, marcacoes, perdas });
  if (decisao.pedir && inicio) {
    const horas = (paraData(inicio).getTime() - paraData(agora).getTime()) / 3600000;
    if (horas < HORAS_MINIMAS_PARA_SINAL) {
      return {
        pedir: false,
        valorCent: 0,
        motivo: 'marcação muito perto',
        texto: `Sem adiantamento, a marcação é daqui a menos de ${HORAS_MINIMAS_PARA_SINAL} horas e o adiantamento não chegava a tempo`,
      };
    }
  }
  return decisao;
}

// A regra pura, sem o sinal que transita nem o limite das horas.
function decisaoDaRegra({ cliente, r, precoCent, marcacoes, perdas }) {
  const valorCent = valorDoSinal(r, precoCent);
  const sim = (motivo) => ({ pedir: true, valorCent, motivo, texto: `Pedir adiantamento de ${formatarEuros(valorCent)}, ${motivo}` });
  const nao = (motivo) => ({ pedir: false, valorCent: 0, motivo, texto: `Sem adiantamento, ${motivo}` });

  if (r.pedirA === 'ninguem') return nao('a regra não pede adiantamento');
  if (cliente?.deConfianca) return nao('de confiança');

  const hist = cliente?.id
    ? historicoCliente(cliente.id, marcacoes, perdas)
    : { nova: true, faltosa: false, ultimaFalta: null };

  if (hist.faltosa) return sim(motivoDaFalta(hist.ultimaFalta));
  if (hist.nova) return sim('primeira vez');
  if (r.pedirA === 'todas') return sim('a regra pede adiantamento a toda a gente');
  return nao('já veio e nunca faltou');
}

/**
 * A regra volta a pedir adiantamento a esta pessoa da próxima vez? Não com a regra Ninguém nem a
 * quem é de confiança. Serve para as respostas a quem desmarca não prometerem um adiantamento que não vem.
 * @param {object} [regra]
 * @param {object|null} [cliente]
 */
export function pedeSinalNaProxima(regra, cliente) {
  const r = { ...REGRA_PADRAO, ...regra };
  return r.pedirA !== 'ninguem' && !cliente?.deConfianca;
}

/**
 * A desmarcação foi a tempo? Avisar exatamente horasAviso antes ainda conta como a tempo.
 * @param {Date|string} inicioMarcacao
 * @param {Date|string} momentoDoAviso
 * @param {number} [horasAviso]
 * @returns {boolean}
 */
export function desmarcacaoATempo(inicioMarcacao, momentoDoAviso, horasAviso = REGRA_PADRAO.horasAviso) {
  const antecedencia = paraData(inicioMarcacao).getTime() - paraData(momentoDoAviso).getTime();
  return antecedencia >= horasAviso * 60 * 60 * 1000;
}

/**
 * Resultado a gravar numa desmarcação, "desmarcou_a_tempo" ou "desmarcou_tarde".
 */
export function resultadoDaDesmarcacao(inicioMarcacao, momentoDoAviso, horasAviso = REGRA_PADRAO.horasAviso) {
  return desmarcacaoATempo(inicioMarcacao, momentoDoAviso, horasAviso) ? 'desmarcou_a_tempo' : 'desmarcou_tarde';
}

/**
 * Prazo para a cliente enviar o sinal. É o pedido mais prazoSinalHoras, mas nunca
 * depois de duas horas antes da marcação, e nunca menos de uma hora depois do pedido.
 * Arredonda à meia hora (para baixo, e para cima no mínimo de uma hora) e, se cair de noite,
 * passa para as 22h00 da noite anterior, desde que ainda dê pelo menos uma hora.
 * @param {{inicio:string, sinal:{pedidoEm:string|null}}} marcacao
 * @param {object} regra
 * @returns {Date|null} null se o sinal ainda não foi pedido
 */
export function prazoDoSinal(marcacao, regra) {
  const pedidoEm = marcacao?.sinal?.pedidoEm;
  if (!pedidoEm) return null;
  const horas = { ...REGRA_PADRAO, ...regra }.prazoSinalHoras;
  const pedido = paraData(pedidoEm).getTime();
  const minimo = Math.ceil(somarHoras(pedido, PRAZO_MINIMO_H).getTime() / MEIA_HORA_MS) * MEIA_HORA_MS;
  let prazo = Math.min(
    somarHoras(pedido, horas).getTime(),
    somarHoras(marcacao.inicio, -FOLGA_ANTES_DA_MARCACAO_H).getTime(),
  );
  prazo = Math.floor(prazo / MEIA_HORA_MS) * MEIA_HORA_MS;

  const p = partesLisboa(prazo);
  const depoisDasDez = p.hora > 22 || (p.hora === 22 && p.minuto > 0);
  if (depoisDasDez || p.hora < PRIMEIRA_HORA_DA_MANHA) {
    // A noite vai das 22h00 de um dia às 9h00 do seguinte. Fica a ponta mais perto que ainda sirva.
    const diaDaNoite = p.hora < PRIMEIRA_HORA_DA_MANHA ? somarDias(diaLisboa(prazo), -1) : diaLisboa(prazo);
    const daNoite = dataDeLisboa(diaDaNoite, ULTIMA_HORA_DA_NOITE).getTime();
    const daManha = dataDeLisboa(somarDias(diaDaNoite, 1), `${PRIMEIRA_HORA_DA_MANHA}:00`).getTime();
    const limite = somarHoras(marcacao.inicio, -FOLGA_ANTES_DA_MARCACAO_H).getTime();
    const opcoes = [];
    if (daNoite >= minimo) opcoes.push(daNoite);
    if (daManha <= limite) opcoes.push(daManha);
    if (opcoes.length) prazo = opcoes.sort((a, b) => Math.abs(a - prazo) - Math.abs(b - prazo))[0];
  }
  return new Date(Math.max(prazo, minimo));
}

/**
 * Diz se o prazo do sinal é curto (menos de PRAZO_CURTO_H horas depois do pedido),
 * para a app o dizer à dona em letra grande.
 */
export function prazoCurto(marcacao, regra) {
  const prazo = prazoDoSinal(marcacao, regra);
  if (!prazo) return false;
  return prazo.getTime() - paraData(marcacao.sinal.pedidoEm).getTime() < PRAZO_CURTO_H * 3600000;
}

/** Diz se o sinal pedido já passou do prazo sem chegar. */
export function sinalAtrasado(marcacao, regra, agora = new Date()) {
  if (marcacao?.sinal?.estado !== 'pedido' || marcacao.resultado) return false;
  const prazo = prazoDoSinal(marcacao, regra);
  return prazo !== null && paraData(agora).getTime() > prazo.getTime();
}

/**
 * Estado simples do lembrete, para as etiquetas. As fases com dias estão em lembretes.js.
 * @returns {'por_lembrar'|'lembrada'|'confirmou'}
 */
export function estadoLembrete(marcacao) {
  if (marcacao?.lembrete?.confirmadoEm) return 'confirmou';
  if (marcacao?.lembrete?.enviadoEm) return 'lembrada';
  return 'por_lembrar';
}

/**
 * Descrição para a cliente pôr no MB WAY, que a dona reconhece no extrato, "Carla 7 dez".
 * Se já existir, junta a hora, "Carla 7 dez 15h00", e depois um número, "Carla 7 dez 15h00 2".
 * @param {string} nome nome da cliente
 * @param {Date|string} inicio início da marcação
 * @param {Iterable<string>} [existentes] descrições já usadas
 * @returns {string}
 */
export function refDaMarcacao(nome, inicio, existentes = []) {
  const usadas = new Set(existentes);
  const palavra = String(nome ?? '').trim().split(/\s+/)[0] || 'cliente';
  const primeiro = palavra.replace(/^./, (c) => c.toUpperCase());
  const p = partesLisboa(inicio);
  const base = `${primeiro} ${p.dia} ${MESES[p.mes - 1].slice(0, 3)}`;
  if (!usadas.has(base)) return base;
  const comHora = `${base} ${formatarHora(inicio)}`;
  if (!usadas.has(comHora)) return comHora;
  for (let i = 2; ; i += 1) {
    const r = `${comHora} ${i}`;
    if (!usadas.has(r)) return r;
  }
}

/**
 * Referência curta e aleatória, por exemplo "MF-K7F3". A app usa refDaMarcacao, que a dona
 * reconhece melhor no extrato. Esta fica para quem não tiver o nome nem o dia.
 * @param {object} [opcoes]
 * @param {Iterable<string>} [opcoes.existentes] referências já usadas, para não repetir
 * @param {() => number} [opcoes.aleatorio] número entre 0 e 1 (para os testes)
 * @returns {string}
 */
export function gerarRef({ existentes = [], aleatorio } = {}) {
  const usadas = new Set(existentes);
  const sorte = aleatorio ?? (() => {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return buf[0] / 2 ** 32;
  });
  for (let tentativa = 0; tentativa < 1000; tentativa += 1) {
    let codigo = '';
    for (let i = 0; i < 4; i += 1) codigo += ALFABETO_REF[Math.floor(sorte() * ALFABETO_REF.length)];
    const ref = `MF-${codigo}`;
    if (!usadas.has(ref)) return ref;
  }
  throw new Error('Não foi possível gerar uma referência nova.');
}

/** Verifica o formato de uma referência aleatória ("MF-K7F3"), não o de refDaMarcacao. */
export function refValida(ref) {
  return new RegExp(`^MF-[${ALFABETO_REF}]{4}$`).test(String(ref));
}

/**
 * Estado do sinal ao criar uma marcação, já com o valor e a referência quando se pede.
 * Com decisao.transitado, o sinal da marcação desmarcada passa para esta como recebido, com a
 * mesma ref e sem pedidoEm nem recebidoEm, para não contar duas vezes nos sinais recebidos.
 * @param {object} p
 * @param {{pedir:boolean, valorCent:number, transitado?:object}} p.decisao resultado de decidirSinal
 * @param {boolean} [p.dispensar] a dona dispensou o sinal desta vez
 * @param {Date|string} [p.agora]
 * @param {string|null} [p.ref] descrição do MB WAY já escolhida (refDaMarcacao), senão gera-se uma
 * @param {Iterable<string>} [p.refsExistentes]
 */
export function sinalInicial({ decisao, dispensar = false, agora = new Date(), ref = null, refsExistentes = [] }) {
  const t = decisao?.transitado?.sinal;
  if (t) return { estado: 'recebido', valorCent: t.valorCent, pedidoEm: null, recebidoEm: null, ref: t.ref ?? null };
  if (!decisao?.pedir) return { estado: 'nao_pedido', valorCent: 0, pedidoEm: null, recebidoEm: null, ref: null };
  if (dispensar) return { estado: 'dispensado', valorCent: decisao.valorCent, pedidoEm: null, recebidoEm: null, ref: null };
  return {
    estado: 'pedido',
    valorCent: decisao.valorCent,
    pedidoEm: isoLisboa(agora),
    recebidoEm: null,
    ref: ref || gerarRef({ existentes: refsExistentes }),
  };
}
