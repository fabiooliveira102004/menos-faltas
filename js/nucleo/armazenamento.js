// Autor: Fábio Daniel Araújo Oliveira
// Os dados da dona, um documento JSON com versão. Ler, gravar, migrar, verificar,
// exportar e importar a cópia de segurança. Não toca no localStorage diretamente:
// recebe o "storage" por parâmetro (localStorage no browser, um objeto falso nos testes).

import { isoLisboa, diaLisboa, dataValida, diasEntre } from './datas.js';
import { REGRA_PADRAO, SINAL_TIPOS, PEDIR_A, NIVEIS } from './regra.js';
import { TIPOS_DE_PERDA } from './contas.js';
import { CHAVES_MODELOS, ARTIGOS } from './mensagens.js';
import { novoId } from './ids.js';
import { LEMBRAR_DIAS_ANTES_MAXIMO } from './lembretes.js';
import { TIPOS } from './tipos.js';

/** Chave dos dados reais da dona. */
export const CHAVE = 'menos-faltas.v1';
/** Chave da demonstração, que nunca se mistura com os dados reais. */
export const CHAVE_DEMO = 'menos-faltas.demo';
/** Marca que identifica um ficheiro desta app. */
export const APP = 'menos-faltas';
/** Versão atual do esquema. */
export const VERSAO_ESQUEMA = 2;
/** Ao fim destes dias sem cópia a app lembra a dona. */
export const DIAS_ENTRE_COPIAS = 7;
/** Tamanho máximo de um ficheiro de cópia, em caracteres. */
export const TAMANHO_MAXIMO_COPIA = 5 * 1024 * 1024;

export const ESTADOS_SINAL = ['nao_pedido', 'pedido', 'recebido', 'dispensado', 'devolvido'];
export const RESULTADOS = ['veio', 'faltou', 'desmarcou_tarde', 'desmarcou_a_tempo', 'libertada'];
export const ORIGENS_PERDA = ['marcacao', 'rapida', 'historico'];
export const ASSINATURAS = ['obrigada', 'obrigado'];

/** Erro com uma mensagem em português, pronta a mostrar à dona. */
export class ErroDados extends Error {
  /**
   * @param {string} mensagem
   * @param {string[]} [detalhes]
   */
  constructor(mensagem, detalhes = []) {
    super(mensagem);
    this.name = 'ErroDados';
    this.detalhes = detalhes;
  }
}

const copiaProfunda = (v) => JSON.parse(JSON.stringify(v));

/**
 * Documento novo, vazio, com os valores propostos.
 * @param {Date|string} [agora]
 */
export function documentoVazio(agora = new Date()) {
  return {
    espaco: { nome: '', cidade: '', whatsapp: '', mbway: '', assinatura: 'obrigada', whatsappDoFabio: '' },
    regra: { ...REGRA_PADRAO },
    servicos: [],
    clientes: [],
    marcacoes: [],
    perdas: [],
    textos: {},
    meta: { app: APP, versaoEsquema: VERSAO_ESQUEMA, criadoEm: isoLisboa(agora), ultimaCopiaEm: null },
  };
}

// Construtores, para que a app, a demonstração e os testes criem sempre a mesma forma.

/** Serviço novo. */
export function criarServico({ nome, precoCent, duracaoMin, ativo = true, gerarId = novoId }) {
  return { id: gerarId(), nome: String(nome).trim(), precoCent: Math.round(precoCent), duracaoMin: Math.round(duracaoMin), ativo };
}

/** Cliente nova. O telefone guarda-se só com dígitos e com 351 (ou vazio). */
export function criarCliente({ nome, telefone = '', deConfianca = false, agora = new Date(), gerarId = novoId }) {
  return { id: gerarId(), nome: String(nome).trim(), telefone: String(telefone ?? '').replace(/\D/g, ''), deConfianca, criadaEm: isoLisboa(agora) };
}

/**
 * Marcação nova. O preço e a duração copiam-se do serviço nesse momento.
 * @param {object} p
 * @param {string} p.clienteId
 * @param {{id:string, precoCent:number, duracaoMin:number}} p.servico
 * @param {Date|string} p.inicio
 * @param {object} [p.sinal] de sinalInicial (regra.js), por omissão não pedido
 */
export function criarMarcacao({ clienteId, servico, inicio, sinal, agora = new Date(), gerarId = novoId }) {
  return {
    id: gerarId(),
    clienteId,
    servicoId: servico.id,
    inicio: isoLisboa(inicio),
    duracaoMin: servico.duracaoMin,
    precoCent: servico.precoCent,
    sinal: sinal ?? { estado: 'nao_pedido', valorCent: 0, pedidoEm: null, recebidoEm: null, ref: null },
    lembrete: { enviadoEm: null, confirmadoEm: null, segundoEm: null },
    resultado: null,
    fechadaEm: null,
    criadaEm: isoLisboa(agora),
  };
}

// Migrações. Cada função leva um documento da versão n para a n+1.
const MIGRACOES = {
  // Versão 0, rascunhos sem meta.versaoEsquema. Completa os campos que faltam.
  0: (doc) => {
    const base = documentoVazio(doc?.meta?.criadoEm && dataValida(doc.meta.criadoEm) ? doc.meta.criadoEm : new Date());
    return {
      espaco: { ...base.espaco, ...(doc.espaco || {}) },
      regra: { ...base.regra, ...(doc.regra || {}) },
      servicos: (doc.servicos || []).map((s) => ({ ativo: true, ...s })),
      clientes: (doc.clientes || []).map((c) => ({ deConfianca: false, telefone: '', ...c })),
      marcacoes: (doc.marcacoes || []).map((m) => ({
        lembrete: { enviadoEm: null, confirmadoEm: null },
        resultado: null,
        fechadaEm: null,
        ...m,
      })),
      perdas: doc.perdas || [],
      textos: doc.textos || {},
      meta: { ...base.meta, ...(doc.meta || {}), app: APP, versaoEsquema: 1 },
    };
  },
  // Versão 1 para 2. Lembretes uns dias antes e o segundo lembrete a quem não respondeu.
  // Quem já usava a app continua com o lembrete na véspera até mudar na regra.
  1: (doc) => ({
    ...doc,
    regra: { lembrarDiasAntes: 1, segundoLembrete: true, ...doc.regra },
    marcacoes: (doc.marcacoes || []).map((m) => ({ ...m, lembrete: { segundoEm: null, ...(m.lembrete || {}) } })),
  }),
};

/**
 * Leva um documento de qualquer versão anterior para a atual. Não altera o original.
 * @param {object} doc
 * @returns {object}
 */
export function migrar(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new ErroDados('Os dados não são um documento do Menos Faltas.');
  let atual = copiaProfunda(doc);
  let versao = Number.isInteger(atual?.meta?.versaoEsquema) ? atual.meta.versaoEsquema : 0;
  if (versao > VERSAO_ESQUEMA) {
    throw new ErroDados('Estes dados são de uma versão mais recente do Menos Faltas. Atualize a app antes de os abrir.');
  }
  while (versao < VERSAO_ESQUEMA) {
    const passo = MIGRACOES[versao];
    if (!passo) throw new ErroDados(`Não há forma de atualizar dados da versão ${versao}.`);
    atual = passo(atual);
    versao += 1;
    atual.meta.versaoEsquema = versao;
  }
  return atual;
}

// Verificação rigorosa do esquema.

const ehObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const ehTexto = (v) => typeof v === 'string';
const ehTextoCheio = (v) => typeof v === 'string' && v.trim() !== '';
const ehInteiro = (v, min = -Infinity) => Number.isInteger(v) && v >= min;
const ehDigitosOuVazio = (v) => typeof v === 'string' && /^\d*$/.test(v);
const ehMomento = (v) => typeof v === 'string' && v.length >= 10 && dataValida(v);
const ehMomentoOuNulo = (v) => v === null || ehMomento(v);
const ehDia = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && dataValida(v);

/**
 * Verifica um documento já na versão atual.
 * @param {unknown} doc
 * @returns {{ok:boolean, erros:string[]}}
 */
export function verificar(doc) {
  const erros = [];
  const falha = (texto) => erros.push(texto);

  if (!ehObjeto(doc)) return { ok: false, erros: ['O documento não é um objeto.'] };
  const { espaco, regra, servicos, clientes, marcacoes, perdas, textos, meta } = doc;

  if (!ehObjeto(meta)) falha('Falta a meta.');
  else {
    if (meta.app !== APP) falha('O ficheiro não é do Menos Faltas.');
    if (meta.versaoEsquema !== VERSAO_ESQUEMA) falha('Versão do esquema errada.');
    if (!ehMomento(meta.criadoEm)) falha('Data de criação inválida.');
    if (!ehMomentoOuNulo(meta.ultimaCopiaEm ?? null)) falha('Data da última cópia inválida.');
    if (meta.demo !== undefined && typeof meta.demo !== 'boolean') falha('Marca de demonstração inválida.');
  }

  if (!ehObjeto(espaco)) falha('Faltam os dados do espaço.');
  else {
    for (const k of ['nome', 'cidade']) if (!ehTexto(espaco[k])) falha(`Espaço, ${k} inválido.`);
    for (const k of ['whatsapp', 'mbway', 'whatsappDoFabio']) if (!ehDigitosOuVazio(espaco[k])) falha(`Espaço, ${k} inválido.`);
    if (!ASSINATURAS.includes(espaco.assinatura)) falha('Espaço, assinatura inválida.');
    // Artigo do nome (o, a, os, as, ou "" sem artigo). Opcional, sem ele a app adivinha.
    if (!(espaco.artigo === undefined || espaco.artigo === null || ARTIGOS.includes(espaco.artigo))) falha('Espaço, artigo inválido.');
  }

  if (!ehObjeto(regra)) falha('Falta a regra.');
  else {
    if (!SINAL_TIPOS.includes(regra.sinalTipo)) falha('Regra, tipo de adiantamento inválido.');
    if (!ehInteiro(regra.sinalValor, 0)) falha('Regra, valor do adiantamento inválido.');
    if (regra.sinalTipo === 'percentagem' && regra.sinalValor > 100) falha('Regra, percentagem acima de 100.');
    if (!PEDIR_A.includes(regra.pedirA)) falha('Regra, a quem se pede inválido.');
    if (!ehInteiro(regra.horasAviso, 0)) falha('Regra, horas de aviso inválidas.');
    if (!ehInteiro(regra.prazoSinalHoras, 1)) falha('Regra, prazo do adiantamento inválido.');
    if (!(regra.inicio === null || ehDia(regra.inicio))) falha('Regra, dia de início inválido.');
    if (!ehInteiro(regra.marcacoesAntes, 0)) falha('Regra, marcações antes inválidas.');
    if (!NIVEIS.includes(regra.nivel)) falha('Regra, nível de uso inválido.');
    if (!ehInteiro(regra.lembrarDiasAntes, 1) || regra.lembrarDiasAntes > LEMBRAR_DIAS_ANTES_MAXIMO) falha('Regra, dias do lembrete inválidos.');
    if (typeof regra.segundoLembrete !== 'boolean') falha('Regra, segundo lembrete inválido.');
    if (!(regra.tipo === undefined || regra.tipo === null || TIPOS.includes(regra.tipo))) falha('Regra, tipo de negócio inválido.');
  }

  const idsUnicos = (lista, nome) => {
    const vistos = new Set();
    for (const item of lista) {
      if (!ehTextoCheio(item?.id)) { falha(`${nome}, elemento sem identificador.`); continue; }
      if (vistos.has(item.id)) falha(`${nome}, identificador repetido.`);
      vistos.add(item.id);
    }
    return vistos;
  };

  let idsServicos = new Set();
  if (!Array.isArray(servicos)) falha('A lista de serviços não é uma lista.');
  else {
    idsServicos = idsUnicos(servicos, 'Serviços');
    servicos.forEach((s, i) => {
      if (!ehObjeto(s)) return falha(`Serviço ${i + 1} inválido.`);
      if (!ehTextoCheio(s.nome)) falha(`Serviço ${i + 1}, sem nome.`);
      if (!ehInteiro(s.precoCent, 0)) falha(`Serviço ${i + 1}, preço inválido.`);
      if (!ehInteiro(s.duracaoMin, 1)) falha(`Serviço ${i + 1}, duração inválida.`);
      if (typeof s.ativo !== 'boolean') falha(`Serviço ${i + 1}, ativo inválido.`);
      return undefined;
    });
  }

  let idsClientes = new Set();
  if (!Array.isArray(clientes)) falha('A lista de clientes não é uma lista.');
  else {
    idsClientes = idsUnicos(clientes, 'Clientes');
    clientes.forEach((c, i) => {
      if (!ehObjeto(c)) return falha(`Cliente ${i + 1} inválida.`);
      if (!ehTextoCheio(c.nome)) falha(`Cliente ${i + 1}, sem nome.`);
      if (!ehDigitosOuVazio(c.telefone)) falha(`Cliente ${i + 1}, telemóvel inválido.`);
      if (typeof c.deConfianca !== 'boolean') falha(`Cliente ${i + 1}, de confiança inválido.`);
      if (!ehMomento(c.criadaEm)) falha(`Cliente ${i + 1}, data inválida.`);
      return undefined;
    });
  }

  if (!Array.isArray(marcacoes)) falha('A lista de marcações não é uma lista.');
  else {
    idsUnicos(marcacoes, 'Marcações');
    marcacoes.forEach((m, i) => {
      const n = `Marcação ${i + 1}`;
      if (!ehObjeto(m)) return falha(`${n} inválida.`);
      // Uma marcação já fechada de uma cliente apagada fica sem cliente (clienteId null), para as contas.
      const anonima = m.clienteId === null && m.resultado !== null && m.resultado !== undefined;
      if (!anonima && !idsClientes.has(m.clienteId)) falha(`${n}, cliente inexistente.`);
      if (!ehTextoCheio(m.servicoId)) falha(`${n}, sem serviço.`);
      else if (!idsServicos.has(m.servicoId)) falha(`${n}, serviço inexistente.`);
      if (!ehMomento(m.inicio)) falha(`${n}, início inválido.`);
      if (!ehInteiro(m.duracaoMin, 1)) falha(`${n}, duração inválida.`);
      if (!ehInteiro(m.precoCent, 0)) falha(`${n}, preço inválido.`);
      const s = m.sinal;
      if (!ehObjeto(s) || !ESTADOS_SINAL.includes(s.estado) || !ehInteiro(s.valorCent, 0)
        || !ehMomentoOuNulo(s.pedidoEm ?? null) || !ehMomentoOuNulo(s.recebidoEm ?? null)
        || !(s.ref === null || s.ref === undefined || ehTexto(s.ref))) falha(`${n}, adiantamento inválido.`);
      const l = m.lembrete;
      if (!ehObjeto(l) || !ehMomentoOuNulo(l.enviadoEm ?? null) || !ehMomentoOuNulo(l.confirmadoEm ?? null)
        || !ehMomentoOuNulo(l.segundoEm ?? null)) falha(`${n}, lembrete inválido.`);
      if (!(m.resultado === null || RESULTADOS.includes(m.resultado))) falha(`${n}, resultado inválido.`);
      if (!ehMomentoOuNulo(m.fechadaEm ?? null)) falha(`${n}, data de fecho inválida.`);
      if (!ehMomento(m.criadaEm)) falha(`${n}, data de criação inválida.`);
      return undefined;
    });
  }

  if (!Array.isArray(perdas)) falha('A lista de perdas não é uma lista.');
  else {
    idsUnicos(perdas, 'Perdas');
    perdas.forEach((p, i) => {
      const n = `Perda ${i + 1}`;
      if (!ehObjeto(p)) return falha(`${n} inválida.`);
      if (!ehMomento(p.data)) falha(`${n}, data inválida.`);
      if (!TIPOS_DE_PERDA.includes(p.tipo)) falha(`${n}, tipo inválido.`);
      if (!ehInteiro(p.valorCent, 0)) falha(`${n}, valor inválido.`);
      if (!ehInteiro(p.sinalRetidoCent, 0)) falha(`${n}, valor do adiantamento inválido.`);
      if (!ORIGENS_PERDA.includes(p.origem)) falha(`${n}, origem inválida.`);
      for (const k of ['servicoId', 'clienteId', 'marcacaoId']) {
        if (!(p[k] === null || p[k] === undefined || ehTexto(p[k]))) falha(`${n}, ${k} inválido.`);
      }
      return undefined;
    });
  }

  if (!ehObjeto(textos)) falha('Os textos não são um objeto.');
  else {
    for (const [k, v] of Object.entries(textos)) {
      if (!CHAVES_MODELOS.includes(k)) falha(`Texto desconhecido, ${k}.`);
      else if (!ehTexto(v)) falha(`Texto ${k} inválido.`);
    }
  }

  return { ok: erros.length === 0, erros };
}

/**
 * Lê o documento guardado.
 * @param {{getItem(k:string):string|null}} storage localStorage ou equivalente
 * @param {string} [chave] CHAVE ou CHAVE_DEMO
 * @returns {object|null} null se ainda não houver dados
 * @throws {ErroDados} se os dados guardados estiverem estragados (nunca se apagam sozinhos)
 */
export function ler(storage, chave = CHAVE) {
  const texto = storage.getItem(chave);
  if (texto === null || texto === undefined || texto === '') return null;
  let bruto;
  try {
    bruto = JSON.parse(texto);
  } catch {
    throw new ErroDados('Os dados guardados neste telemóvel estão estragados. Importe a última cópia de segurança.');
  }
  const doc = migrar(bruto);
  if (doc.meta.app === undefined) doc.meta.app = APP;
  const { ok, erros } = verificar(doc);
  if (!ok) throw new ErroDados('Os dados guardados neste telemóvel estão estragados. Importe a última cópia de segurança.', erros);
  return doc;
}

/**
 * Grava o documento, depois de o verificar.
 * @param {{setItem(k:string, v:string):void}} storage
 * @param {object} doc
 * @param {string} [chave]
 * @throws {ErroDados} se o documento não passar a verificação
 */
export function gravar(storage, doc, chave = CHAVE) {
  const { ok, erros } = verificar(doc);
  if (!ok) throw new ErroDados('Não foi possível gravar, os dados têm erros.', erros);
  storage.setItem(chave, JSON.stringify(doc));
}

/**
 * Lê ou, se não houver nada, devolve um documento vazio (sem o gravar).
 */
export function lerOuCriar(storage, chave = CHAVE, agora = new Date()) {
  return ler(storage, chave) ?? documentoVazio(agora);
}

/** Nome do ficheiro da cópia, "menos-faltas-copia-2026-12-06.json". */
export function nomeDaCopia(agora = new Date()) {
  return `menos-faltas-copia-${diaLisboa(agora)}.json`;
}

/**
 * Texto JSON da cópia de segurança, com a data da exportação em meta.exportadoEm e em
 * meta.ultimaCopiaEm (o próprio ficheiro é a cópia mais recente).
 * Depois de a dona partilhar o ficheiro, a app grava registarCopia(doc).
 * @param {object} doc
 * @param {Date|string} [agora]
 * @returns {string}
 */
export function exportar(doc, agora = new Date()) {
  const copia = copiaProfunda(doc);
  const quando = isoLisboa(agora);
  copia.meta = { ...copia.meta, exportadoEm: quando, ultimaCopiaEm: quando };
  delete copia.meta.demo;
  return JSON.stringify(copia, null, 2);
}

/** Documento com a data da última cópia atualizada. */
export function registarCopia(doc, agora = new Date()) {
  return { ...doc, meta: { ...doc.meta, ultimaCopiaEm: isoLisboa(agora) } };
}

/** Diz se é altura de lembrar a cópia de segurança (nunca feita ou há mais de 7 dias). */
export function copiaEmFalta(doc, agora = new Date(), dias = DIAS_ENTRE_COPIAS) {
  const ultima = doc?.meta?.ultimaCopiaEm;
  if (!ultima) return true;
  return diasEntre(ultima, agora) > dias;
}

/**
 * Lê e verifica um ficheiro de cópia. Recusa ficheiros estragados, de outra app,
 * de uma versão mais recente ou com dados incoerentes. Não grava nada: a app pede
 * confirmação à dona e só depois chama gravar. A data da exportação passa a ser a
 * da última cópia (meta.ultimaCopiaEm), também nos ficheiros feitos por versões antigas.
 * @param {string} texto conteúdo do ficheiro
 * @returns {object} documento pronto a gravar
 * @throws {ErroDados}
 */
export function importar(texto) {
  if (typeof texto !== 'string' || texto.trim() === '') throw new ErroDados('O ficheiro está vazio.');
  if (texto.length > TAMANHO_MAXIMO_COPIA) throw new ErroDados('O ficheiro é grande demais para ser uma cópia do Menos Faltas.');
  let bruto;
  try {
    bruto = JSON.parse(texto);
  } catch {
    throw new ErroDados('O ficheiro está estragado e não se consegue ler.');
  }
  if (!ehObjeto(bruto) || !ehObjeto(bruto.meta) || bruto.meta.app !== APP) {
    throw new ErroDados('Este ficheiro não é uma cópia do Menos Faltas.');
  }
  const doc = migrar(bruto);
  const exportadoEm = doc.meta.exportadoEm;
  if (ehMomento(exportadoEm)) {
    const anterior = doc.meta.ultimaCopiaEm;
    if (!ehMomento(anterior) || new Date(exportadoEm) > new Date(anterior)) doc.meta.ultimaCopiaEm = exportadoEm;
  }
  delete doc.meta.exportadoEm;
  delete doc.meta.demo;
  const { ok, erros } = verificar(doc);
  if (!ok) throw new ErroDados('O ficheiro tem dados incoerentes e não foi importado.', erros);
  return doc;
}

/**
 * Apaga uma cliente. Saem o nome, o telemóvel e as marcações ainda por fechar. As marcações
 * já fechadas ficam sem cliente (clienteId null), para os Números e o resumo não mudarem
 * (sinais recebidos, marcações da taxa de faltas), e as perdas deixam de apontar para ela.
 * @returns {object} documento novo
 */
export function apagarCliente(doc, clienteId) {
  const dela = (m) => m.clienteId === clienteId;
  const fechada = (m) => m.resultado !== null && m.resultado !== undefined;
  const ficam = new Set(doc.marcacoes.filter((m) => dela(m) && fechada(m)).map((m) => m.id));
  const saem = new Set(doc.marcacoes.filter((m) => dela(m) && !fechada(m)).map((m) => m.id));
  return {
    ...doc,
    clientes: doc.clientes.filter((c) => c.id !== clienteId),
    marcacoes: doc.marcacoes
      .filter((m) => !saem.has(m.id))
      .map((m) => (ficam.has(m.id) ? { ...m, clienteId: null } : m)),
    perdas: doc.perdas.map((p) => (p.clienteId === clienteId || saem.has(p.marcacaoId)
      ? { ...p, clienteId: null, marcacaoId: saem.has(p.marcacaoId) ? null : p.marcacaoId }
      : p)),
  };
}
