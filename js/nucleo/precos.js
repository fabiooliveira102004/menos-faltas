// Autor: Fábio Daniel Araújo Oliveira
// Os preços de cada serviço. Um serviço pode ter vários preços com nome (Normal, Habitual, Estudante,
// Pack de 5), o primeiro é o principal e fica também em servico.precoCent, para quem só precisa de um.
// A marcação guarda o preço escolhido (precoCent) e o nome dele (precoNome, null quando a dona escreveu
// outro valor). A app propõe o que a pessoa pagou da última vez, com a data à vista, e a dona escolhe.

import { paraData, formatarDiaCurto, haQuantoTempo } from './datas.js';
import { formatarEuros } from './contas.js';
import { SITIO_CASA, variosSitios, sitioDaMarcacao } from './sitios.js';
import { artigoDoNome, primeiroNome, sitioComPreposicao } from './mensagens.js';

/** O nome do preço que um serviço com um preço só tem, e que a migração dá ao preço de antes. */
export const PRECO_NORMAL = 'Normal';
/** No máximo tantos preços por serviço, para caberem como escolhas na marcação. */
export const PRECOS_MAXIMOS = 8;
export const NOME_DO_PRECO_MAXIMO = 30;
/** O mesmo limite dos serviços (validarServico), 1000 €. */
export const PRECO_MAXIMO_CENT = 100000;

// Resultados que não contam como "a última vez" (a hora não chegou a ser dela).
const NAO_CONTAM = new Set(['desmarcou_a_tempo', 'libertada']);

const semAcentos = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Dois nomes de preço são o mesmo, sem contar acentos, maiúsculas nem espaços a mais. */
export function mesmoNomeDePreco(a, b) {
  return semAcentos(a) !== '' && semAcentos(a) === semAcentos(b);
}

/**
 * Os preços de um serviço, [{ nome, precoCent }], o principal primeiro. Um serviço antigo, sem
 * lista, tem só o Normal com o preço dele.
 * @param {{precoCent:number, precos?:{nome:string, precoCent:number}[]}} servico
 */
export function precosDoServico(servico) {
  if (Array.isArray(servico?.precos) && servico.precos.length) return servico.precos;
  return [{ nome: PRECO_NORMAL, precoCent: Math.max(0, Math.round(servico?.precoCent ?? 0)) }];
}

/** O serviço tem mais do que um preço? Só então a marcação mostra as escolhas de preço. */
export function temVariosPrecos(servico) {
  return precosDoServico(servico).length > 1;
}

/**
 * O serviço com a lista de preços completa e o preço principal igual ao primeiro. Para serviços
 * antigos e rascunhos guardados antes dos preços com nome.
 */
export function normalizarServico(servico) {
  const precos = precosDoServico(servico).map((p) => ({ nome: String(p.nome ?? '').trim() || PRECO_NORMAL, precoCent: Math.round(p.precoCent) }));
  return { ...servico, precoCent: precos[0].precoCent, precos };
}

/**
 * Muda um serviço sem desacertar os preços. Com precos troca a lista toda. Só com precoCent muda o
 * preço principal (o primeiro), como faz a folha do serviço que tem um campo de preço só.
 * @param {object} servico
 * @param {{nome?:string, precoCent?:number, duracaoMin?:number, precos?:{nome:string, precoCent:number}[]}} mudancas
 * @returns {object} serviço novo
 */
export function atualizarServico(servico, { nome, precoCent, duracaoMin, precos } = {}) {
  let lista = (precos ?? precosDoServico(servico)).map((p) => ({ nome: String(p.nome ?? '').trim(), precoCent: Math.round(p.precoCent) }));
  if (!precos && Number.isFinite(precoCent)) lista = [{ ...lista[0], precoCent: Math.round(precoCent) }, ...lista.slice(1)];
  const novo = { ...servico, precos: lista, precoCent: lista[0].precoCent };
  if (nome !== undefined) novo.nome = String(nome).trim();
  if (duracaoMin !== undefined) novo.duracaoMin = Math.round(duracaoMin);
  return novo;
}

/**
 * Valida a lista de preços escrita pela dona. Os preços já vêm em cêntimos (centimosDeTexto na app).
 * @param {{nome:string, precoCent:number|null}[]} lista
 * @returns {{ok:boolean, erros:{indice:number, campo:'nome'|'preco'|'lista', texto:string}[], precos:{nome:string, precoCent:number}[]}}
 *   indice -1 nos erros da lista inteira
 */
export function validarPrecos(lista) {
  const erros = [];
  const precos = (Array.isArray(lista) ? lista : []).map((p) => ({ nome: String(p?.nome ?? '').trim(), precoCent: p?.precoCent }));
  if (!precos.length) erros.push({ indice: -1, campo: 'lista', texto: 'Acrescente pelo menos um preço.' });
  if (precos.length > PRECOS_MAXIMOS) erros.push({ indice: -1, campo: 'lista', texto: `No máximo ${PRECOS_MAXIMOS} preços por serviço.` });
  precos.forEach((p, i) => {
    if (!p.nome) erros.push({ indice: i, campo: 'nome', texto: 'Escreva o nome do preço, por exemplo Normal ou Habitual.' });
    else if (p.nome.length > NOME_DO_PRECO_MAXIMO) erros.push({ indice: i, campo: 'nome', texto: 'O nome é comprido demais.' });
    else if (precos.slice(0, i).some((q) => mesmoNomeDePreco(q.nome, p.nome))) erros.push({ indice: i, campo: 'nome', texto: 'Já há um preço com este nome.' });
    if (!Number.isInteger(p.precoCent) || p.precoCent <= 0) erros.push({ indice: i, campo: 'preco', texto: 'Escreva o preço em euros, por exemplo 35.' });
    else if (p.precoCent > PRECO_MAXIMO_CENT) erros.push({ indice: i, campo: 'preco', texto: 'O preço parece alto demais.' });
  });
  return { ok: erros.length === 0, erros, precos };
}

/** O preço com este nome no serviço, ou null. */
export function precoPorNome(servico, nome) {
  if (!nome) return null;
  return precosDoServico(servico).find((p) => mesmoNomeDePreco(p.nome, nome)) ?? null;
}

/**
 * A última marcação de uma pessoa, a mais recente que já começou, sem as desmarcadas a tempo nem
 * as libertadas. Sem nenhuma, a próxima que já está marcada. Com servicoId, só desse serviço.
 * @param {object} p
 * @param {string|null} p.clienteId
 * @param {object[]} p.marcacoes
 * @param {string|null} [p.servicoId]
 * @param {Date|string} [p.agora]
 * @returns {object|null}
 */
export function ultimaMarcacao({ clienteId, marcacoes = [], servicoId = null, agora = new Date() }) {
  if (!clienteId) return null;
  const t = paraData(agora).getTime();
  const dela = marcacoes.filter((m) => m.clienteId === clienteId && (!servicoId || m.servicoId === servicoId) && !NAO_CONTAM.has(m.resultado));
  const passadas = dela.filter((m) => paraData(m.inicio).getTime() <= t).sort((a, b) => paraData(b.inicio) - paraData(a.inicio));
  if (passadas.length) return passadas[0];
  return dela.sort((a, b) => paraData(a.inicio) - paraData(b.inicio))[0] ?? null;
}

/**
 * O preço que a Nova marcação propõe. O que a pessoa pagou da última vez neste serviço (pelo nome,
 * com o valor de hoje desse preço, ou o mesmo valor se foi outro valor ou se o nome já não existe),
 * e sem marcações o preço principal. A app não decide sozinha se passou muito tempo, mostra a data.
 * Um outro valor de 0 € (uma aula experimental grátis) não se propõe outra vez. Fica o principal,
 * e ultima continua a ser essa marcação, para a frase da última vez.
 * @param {object} p
 * @param {object} p.servico
 * @param {string|null} [p.clienteId]
 * @param {object[]} [p.marcacoes]
 * @param {Date|string} [p.agora]
 * @returns {{nome:string|null, precoCent:number, motivo:'ultima'|'principal', diferente:boolean, ultima:object|null}}
 *   nome null quer dizer outro valor. diferente diz se não é o preço principal.
 */
export function precoProposto({ servico, clienteId = null, marcacoes = [], agora = new Date() }) {
  const principal = precosDoServico(servico)[0];
  const ultima = ultimaMarcacao({ clienteId, marcacoes, servicoId: servico?.id, agora });
  let escolha = { nome: principal.nome, precoCent: principal.precoCent, motivo: 'principal' };
  if (ultima) {
    const comNome = precoPorNome(servico, ultima.precoNome);
    if (comNome) escolha = { nome: comNome.nome, precoCent: comNome.precoCent, motivo: 'ultima' };
    else if (ultima.precoCent > 0) escolha = { nome: null, precoCent: ultima.precoCent, motivo: 'ultima' };
  }
  const diferente = !(escolha.nome !== null && mesmoNomeDePreco(escolha.nome, principal.nome));
  return { ...escolha, diferente, ultima };
}

/**
 * "Última vez a 10 de dezembro, há 11 dias, em Guimarães", para pôr por baixo do nome na Nova
 * marcação. O sítio só aparece com mais de um sítio, ou quando foi em casa da pessoa. Uma marcação
 * que ainda não aconteceu dá "Já marcada para 20 de dezembro".
 * @param {object} p
 * @param {object|null} p.marcacao de ultimaMarcacao
 * @param {object} [p.espaco]
 * @param {Date|string} [p.agora]
 */
export function textoDaUltimaVez({ marcacao, espaco = null, agora = new Date() }) {
  if (!marcacao) return '';
  const passou = paraData(marcacao.inicio).getTime() <= paraData(agora).getTime();
  let texto = passou
    ? `Última vez a ${formatarDiaCurto(marcacao.inicio)}, ${haQuantoTempo(marcacao.inicio, agora)}`
    : `Já marcada para ${formatarDiaCurto(marcacao.inicio)}`;
  if (marcacao.sitioId === SITIO_CASA) texto += ', em casa';
  else if (variosSitios(espaco)) {
    const sitio = sitioDaMarcacao(marcacao, espaco);
    if (sitio?.nome) texto += `, ${sitioComPreposicao('em', sitio)}`;
  }
  return texto;
}

/**
 * A explicação por baixo do preço quando a app propõe outro que não o principal. "Proposto porque o
 * Pedro pagou o preço Habitual da última vez. Se passou muito tempo, toque em Normal." Vazio quando
 * propõe o principal.
 * @param {object} p
 * @param {ReturnType<typeof precoProposto>} p.proposta
 * @param {{nome:string, artigo?:string|null}|null} p.cliente
 * @param {object} p.servico
 */
export function textoDoPrecoProposto({ proposta, cliente, servico }) {
  if (!proposta || proposta.motivo !== 'ultima' || !proposta.diferente) return '';
  const nome = primeiroNome(cliente?.nome);
  const quem = nome ? `${artigoDoNome(cliente)} ${nome}` : 'esta pessoa';
  const oQue = proposta.nome ? `o preço ${proposta.nome}` : formatarEuros(proposta.precoCent);
  const principal = precosDoServico(servico)[0];
  return `Proposto porque ${quem} pagou ${oQue} da última vez. Se passou muito tempo, toque em ${principal.nome}.`;
}
