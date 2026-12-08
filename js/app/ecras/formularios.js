// Autor: Fábio Daniel Araújo Oliveira
// Peças de ecrã partilhadas pela Primeira configuração, pelas Definições e pela Nova marcação,
// adaptadas ao tipo de negócio. As áreas do negócio (várias de uma vez, com o que a escolha propõe
// por baixo), o nome do espaço com o fim das mensagens e o exemplo que muda ao toque, os sítios onde
// a dona atende, o serviço com vários preços com nome e a lista de serviços agrupada por área, a
// regra (pede parte do preço antes, e quando é em cima da hora) e a escolha de quem marca, com a
// última vez à vista. As contas ficam em funções puras exportadas, que os testes chamam sem página.

import {
  formatarEuros, normalizarTelefone, formatarTelefone, SINAL_MINIMO_CENT, ARTIGOS, espacoComPreposicao,
  artigoDoEspaco, sitioComPreposicao, artigoDoNome, modeloParaMarcacao, valoresDaMarcacao, trocarEspacoPorOnde,
  TIPOS, TIPOS_DE_NEGOCIO, PALAVRAS_GENERICAS, tipoDeNegocio, areasValidas, negocioDasAreas, negocioDoEspaco, juntarComE,
  criarSitio, sitiosAtivos, validarSitio, NOME_DO_PRIMEIRO_SITIO, NOME_DO_SITIO_MAXIMO, MORADA_MAXIMA,
  precosDoServico, validarPrecos, atualizarServico, mesmoNomeDePreco, PRECO_NORMAL, PRECOS_MAXIMOS, NOME_DO_PRECO_MAXIMO,
  ultimaMarcacao, textoDaUltimaVez, historicoCliente, textoDaUltimaFalta, HORAS_AVISO_ESCOLHAS,
  lembreteChegaATempo, diasAntesRecomendados, LEMBRAR_DIAS_ANTES_PADRAO, LEMBRAR_DIAS_ANTES_MAXIMO,
  dataDeLisboa, isoLisboa, proximoSabado, somarHoras, somarDias, diaLisboa, partesLisboa, diasEntre, diaDaSemana,
  DIAS_DA_SEMANA, formatarHora, formatarDiaCurto, haQuantoTempo, paraData, valorDoSinal, refDaMarcacao,
} from '../../nucleo/index.js';
import { h, icone, campo, escolhas, valorEscolhido, botao, limpar, novoIdDom, anunciar } from '../dom.js';
import { criarFolha, confirmar } from '../folhas.js';
import {
  centimosDeTexto, textoDeCentimos, formatarDuracao, DURACOES, procurarClientes, clientePeloNome, telefoneParaMostrar,
} from '../logica.js';

/** Texto de um telemóvel guardado para pôr num campo. */
const paraCampo = (t) => (t && normalizarTelefone(t) ? formatarTelefone(t) : '');
const maiuscula = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const minuscula = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : '');
const semAcentos = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** "da barbearia", "do estúdio", "ao cliente", "à cliente". */
function comArtigo(preposicao, palavra, genero = palavra.genero) {
  const f = genero === 'f';
  const contraida = { de: f ? 'da' : 'do', a: f ? 'à' : 'ao', em: f ? 'na' : 'no' }[preposicao];
  return `${contraida} ${palavra.singular}`;
}

/** A palavra de quem marca no género do nome de exemplo ("aluna" para a Rita). Cliente e paciente não mudam. */
function pessoaNoGenero(pessoa, artigo) {
  const genero = artigo === 'a' ? 'f' : 'm';
  if (genero === 'f' && pessoa.singular.endsWith('o')) return { ...pessoa, singular: `${pessoa.singular.slice(0, -1)}a`, genero };
  return { ...pessoa, genero };
}

/** Avisa quem ouve o formulário (as Definições prendem Gravar alterações em baixo) de que algo mudou. */
function avisarMudanca(el) {
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

/* ---------------------------------------------------------
   Áreas do negócio
   --------------------------------------------------------- */

/**
 * Liga ou desliga uma área, pela ordem dos toques (a primeira escolhida dá a regra). Outro não se
 * junta às outras. Escolher Outro tira as outras, e escolher uma área tira Outro.
 * @param {string[]} areas
 * @param {string} id
 * @returns {string[]}
 */
export function alternarArea(areas, id) {
  const atuais = areasValidas(areas);
  if (!TIPOS.includes(id)) return atuais;
  if (atuais.includes(id)) return atuais.filter((a) => a !== id);
  if (id === 'outro') return ['outro'];
  return [...atuais.filter((a) => a !== 'outro'), id];
}

// Até três serviços para a frase, um de cada área à vez, primeiro os de nome curto (sem " e ").
function servicosParaAFrase(negocio) {
  if (negocio.areas.length === 1 && negocio.areas[0] === 'outro') return [];
  const grupos = negocio.gruposDeServicos.map((g) => [
    ...g.servicos.filter((s) => !/ e /.test(s.nome)), ...g.servicos.filter((s) => / e /.test(s.nome)),
  ]);
  const escolhidos = [];
  for (let i = 0; escolhidos.length < 3 && grupos.some((g) => g[i]); i += 1) {
    for (const g of grupos) if (g[i] && escolhidos.length < 3) escolhidos.push(g[i].nome);
  }
  return escolhidos.map((n, i) => (i === 0 || negocio.servicosComMaiuscula ? n : minuscula(n)));
}

/** "lembrete na véspera", "lembrete 2 dias antes". */
function textoDoLembrete(dias) {
  return dias === 1 ? 'lembrete na véspera' : `lembrete ${dias} dias antes`;
}

/** O que a regra pede antes, dito pelo que faz ("10 € pagos antes só por quem já faltou"). */
function textoDoPagamentoAntes(regra) {
  if (regra.pedirA === 'ninguem') return 'nenhum pagamento antes';
  const quanto = regra.sinalTipo === 'percentagem' ? `${regra.sinalValor} % do preço pago antes` : `${formatarEuros(regra.sinalValor)} pagos antes`;
  const quem = {
    so_faltosas: 'só por quem já faltou',
    novas_e_faltosas: 'por quem já faltou e por quem vem pela primeira vez',
    todas: 'por toda a gente',
  }[regra.pedirA] ?? '';
  return `${quanto} ${quem}`.trim();
}

/**
 * O que a escolha de áreas propõe, para a caixa por baixo da grelha. null sem áreas.
 * "Para barbearias" e "Corte, barba e corte de criança, lembrete na véspera e nenhum pagamento antes.
 * Muda tudo nos passos seguintes."
 * @param {string[]} areas
 * @param {{depois?:string|null}} [opcoes] a frase do fim (na configuração, que tudo se muda depois)
 * @returns {{titulo:string, texto:string}|null}
 */
export function propostaDasAreas(areas, { depois = 'Muda tudo nos passos seguintes.' } = {}) {
  const ids = areasValidas(areas);
  if (!ids.length) return null;
  const n = negocioDasAreas(ids);
  const nomes = servicosParaAFrase(n);
  const lista = nomes.length ? juntarComE(nomes) : 'Os seus serviços';
  const frases = [`${lista}, ${textoDoLembrete(n.regra.lembrarDiasAntes)} e ${textoDoPagamentoAntes(n.regra)}.`];
  if (n.misto) frases.push(`A regra vem da primeira que escolheu, ${minuscula(tipoDeNegocio(ids[0]).nomeCurto)}.`);
  const p = n.palavras;
  const generica = (parte) => p[parte].singular === PALAVRAS_GENERICAS[parte].singular;
  const outrasPalavras = ids.some((id) => tipoDeNegocio(id).palavras.marcacao.singular !== p.marcacao.singular
    || tipoDeNegocio(id).palavras.pessoa.singular !== p.pessoa.singular);
  if (!generica('pessoa') || !generica('marcacao')) frases.push(`Fala em ${p.pessoa.plural} e ${p.marcacao.plural}.`);
  else if (n.misto && outrasPalavras) frases.push(`Fala em ${p.pessoa.plural} e ${p.marcacao.plural}, que servem a todas.`);
  if (depois) frases.push(depois);
  return { titulo: `Para ${n.paraQuem}`, texto: frases.join(' ') };
}

/**
 * A grelha das áreas do negócio, de escolha múltipla, com o que a escolha propõe por baixo.
 * @param {object} [p]
 * @param {string[]} [p.areas] as que já estão escolhidas
 * @param {string} [p.rotulo]
 * @param {boolean} [p.esconderRotulo] quando o título do ecrã já faz a pergunta
 * @param {string|null} [p.depois] a última frase da proposta
 * @param {(areas:string[]) => void} [p.aoMudar]
 * @returns {{el:HTMLElement, ler:() => string[], mostrarErro:(texto:string|null) => void}}
 */
export function escolherAreas({ areas = [], rotulo = 'Que negócio tem?', esconderRotulo = false, depois, aoMudar } = {}) {
  let atuais = areasValidas(areas);
  const nome = novoIdDom('areas');
  const fs = escolhas({
    rotulo, nome, tipo: 'checkbox',
    opcoes: TIPOS_DE_NEGOCIO.map((t) => ({ valor: t.id, texto: t.nomeCurto })),
  });
  fs.classList.add('escolhas--grelha', 'escolhas--areas');
  if (esconderRotulo) fs.querySelector('legend')?.classList.replace('campo__rotulo', 'so-leitor');
  const ajuda = h('p', { class: 'campo__ajuda' }, 'Pode escolher mais do que uma, por exemplo cabeleireiro e unhas.');
  const erro = h('p', { class: 'campo__erro', role: 'alert', hidden: true });
  const oQue = h('p', { class: 'decisao__o-que' });
  const porque = h('p', { class: 'decisao__porque' });
  const decisao = h('div', { class: 'decisao', 'aria-live': 'polite' }, oQue, porque);
  const el = h('div', { class: 'pilha pilha--apertada' }, fs, ajuda, erro, decisao);

  function desenhar() {
    for (const input of fs.querySelectorAll(`input[name="${nome}"]`)) input.checked = atuais.includes(input.value);
    const proposta = propostaDasAreas(atuais, depois === undefined ? {} : { depois });
    decisao.hidden = !proposta;
    oQue.textContent = proposta?.titulo ?? '';
    porque.textContent = proposta?.texto ?? '';
  }
  fs.addEventListener('change', (e) => {
    if (e.target?.name !== nome) return;
    atuais = alternarArea(atuais, e.target.value);
    erro.hidden = true;
    desenhar();
    aoMudar?.([...atuais]);
  });
  desenhar();

  return {
    el,
    ler: () => [...atuais],
    mostrarErro(texto) {
      erro.hidden = !texto;
      limpar(erro);
      if (!texto) return;
      erro.append(icone('aviso'), texto);
      fs.querySelector('input')?.focus({ preventScroll: true });
      el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    },
  };
}

/* ---------------------------------------------------------
   Espaço, o nome e o fim das mensagens
   --------------------------------------------------------- */

/** O artigo seguinte, para o toque no exemplo. no, na, nos, nas, em, e volta ao princípio. */
export function proximoArtigo(atual) {
  return ARTIGOS[(ARTIGOS.indexOf(atual) + 1) % ARTIGOS.length];
}

const primeiraPalavra = (nome) => semAcentos(nome).split(' ')[0] ?? '';

/** O nome de exemplo nas mensagens. Tiago numa barbearia, Rita nos outros negócios. */
function nomeDeExemplo(areas) {
  const ids = areasValidas(areas);
  return ids.length && ids.every((a) => a === 'barbearia') ? 'Tiago' : 'Rita';
}

/**
 * A mensagem de confirmação de exemplo, em partes para a página. O nome do espaço com o artigo vem à
 * parte (tipo onde), para se tocar e trocar. O fim (Obrigado ou Obrigada) vem como assinatura.
 * Sem nome, o sítio fica "na sua barbearia", em falta. A marcação de exemplo é no próximo sábado às
 * 10h30, no primeiro sítio, com o serviço dado (ou o primeiro sugerido para as áreas). Com
 * comPrePagamento é a confirmação que pede o pré-pagamento da regra, a primeira mensagem que uma
 * pessoa nova recebe quando a regra o pede a toda a gente ou a quem é novo (o resumo do fim).
 * @param {object} p
 * @param {object} p.espaco nome, artigo, assinatura, áreas e sítios
 * @param {object|null} [p.regra]
 * @param {object|null} [p.servico]
 * @param {object} [p.textos] os textos editados pela dona
 * @param {Date|string} [p.agora]
 * @param {boolean} [p.comPrePagamento]
 * @returns {{partes:{texto:string, tipo:'texto'|'variavel'|'em-falta'|'onde'|'assinatura'}[], onde:string, cliente:string}}
 */
export function exemploDaMensagem({ espaco = {}, regra = null, servico = null, textos = {}, agora = new Date(), comPrePagamento = false } = {}) {
  const negocio = negocioDoEspaco(espaco);
  const temNome = Boolean(String(espaco.nome ?? '').trim());
  const sv = servico ?? negocio.servicos[0] ?? null;
  const cliente = { id: null, nome: nomeDeExemplo(espaco.areas), contacto: null };
  const sitio = sitiosAtivos(espaco)[0] ?? null;
  const inicio = dataDeLisboa(proximoSabado(agora), '10h30');
  const precoCent = sv?.precoCent ?? 0;
  const pede = comPrePagamento && Boolean(regra);
  const marcacao = {
    inicio: isoLisboa(inicio),
    sitioId: sitio?.id ?? null,
    precoCent,
    sinal: pede
      ? { estado: 'pedido', valorCent: valorDoSinal(regra, precoCent), pedidoEm: isoLisboa(agora), recebidoEm: null, ref: refDaMarcacao(cliente.nome, inicio, []) }
      : { estado: 'nao_pedido', valorCent: 0 },
  };
  const contexto = { marcacao, cliente, servico: sv, espaco, regra, textos, agora };
  const modelo = trocarEspacoPorOnde(modeloParaMarcacao(pede ? 'confirmacao_sinal' : 'confirmacao', contexto));
  const valores = valoresDaMarcacao(contexto);
  const morada = String(sitio?.morada ?? '').trim();
  const sitioDoNegocio = negocio.palavras.sitio;
  const prefixo = temNome ? espacoComPreposicao('em', espaco) : `${sitioDoNegocio.genero === 'f' ? 'na sua' : 'no seu'} ${sitioDoNegocio.singular}`;
  const onde = temNome ? valores.onde : `${prefixo}${morada ? `, ${morada}` : ''}`;

  const partes = [];
  const texto = (t) => {
    // O fim da mensagem (Obrigado ou Obrigada) fica à vista, porque muda com a escolha de cima.
    for (const [i, bocado] of t.split(/\b(Obrigad[ao])\b/).entries()) {
      if (bocado) partes.push({ texto: bocado, tipo: i % 2 ? 'assinatura' : 'texto' });
    }
  };
  let ultimo = 0;
  for (const m of modelo.matchAll(/\{([^{}]+)\}/g)) {
    if (m.index > ultimo) texto(modelo.slice(ultimo, m.index));
    const chave = semAcentos(m[1]);
    if (chave === 'onde') {
      partes.push({ texto: prefixo, tipo: temNome ? 'onde' : 'em-falta' });
      // O resto ("de Braga, Avenida da Liberdade 120") à parte, com o espaço e a vírgula fora do realce.
      const [, separador, resto] = /^([\s,]*)([\s\S]*)$/.exec(onde.startsWith(prefixo) ? onde.slice(prefixo.length) : '');
      if (separador) partes.push({ texto: separador, tipo: 'texto' });
      if (resto) partes.push({ texto: resto, tipo: 'variavel' });
    } else {
      const v = Object.entries(valores).find(([k]) => semAcentos(k) === chave)?.[1];
      const cheio = v !== undefined && v !== null && v !== '';
      partes.push({ texto: cheio ? String(v) : m[0], tipo: cheio ? 'variavel' : 'em-falta' });
    }
    ultimo = m.index + m[0].length;
  }
  if (ultimo < modelo.length) texto(modelo.slice(ultimo));
  return { partes, onde: temNome ? prefixo : '', cliente: cliente.nome };
}

/** "Nome da barbearia", "Nome do estúdio". */
function rotuloDoNome(negocio) {
  return `Nome ${comArtigo('de', negocio.palavras.sitio)}`;
}

/**
 * O nome do espaço, o fim das mensagens (Obrigado ou Obrigada) e a mensagem de exemplo, que muda a
 * cada toque. Sem WhatsApp do espaço, sem cidade e sem Antes do nome. O artigo adivinha-se pelo nome
 * e troca-se a tocar no exemplo. Os dados antigos desses campos ficam guardados (ler não os devolve).
 * @param {object} espaco
 * @param {object} [opcoes]
 * @param {boolean} [opcoes.assinatura] mostra Como acaba as mensagens
 * @param {object|null} [opcoes.regra] para as horas do exemplo
 * @param {object|null} [opcoes.servico] o serviço do exemplo
 * @param {object} [opcoes.textos] os textos editados pela dona
 * @param {Date|string} [opcoes.agora]
 * @returns {{el:HTMLElement, ler:() => {ok:boolean, valores:{nome:string, artigo:string|undefined, assinatura?:string}},
 *   mudar:(m:{areas?:string[], sitios?:object[], regra?:object, servico?:object|null}) => void, atual:() => object}}
 */
export function formEspaco(espaco, { assinatura = true, regra = null, servico = null, textos = {}, agora = new Date() } = {}) {
  const estado = { areas: areasValidas(espaco.areas), sitios: espaco.sitios ?? [] };
  let regraAtual = regra;
  let servicoAtual = servico;
  let artigo = typeof espaco.artigo === 'string' && ARTIGOS.includes(espaco.artigo) ? espaco.artigo : undefined;
  let palavraDoArtigo = primeiraPalavra(espaco.nome);

  const fNome = campo({
    rotulo: rotuloDoNome(negocioDoEspaco(estado)), valor: espaco.nome ?? '',
    atributos: { autocomplete: 'organization', autocapitalize: 'words', maxlength: 80 },
  });
  const rotuloNome = fNome.el.querySelector('.campo__rotulo');
  const nomeAssinatura = novoIdDom('assinatura');
  const fAssinatura = assinatura ? escolhas({
    rotulo: 'Como acaba as mensagens?', nome: nomeAssinatura, valor: espaco.assinatura === 'obrigado' ? 'obrigado' : 'obrigada',
    opcoes: [{ valor: 'obrigado', texto: 'Obrigado' }, { valor: 'obrigada', texto: 'Obrigada' }],
    aoMudar: () => desenharExemplo(),
  }) : null;

  const rotuloPrevia = h('p', { class: 'campo__rotulo' });
  const previa = h('p', { class: 'mensagem-previa' });
  const idAjuda = novoIdDom('previa-ajuda');
  const ajudaPrevia = h('p', { class: 'campo__ajuda', id: idAjuda });
  const el = h('div', { class: 'pilha' }, fNome.el, fAssinatura,
    h('div', { class: 'pilha pilha--apertada' }, rotuloPrevia, previa, ajudaPrevia));

  function espacoAtual() {
    const e = { ...espaco, ...estado, nome: fNome.entrada.value.trim(), artigo };
    if (fAssinatura) e.assinatura = valorEscolhido(fAssinatura, nomeAssinatura) ?? 'obrigada';
    return e;
  }

  function desenharExemplo() {
    const e = espacoAtual();
    const ex = exemploDaMensagem({ espaco: e, regra: regraAtual, servico: servicoAtual, textos, agora });
    const pessoa = pessoaNoGenero(negocioDoEspaco(e).palavras.pessoa, artigoDoNome(ex.cliente));
    rotuloPrevia.textContent = `Assim chega ${comArtigo('a', pessoa)}`;
    limpar(previa);
    for (const p of ex.partes) {
      if (p.tipo === 'texto') previa.append(p.texto);
      else if (p.tipo === 'onde') {
        previa.append(h('button', { type: 'button', class: 'mensagem-previa__trocar', 'aria-describedby': idAjuda, onclick: trocarArtigo }, p.texto));
      } else {
        previa.append(h('span', { class: `mensagem-previa__variavel${p.tipo === 'em-falta' ? ' mensagem-previa__variavel--em-falta' : ''}` }, p.texto));
      }
    }
    ajudaPrevia.textContent = ex.onde
      ? `Se «${ex.onde}» não soar bem, toque para trocar.`
      : 'Escreva o nome para ver como fica.';
  }

  function trocarArtigo() {
    const e = espacoAtual();
    artigo = proximoArtigo(artigoDoEspaco(e));
    palavraDoArtigo = primeiraPalavra(e.nome);
    desenharExemplo();
    previa.querySelector('.mensagem-previa__trocar')?.focus();
    anunciar(`Fica «${espacoComPreposicao('em', espacoAtual())}»`);
    avisarMudanca(el);
  }

  fNome.entrada.addEventListener('input', () => {
    fNome.mostrarErro(null);
    // O artigo trocado à mão vale para aquele nome. Com outra primeira palavra, a app volta a adivinhar.
    if (artigo !== undefined && primeiraPalavra(fNome.entrada.value) !== palavraDoArtigo) artigo = undefined;
    desenharExemplo();
  });
  desenharExemplo();

  function ler() {
    const nome = fNome.entrada.value.trim();
    let erro = null;
    if (!nome) erro = `Escreva o nome ${comArtigo('de', negocioDoEspaco(estado).palavras.sitio)}, como o conhecem.`;
    else if (nome.length > 80) erro = 'O nome é comprido demais.';
    fNome.mostrarErro(erro);
    if (erro) fNome.entrada.focus();
    // Sem toque no exemplo fica sem artigo guardado (undefined), para o núcleo adivinhar pelo nome.
    const valores = { nome, artigo };
    if (fAssinatura) valores.assinatura = valorEscolhido(fAssinatura, nomeAssinatura) ?? 'obrigada';
    return { ok: !erro, valores };
  }

  function mudar(m = {}) {
    if (m.areas) estado.areas = areasValidas(m.areas);
    if (m.sitios) estado.sitios = m.sitios;
    if (m.regra) regraAtual = m.regra;
    if ('servico' in m) servicoAtual = m.servico;
    rotuloNome.textContent = rotuloDoNome(negocioDoEspaco(estado));
    desenharExemplo();
  }

  return { el, ler, mudar, atual: espacoAtual };
}

function campoMbway(espaco, demo) {
  // Na demonstração as mensagens dizem «número do Estúdio Malva» (acoes.js, valoresDa).
  const doEspaco = espaco.nome?.trim() ? `número ${espacoComPreposicao('de', espaco)}` : 'número do espaço';
  return campo({
    rotulo: 'Número MB WAY', tipo: 'tel', valor: demo ? '' : paraCampo(espaco.mbway),
    ajuda: demo ? `Na demonstração as mensagens dizem «${doEspaco}», ou o seu número se o puser em Experimente.` : 'O número para onde lhe enviam o pré-pagamento.',
    atributos: { inputmode: 'tel', placeholder: '912 345 678' },
  });
}

/* ---------------------------------------------------------
   Sítios, onde a dona atende
   --------------------------------------------------------- */

const mesmoNome = (a, b) => semAcentos(a) !== '' && semAcentos(a) === semAcentos(b);

/**
 * Os sítios a gravar. Num sítio só, o primeiro em uso fica com a morada escrita e os outros em uso
 * saem da lista, ou ficam desligados se já houver marcações neles. Em mais do que um, a lista fica
 * como a dona a deixou. Os sítios já desligados ficam sempre, para as marcações antigas.
 * @param {object} p
 * @param {object[]} p.sitios
 * @param {'um'|'varios'} p.modo
 * @param {string} [p.morada] a morada escrita no modo um
 * @param {(id:string) => boolean} [p.emUso]
 * @param {() => string} [p.gerarId]
 * @returns {object[]}
 */
export function sitiosParaGravar({ sitios = [], modo = 'um', morada = '', emUso = () => false, gerarId } = {}) {
  const lista = sitios.map((s) => ({ ...s }));
  if (modo === 'varios') return lista;
  let principal = lista.find((s) => s.ativo !== false);
  if (!principal) {
    principal = criarSitio({ nome: NOME_DO_PRIMEIRO_SITIO, ...(gerarId ? { gerarId } : {}) });
    lista.unshift(principal);
  }
  principal.morada = String(morada ?? '').trim();
  return lista.flatMap((s) => {
    if (s === principal || s.ativo === false) return [s];
    return emUso(s.id) ? [{ ...s, ativo: false }] : [];
  });
}

/**
 * O que falta acertar nos sítios antes de gravar, ou null.
 * @param {object[]} sitios
 * @param {'um'|'varios'} modo
 * @returns {string|null}
 */
export function erroDosSitios(sitios, modo) {
  const ativos = sitiosAtivos({ sitios });
  if (modo !== 'varios') {
    return String(ativos[0]?.morada ?? '').length > MORADA_MAXIMA ? 'A morada é comprida demais.' : null;
  }
  if (ativos.length < 2) return 'Acrescente o outro sítio, ou escolha Num sítio só.';
  const semNome = ativos.find((s) => mesmoNome(s.nome, NOME_DO_PRIMEIRO_SITIO));
  if (semNome) return `Toque em ${semNome.nome} e escreva onde fica, por exemplo a cidade.`;
  if (ativos.some((s, i) => ativos.slice(0, i).some((o) => mesmoNome(o.nome, s.nome)))) return 'Há dois sítios com o mesmo nome.';
  return null;
}

/** "na Barbearia Avenida de Guimarães", como o sítio fica nas mensagens. */
export function sitioNaFrase(espaco, nome) {
  if (!String(nome ?? '').trim()) return '';
  return String(espaco?.nome ?? '').trim()
    ? `${espacoComPreposicao('em', espaco)} ${sitioComPreposicao('de', { nome })}`
    : sitioComPreposicao('em', { nome });
}

/**
 * Folha para acrescentar ou mudar um sítio, com o nome (como fica nas mensagens) e a morada.
 * @param {object|null} sitio
 * @param {{espaco?:object, aoGravar:(valores:{nome:string, morada:string}) => void, aoApagar?:(() => void)|null}} p
 */
export function abrirSitio(sitio, { espaco = {}, aoGravar, aoApagar = null }) {
  const nomeInicial = sitio && !mesmoNome(sitio.nome, NOME_DO_PRIMEIRO_SITIO) ? sitio.nome : '';
  const fNome = campo({ rotulo: 'Nome do sítio', valor: nomeInicial, ajuda: ' ', atributos: { autocapitalize: 'words', placeholder: 'Guimarães', maxlength: NOME_DO_SITIO_MAXIMO } });
  const fMorada = campo({ rotulo: 'Morada', valor: sitio?.morada ?? '', opcional: true, atributos: { autocomplete: 'street-address', autocapitalize: 'sentences', placeholder: 'Rua de Santo António 45', maxlength: MORADA_MAXIMA } });
  const ajudaNome = fNome.el.querySelector('.campo__ajuda');
  const mostrarFrase = () => {
    const nome = fNome.entrada.value.trim();
    ajudaNome.textContent = nome ? `Nas mensagens fica «${sitioNaFrase(espaco, nome)}».` : 'A cidade, a terra ou a rua.';
  };
  fNome.entrada.addEventListener('input', () => { fNome.mostrarErro(null); mostrarFrase(); });
  mostrarFrase();
  const gravar = botao('Gravar', { classe: 'botao--primario' });
  const corpo = [fNome.el, fMorada.el];
  if (sitio && aoApagar) {
    corpo.push(botao('Apagar sítio', { classe: 'botao--fantasma texto-erro', iconeNome: 'apagar', onclick: async () => { await fechar(); aoApagar(); } }));
  }
  const { fechar } = criarFolha({
    titulo: sitio ? 'Mudar sítio' : 'Novo sítio',
    corpo,
    foco: fNome.entrada,
    rodape: [botao('Cancelar', { classe: 'botao--secundario', 'data-fechar-folha': true }), gravar],
  });
  gravar.addEventListener('click', () => {
    const r = validarSitio({ nome: fNome.entrada.value, morada: fMorada.entrada.value });
    if (!r.erros.nome && mesmoNome(r.valores.nome, NOME_DO_PRIMEIRO_SITIO)) r.erros.nome = 'Escreva onde fica, por exemplo a cidade.';
    fNome.mostrarErro(r.erros.nome ?? null);
    fMorada.mostrarErro(r.erros.morada ?? null);
    if (r.erros.nome || r.erros.morada) {
      (r.erros.nome ? fNome : fMorada).entrada.focus();
      return;
    }
    aoGravar(r.valores);
    fechar();
  });
}

/**
 * Onde a dona atende. Num sítio só pergunta só a morada. Em mais do que um mostra a lista, com o nome
 * e a morada de cada um, e Acrescentar sítio. Por baixo, Também vou a casa das pessoas, nos negócios
 * onde faz sentido (ou se já estava ligado).
 * @param {object} espaco
 * @param {object} [opcoes]
 * @param {(id:string) => boolean} [opcoes.emUso] o sítio tem marcações (então desliga-se, não se apaga)
 * @param {() => object} [opcoes.obterEspaco] o espaço com o nome que está escrito, para as frases
 * @param {boolean} [opcoes.esconderRotulo] quando a secção já se chama Onde atende
 * @param {(v:{sitios:object[], domicilio:boolean}) => void} [opcoes.aoMudar]
 * @returns {{el:HTMLElement, ler:() => {ok:boolean, sitios:object[], domicilio:boolean}, mudar:(m:{areas?:string[]}) => void}}
 */
export function formSitios(espaco, { emUso = () => false, obterEspaco = () => espaco, esconderRotulo = false, aoMudar } = {}) {
  let sitios = (Array.isArray(espaco.sitios) && espaco.sitios.length
    ? espaco.sitios
    : [criarSitio({ nome: String(espaco.cidade ?? '').trim() || NOME_DO_PRIMEIRO_SITIO })]).map((s) => ({ ...s }));
  let modo = sitiosAtivos({ sitios }).length > 1 ? 'varios' : 'um';

  const nomeModo = novoIdDom('sitios');
  const extras = extrasDoModo(espaco.areas);
  const fModo = escolhas({
    rotulo: 'Onde atende?', nome: nomeModo, valor: modo,
    opcoes: [
      { valor: 'um', texto: 'Num sítio só', extra: extras.um },
      { valor: 'varios', texto: 'Em mais do que um sítio', extra: extras.varios },
    ],
    aoMudar: (v) => mudarModo(v),
  });
  fModo.classList.add('escolhas--lista');
  const legenda = fModo.querySelector('legend');
  if (esconderRotulo) legenda?.classList.replace('campo__rotulo', 'so-leitor');
  legenda?.after(h('p', { class: 'texto-secundario' }, 'A morada vai nas mensagens, para ninguém ir ao sítio errado.'));

  const fMorada = campo({
    rotulo: 'Morada', opcional: true, valor: sitiosAtivos({ sitios })[0]?.morada ?? '',
    atributos: { autocomplete: 'street-address', autocapitalize: 'sentences', placeholder: 'Rua da Sé 12, Braga', maxlength: MORADA_MAXIMA },
  });
  fMorada.entrada.addEventListener('input', () => { fMorada.mostrarErro(null); aoMudar?.(atual()); });

  const ul = h('ul', { class: 'sitios', role: 'list' });
  const erro = h('p', { class: 'campo__erro', role: 'alert', hidden: true });
  const acrescentar = botao('Acrescentar sítio', {
    classe: 'botao--secundario', iconeNome: 'mais',
    onclick: () => abrirSitio(null, { espaco: obterEspaco(), aoGravar: (v) => { sitios.push(criarSitio(v)); depoisDeMudar(); } }),
  });
  const blocoVarios = h('div', { class: 'pilha pilha--apertada' }, ul, acrescentar,
    h('p', { class: 'campo__ajuda' }, 'Cada sítio com o nome da cidade ou da rua, que vai nas mensagens a seguir ao seu.'));

  const domicilio = h('input', { class: 'interruptor__controlo', type: 'checkbox', role: 'switch' });
  domicilio.checked = espaco.domicilio === true;
  const fDomicilio = h('label', { class: 'interruptor' },
    h('span', { class: 'interruptor__texto' }, 'Também vou a casa das pessoas', h('small', {}, 'A mensagem diz que vai a casa da pessoa.')),
    domicilio);
  domicilio.addEventListener('change', () => aoMudar?.(atual()));

  const el = h('div', { class: 'pilha' }, fModo, fMorada.el, blocoVarios, erro, fDomicilio);

  function atual() {
    return {
      sitios: sitiosParaGravar({ sitios, modo, morada: fMorada.entrada.value, emUso: () => true }),
      domicilio: domicilio.checked,
    };
  }

  function depoisDeMudar() {
    erro.hidden = true;
    desenharLista();
    aoMudar?.(atual());
    avisarMudanca(el);
  }

  function desenharLista() {
    limpar(ul);
    for (const s of sitiosAtivos({ sitios })) {
      ul.append(h('li', {}, h('button', {
        type: 'button', class: 'sitio-linha', 'aria-label': `Mudar ${s.nome}, ${s.morada || 'sem morada'}`,
        onclick: () => abrirSitio(s, {
          espaco: obterEspaco(),
          aoGravar: (v) => { sitios = sitios.map((x) => (x.id === s.id ? { ...x, ...v } : x)); depoisDeMudar(); },
          aoApagar: async () => {
            const usado = emUso(s.id);
            const ok = await confirmar({
              titulo: 'Apagar sítio',
              texto: usado
                ? `${s.nome} deixa de aparecer nas marcações novas. As marcações que já lá estão ficam como estão.`
                : `${s.nome} sai da lista de sítios.`,
              sim: 'Apagar', perigo: true,
            });
            if (!ok) return;
            sitios = usado ? sitios.map((x) => (x.id === s.id ? { ...x, ativo: false } : x)) : sitios.filter((x) => x.id !== s.id);
            depoisDeMudar();
          },
        }),
      },
      h('span', { class: 'sitio-linha__texto' },
        h('span', { class: 'sitio-linha__nome' }, s.nome),
        h('span', { class: 'sitio-linha__morada' }, s.morada || 'Sem morada')),
      icone('editar', 'sitio-linha__icone'))));
    }
  }

  function mudarModo(v) {
    if (v === modo) return;
    if (v === 'varios') {
      // A morada escrita passa para o primeiro sítio da lista.
      const primeiro = sitiosAtivos({ sitios })[0];
      if (primeiro) sitios = sitios.map((s) => (s === primeiro ? { ...s, morada: fMorada.entrada.value.trim() } : s));
    } else {
      fMorada.entrada.value = sitiosAtivos({ sitios })[0]?.morada ?? '';
    }
    modo = v;
    erro.hidden = true;
    mostrar();
    aoMudar?.(atual());
  }

  function mostrar() {
    fMorada.el.hidden = modo !== 'um';
    blocoVarios.hidden = modo !== 'varios';
    if (modo === 'varios') desenharLista();
  }

  // Ir a casa das pessoas só aparece nos negócios onde faz sentido, ou se já estava ligado.
  function mostrarDomicilio(areas) {
    fDomicilio.hidden = !(negocioDasAreas(areas).mostra.domicilio || domicilio.checked);
  }

  mostrar();
  mostrarDomicilio(espaco.areas);

  function ler() {
    const lista = sitiosParaGravar({ sitios, modo, morada: fMorada.entrada.value, emUso });
    const texto = erroDosSitios(lista, modo);
    if (modo === 'um') {
      fMorada.mostrarErro(texto);
      if (texto) fMorada.entrada.focus();
    } else {
      erro.hidden = !texto;
      limpar(erro);
      if (texto) {
        erro.append(icone('aviso'), texto);
        erro.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
    return { ok: !texto, sitios: lista, domicilio: domicilio.checked && !fDomicilio.hidden };
  }

  function mudar(m = {}) {
    if (!m.areas) return;
    mostrarDomicilio(m.areas);
    // As frases das escolhas seguem as palavras das áreas novas.
    for (const [valor, texto] of Object.entries(extrasDoModo(m.areas))) {
      const extra = fModo.querySelector(`input[value="${valor}"]`)?.closest('.escolha')?.querySelector('.escolha__extra');
      if (extra) extra.textContent = texto;
    }
  }

  return { el, ler, mudar };
}

// As frases das escolhas de Onde atende, nas palavras do negócio ("Uma morada para todas as sessões").
function extrasDoModo(areas) {
  const p = negocioDasAreas(areas).palavras.marcacao;
  return {
    um: `Uma morada para ${p.genero === 'f' ? 'todas as' : 'todos os'} ${p.plural}.`,
    varios: `Escolhe o sítio em cada ${p.singular}.`,
  };
}

/* ---------------------------------------------------------
   Regra, o pré-pagamento e o em cima da hora
   --------------------------------------------------------- */

/**
 * As escolhas de Pede parte do preço antes?, por esta ordem. A que a primeira área propõe diz
 * "Proposto para barbearias".
 * @param {object} espaco
 * @returns {{valor:string, texto:string, extra:string|null}[]}
 */
export function opcoesDoPrePagamento(espaco) {
  const pessoa = negocioDoEspaco(espaco).palavras.pessoa;
  const opcoes = [
    { valor: 'ninguem', texto: 'Não, só lembretes', extra: null },
    { valor: 'so_faltosas', texto: 'Só a quem já faltou', extra: 'Quem nunca faltou não paga nada antes.' },
    { valor: 'novas_e_faltosas', texto: 'A quem já faltou e a quem vem pela primeira vez', extra: `Quem já é ${pessoa.singular} e nunca faltou não paga nada antes.` },
    { valor: 'todas', texto: 'A toda a gente', extra: 'Também a quem nunca faltou.' },
  ];
  const primeira = areasValidas(espaco?.areas)[0];
  if (!primeira) return opcoes;
  const t = tipoDeNegocio(primeira);
  return opcoes.map((o) => (o.valor === t.regra.pedirA
    ? { ...o, extra: [`Proposto para ${t.paraQuem}.`, o.extra].filter(Boolean).join(' ') }
    : o));
}

/**
 * Pede parte do preço antes? Com Não esconde o valor, o prazo para pagar, o MB WAY e a fatura, e os
 * valores guardados ficam como estavam. ler() devolve { ok, regra (só o que esta peça muda), mbway }.
 * @param {object} regra
 * @param {object} espaco
 * @param {{mbway?:boolean, fatura?:boolean, demo?:boolean, aoMudar?:(v:{pedir:boolean}) => void}} [opcoes]
 */
export function formPrePagamento(regra, espaco, { mbway = true, fatura = true, demo = false, aoMudar } = {}) {
  const negocio = negocioDoEspaco(espaco);
  const idTitulo = novoIdDom('pre-pagamento');
  const titulo = h('h3', { class: 'pergunta', id: idTitulo }, 'Pede parte do preço antes?');
  const explicacao = h('p', { class: 'texto-secundario' }, 'É o pré-pagamento. A pessoa paga parte do preço por MB WAY e o valor é descontado no dia. Se faltar ou desmarcar em cima da hora, o pré-pagamento fica consigo.');
  const nomePedir = novoIdDom('pedir-a');
  const fPedirA = escolhas({ rotulo: 'Pede parte do preço antes?', nome: nomePedir, valor: regra.pedirA, opcoes: opcoesDoPrePagamento(espaco), aoMudar: () => mostrar() });
  fPedirA.classList.add('escolhas--lista');
  fPedirA.querySelector('legend')?.remove();
  fPedirA.setAttribute('aria-labelledby', idTitulo);
  const notaNao = h('p', { class: 'campo__ajuda' }, 'Se alguém faltar, a app propõe pedir um pré-pagamento a essa pessoa na marcação seguinte, só a ela.');

  const nomeTipo = novoIdDom('sinal-tipo');
  const fTipo = escolhas({
    rotulo: 'Quanto pede', nome: nomeTipo, valor: regra.sinalTipo,
    opcoes: [{ valor: 'fixo', texto: 'Valor fixo' }, { valor: 'percentagem', texto: 'Parte do preço' }],
    aoMudar: (v) => mudarTipo(v),
  });
  const valorInicial = regra.sinalTipo === 'percentagem' ? String(regra.sinalValor) : textoDeCentimos(regra.sinalValor);
  const fValor = campo({ rotulo: 'Valor do pré-pagamento', valor: valorInicial, sufixo: regra.sinalTipo === 'percentagem' ? '%' : '€', atributos: { inputmode: 'decimal' }, ajuda: 'Arredondado ao euro, nunca abaixo de 5 €.' });
  function mudarTipo(tipo) {
    const sufixo = fValor.el.querySelector('.campo__sufixo');
    if (sufixo) sufixo.textContent = tipo === 'percentagem' ? '%' : '€';
    fValor.entrada.value = tipo === 'percentagem' ? '30' : '10';
  }
  const notaConfianca = h('p', { class: 'campo__ajuda' }, 'A quem é de confiança nunca se pede pré-pagamento.');
  const fPrazo = campo({
    rotulo: 'Prazo para pagar', tipo: 'number', valor: String(regra.prazoSinalHoras), sufixo: 'horas',
    atributos: { inputmode: 'numeric', min: 1, max: 168 },
    ajuda: `Conta desde que pede. Acaba sempre, no máximo, duas horas antes ${comArtigo('de', negocio.palavras.marcacao)}.`,
  });
  const fMbway = mbway ? campoMbway(espaco, demo) : null;
  // Com Não, só lembretes, um número MB WAY que já existe (escrito num Pedir pré-pagamento desta vez)
  // fica à vista, para se poder ver e corrigir.
  const mbwaySempre = Boolean(fMbway) && !demo && Boolean(espaco.mbway);
  const ajudaMbway = fMbway?.el.querySelector('.campo__ajuda');
  const ajudaMbwayComRegra = ajudaMbway?.textContent ?? '';
  const avisoFatura = fatura ? h('div', { class: 'aviso', role: 'note' }, icone('regra', 'aviso__icone'), h('div', { class: 'aviso__texto' },
    h('p', { class: 'aviso__titulo' }, 'O pré-pagamento e a fatura'),
    h('p', {}, 'O pré-pagamento pode ter de ser faturado logo que o recebe. Confirme com quem lhe trata da contabilidade. A app não passa faturas.'))) : null;
  const blocoPre = h('div', { class: 'pilha' }, notaConfianca, fTipo, fValor.el, fPrazo.el, fMbway?.el, avisoFatura);

  const el = h('div', { class: 'pilha' }, h('div', { class: 'pilha pilha--apertada' }, titulo, explicacao), fPedirA, notaNao, blocoPre);

  const pedirEscolhido = () => valorEscolhido(fPedirA, nomePedir) ?? regra.pedirA;
  function mostrar() {
    const pedir = pedirEscolhido() !== 'ninguem';
    blocoPre.hidden = !pedir;
    notaNao.hidden = pedir;
    if (mbwaySempre) {
      if (pedir) blocoPre.insertBefore(fMbway.el, avisoFatura);
      else notaNao.after(fMbway.el);
      if (ajudaMbway) ajudaMbway.textContent = pedir ? ajudaMbwayComRegra : 'Para os pré-pagamentos pedidos só desta vez.';
    }
    aoMudar?.({ pedir });
  }
  mostrar();

  // O número escrito, já certo, ou o que estava guardado.
  function lerMbway() {
    if (!fMbway) return { ok: true, valor: espaco.mbway ?? '' };
    const t = fMbway.entrada.value.trim();
    if (!t) return { ok: true, valor: demo ? (espaco.mbway ?? '') : '' };
    const n = normalizarTelefone(t);
    if (!n) { fMbway.mostrarErro('O MB WAY tem de ser um telemóvel português, começado por 9.'); return { ok: false, valor: espaco.mbway ?? '' }; }
    fMbway.mostrarErro(null);
    return { ok: true, valor: n };
  }

  function ler() {
    const pedirA = pedirEscolhido();
    if (pedirA === 'ninguem') {
      // Sem pré-pagamento, o valor e o prazo escondidos ficam como estavam, sem validar. O MB WAY só se
      // lê quando está à vista.
      for (const f of [fValor, fPrazo]) f.mostrarErro(null);
      if (!mbwaySempre) {
        fMbway?.mostrarErro(null);
        return { ok: true, regra: { pedirA }, mbway: espaco.mbway ?? '' };
      }
      const m = lerMbway();
      return { ok: m.ok, regra: { pedirA }, mbway: m.valor };
    }
    let ok = true;
    const tipo = valorEscolhido(fTipo, nomeTipo) ?? 'fixo';
    let sinalValor;
    if (tipo === 'percentagem') {
      sinalValor = Math.round(Number(fValor.entrada.value.replace(',', '.')));
      if (!Number.isInteger(sinalValor) || sinalValor < 1 || sinalValor > 100) { fValor.mostrarErro('Escreva uma percentagem entre 1 e 100.'); ok = false; } else fValor.mostrarErro(null);
    } else {
      sinalValor = centimosDeTexto(fValor.entrada.value);
      if (sinalValor === null || sinalValor < SINAL_MINIMO_CENT) { fValor.mostrarErro(`Escreva um valor de pelo menos ${formatarEuros(SINAL_MINIMO_CENT)}.`); ok = false; } else fValor.mostrarErro(null);
    }
    const prazoSinalHoras = fPrazo.entrada.value.trim() === '' ? NaN : Number(fPrazo.entrada.value);
    if (!Number.isInteger(prazoSinalHoras) || prazoSinalHoras < 1 || prazoSinalHoras > 168) { fPrazo.mostrarErro('Escreva um número de horas, por exemplo 24.'); ok = false; } else fPrazo.mostrarErro(null);
    const m = lerMbway();
    if (!m.ok) ok = false;
    return { ok, regra: { pedirA, sinalTipo: tipo, sinalValor, prazoSinalHoras }, mbway: m.valor };
  }

  return { el, ler, pedir: () => pedirEscolhido() !== 'ninguem' };
}

/**
 * Os dias antes do primeiro lembrete para estas horas de aviso. Ficam os da regra se o lembrete ainda
 * chega a tempo de desmarcar, senão sobem até chegar. Nunca descem sozinhos.
 * @param {object} regra
 * @param {number} horasAviso
 * @returns {number}
 */
export function lembrarDiasAntesPara(regra, horasAviso) {
  const atual = Number.isInteger(regra?.lembrarDiasAntes) ? regra.lembrarDiasAntes : LEMBRAR_DIAS_ANTES_PADRAO;
  if (lembreteChegaATempo({ ...regra, lembrarDiasAntes: atual, horasAviso })) return atual;
  return Math.min(LEMBRAR_DIAS_ANTES_MAXIMO, Math.max(atual, diasAntesRecomendados(horasAviso)));
}

/** "14 horas", "10 minutos", "7 dias e 2 horas". */
function textoDoAviso(horas) {
  if (horas < 1) return plural(Math.round(horas * 60), 'minuto', 'minutos');
  const h = Math.round(horas);
  if (h < 72) return plural(h, 'hora', 'horas');
  const dias = Math.floor(h / 24);
  return h % 24 ? `${dias} dias e ${plural(h % 24, 'hora', 'horas')}` : `${dias} dias`;
}

// A marcação do exemplo, num sábado às 10h30. Um sábado qualquer, só contam o dia da semana e as horas.
const DIA_DO_EXEMPLO = '2026-12-12';

/**
 * O exemplo de Quando é em cima da hora? Uma marcação no sábado às 10h30 e três maneiras de a
 * desmarcar. A tempo (duas horas antes do limite, e nunca de madrugada), em cima da hora (10 minutos
 * antes) e sem avisar.
 * @param {number} horasAviso
 * @param {{marcacao?:{singular:string, genero:'m'|'f'}}} [opcoes] a palavra do negócio para a marcação
 * @returns {{titulo:string, linhas:{caso:'a-tempo'|'em-cima'|'faltou', quando:string, detalhe:string, etiqueta:string, tom:'neutro'|'mau'}[]}}
 */
export function exemploDoPrazo(horasAviso, { marcacao = PALAVRAS_GENERICAS.marcacao } = {}) {
  const horas = Math.max(1, Math.round(Number(horasAviso) || 0));
  const inicio = dataDeLisboa(DIA_DO_EXEMPLO, '10h30');
  let aTempo = somarHoras(inicio, -(horas + 2));
  // Ninguém desmarca às 4h00. De madrugada passa para as 21h30 da noite antes.
  const hora = partesLisboa(aTempo).hora;
  if (hora < 8) aTempo = dataDeLisboa(somarDias(diaLisboa(aTempo), -1), '21h30');
  else if (hora >= 22) aTempo = dataDeLisboa(diaLisboa(aTempo), '21h30');
  const quando = (m) => {
    const dias = diasEntre(m, inicio);
    if (dias >= 6) return `Desmarca ${dias} dias antes, às ${formatarHora(m)}`;
    return `Desmarca ${DIAS_DA_SEMANA[diaDaSemana(m)].replace('-feira', '')} às ${formatarHora(m)}`;
  };
  const emCima = somarHoras(inicio, -10 / 60);
  return {
    titulo: `${marcacao.genero === 'f' ? 'Uma' : 'Um'} ${marcacao.singular} no sábado às 10h30`,
    linhas: [
      { caso: 'a-tempo', quando: quando(aTempo), detalhe: `Avisou com ${textoDoAviso((inicio - aTempo) / 3600000)}`, etiqueta: 'A tempo', tom: 'neutro' },
      { caso: 'em-cima', quando: quando(emCima), detalhe: 'Avisou com 10 minutos', etiqueta: 'Desmarcou tarde', tom: 'mau' },
      { caso: 'faltou', quando: 'Não aparece', detalhe: 'Não avisou', etiqueta: 'Faltou', tom: 'mau' },
    ],
  };
}

/**
 * Quando é em cima da hora? Escolhas de 2, 12, 24 e 48 horas e Outro, com o exemplo por baixo, que
 * muda a cada toque. ler() devolve { ok, horasAviso, lembrarDiasAntes }.
 * @param {object} regra
 * @param {object} espaco
 * @param {{pedir?:boolean}} [opcoes] se a regra pede pré-pagamento (para a ajuda do fim)
 */
export function formEmCimaDaHora(regra, espaco, { pedir = regra.pedirA !== 'ninguem' } = {}) {
  const negocio = negocioDoEspaco(espaco);
  let comPrePagamento = pedir;
  const titulo = h('h3', { class: 'pergunta' }, 'Quando é em cima da hora?');
  const explicacao = h('p', { class: 'texto-secundario' }, 'Ninguém fica proibido de desmarcar. Esta hora só separa quem avisa a tempo de quem avisa em cima da hora.');
  const nome = novoIdDom('horas-aviso');
  const escolhida = HORAS_AVISO_ESCOLHAS.includes(regra.horasAviso) ? String(regra.horasAviso) : 'outro';
  const fHoras = escolhas({
    rotulo: 'Em cima da hora é avisar com menos de', nome, valor: escolhida,
    opcoes: [...HORAS_AVISO_ESCOLHAS.map((n) => ({ valor: String(n), texto: `${n} horas` })), { valor: 'outro', texto: 'Outro' }],
    aoMudar: () => { fOutro.mostrarErro(null); desenhar(); },
  });
  const fOutro = campo({ rotulo: 'Quantas horas', tipo: 'number', valor: String(regra.horasAviso), sufixo: 'horas', atributos: { inputmode: 'numeric', min: 1, max: 168 } });
  fOutro.entrada.addEventListener('input', () => { fOutro.mostrarErro(null); desenhar(); });
  const exemplo = h('div', { class: 'exemplo-prazo', 'aria-live': 'polite' });
  const ajuda = h('p', { class: 'campo__ajuda' });
  const el = h('div', { class: 'pilha' }, h('div', { class: 'pilha pilha--apertada' }, titulo, explicacao), fHoras, fOutro.el, exemplo, ajuda);

  const escolha = () => valorEscolhido(fHoras, nome) ?? escolhida;
  function horasEscritas() {
    if (escolha() !== 'outro') return Number(escolha());
    const t = fOutro.entrada.value.trim();
    const n = t === '' ? NaN : Number(t);
    return Number.isInteger(n) && n >= 1 && n <= 168 ? n : NaN;
  }

  function desenhar() {
    fOutro.el.hidden = escolha() !== 'outro';
    const horas = Number.isNaN(horasEscritas()) ? regra.horasAviso : horasEscritas();
    const ex = exemploDoPrazo(horas, { marcacao: negocio.palavras.marcacao });
    limpar(exemplo).append(
      h('p', { class: 'exemplo-prazo__titulo' }, ex.titulo),
      ...ex.linhas.map((l) => h('div', { class: 'exemplo-prazo__linha' },
        h('span', { class: 'exemplo-prazo__quando' }, l.quando, h('small', {}, l.detalhe)),
        h('span', { class: `estado estado--${l.tom}` }, l.etiqueta))));
    const dias = lembrarDiasAntesPara(regra, horas);
    ajuda.textContent = [
      `Em cima da hora conta como falta nos Números${comPrePagamento ? ', e o pré-pagamento fica consigo' : ''}.`,
      dias === 1 ? 'O lembrete sai na véspera, ainda a tempo de desmarcar.' : `O primeiro lembrete sai ${dias} dias antes, ainda a tempo de desmarcar.`,
    ].join(' ');
  }
  desenhar();

  function ler() {
    const horasAviso = horasEscritas();
    if (Number.isNaN(horasAviso)) {
      fOutro.mostrarErro('Escreva um número de horas entre 1 e 168, por exemplo 24.');
      fOutro.entrada.focus();
      return { ok: false, horasAviso: regra.horasAviso, lembrarDiasAntes: regra.lembrarDiasAntes };
    }
    fOutro.mostrarErro(null);
    return { ok: true, horasAviso, lembrarDiasAntes: lembrarDiasAntesPara(regra, horasAviso) };
  }

  function mudar(m = {}) {
    if (typeof m.pedir === 'boolean') comPrePagamento = m.pedir;
    desenhar();
  }

  return { el, ler, mudar };
}

// Os três níveis de uso. O 2 é o que a configuração propõe.
const OPCOES_NIVEL = [
  { valor: '1', texto: 'Só a regra e as faltas', extra: 'Regista cada falta quando acontece.' },
  { valor: '2', texto: 'Com os lembretes dos próximos dias', extra: 'Proposto. Passa para a app as marcações dos próximos dias e ela diz quem lembrar e quando.' },
  { valor: '3', texto: 'Cada marcação na app', extra: 'A agenda inteira fica aqui.' },
];

/**
 * A regra inteira. Pede parte do preço antes?, Quando é em cima da hora?, e, conforme o ecrã, o dia de
 * início, as marcações das quatro semanas antes e o nível de uso. Com { mbway: true } inclui o número
 * MB WAY (fica em espaco.mbway), e com { fatura: true } o aviso da fatura. ler() devolve { ok, regra, mbway }.
 */
export function formRegra(regra, espaco, { mbway = true, inicio = false, nivel = true, marcacoesAntes = false, demo = false, fatura = true } = {}) {
  const emCima = formEmCimaDaHora(regra, espaco);
  const pre = formPrePagamento(regra, espaco, { mbway, fatura, demo, aoMudar: ({ pedir }) => emCima.mudar({ pedir }) });
  const nomeNivel = novoIdDom('nivel');
  const fNivel = nivel ? escolhas({ rotulo: 'Nível de uso', nome: nomeNivel, valor: String(regra.nivel), opcoes: OPCOES_NIVEL }) : null;
  fNivel?.classList.add('escolhas--lista');
  const fInicio = inicio ? campo({ rotulo: 'Dia de início da regra', tipo: 'date', valor: regra.inicio ?? '', ajuda: 'Os Números comparam as quatro semanas antes deste dia com as quatro semanas depois.' }) : null;
  const fAntes = marcacoesAntes ? campo({ rotulo: 'Marcações nas quatro semanas antes', tipo: 'number', valor: String(regra.marcacoesAntes), atributos: { inputmode: 'numeric', min: 0, max: 2000 }, ajuda: 'Serve para calcular a percentagem de faltas.' }) : null;

  const el = h('div', { class: 'pilha pilha--larga' }, pre.el, emCima.el,
    fInicio || fAntes || fNivel ? h('div', { class: 'pilha' }, fInicio?.el, fAntes?.el, fNivel) : null);

  function ler() {
    const p = pre.ler();
    const c = emCima.ler();
    let ok = p.ok && c.ok;
    const novo = { ...regra, ...p.regra, horasAviso: c.horasAviso, lembrarDiasAntes: c.lembrarDiasAntes };
    if (fNivel) novo.nivel = Number(valorEscolhido(fNivel, nomeNivel) ?? regra.nivel);
    if (fInicio) {
      const d = fInicio.entrada.value;
      if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) { fInicio.mostrarErro('Escolha o dia.'); ok = false; } else { fInicio.mostrarErro(null); novo.inicio = d || null; }
    }
    if (fAntes) {
      const n = Number(fAntes.entrada.value || 0);
      if (!Number.isInteger(n) || n < 0) { fAntes.mostrarErro('Escreva um número inteiro.'); ok = false; } else { fAntes.mostrarErro(null); novo.marcacoesAntes = n; }
    }
    el.querySelector('.campo--erro .campo__entrada, [aria-invalid="true"]')?.focus();
    return { ok, regra: novo, mbway: p.mbway };
  }
  return { el, ler };
}

/* ---------------------------------------------------------
   Serviços, com vários preços com nome
   --------------------------------------------------------- */

/** A primeira ideia de preço do negócio que o serviço ainda não usa, ou "". */
export function proximaIdeiaDePreco(ideias = [], usados = []) {
  return ideias.find((i) => !usados.some((u) => mesmoNomeDePreco(u, i))) ?? '';
}

/**
 * Lê as linhas de preços escritas na folha. O valor vem em texto ("15,50"), o nome aparado.
 * @param {{nome:string, valor:string}[]} linhas
 * @returns {{nome:string, precoCent:number|null}[]}
 */
export function lerPrecos(linhas) {
  return linhas.map((l) => ({ nome: String(l.nome ?? '').trim(), precoCent: centimosDeTexto(l.valor) }));
}

/**
 * O serviço depois de a dona o gravar na folha. Os preços, o nome e a duração com atualizarServico, a
 * área quando vem, e deixa de ser sugestão (perde a etiqueta Sugestão).
 * @param {object} servico
 * @param {{nome?:string, duracaoMin?:number, precos?:object[], precoCent?:number, area?:string|null}} valores
 */
export function servicoEditado(servico, valores) {
  const novo = atualizarServico(servico, valores);
  if (valores.area !== undefined) {
    if (valores.area && TIPOS.includes(valores.area)) novo.area = valores.area;
    else delete novo.area;
  }
  delete novo.sugestao;
  return novo;
}

/**
 * Os serviços em grupos para a lista. Com mais do que uma área, um grupo por área (pela ordem das
 * áreas) e Outros serviços no fim para os da dona. Com uma área ou nenhuma, um grupo só, sem nome.
 * @param {object[]} servicos
 * @param {string[]} areas
 * @returns {{area:string|null, nome:string|null, servicos:object[]}[]}
 */
export function gruposDaLista(servicos, areas) {
  const ids = areasValidas(areas);
  if (ids.length < 2) return [{ area: null, nome: null, servicos: [...servicos] }];
  const grupos = ids.map((id) => ({ area: id, nome: tipoDeNegocio(id).nomeCurto, servicos: servicos.filter((s) => s.area === id) }));
  grupos.push({ area: null, nome: 'Outros serviços', servicos: servicos.filter((s) => !ids.includes(s.area)) });
  const cheios = grupos.filter((g) => g.servicos.length);
  // Sem nenhum serviço com área (os de antes das áreas), uma lista só, sem título.
  if (cheios.length === 1 && cheios[0].area === null) cheios[0].nome = null;
  return cheios;
}

/**
 * Folha para editar ou criar um serviço. O nome, a área (com mais do que uma), a duração e os preços,
 * cada um com nome e valor (Normal e Acrescentar preço, com nomes sugeridos pela área).
 * @param {object|null} servico
 * @param {(valores:{nome:string, duracaoMin:number, precos:{nome:string, precoCent:number}[], precoCent:number, area?:string|null}) => void} aoGravar
 * @param {(() => void)|null} [aoApagar]
 * @param {{areas?:string[]}} [opcoes]
 */
export function abrirServico(servico, aoGravar, aoApagar = null, { areas = [] } = {}) {
  const negocio = negocioDasAreas(areas);
  const fNome = campo({ rotulo: 'Nome do serviço', valor: servico?.nome ?? '', atributos: { autocapitalize: 'sentences', maxlength: 60 } });

  const nomeArea = novoIdDom('servico-area');
  const areaInicial = servico?.area && negocio.areas.includes(servico.area) ? servico.area : negocio.areas[0];
  const fArea = negocio.misto ? escolhas({
    rotulo: 'Área', nome: nomeArea, valor: servico && !servico.area ? null : areaInicial,
    opcoes: negocio.areas.map((id) => ({ valor: id, texto: tipoDeNegocio(id).nomeCurto })),
  }) : null;

  const seletor = h('select', { class: 'campo__entrada' }, DURACOES.map((m) => h('option', { value: String(m) }, formatarDuracao(m))));
  seletor.value = String(servico?.duracaoMin ?? 60);
  if (seletor.value === '' && servico) {
    seletor.append(h('option', { value: String(servico.duracaoMin) }, formatarDuracao(servico.duracaoMin)));
    seletor.value = String(servico.duracaoMin);
  }
  const fDuracao = campo({ rotulo: 'Duração', entrada: seletor, valor: null });

  // Os preços, uma linha cada, o nome à esquerda e o valor em euros à direita.
  const linhas = [];
  const caixaPrecos = h('div', { class: 'precos__linhas' });
  const erroLista = h('p', { class: 'campo__erro', role: 'alert', hidden: true });
  const acrescentar = botao('Acrescentar preço', { classe: 'botao--secundario', iconeNome: 'mais', onclick: () => novaLinha() });
  const precos = h('fieldset', { class: 'precos' }, h('legend', { class: 'campo__rotulo' }, 'Preços'), caixaPrecos, erroLista);

  function linhaDePreco({ nome, precoCent }) {
    const idErro = novoIdDom('preco-erro');
    const entradaNome = h('input', { class: 'campo__entrada', type: 'text', autocapitalize: 'sentences', maxlength: NOME_DO_PRECO_MAXIMO, placeholder: PRECO_NORMAL });
    entradaNome.value = nome ?? '';
    const entradaValor = h('input', { class: 'campo__entrada', type: 'text', inputmode: 'decimal', placeholder: '0' });
    entradaValor.value = Number.isInteger(precoCent) && precoCent > 0 ? textoDeCentimos(precoCent) : '';
    const tirar = h('button', { type: 'button', class: 'botao-icone' }, icone('apagar'));
    const erro = h('p', { class: 'campo__erro', id: idErro, hidden: true });
    const el = h('div', { class: 'preco-par' }, entradaNome, h('div', { class: 'campo__grupo' }, entradaValor, h('span', { class: 'campo__sufixo' }, '€')), tirar, erro);
    const linha = { el, entradaNome, entradaValor, tirar, erro, idErro };
    tirar.addEventListener('click', () => {
      const i = linhas.indexOf(linha);
      linhas.splice(i, 1);
      el.remove();
      acertarLinhas();
      (linhas[Math.max(0, i - 1)]?.entradaValor ?? acrescentar).focus();
    });
    for (const entrada of [entradaNome, entradaValor]) entrada.addEventListener('input', () => mostrarErroDaLinha(linha, []));
    return linha;
  }

  function mostrarErroDaLinha(linha, erros) {
    linha.erro.hidden = !erros.length;
    limpar(linha.erro);
    if (erros.length) linha.erro.append(icone('aviso'), erros.map((e) => e.texto).join(' '));
    for (const [qual, entrada] of [['nome', linha.entradaNome], ['preco', linha.entradaValor]]) {
      if (erros.some((e) => e.campo === qual)) {
        entrada.setAttribute('aria-invalid', 'true');
        entrada.setAttribute('aria-describedby', linha.idErro);
      } else {
        entrada.removeAttribute('aria-invalid');
        entrada.removeAttribute('aria-describedby');
      }
    }
  }

  // Os nomes para o leitor de ecrã, e Tirar só com mais do que um preço.
  function acertarLinhas() {
    linhas.forEach((l, i) => {
      l.entradaNome.setAttribute('aria-label', `Nome do preço ${i + 1}`);
      l.entradaValor.setAttribute('aria-label', `Valor do preço ${i + 1}, em euros`);
      l.tirar.setAttribute('aria-label', `Tirar o preço ${i + 1}`);
      l.tirar.hidden = linhas.length < 2;
    });
    acrescentar.hidden = linhas.length >= PRECOS_MAXIMOS;
    erroLista.hidden = true;
  }

  // As ideias de nomes vêm da área escolhida neste serviço, ou do negócio todo sem área.
  function daArea() {
    const area = fArea ? valorEscolhido(fArea, nomeArea) : null;
    return area ? tipoDeNegocio(area) : negocio;
  }

  function novaLinha() {
    const nome = linhas.length ? proximaIdeiaDePreco(daArea().ideiasDePrecos, linhas.map((l) => l.entradaNome.value)) : PRECO_NORMAL;
    const linha = linhaDePreco({ nome, precoCent: null });
    linhas.push(linha);
    caixaPrecos.append(linha.el);
    acertarLinhas();
    (nome ? linha.entradaValor : linha.entradaNome).focus();
  }

  for (const p of servico ? precosDoServico(servico) : [{ nome: PRECO_NORMAL, precoCent: null }]) {
    const linha = linhaDePreco(p);
    linhas.push(linha);
    caixaPrecos.append(linha.el);
  }
  acertarLinhas();

  const ajuda = h('p', { class: 'campo__ajuda' });
  function mostrarIdeias() {
    const { paraQuem, ideiasDePrecos } = daArea();
    const ideias = ideiasDePrecos.slice(0, 4);
    const texto = ideias.length
      ? `Ideias para ${paraQuem}, ${ideias.map(minuscula).join(', ')}. `
      : 'Um serviço pode ter mais do que um preço, como habitual, estudante ou criança. ';
    ajuda.textContent = `${texto}Na marcação a app propõe o preço que a pessoa pagou da última vez.`;
  }
  mostrarIdeias();
  fArea?.addEventListener('change', mostrarIdeias);

  const gravar = botao('Gravar', { classe: 'botao--primario' });
  const corpo = [fNome.el, fArea, fDuracao.el, h('div', { class: 'pilha pilha--apertada' }, precos, acrescentar, ajuda)];
  if (servico && aoApagar) corpo.push(botao('Apagar serviço', { classe: 'botao--fantasma texto-erro', iconeNome: 'apagar', onclick: async () => {
    await fechar();
    aoApagar();
  } }));
  const { fechar } = criarFolha({
    titulo: servico ? 'Editar serviço' : 'Novo serviço',
    corpo,
    foco: fNome.entrada,
    rodape: [botao('Cancelar', { classe: 'botao--secundario', 'data-fechar-folha': true }), gravar],
  });

  gravar.addEventListener('click', () => {
    const nome = fNome.entrada.value.trim();
    let erroNome = null;
    if (!nome) erroNome = 'Escreva o nome do serviço.';
    else if (nome.length > 60) erroNome = 'O nome é comprido demais.';
    fNome.mostrarErro(erroNome);
    const r = validarPrecos(lerPrecos(linhas.map((l) => ({ nome: l.entradaNome.value, valor: l.entradaValor.value }))));
    linhas.forEach((l, i) => mostrarErroDaLinha(l, r.erros.filter((e) => e.indice === i)));
    const daLista = r.erros.find((e) => e.indice === -1);
    erroLista.hidden = !daLista;
    limpar(erroLista);
    if (daLista) erroLista.append(icone('aviso'), daLista.texto);
    if (erroNome || !r.ok) {
      (erroNome ? fNome.entrada : precos.querySelector('[aria-invalid="true"]'))?.focus();
      return;
    }
    const valores = { nome, duracaoMin: Math.round(Number(seletor.value)), precos: r.precos, precoCent: r.precos[0].precoCent };
    if (fArea) valores.area = valorEscolhido(fArea, nomeArea);
    else if (!servico && negocio.areas.length === 1) valores.area = negocio.areas[0];
    aoGravar(valores);
    fechar();
  });
}

/** "35 €, 1h" com um preço só, "30 min" com vários (os preços vêm por baixo, um por linha). */
function textoDoServico(s) {
  const precos = precosDoServico(s);
  return precos.length > 1 ? formatarDuracao(s.duracaoMin) : `${formatarEuros(precos[0].precoCent)}, ${formatarDuracao(s.duracaoMin)}`;
}

/**
 * A ajuda por baixo da lista dos serviços, com as ideias de preços das áreas e as palavras do negócio.
 * "Uma disciplina pode ter mais do que um preço, como mensalidade ou grupo. Na aula escolhe-se o
 * preço ou escreve-se outro." Sem áreas, a frase de sempre.
 * @param {string[]} [areas]
 */
export function ajudaDaListaDeServicos(areas = []) {
  const n = negocioDasAreas(areas);
  const ideias = n.ideiasDePrecos.slice(0, 3).map(minuscula);
  if (!ideias.length) return 'Um serviço pode ter mais do que um preço, como habitual, estudante ou criança. Na marcação escolhe-se o preço ou escreve-se outro.';
  const s = n.palavras.servico;
  const m = n.palavras.marcacao;
  const como = ideias.length > 1 ? `${ideias.slice(0, -1).join(', ')} ou ${ideias.at(-1)}` : ideias[0];
  return `${s.genero === 'f' ? 'Uma' : 'Um'} ${s.singular} pode ter mais do que um preço, como ${como}. ${m.genero === 'f' ? 'Na' : 'No'} ${m.singular} escolhe-se o preço ou escreve-se outro.`;
}

/**
 * Lista de serviços com Editar e Novo serviço. Só mostra os ativos. Cada serviço é uma linha sem
 * cartão, o nome à esquerda e o preço e a duração à direita, na letra do quadro. Com vários preços,
 * cada um numa linha por baixo. Os sugeridos que a dona ainda não tocou (servico.sugestao) levam a
 * etiqueta Sugestão. Com mais do que uma área, agrupados por área.
 * @param {object} p
 * @param {() => object[]} p.obter lista atual
 * @param {(valores) => void} p.criar
 * @param {(id, valores) => void} p.editar os valores servem a servicoEditado
 * @param {(id) => void} p.apagar
 * @param {() => string[]} [p.areas] as áreas do negócio
 * @param {boolean} [p.ajuda] a nota dos vários preços por baixo
 * @returns {{el:HTMLElement, redesenhar:() => void}}
 */
export function listaServicos({ obter, criar, editar, apagar, areas = () => [], ajuda = true }) {
  const caixa = h('div', { class: 'servicos-grupos' });
  const ajudaEl = ajuda ? h('p', { class: 'campo__ajuda' }) : null;
  const el = h('div', { class: 'pilha pilha--apertada' }, caixa,
    botao('Novo serviço', { classe: 'botao--secundario', iconeNome: 'mais', onclick: () => abrirServico(null, (v) => { criar(v); redesenhar(); }, null, { areas: areas() }) }),
    ajudaEl);

  function linha(s) {
    const precos = precosDoServico(s);
    const sugestao = s.sugestao === true;
    const descricao = [s.nome, ...precos.map((p) => (precos.length > 1 ? `${p.nome} ${formatarEuros(p.precoCent)}` : formatarEuros(p.precoCent))), formatarDuracao(s.duracaoMin)];
    if (sugestao) descricao.push('sugestão por mudar');
    return h('li', {}, h('button', {
      type: 'button', class: 'servico-linha', 'aria-label': `Editar ${descricao.join(', ')}`,
      onclick: () => abrirServico(s, (v) => { editar(s.id, v); redesenhar(); }, async () => {
        const ok = await confirmar({ titulo: 'Apagar serviço', texto: `O serviço ${s.nome} deixa de aparecer nas marcações novas. As marcações e as faltas que já o usam ficam como estão.`, sim: 'Apagar', perigo: true });
        if (ok) { apagar(s.id); redesenhar(); }
      }, { areas: areas() }),
    },
    h('span', { class: 'servico-linha__nome' }, s.nome),
    h('span', { class: 'servico-linha__preco' }, textoDoServico(s)),
    icone('editar', 'servico-linha__icone'),
    precos.length > 1 ? precos.map((p) => h('span', { class: 'servico-linha__outro' }, h('span', {}, p.nome), h('b', {}, formatarEuros(p.precoCent)))) : null,
    sugestao ? h('span', { class: 'estado estado--neutro' }, 'Sugestão') : null));
  }

  function redesenhar() {
    limpar(caixa);
    if (ajudaEl) ajudaEl.textContent = ajudaDaListaDeServicos(areas());
    const ativos = obter().filter((s) => s.ativo);
    if (!ativos.length) {
      caixa.append(h('ul', { class: 'servicos', role: 'list' }, h('li', { class: 'servicos__vazio texto-secundario' }, 'Ainda não há serviços. Acrescente pelo menos um.')));
      return;
    }
    for (const g of gruposDaLista(ativos, areas())) {
      if (g.nome) caixa.append(h('h3', { class: 'servicos__grupo' }, g.nome));
      caixa.append(h('ul', { class: 'servicos', role: 'list' }, g.servicos.map(linha)));
    }
  }
  redesenhar();
  return { el, redesenhar };
}

/* ---------------------------------------------------------
   Quem marca, para as faltas e para a Nova marcação
   --------------------------------------------------------- */

/** "última vez há 11 dias", "marcada para 12 de dezembro", ou "" sem marcações. */
export function ultimaVezCurta({ cliente, marcacoes = [], agora = new Date() }) {
  const m = cliente?.id ? ultimaMarcacao({ clienteId: cliente.id, marcacoes, agora }) : null;
  if (!m) return '';
  return paraData(m.inicio).getTime() <= paraData(agora).getTime()
    ? `última vez ${haQuantoTempo(m.inicio, agora)}`
    : `marcada para ${formatarDiaCurto(m.inicio)}`;
}

/**
 * O que a app sabe de quem marca, por baixo do nome. A última vez (e onde, com vários sítios), a
 * última falta, ou que é nova na app e fica registada ao gravar.
 * @param {object} p
 * @param {object|null} p.cliente a pessoa já registada, ou null
 * @param {string} [p.nome] o nome escrito
 * @param {boolean} [p.escolhida] tocada nas sugestões (sem toque, diz Já está na app)
 * @returns {string}
 */
export function infoDaPessoa({ cliente = null, nome = '', marcacoes = [], perdas = [], espaco = null, agora = new Date(), escolhida = true } = {}) {
  if (cliente?.id) {
    const partes = [];
    if (!escolhida) partes.push('Já está na app.');
    if (cliente.deConfianca) partes.push('De confiança.');
    const ultima = textoDaUltimaVez({ marcacao: ultimaMarcacao({ clienteId: cliente.id, marcacoes, agora }), espaco, agora });
    if (ultima) partes.push(`${ultima}.`);
    const falta = textoDaUltimaFalta(historicoCliente(cliente.id, marcacoes, perdas, { jaCliente: cliente.jaCliente }), agora);
    if (falta) partes.push(`${falta}.`);
    if (!ultima && !falta) partes.push(cliente.jaCliente ? 'Já vinha antes da app.' : 'Ainda sem marcações.');
    return partes.join(' ');
  }
  const n = String(nome ?? '').trim();
  if (!n) return '';
  return artigoDoNome(n) === 'a' ? 'Nova na app. Fica registada ao gravar.' : 'Novo na app. Fica registado ao gravar.';
}

/**
 * Escolher quem marca. Procura pelo nome ou pelo telemóvel entre as pessoas da app, com a última vez
 * de cada uma, ou escreve-se um nome novo. Por baixo, o que a app sabe dessa pessoa.
 * @param {object} p
 * @param {string} [p.rotulo] por omissão a palavra do negócio (Cliente, Paciente, Aluno)
 * @param {object[]} p.clientes
 * @param {object[]} [p.marcacoes]
 * @param {object[]} [p.perdas]
 * @param {object} [p.espaco]
 * @param {Date|string} [p.agora]
 * @param {boolean} [p.demo] os telemóveis aparecem escondidos
 * @param {object|null} [p.valor] a pessoa já escolhida
 * @param {string|null} [p.ajuda]
 * @param {boolean} [p.opcional]
 * @param {(v:{cliente:object|null, nome:string}) => void} [p.aoMudar]
 * @returns {{el:HTMLElement, entrada:HTMLInputElement, ler:() => {cliente:object|null, nome:string}, mostrarErro:(t:string|null) => void, focar:() => void}}
 */
export function escolherPessoa({
  rotulo = null, clientes = [], marcacoes = [], perdas = [], espaco = null, agora = new Date(), demo = false,
  valor = null, ajuda = null, opcional = false, aoMudar,
} = {}) {
  const pessoa = negocioDoEspaco(espaco).palavras.pessoa;
  const f = campo({
    rotulo: rotulo ?? maiuscula(pessoa.singular), prefixoIcone: 'procurar', opcional, ajuda, valor: valor?.nome ?? '',
    atributos: { autocomplete: 'off', placeholder: 'Nome ou telemóvel', enterkeyhint: 'next', autocapitalize: 'words' },
  });
  const sugestoes = h('ul', { class: 'sugestoes', role: 'list', hidden: true, 'aria-label': 'Pessoas encontradas' });
  const info = h('p', { class: 'texto-secundario info-cliente', 'aria-live': 'polite', hidden: true });
  let escolhida = valor?.id ? valor : null;
  const el = h('div', { class: 'pilha pilha--apertada escolher-pessoa' }, f.el, sugestoes, info);

  function mostrarSugestoes(lista) {
    limpar(sugestoes);
    const outras = lista.filter((c) => c !== escolhida);
    sugestoes.hidden = !outras.length;
    for (const c of outras) {
      const detalhe = [telefoneParaMostrar(c.telefone, demo), ultimaVezCurta({ cliente: c, marcacoes, agora })].filter(Boolean).join(', ');
      sugestoes.append(h('li', {}, h('button', { type: 'button', class: 'sugestao', onclick: () => escolher(c) },
        icone('cliente', 'icone--medio'),
        h('span', { class: 'sugestao__texto' }, c.nome, detalhe ? h('small', {}, detalhe) : null))));
    }
  }

  function escolher(c) {
    escolhida = c;
    f.entrada.value = c.nome;
    sugestoes.hidden = true;
    f.mostrarErro(null);
    atualizar();
    f.entrada.focus({ preventScroll: true });
  }

  function atual() {
    const nome = f.entrada.value.trim();
    const cliente = escolhida ?? (nome ? clientePeloNome(clientes, nome) : null);
    return { cliente, nome, escolhida: Boolean(escolhida) };
  }

  function atualizar() {
    const a = atual();
    // Com sugestões abertas e ninguém escolhido, o nome ainda vai a meio. Nova na app só depois.
    const texto = !a.cliente && !sugestoes.hidden ? ''
      : infoDaPessoa({ cliente: a.cliente, nome: a.nome, marcacoes, perdas, espaco, agora, escolhida: a.escolhida });
    info.textContent = texto;
    info.hidden = !texto;
    aoMudar?.({ cliente: a.cliente, nome: a.nome });
  }

  f.entrada.addEventListener('input', () => {
    escolhida = null;
    f.mostrarErro(null);
    mostrarSugestoes(procurarClientes(clientes, f.entrada.value));
    atualizar();
  });
  // Esc fecha as sugestões antes de fechar a folha.
  f.entrada.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !sugestoes.hidden) {
      e.preventDefault();
      e.stopPropagation();
      sugestoes.hidden = true;
    }
  });
  if (escolhida || f.entrada.value) atualizar();

  return {
    el,
    entrada: f.entrada,
    ler: () => { const a = atual(); return { cliente: a.cliente, nome: a.nome }; },
    mostrarErro: f.mostrarErro,
    focar: () => f.entrada.focus(),
  };
}
