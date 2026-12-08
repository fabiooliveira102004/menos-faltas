// Autor: Fábio Daniel Araújo Oliveira
// Primeira configuração, uma pergunta de cada vez (a direção A da proposta de 7 de dezembro de 2026).
// Sete passos curtos e o resumo. 1 o que faz (uma ou mais áreas), 2 o nome, com o Obrigado ou
// Obrigada e a mensagem de exemplo, 3 onde atende, 4 os preços, 5 se pede parte do preço antes, 6
// quando é em cima da hora, 7 quem faltou nas últimas 4 semanas, e 8 Fica assim, em frases, com o dia
// em que a regra começa e a primeira mensagem. Cada passo tem o título na letra do quadro, o passo numa
// palheta ("2 de 7") e a barra de sete traços. Os títulos e os textos seguem as áreas ("Como se chama
// a barbearia?"). O que se preenche vai para um rascunho a cada toque, para não se perder se o
// telemóvel fechar a app a meio. No iPhone aberto no Safari aparece antes o passo de pôr a app no
// ecrã principal. No fim grava tudo e abre Regra e mensagens. As contas ficam em funções puras
// exportadas, que os testes chamam sem página.

import {
  documentoVazio, criarCliente, perdaRapida, REGRA_PADRAO, validarDemoPersonalizada, hoje, somarDias,
  formatarDiaCurto, formatarEuros, ErroDados, novoId, negocioDasAreas, negocioDoEspaco, MESES, DIAS_DA_SEMANA,
  diaDaSemana, atualizarServico, criarServico, completarEspaco, areasValidas, sitiosAtivos, juntarComE,
  precosDoServico, sitioComPreposicao, artigoDoNome, TIPOS_DE_PERDA, tipoDeNegocio,
} from '../../nucleo/index.js';
import { trocarEcra, tirarDaLista } from '../../../estilos/movimento.js';
import { h, icone, botao, campo, escolhas, valorEscolhido, limpar, novoIdDom, anunciar, semQuebra } from '../dom.js';
import {
  escolherAreas, formEspaco, formSitios, formPrePagamento, formEmCimaDaHora, listaServicos, servicoEditado,
  escolherPessoa, exemploDaMensagem, lembrarDiasAntesPara,
} from './formularios.js';
import { botaoImportar } from './definicoes.js';
import { codigoValido, plural } from '../logica.js';

/** Os passos que contam na barra. O oitavo, Fica assim, é o resumo e já não conta. */
export const PASSOS_CONTADOS = 7;
export const PASSO_DO_RESUMO = 8;
const NOMES_PASSOS = ['O que faz', 'O nome', 'Onde atende', 'Os preços', 'O pré-pagamento', 'Em cima da hora', 'Quem faltou'];

// O que já se preencheu fica guardado a cada toque, para não se perder se o telemóvel fechar a app a
// meio (numa videochamada, por exemplo). Apaga-se ao gravar.
export const CHAVE_RASCUNHO = 'menos-faltas.configuracao';
// A versão 1 tinha cinco passos (o negócio, os serviços, a regra, as quatro semanas antes e o dia de
// início). Um rascunho desses abre no passo de agora que pergunta o mesmo.
export const VERSAO_DO_RASCUNHO = 2;
const PASSOS_DA_VERSAO_1 = Object.freeze({ 1: 1, 2: 4, 3: 5, 4: 7, 5: 8 });

/** As escolhas de Quando, no passo das faltas. Ninguém se lembra do dia, lembra-se da semana. */
export const QUANDO_ESCOLHAS = Object.freeze([
  Object.freeze({ valor: '0', texto: 'Esta semana' }),
  Object.freeze({ valor: '1', texto: 'Há 1 semana' }),
  Object.freeze({ valor: '2', texto: 'Há 2 semanas' }),
  Object.freeze({ valor: '3', texto: 'Há 3 semanas' }),
]);

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const maiuscula = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

/* ---------------------------------------------------------
   Contas, sem página
   --------------------------------------------------------- */

const faltaValida = (f) => Boolean(f) && typeof f.id === 'string' && DIA.test(String(f.dia))
  && typeof f.servicoId === 'string' && TIPOS_DE_PERDA.includes(f.tipo);
const pessoaValida = (p) => Boolean(p) && typeof p.id === 'string' && typeof p.nome === 'string' && p.nome.trim() !== '';

/**
 * Lê o rascunho guardado. Aceita os da versão 1 (o passo passa para o de agora que pergunta o mesmo e
 * o tipo de negócio em regra.tipo passa para as áreas). Faltas e pessoas estragadas caem, o resto fica.
 * @param {string|null} texto o que está em localStorage
 * @returns {{passo:number, rascunho:object}|null}
 */
export function lerRascunhoGuardado(texto) {
  let r;
  try { r = JSON.parse(texto ?? 'null'); } catch { return null; }
  const e = r?.rascunho?.espaco;
  if (!r || typeof r !== 'object' || !e || typeof e !== 'object' || Array.isArray(e) || !Array.isArray(r.rascunho.servicos)) return null;
  const rascunho = { ...r.rascunho, espaco: { ...e }, regra: { ...(r.rascunho.regra ?? {}) } };
  if (rascunho.regra.tipo !== undefined) {
    if (!areasValidas(rascunho.espaco.areas).length) rascunho.espaco.areas = areasValidas([rascunho.regra.tipo]);
    delete rascunho.regra.tipo;
  }
  rascunho.espaco.areas = areasValidas(rascunho.espaco.areas);
  rascunho.faltas = (Array.isArray(rascunho.faltas) ? rascunho.faltas : []).filter(faltaValida);
  rascunho.pessoas = (Array.isArray(rascunho.pessoas) ? rascunho.pessoas : []).filter(pessoaValida);
  const versao = Number.isInteger(r.versao) ? r.versao : 1;
  let passo = Number.isInteger(r.passo) ? r.passo : 1;
  if (versao < VERSAO_DO_RASCUNHO) passo = PASSOS_DA_VERSAO_1[passo] ?? 1;
  if (passo < 1 || passo > PASSO_DO_RESUMO) passo = 1;
  return { passo, rascunho };
}

const chaveDoNome = (nome) => String(nome ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/**
 * Os serviços do rascunho depois de as áreas mudarem, sem perder o que a dona já fez. Os que ela
 * mexeu ou escreveu ficam sempre. Os sugeridos (sugestao true) de uma área que saiu caem, a não ser
 * que estejam numa falta do passo 7. Os sugeridos das áreas novas entram (com area), sem repetir
 * nomes que já lá estão. Os que ficam guardam o id, para as faltas não os perderem.
 * @param {object[]} servicos rascunho.servicos
 * @param {string[]} areas as áreas novas
 * @param {{faltas?:object[], criar?:(v:object) => object}} [opcoes]
 * @returns {object[]}
 */
export function servicosParaAsAreas(servicos, areas, { faltas = [], criar = criarServico } = {}) {
  const ids = areasValidas(areas);
  const nasFaltas = new Set(faltas.map((f) => f.servicoId));
  const ficam = servicos.filter((s) => s.sugestao !== true || nasFaltas.has(s.id) || ids.includes(s.area));
  const nomes = new Set(ficam.map((s) => chaveDoNome(s.nome)));
  const novos = negocioDasAreas(ids).servicos.filter((sv) => !nomes.has(chaveDoNome(sv.nome)));
  return [...ficam, ...novos.map((sv) => ({ ...criar(sv), sugestao: true }))];
}

/**
 * Se a regra muda com as áreas. Só quando muda a primeira área, de onde vem a regra proposta. Juntar
 * ou tirar outras deixa a regra que a dona escolheu nos passos 5 e 6.
 * @param {string|null} areaDaRegra a área de onde veio a regra que está no rascunho
 * @param {string[]} areas as áreas novas
 */
export function regraMudaComAsAreas(areaDaRegra, areas) {
  const primeira = areasValidas(areas)[0];
  return Boolean(primeira) && primeira !== areaDaRegra;
}

/** "Como se chama a barbearia?", "Como se chama o estúdio?", "Como se chama o espaço?" num negócio misto. */
export function tituloDoNome(espaco) {
  const sitio = negocioDoEspaco(espaco).palavras.sitio;
  return `Como se chama ${sitio.genero === 'f' ? 'a' : 'o'} ${sitio.singular}?`;
}

/**
 * O dia de uma falta antiga a partir da semana escolhida. Há 1, 2 ou 3 semanas é o mesmo dia da
 * semana de hoje, 7, 14 ou 21 dias antes. Esta semana é ontem, o dia mais perto que já passou.
 * @param {number|string} semanas 0 a 3
 * @param {string} diaHoje
 */
export function diaDaFalta(semanas, diaHoje) {
  const n = Math.min(3, Math.max(0, Math.round(Number(semanas) || 0)));
  return somarDias(diaHoje, n === 0 ? -1 : -7 * n);
}

/** O valor de uma falta, o preço principal do serviço (ou o guardado, se o serviço já não existir). */
export function valorDaFalta(falta, servicos = []) {
  const s = servicos.find((x) => x.id === falta.servicoId);
  return s ? s.precoCent : (Number.isInteger(falta.valorCent) ? falta.valorCent : 0);
}

/** "2 faltas e 1 desmarcação em cima da hora", "1 falta", ou "" sem nenhuma. */
export function textoDasFaltas(faltas = []) {
  const n = faltas.filter((f) => f.tipo === 'faltou').length;
  const d = faltas.length - n;
  return juntarComE([
    n ? plural(n, 'falta', 'faltas') : '',
    d ? `${plural(d, 'desmarcação', 'desmarcações')} em cima da hora` : '',
  ]);
}

/** O que se perdeu com as faltas, em cêntimos. */
export function somaDasFaltas(faltas = [], servicos = []) {
  return faltas.reduce((t, f) => t + valorDaFalta(f, servicos), 0);
}

/** "2 faltas e 1 desmarcação em cima da hora, 41,50 € perdidos.", ou "" sem nenhuma. */
export function textoDoTotal(faltas = [], servicos = []) {
  if (!faltas.length) return '';
  return `${textoDasFaltas(faltas)}, ${formatarEuros(somaDasFaltas(faltas, servicos))} perdidos.`;
}

/** O dia em que a regra começa. Hoje, ou o dia que ainda vem guardado num rascunho de antes. */
export function inicioDaRegra(guardado, diaHoje) {
  return typeof guardado === 'string' && DIA.test(guardado) && guardado > diaHoje ? guardado : diaHoje;
}

/**
 * A caixa do dia de início no resumo. "A regra começa hoje" e "Quarta, 9 de dezembro. Daqui a 4
 * semanas a app mostra se perdeu menos." Os Números comparam as 4 semanas antes com as 4 depois.
 * @param {string} inicio
 * @param {string} diaHoje
 * @returns {{titulo:string, texto:string}}
 */
export function textoDoInicio(inicio, diaHoje) {
  const dia = `${maiuscula(DIAS_DA_SEMANA[diaDaSemana(inicio)].replace('-feira', ''))}, ${formatarDiaCurto(inicio)}`;
  if (inicio === diaHoje) return { titulo: 'A regra começa hoje', texto: `${dia}. Daqui a 4 semanas a app mostra se perdeu menos.` };
  return { titulo: `A regra começa a ${formatarDiaCurto(inicio)}`, texto: `${dia}. 4 semanas depois a app mostra se perdeu menos.` };
}

// "só a quem já faltou", pela escolha de Pede parte do preço antes?
const A_QUEM = Object.freeze({
  so_faltosas: 'só a quem já faltou',
  novas_e_faltosas: 'a quem já faltou e a quem vem pela primeira vez',
  todas: 'a toda a gente',
});

/**
 * O resumo do fim, uma frase por linha. O nome e onde atende, os serviços (e os que têm mais do que um
 * preço), o pré-pagamento (sempre com o que faz), o lembrete, o em cima da hora e as faltas de antes.
 * @param {{espaco:object, servicos:object[], regra:object, faltas?:object[]}} p
 * @returns {string[]}
 */
export function frasesDoResumo({ espaco, servicos = [], regra, faltas = [] }) {
  const frases = [];

  const nome = String(espaco?.nome ?? '').trim();
  const sitios = sitiosAtivos(espaco);
  let onde = '';
  if (sitios.length > 1) onde = juntarComE(sitios.map((s) => sitioComPreposicao('em', s)));
  else onde = String(sitios[0]?.morada ?? '').trim();
  frases.push(`${[nome, onde].filter(Boolean).join(', ')}.${espaco?.domicilio ? ' Também vai a casa das pessoas.' : ''}`);

  const ativos = servicos.filter((s) => s.ativo !== false);
  const varios = ativos.filter((s) => precosDoServico(s).length > 1);
  let doServico = `${plural(ativos.length, 'serviço', 'serviços')}.`;
  if (varios.length === 1) {
    const precos = precosDoServico(varios[0]);
    doServico += ` ${varios[0].nome} com ${precos.length} preços, ${juntarComE(precos.map((p) => `${p.nome} ${formatarEuros(p.precoCent)}`))}.`;
  } else if (varios.length > 1) {
    doServico = `${plural(ativos.length, 'serviço', 'serviços')}, ${varios.length} deles com mais do que um preço.`;
  }
  frases.push(doServico);

  if (regra.pedirA === 'ninguem') frases.push('Só lembretes, sem pré-pagamento.');
  else {
    const quanto = regra.sinalTipo === 'percentagem' ? `${regra.sinalValor} % do preço` : formatarEuros(regra.sinalValor);
    frases.push(`Pré-pagamento de ${quanto} por MB WAY, ${A_QUEM[regra.pedirA] ?? A_QUEM.novas_e_faltosas}, descontado no dia.`
      + (String(espaco?.mbway ?? '').trim() ? '' : ' Falta o número MB WAY, que se põe nas Definições.'));
  }

  const dias = Number.isInteger(regra.lembrarDiasAntes) ? regra.lembrarDiasAntes : REGRA_PADRAO.lembrarDiasAntes;
  if (dias <= 1) frases.push('Lembrete na véspera, a pedir que confirme.');
  else {
    frases.push(`Lembrete ${dias} dias antes, a pedir que confirme${regra.segundoLembrete === false ? '' : ', e outro na véspera a quem não respondeu'}.`);
  }
  frases.push(`Em cima da hora é avisar com menos de ${plural(regra.horasAviso, 'hora', 'horas')}.`);

  const marcacoes = Number.isInteger(regra.marcacoesAntes) && regra.marcacoesAntes > 0 ? regra.marcacoesAntes : 0;
  if (!faltas.length) frases.push('Antes da app, nenhuma falta nas 4 semanas.');
  else {
    const p = negocioDoEspaco(espaco).palavras.marcacao;
    const em = marcacoes ? `em ${plural(marcacoes, p.singular, p.plural)} nas 4 semanas` : 'em 4 semanas';
    frases.push(`Antes da app, ${textoDasFaltas(faltas)} ${em}, ${formatarEuros(somaDasFaltas(faltas, servicos))} perdidos.`);
  }
  return frases;
}

/**
 * O documento novo a partir do rascunho. O espaço com o primeiro sítio (completarEspaco), a regra a
 * começar hoje (ou no dia de um rascunho antigo, se ainda vem), os serviços com a lista de preços, as
 * pessoas que faltaram como clientes que já vinham antes da app (jaCliente) e as faltas como perdas
 * das 4 semanas antes (origem historico), cada uma com a pessoa, quando a dona a escreveu.
 * @param {object} rascunho
 * @param {Date|string} [agora]
 * @param {{gerarId?:() => string}} [opcoes]
 */
export function documentoDaConfiguracao(rascunho, agora = new Date(), { gerarId = novoId } = {}) {
  const doc = documentoVazio(agora);
  doc.espaco = completarEspaco({ ...doc.espaco, ...rascunho.espaco }, { gerarId });
  doc.regra = { ...REGRA_PADRAO, ...rascunho.regra, inicio: inicioDaRegra(rascunho.regra?.inicio, hoje(agora)) };
  delete doc.regra.tipo;
  doc.servicos = rascunho.servicos.map((s) => atualizarServico(s));
  const faltas = (rascunho.faltas ?? []).filter(faltaValida);
  const usadas = new Set(faltas.map((f) => f.pessoaId).filter(Boolean));
  doc.clientes = (rascunho.pessoas ?? []).filter((p) => pessoaValida(p) && usadas.has(p.id))
    .map((p) => criarCliente({ nome: p.nome, jaCliente: true, agora, gerarId: () => p.id }));
  const ids = new Set(doc.clientes.map((c) => c.id));
  doc.perdas = faltas.map((f) => {
    const s = doc.servicos.find((x) => x.id === f.servicoId);
    return perdaRapida({
      servico: { id: s?.id ?? null, precoCent: valorDaFalta(f, doc.servicos) },
      data: f.dia, tipo: f.tipo, origem: 'historico', clienteId: ids.has(f.pessoaId) ? f.pessoaId : null, gerarId,
    });
  });
  return doc;
}

/** Lê os serviços de uma demonstração personalizada, d/<codigo>.json. */
export async function lerDemoPersonalizada(codigo) {
  if (!codigoValido(codigo)) return null;
  try {
    const r = await fetch(`../d/${encodeURIComponent(codigo.toLowerCase())}.json`, { cache: 'no-cache' });
    if (!r.ok) return null;
    return validarDemoPersonalizada(await r.json());
  } catch {
    return null;
  }
}

/* ---------------------------------------------------------
   Página
   --------------------------------------------------------- */

function lerRascunho() {
  try { return lerRascunhoGuardado(localStorage.getItem(CHAVE_RASCUNHO)); } catch { return null; }
}

function apagarRascunho() {
  try { localStorage.removeItem(CHAVE_RASCUNHO); } catch { /* sem acesso */ }
}

// As peças da regra trazem a pergunta num título pequeno (.pergunta), para as Definições. Aqui a
// pergunta é o título do passo, por isso sai de lá. O título fica com o id dela, para o grupo de
// escolhas continuar a dizer-se por ela ao leitor de ecrã.
function perguntaNoTitulo(el, titulo) {
  const pergunta = el.querySelector('.pergunta');
  if (!pergunta) return;
  if (pergunta.id) titulo.id = pergunta.id;
  pergunta.remove();
}

// O valor marcado num grupo de escolhas de uma peça partilhada, lido sem validar nada.
const marcada = (raiz, seletor) => raiz.querySelector(`${seletor} input:checked`)?.value ?? null;

// "Assim chega ao cliente", "Assim chega à aluna", pela palavra do negócio e pelo nome do exemplo.
function rotuloDaPrevia(espaco, nome) {
  const pessoa = negocioDoEspaco(espaco).palavras.pessoa.singular;
  const ela = artigoDoNome(nome) === 'a';
  return `Assim chega ${ela ? 'à' : 'ao'} ${ela && pessoa.endsWith('o') ? `${pessoa.slice(0, -1)}a` : pessoa}`;
}

/**
 * Cria a configuração. Guarda o rascunho a cada toque.
 * @param {object} ctx
 * @param {{comecar:string|null, ecraPrincipal:boolean, aoAcabar:(doc, opcoes:{importado:boolean})=>void}} opcoes
 */
export function criarConfiguracao(ctx, { comecar = null, ecraPrincipal = false, aoAcabar }) {
  const agora = ctx.agora();
  const guardado = lerRascunho();
  const base = documentoVazio(agora);
  const rascunho = guardado?.rascunho ?? {
    espaco: { ...base.espaco },
    regra: { ...REGRA_PADRAO, inicio: hoje(agora) },
    // Os serviços sugeridos chegam com as áreas, marcados como Sugestão até a dona lhes tocar.
    servicos: [],
    faltas: [], // { id, dia, servicoId, tipo, pessoaId }
    pessoas: [], // { id, nome }, quem faltou nas 4 semanas antes
    codigo: comecar || '',
  };
  rascunho.regra = { ...REGRA_PADRAO, inicio: hoje(agora), ...rascunho.regra };
  // Começa no passo 0 (ecrã principal) só no iPhone fora da app instalada.
  let passo = guardado ? guardado.passo : (ecraPrincipal ? 0 : 1);
  let raiz = null;
  // Nos passos 5 e 6 os valores escritos só se guardam já certos. Se a app fechar a meio, ou a dona
  // for ao WhatsApp, guarda-se o que estiver certo nesse momento.
  let guardarAoSair = null;
  const aoSair = (e) => {
    if (e.type === 'pagehide' || document.visibilityState === 'hidden') guardarAoSair?.();
  };

  // Acabada a configuração, o rascunho sai e deixa de se guardar ao fechar a app.
  function acabar() {
    guardarAoSair = null;
    document.removeEventListener('visibilitychange', aoSair);
    window.removeEventListener('pagehide', aoSair);
    apagarRascunho();
  }

  function guardarRascunho() {
    try {
      localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify({ versao: VERSAO_DO_RASCUNHO, passo, rascunho }));
    } catch { /* sem espaço */ }
  }

  // Vindo da demonstração, os serviços, o nome, a cidade e as áreas chegam do código curto.
  if (comecar && !guardado) {
    lerDemoPersonalizada(comecar).then((dados) => {
      if (!dados) return;
      aplicarDemo(dados);
      guardarRascunho();
      if (raiz?.isConnected && passo <= 1) desenhar('lado');
    });
  }

  function aplicarDemo(dados) {
    rascunho.servicos = dados.servicos.map((s) => criarServico(s));
    rascunho.daDemo = true;
    if (!rascunho.espaco.nome) {
      rascunho.espaco.nome = dados.nome;
      if (typeof dados.artigo === 'string') rascunho.espaco.artigo = dados.artigo;
    }
    if (!rascunho.espaco.cidade) rascunho.espaco.cidade = dados.cidade;
    if (dados.areas?.length && !areasValidas(rascunho.espaco.areas).length) {
      rascunho.espaco.areas = areasValidas(dados.areas);
      rascunho.regra = { ...rascunho.regra, ...negocioDasAreas(rascunho.espaco.areas).regra };
      rascunho.areaDaRegra = rascunho.espaco.areas[0];
    }
  }

  const mesmasAreas = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  // Um rascunho de antes guardava a regra da primeira área que tinha.
  if (rascunho.areaDaRegra === undefined) rascunho.areaDaRegra = areasValidas(rascunho.espaco.areas)[0] ?? null;

  // Trocar as áreas junta ou tira os serviços sugeridos (servicosParaAsAreas), menos nos da
  // demonstração. A regra só volta à proposta quando muda a primeira área. Devolve true quando a
  // regra mudou depois de a dona já ter passado pelo passo 5, para o passo 1 o dizer.
  function aplicarAreas(areas) {
    const ids = areasValidas(areas);
    if (mesmasAreas(ids, areasValidas(rascunho.espaco.areas))) return false;
    if (!rascunho.daDemo) rascunho.servicos = servicosParaAsAreas(rascunho.servicos, ids, { faltas: rascunho.faltas });
    let regraReposta = false;
    if (regraMudaComAsAreas(rascunho.areaDaRegra, ids)) {
      rascunho.regra = { ...rascunho.regra, ...negocioDasAreas(ids).regra };
      rascunho.areaDaRegra = ids[0];
      regraReposta = Boolean(rascunho.regraVista);
      rascunho.regraVista = false;
    }
    rascunho.espaco.areas = ids;
    guardarRascunho();
    return regraReposta;
  }

  const primeiroServico = () => rascunho.servicos.find((s) => s.ativo !== false) ?? null;

  function titulo(texto) {
    return h('h1', { class: 'config__titulo', tabindex: '-1' }, texto);
  }

  // O topo do passo. O título, o passo numa palheta e a barra por baixo, que o leitor de ecrã lê como
  // "Passo 2 de 7, O nome". O passo 0, no iPhone, ainda não conta e fica com o título e o filete. O
  // resumo do fim já não conta e fica só com o título, como na maquete.
  function topo(tituloEl) {
    if (passo === PASSO_DO_RESUMO) return tituloEl;
    if (passo === 0) return h('div', { class: 'passos passos--sem-conta' }, tituloEl);
    const segmentos = Array.from({ length: PASSOS_CONTADOS }, (_, i) => i + 1);
    return h('div', { class: 'passos' },
      h('div', { class: 'passos__cabeca' }, tituloEl, h('span', { class: 'passos__palheta', 'aria-hidden': 'true' }, `${passo} de ${PASSOS_CONTADOS}`)),
      h('div', {
        class: 'passos__barra', role: 'progressbar', 'aria-label': 'Progresso da configuração',
        'aria-valuemin': '1', 'aria-valuemax': String(PASSOS_CONTADOS), 'aria-valuenow': String(passo),
        'aria-valuetext': `Passo ${passo} de ${PASSOS_CONTADOS}, ${NOMES_PASSOS[passo - 1]}`,
      }, segmentos.map((i) => h('span', { class: `passos__seg${i < passo ? ' passos__seg--feito' : ''}${i === passo ? ' passos__seg--atual' : ''}` }))));
  }

  // Cada passo devolve o título primeiro. Aqui junta-se o topo com o resto.
  function conteudoDoPasso() {
    guardarAoSair = null;
    const [tituloEl, ...resto] = ECRAS_DOS_PASSOS[passo]();
    return h('div', { class: 'pilha config' }, topo(tituloEl), ...resto);
  }

  // Recuar guarda o que estiver certo neste passo (aoRecuar) e volta, sem mostrar erros.
  function navegacao(avancar, { textoAvancar = 'Avançar', aoRecuar = null } = {}) {
    return h('div', { class: 'passos__navegacao' },
      passo > 1
        ? botao('Recuar', { classe: 'botao--fantasma', iconeNome: 'voltar', onclick: () => { aoRecuar?.(); irPara(passo - 1); } })
        : h('span'),
      botao(textoAvancar, { classe: 'botao--primario', onclick: avancar }));
  }

  function irPara(n) {
    const direcao = n > passo ? 'frente' : 'tras';
    passo = n;
    guardarRascunho();
    desenhar(direcao);
  }

  // Leva o foco ao primeiro campo com erro, para o teclado e o leitor de ecrã lá chegarem.
  const focarErro = (el) => el.querySelector('.campo--erro .campo__entrada, [aria-invalid="true"]')?.focus();

  /* ----- Passo 0, no iPhone ----- */
  function passoEcraPrincipal() {
    return [
      titulo('Primeiro, ponha a app no ecrã principal'),
      h('p', { class: 'texto-secundario' }, 'No iPhone, o Safari e a app no ecrã principal não partilham os dados. Por isso a configuração faz-se já na app.'),
      h('ol', { class: 'passo-a-passo' },
        h('li', {}, 'Toque no botão de partilhar do Safari, o quadrado com a seta para cima.'),
        h('li', {}, 'Escolha Adicionar ao ecrã principal e toque em Adicionar.'),
        h('li', {}, 'Feche o Safari e abra o Menos Faltas a partir do ícone novo.')),
      h('div', { class: 'passos__navegacao' },
        h('span'),
        botao('Continuar no Safari', { classe: 'botao--fantasma', onclick: () => irPara(1) })),
    ];
  }

  /* ----- Passo 1, o que faz ----- */
  function passoAreas() {
    // As áreas trazem as palavras, os serviços e a regra. Podem ser várias (um salão com cabeleireiro,
    // unhas e estética). Cada toque aplica-se logo, e tudo se muda nos passos seguintes.
    // Mudar a primeira área depois do passo 5 repõe a regra proposta, e diz-se aqui.
    const regraReposta = h('p', { class: 'campo__ajuda', role: 'status', hidden: true });
    const fAreas = escolherAreas({
      areas: rascunho.espaco.areas ?? [], esconderRotulo: true,
      aoMudar: (areas) => {
        if (!aplicarAreas(areas)) return;
        regraReposta.textContent = `Mudou a primeira área, e a regra voltou à proposta para ${tipoDeNegocio(areasValidas(areas)[0]).paraQuem}. Veja-a de novo nos passos 5 e 6.`;
        regraReposta.hidden = false;
      },
    });
    return [
      titulo('Que negócio tem?'),
      h('p', { class: 'texto-secundario' }, 'A app muda as palavras, os serviços e a regra para o seu negócio.'),
      fAreas.el,
      regraReposta,
      navegacao(() => {
        const areas = fAreas.ler();
        if (!areas.length) { fAreas.mostrarErro('Escolha pelo menos uma, ou Outro.'); return; }
        aplicarAreas(areas);
        irPara(2);
      }),
      h('div', { class: 'config__importar' },
        h('p', { class: 'texto-legenda' }, 'Já usava a app noutro telemóvel?'),
        botaoImportar(ctx, { classe: 'botao--fantasma botao--pequeno', depois: () => { acabar(); aoAcabar(ctx.loja.doc, { importado: true }); } })),
    ];
  }

  /* ----- Passo 2, o nome e o fim das mensagens ----- */
  function passoNome() {
    const fEspaco = formEspaco(rascunho.espaco, { regra: rascunho.regra, servico: primeiroServico(), textos: {}, agora: ctx.agora() });
    const guardar = () => {
      const e = fEspaco.atual();
      Object.assign(rascunho.espaco, { nome: e.nome, artigo: e.artigo, assinatura: e.assinatura });
      guardarRascunho();
    };
    fEspaco.el.addEventListener('input', guardar);
    fEspaco.el.addEventListener('change', guardar);
    return [
      titulo(tituloDoNome(rascunho.espaco)),
      fEspaco.el,
      navegacao(() => {
        const r = fEspaco.ler();
        if (!r.ok) return;
        Object.assign(rascunho.espaco, r.valores);
        irPara(3);
      }, { aoRecuar: guardar }),
    ];
  }

  /* ----- Passo 3, onde atende ----- */
  function passoOnde() {
    // Num sítio só os outros ficam de fora, como ao gravar (na configuração nenhum tem marcações).
    const guardar = ({ sitios, domicilio }) => {
      rascunho.espaco.sitios = sitios.filter((s) => s.ativo !== false);
      rascunho.espaco.domicilio = domicilio;
      guardarRascunho();
    };
    const fSitios = formSitios(rascunho.espaco, { esconderRotulo: true, obterEspaco: () => rascunho.espaco, aoMudar: guardar });
    return [
      titulo('Onde atende?'),
      fSitios.el,
      navegacao(() => {
        const s = fSitios.ler();
        if (!s.ok) return;
        guardar(s);
        irPara(4);
      }),
    ];
  }

  /* ----- Passo 4, os preços ----- */
  function passoPrecos() {
    const erro = h('p', { class: 'campo__erro', hidden: true, role: 'alert' });
    const mexer = () => { erro.hidden = true; guardarRascunho(); };
    const lista = listaServicos({
      obter: () => rascunho.servicos,
      criar: (v) => { rascunho.servicos.push(criarServico(v)); mexer(); },
      editar: (id, v) => { rascunho.servicos = rascunho.servicos.map((s) => (s.id === id ? servicoEditado(s, v) : s)); mexer(); },
      // Um serviço que já está numa falta das 4 semanas antes desliga-se, para a falta não o perder.
      apagar: (id) => {
        rascunho.servicos = rascunho.faltas.some((f) => f.servicoId === id)
          ? rascunho.servicos.map((s) => (s.id === id ? { ...s, ativo: false } : s))
          : rascunho.servicos.filter((s) => s.id !== id);
        mexer();
      },
      areas: () => rascunho.espaco.areas ?? [],
    });
    const negocio = negocioDoEspaco(rascunho.espaco);
    let texto = 'Com o preço e a duração. Toque num serviço para o mudar.';
    if (rascunho.daDemo) texto = 'São os serviços que viu na demonstração. Toque num serviço para mudar o preço ou a duração.';
    else if (negocio.areas.length && rascunho.servicos.some((s) => s.sugestao)) texto = `Sugestões para ${negocio.paraQuem}. Toque num serviço para pôr o seu preço e a duração.`;
    return [
      titulo('Os seus preços'),
      h('p', { class: 'texto-secundario' }, texto),
      lista.el,
      erro,
      navegacao(() => {
        if (!rascunho.servicos.some((s) => s.ativo !== false)) {
          limpar(erro).append(icone('aviso'), 'Acrescente pelo menos um serviço.');
          erro.hidden = false;
          return;
        }
        irPara(5);
      }),
    ];
  }

  /* ----- Passo 5, pede parte do preço antes? ----- */
  function passoPrePagamento() {
    // Daqui em diante a regra é a que a dona viu, e mudar a primeira área avisa antes de a repor.
    rascunho.regraVista = true;
    const pre = formPrePagamento(rascunho.regra, rascunho.espaco, { mbway: true, fatura: true });
    const t = titulo('Pede parte do preço antes?');
    perguntaNoTitulo(pre.el, t);
    const ler = () => {
      const r = pre.ler();
      if (r.ok) { Object.assign(rascunho.regra, r.regra); rascunho.espaco.mbway = r.mbway; }
      return r.ok;
    };
    // A escolha guarda-se ao toque. O valor, o prazo e o MB WAY ao sair de cada campo, ao avançar
    // ou recuar, e se a app fechar, sempre já certos.
    pre.el.addEventListener('change', (e) => {
      if (e.target.type !== 'radio') { if (ler()) guardarRascunho(); return; }
      const v = marcada(pre.el, '.escolhas--lista');
      if (v && v !== rascunho.regra.pedirA) { rascunho.regra.pedirA = v; guardarRascunho(); }
    });
    guardarAoSair = () => { if (ler()) guardarRascunho(); };
    return [
      t,
      pre.el,
      navegacao(() => {
        if (!ler()) { focarErro(pre.el); return; }
        irPara(6);
      }, { aoRecuar: ler }),
    ];
  }

  /* ----- Passo 6, quando é em cima da hora? ----- */
  function passoEmCima() {
    const emCima = formEmCimaDaHora(rascunho.regra, rascunho.espaco);
    const t = titulo('Quando é em cima da hora?');
    perguntaNoTitulo(emCima.el, t);
    const ler = () => {
      const r = emCima.ler();
      if (r.ok) Object.assign(rascunho.regra, { horasAviso: r.horasAviso, lembrarDiasAntes: r.lembrarDiasAntes });
      return r.ok;
    };
    // As horas das escolhas guardam-se ao toque. Outro ao sair do campo, ao avançar ou recuar, e se a
    // app fechar, sempre já certo.
    emCima.el.addEventListener('change', (e) => {
      if (e.target.type !== 'radio') { if (ler()) guardarRascunho(); return; }
      const v = Number(marcada(emCima.el, '.escolhas'));
      if (!Number.isInteger(v)) return;
      rascunho.regra.horasAviso = v;
      rascunho.regra.lembrarDiasAntes = lembrarDiasAntesPara(rascunho.regra, v);
      guardarRascunho();
    });
    guardarAoSair = () => { if (ler()) guardarRascunho(); };
    return [
      t,
      emCima.el,
      navegacao(() => {
        if (!ler()) return;
        irPara(7);
      }, { aoRecuar: ler }),
    ];
  }

  /* ----- Passo 7, quem faltou nas últimas 4 semanas ----- */
  function passoFaltas() {
    const diaHoje = hoje(ctx.agora());
    const servicos = rascunho.servicos.filter((s) => s.ativo !== false);
    const doServico = (id) => rascunho.servicos.find((s) => s.id === id);
    const daPessoa = (id) => rascunho.pessoas.find((p) => p.id === id);
    // As pessoas e as faltas do rascunho na forma do núcleo, para as sugestões dizerem "Faltou a 2 de
    // dezembro, há 1 semana" a quem já está na lista.
    const clientes = () => rascunho.pessoas.map((p) => ({ id: p.id, nome: p.nome, telefone: '', deConfianca: false, jaCliente: true }));
    const perdas = () => rascunho.faltas.map((f) => ({ id: f.id, clienteId: f.pessoaId ?? null, marcacaoId: null, data: f.dia, tipo: f.tipo }));

    const nomeServico = novoIdDom('antes-servico');
    const nomeQuando = novoIdDom('antes-quando');
    const nomeTipo = novoIdDom('antes-tipo');
    let fPessoa = null;
    const novaPessoa = () => escolherPessoa({
      rotulo: 'Quem faltou', clientes: clientes(), perdas: perdas(), espaco: rascunho.espaco, agora: ctx.agora(), opcional: true,
      ajuda: 'Com o nome, a app lembra-se da falta quando essa pessoa voltar a marcar.',
    });
    fPessoa = novaPessoa();
    const palavras = negocioDoEspaco(rascunho.espaco).palavras;
    const fServico = escolhas({
      rotulo: maiuscula(palavras.servico.singular), nome: nomeServico, valor: servicos[0]?.id,
      opcoes: servicos.map((s) => ({ valor: s.id, texto: s.nome, extra: formatarEuros(s.precoCent) })),
    });
    const fQuando = escolhas({ rotulo: 'Quando', nome: nomeQuando, valor: '1', opcoes: QUANDO_ESCOLHAS });
    const fTipo = escolhas({
      rotulo: 'O que aconteceu', nome: nomeTipo, valor: 'faltou',
      opcoes: [{ valor: 'faltou', texto: 'Faltou' }, { valor: 'desmarcou_tarde', texto: 'Desmarcou em cima da hora' }],
    });
    const acrescentar = botao('Acrescentar', { classe: 'botao--secundario', iconeNome: 'mais' });
    const caixa = h('div', { class: 'pilha config__acrescentar' }, fPessoa.el, fServico, fQuando, fTipo, acrescentar);

    const ul = h('ol', { class: 'faltas', role: 'list', 'aria-label': 'Faltas das 4 semanas antes' });
    const total = h('p', { 'aria-live': 'polite' });
    const fMarcacoes = campo({
      rotulo: `${palavras.marcacao.genero === 'f' ? 'Quantas' : 'Quantos'} ${palavras.marcacao.plural} teve nessas 4 semanas`, tipo: 'number', opcional: true,
      valor: rascunho.regra.marcacoesAntes ? String(rascunho.regra.marcacoesAntes) : '',
      ajuda: 'Conte na agenda. Serve para calcular a percentagem de faltas.', atributos: { inputmode: 'numeric', min: 0, max: 2000 },
    });
    const lerMarcacoes = () => {
      const t = fMarcacoes.entrada.value.trim();
      const n = t === '' ? 0 : Number(t);
      return Number.isInteger(n) && n >= 0 && n <= 2000 ? n : null;
    };
    fMarcacoes.entrada.addEventListener('input', () => {
      fMarcacoes.mostrarErro(null);
      const n = lerMarcacoes();
      if (n !== null) { rascunho.regra.marcacoesAntes = n; guardarRascunho(); }
    });

    // O nome de quem faltou, ou Sem nome. A descrição para o leitor de ecrã diz o dia, que está à esquerda.
    const quem = (f) => daPessoa(f.pessoaId)?.nome ?? '';
    const oQue = (f) => (f.tipo === 'faltou' ? 'Faltou' : 'Desmarcou em cima da hora');

    function desenharLista() {
      limpar(ul);
      const texto = textoDoTotal(rascunho.faltas, rascunho.servicos);
      total.textContent = semQuebra(texto) || 'Ainda não acrescentou nenhuma falta. Se ninguém faltou nessas semanas, avance.';
      total.className = texto ? 'config__total' : 'texto-secundario config__sem-faltas';
      ul.hidden = !rascunho.faltas.length;
      // As mais recentes primeiro. Cada falta como uma linha da Agenda, com o dia na coluna da hora.
      const ordem = [...rascunho.faltas].sort((a, b) => b.dia.localeCompare(a.dia));
      for (const f of ordem) {
        const s = doServico(f.servicoId);
        const nome = quem(f);
        const dia = formatarDiaCurto(f.dia);
        ul.append(h('li', { class: 'falta-linha', dataset: { id: f.id } },
          h('span', { class: 'falta-linha__dia', 'aria-hidden': 'true' },
            h('span', { class: 'falta-linha__numero' }, String(Number(f.dia.slice(8)))),
            h('span', { class: 'falta-linha__mes' }, MESES[Number(f.dia.slice(5, 7)) - 1].slice(0, 3))),
          h('span', { class: 'falta-linha__quem' },
            h('span', { class: 'falta-linha__nome' }, nome || 'Sem nome'),
            h('span', { class: 'falta-linha__detalhe' },
              h('span', { class: 'so-leitor' }, `${dia}, `),
              [oQue(f), s?.nome, formatarEuros(valorDaFalta(f, rascunho.servicos))].filter(Boolean).join(', '))),
          h('button', {
            type: 'button', class: 'botao-icone',
            'aria-label': `Tirar ${f.tipo === 'faltou' ? 'a falta' : 'a desmarcação'}${nome ? ` de ${nome}` : ''} de ${dia}`,
            onclick: (e) => tirar(f, e.currentTarget.closest('li')),
          }, icone('apagar'))));
      }
    }

    async function tirar(f, li) {
      const seguinte = li.nextElementSibling ?? li.previousElementSibling;
      rascunho.faltas = rascunho.faltas.filter((x) => x.id !== f.id);
      // Quem fica sem faltas sai das sugestões.
      rascunho.pessoas = rascunho.pessoas.filter((p) => rascunho.faltas.some((x) => x.pessoaId === p.id));
      guardarRascunho();
      anunciar(`${f.tipo === 'faltou' ? 'Falta tirada' : 'Desmarcação tirada'}`);
      await tirarDaLista(li);
      const id = seguinte?.dataset.id;
      desenharLista();
      trocarPessoa();
      (ul.querySelector(`[data-id="${id}"] .botao-icone`) ?? acrescentar).focus({ preventScroll: true });
    }

    // Uma escolha de pessoa nova, com as sugestões de agora. O serviço, o quando e o que aconteceu ficam.
    function trocarPessoa() {
      const nova = novaPessoa();
      fPessoa.el.replaceWith(nova.el);
      fPessoa = nova;
    }

    acrescentar.addEventListener('click', () => {
      const servicoId = valorEscolhido(fServico, nomeServico);
      if (!servicoId) return;
      const { cliente, nome } = fPessoa.ler();
      let pessoaId = cliente?.id ?? null;
      if (!pessoaId && nome) {
        pessoaId = novoId();
        rascunho.pessoas.push({ id: pessoaId, nome });
      }
      const id = novoId();
      const tipo = valorEscolhido(fTipo, nomeTipo) ?? 'faltou';
      rascunho.faltas.push({
        id, dia: diaDaFalta(valorEscolhido(fQuando, nomeQuando), diaHoje), servicoId, tipo, pessoaId,
        valorCent: doServico(servicoId)?.precoCent ?? 0,
      });
      guardarRascunho();
      desenharLista();
      trocarPessoa();
      anunciar(`${tipo === 'faltou' ? 'Falta' : 'Desmarcação'}${nome ? ` de ${nome}` : ''} acrescentada. ${textoDoTotal(rascunho.faltas, rascunho.servicos)}`);
      // A lista fica por baixo. Desce o mínimo para a linha nova se ver, e o foco volta a Quem faltou.
      ul.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      fPessoa.entrada.focus({ preventScroll: true });
    });
    desenharLista();

    return [
      titulo('Quem faltou nas últimas 4 semanas?'),
      h('p', { class: 'texto-secundario' }, 'Veja a agenda ou as conversas. Daqui a 4 semanas a app compara estas faltas com as de depois.'),
      caixa,
      total,
      ul,
      fMarcacoes.el,
      navegacao(() => {
        // Um nome escrito sem Acrescentar perdia-se. Pergunta-se antes de avançar.
        if (fPessoa.ler().nome) {
          fPessoa.mostrarErro('Toque em Acrescentar para juntar esta falta, ou apague o nome.');
          fPessoa.focar();
          return;
        }
        const n = lerMarcacoes();
        if (n === null) { fMarcacoes.mostrarErro('Escreva um número inteiro, por exemplo 96.'); fMarcacoes.entrada.focus(); return; }
        rascunho.regra.marcacoesAntes = n;
        irPara(PASSO_DO_RESUMO);
      }, {
        aoRecuar: () => { const n = lerMarcacoes(); if (n !== null) rascunho.regra.marcacoesAntes = n; },
      }),
    ];
  }

  /* ----- Passo 8, fica assim ----- */
  function passoResumo() {
    const diaHoje = hoje(ctx.agora());
    const comeca = textoDoInicio(inicioDaRegra(rascunho.regra.inicio, diaHoje), diaHoje);
    // A pessoa do exemplo é nova. Quando a regra pede a quem é novo, a primeira mensagem já pede o pré-pagamento.
    const comPrePagamento = ['todas', 'novas_e_faltosas'].includes(rascunho.regra.pedirA);
    const ex = exemploDaMensagem({ espaco: rascunho.espaco, regra: rascunho.regra, servico: primeiroServico(), textos: {}, agora: ctx.agora(), comPrePagamento });
    const previa = h('p', { class: 'mensagem-previa' }, ex.partes.map((p) => (p.tipo === 'texto'
      ? p.texto
      : h('span', { class: `mensagem-previa__variavel${p.tipo === 'em-falta' ? ' mensagem-previa__variavel--em-falta' : ''}` }, p.texto))));
    const gravar = botao('Começar', { classe: 'botao--primario' });
    gravar.addEventListener('click', () => gravarTudo(gravar));
    return [
      titulo('Fica assim'),
      h('ul', { class: 'config__resumo', role: 'list' },
        frasesDoResumo({ espaco: rascunho.espaco, servicos: rascunho.servicos, regra: rascunho.regra, faltas: rascunho.faltas }).map((f) => h('li', {}, f))),
      h('div', { class: 'decisao' }, h('p', { class: 'decisao__o-que' }, comeca.titulo), h('p', { class: 'decisao__porque' }, comeca.texto)),
      h('div', { class: 'pilha pilha--apertada' }, h('p', { class: 'campo__rotulo' }, rotuloDaPrevia(rascunho.espaco, ex.cliente)), previa),
      h('p', { class: 'campo__ajuda' }, 'Tudo se muda depois nas Definições.'),
      h('div', { class: 'passos__navegacao' },
        botao('Recuar', { classe: 'botao--fantasma', iconeNome: 'voltar', onclick: () => irPara(PASSO_DO_RESUMO - 1) }),
        gravar),
    ];
  }

  function gravarTudo(gravar) {
    if (gravar.disabled) return;
    gravar.disabled = true;
    let doc;
    try {
      doc = documentoDaConfiguracao(rascunho, ctx.agora());
      ctx.loja.substituir(doc);
    } catch (e) {
      gravar.disabled = false;
      ctx.toast(e instanceof ErroDados ? e.message : 'Não foi possível gravar. Tente outra vez.');
      return;
    }
    acabar();
    aoAcabar(doc, { importado: false });
  }

  const ECRAS_DOS_PASSOS = [passoEcraPrincipal, passoAreas, passoNome, passoOnde, passoPrecos, passoPrePagamento, passoEmCima, passoFaltas, passoResumo];

  function desenhar(direcao = 'lado') {
    const atualizar = () => {
      limpar(raiz);
      raiz.append(conteudoDoPasso());
      raiz.querySelector('.config__titulo')?.focus({ preventScroll: true });
    };
    trocarEcra(atualizar, { direcao });
  }

  return {
    /** Desenha o passo atual dentro de el (o main da app). */
    montar(el) {
      raiz = el;
      limpar(raiz);
      raiz.append(conteudoDoPasso());
      document.addEventListener('visibilitychange', aoSair);
      window.addEventListener('pagehide', aoSair);
    },
    get passo() { return passo; },
  };
}
