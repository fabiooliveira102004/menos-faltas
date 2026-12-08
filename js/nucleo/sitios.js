// Autor: Fábio Daniel Araújo Oliveira
// Onde a dona atende. O espaço tem um ou mais sítios, cada um com nome e morada, e pode ir a casa
// das pessoas. Uma marcação diz em que sítio é (sitioId), ou SITIO_CASA quando é em casa da pessoa.
// Aqui ficam os dados e as escolhas. A frase das mensagens ("na Barbearia Avenida de Guimarães,
// Rua de Santo António 45") está em mensagens.js, ondeNaMensagem.

import { novoId } from './ids.js';
import { paraData } from './datas.js';
import { areasValidas, negocioDoEspaco } from './tipos.js';

/** O sitioId de uma marcação feita em casa da pessoa. */
export const SITIO_CASA = 'casa';
/** Nome do sítio criado a partir de um espaço sem cidade. */
export const NOME_DO_PRIMEIRO_SITIO = 'Principal';
export const NOME_DO_SITIO_MAXIMO = 60;
export const MORADA_MAXIMA = 120;

/**
 * Sítio novo. artigo é opcional (o, a, os, as, ou "" sem artigo), para o «de» antes do nome nas
 * mensagens ("de Guimarães", "do Porto"). Sem ele a app adivinha.
 * @param {{nome:string, morada?:string, artigo?:string|null, ativo?:boolean, gerarId?:() => string}} p
 */
export function criarSitio({ nome, morada = '', artigo = null, ativo = true, gerarId = novoId }) {
  const s = { id: gerarId(), nome: String(nome ?? '').trim(), morada: String(morada ?? '').trim(), ativo };
  if (typeof artigo === 'string') s.artigo = artigo;
  return s;
}

/**
 * Completa o espaço com o que o modelo novo pede, sem perder nada do que lá está. As áreas
 * (os tipos de negócio), os sítios (cria o primeiro a partir da cidade, sem morada) e o ir a casa
 * das pessoas. Serve à migração e à configuração.
 * @param {object} espaco
 * @param {{gerarId?:() => string}} [opcoes]
 * @returns {object} espaço novo
 */
export function completarEspaco(espaco = {}, { gerarId = novoId } = {}) {
  const sitios = Array.isArray(espaco.sitios) && espaco.sitios.length
    ? espaco.sitios
    : [criarSitio({ nome: String(espaco.cidade ?? '').trim() || NOME_DO_PRIMEIRO_SITIO, gerarId })];
  return { ...espaco, areas: areasValidas(espaco.areas), sitios, domicilio: espaco.domicilio === true };
}

/** Os sítios em uso (um sítio já usado em marcações não se apaga, desliga-se). */
export function sitiosAtivos(espaco) {
  return (espaco?.sitios ?? []).filter((s) => s.ativo !== false);
}

/** Há mais do que um sítio em uso? Só então a marcação pergunta Onde e as listas mostram o sítio. */
export function variosSitios(espaco) {
  return sitiosAtivos(espaco).length > 1;
}

/** A pergunta Onde aparece na marcação? Com mais de um sítio ou quando a dona vai a casa das pessoas. */
export function perguntarOnde(espaco) {
  return variosSitios(espaco) || espaco?.domicilio === true;
}

/**
 * O sítio de uma marcação. Uma marcação sem sitioId (ou com um sítio que já não existe) fica no
 * primeiro sítio em uso. Em casa da pessoa devolve { casa: true }.
 * @returns {object|{casa:true}|null}
 */
export function sitioDaMarcacao(marcacao, espaco) {
  if (marcacao?.sitioId === SITIO_CASA) return { casa: true };
  const todos = espaco?.sitios ?? [];
  const proprio = marcacao?.sitioId ? todos.find((s) => s.id === marcacao.sitioId) : null;
  return proprio ?? sitiosAtivos(espaco)[0] ?? todos[0] ?? null;
}

/**
 * As escolhas de Onde para a Nova marcação, os sítios em uso e "Em casa da pessoa" quando a dona
 * vai a casa. Com um sítio só, que a dona nunca nomeou, a escolha diz o nome do espaço ("Clínica
 * Movimento") ou, sem nome, a palavra do sítio do negócio ("No consultório"). [{ valor, texto, morada }]
 */
export function opcoesDeOnde(espaco) {
  const ativos = sitiosAtivos(espaco);
  const umSo = () => {
    const nome = String(espaco?.nome ?? '').trim();
    if (nome) return nome;
    const p = negocioDoEspaco(espaco).palavras.sitio;
    return `${p.genero === 'f' ? 'Na' : 'No'} ${p.singular}`;
  };
  const opcoes = ativos.map((s) => ({ valor: s.id, texto: ativos.length === 1 ? umSo() : s.nome, morada: s.morada ?? '' }));
  if (espaco?.domicilio) opcoes.push({ valor: SITIO_CASA, texto: 'Em casa da pessoa', morada: '' });
  return opcoes;
}

/** O nome do sítio para as listas ("Guimarães", "Em casa"), ou "" quando há um sítio só. */
export function nomeDoSitio(marcacao, espaco) {
  if (marcacao?.sitioId === SITIO_CASA) return 'Em casa';
  if (!variosSitios(espaco)) return '';
  return sitioDaMarcacao(marcacao, espaco)?.nome ?? '';
}

/**
 * O sítio que a Nova marcação propõe, o da última marcação desta pessoa (seja qual for o serviço),
 * se ainda estiver em uso. Sem marcações, ou com o sítio desligado, o primeiro sítio em uso.
 * @param {object} p
 * @param {string|null} p.clienteId
 * @param {object[]} p.marcacoes
 * @param {object} p.espaco
 * @returns {string|null} sitioId, SITIO_CASA ou null se não houver sítios
 */
export function sitioProposto({ clienteId, marcacoes = [], espaco }) {
  const validos = new Set(sitiosAtivos(espaco).map((s) => s.id));
  if (espaco?.domicilio) validos.add(SITIO_CASA);
  if (clienteId) {
    const dela = marcacoes
      .filter((m) => m.clienteId === clienteId && m.sitioId && m.resultado !== 'libertada')
      .sort((a, b) => paraData(b.inicio).getTime() - paraData(a.inicio).getTime());
    const ultimo = dela.find((m) => validos.has(m.sitioId));
    if (ultimo) return ultimo.sitioId;
  }
  return sitiosAtivos(espaco)[0]?.id ?? null;
}

/** O sítio está a ser usado por alguma marcação? Nesse caso desliga-se em vez de se apagar. */
export function sitioEmUso(doc, sitioId) {
  return (doc?.marcacoes ?? []).some((m) => m.sitioId === sitioId);
}

/**
 * Valida um sítio escrito pela dona.
 * @returns {{ok:boolean, erros:Record<string,string>, valores:{nome:string, morada:string}}}
 */
export function validarSitio({ nome, morada }) {
  const erros = {};
  const valores = { nome: String(nome ?? '').trim(), morada: String(morada ?? '').trim() };
  if (!valores.nome) erros.nome = 'Escreva o nome do sítio, por exemplo a cidade.';
  else if (valores.nome.length > NOME_DO_SITIO_MAXIMO) erros.nome = 'O nome é comprido demais.';
  if (valores.morada.length > MORADA_MAXIMA) erros.morada = 'A morada é comprida demais.';
  return { ok: Object.keys(erros).length === 0, erros, valores };
}
