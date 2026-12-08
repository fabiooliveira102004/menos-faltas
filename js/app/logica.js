// Autor: Fábio Daniel Araújo Oliveira
// Lógica da app da dona que não mexe na página. Rotas, modo da página (real ou demonstração),
// fila do Hoje, estados da Agenda, sinais, linha do tempo da ficha, procura de clientes, leitura de
// euros e durações escritos pela dona, validações dos formulários e a decisão da abertura.
// Tudo puro, para se poder testar com node --test.

import {
  diaLisboa, hoje, amanha, somarDias, diasEntre, somarHoras, paraData, dataValida, dataDeLisboa,
  formatarDiaRelativo, formatarHora, partesLisboa, MESES,
  estadoLembrete, sinalAtrasado, prazoDoSinal,
  normalizarTelefone, formatarTelefone, mascararTelefone,
  copiaEmFalta, aplicarAssinatura, obterModelo,
  formatarDiaPerto, faseDoLembrete, diaDoPrimeiroLembrete, concordar, PALAVRAS_GENERICAS,
} from '../nucleo/index.js';

/* ---------------------------------------------------------
   Rotas
   --------------------------------------------------------- */

/** Os três separadores da barra de baixo, pela ordem em que aparecem. */
export const SEPARADORES = ['hoje', 'agenda', 'numeros'];

/** Profundidade de cada ecrã, para saber para que lado desliza a transição. */
const PROFUNDIDADE = {
  hoje: 0, agenda: 0, numeros: 0,
  sinais: 1, regra: 1, definicoes: 1, ficha: 1,
};

/** Endereços antigos que ainda podem estar guardados num ecrã principal ou num link. */
const ROTAS_ANTIGAS = { amanha: 'agenda' };

/**
 * Lê o hash do endereço. "#ficha/abc" dá { nome: 'ficha', param: 'abc' }.
 * Hash vazio ou desconhecido dá Hoje.
 * @param {string} hash
 * @returns {{nome:string, param:string|null}}
 */
export function lerRota(hash) {
  const limpo = String(hash ?? '').replace(/^#\/?/, '');
  const [lido, ...resto] = limpo.split('/');
  const nome = ROTAS_ANTIGAS[lido] ?? lido;
  if (!(nome in PROFUNDIDADE)) return { nome: 'hoje', param: null };
  let param = null;
  if (resto.length) {
    // Um link com um % estragado não pode deitar a app abaixo. Vai para Hoje.
    try { param = decodeURIComponent(resto.join('/')); } catch { return { nome: 'hoje', param: null }; }
  }
  if (nome === 'ficha' && !param) return { nome: 'hoje', param: null };
  // A agenda abre num dia, "#agenda/2026-12-09". Um dia estragado abre hoje.
  // Também tem de ser um dia que existe (nada de 30 de fevereiro), entre 2000 e 2099.
  if (nome === 'agenda' && param && !(/^20\d{2}-\d{2}-\d{2}$/.test(param) && somarDias(param, 0) === param)) {
    return { nome, param: null };
  }
  if (lido !== nome) return { nome, param: null };
  return { nome, param };
}

/** Hash de uma rota, o contrário de lerRota. */
export function hashDaRota({ nome, param = null }) {
  return param ? `#${nome}/${encodeURIComponent(param)}` : `#${nome}`;
}

/**
 * Para que lado desliza o ecrã novo. Entre separadores, de lado. Para um subecrã,
 * para a frente. De volta a um separador, para trás.
 * Dentro da Agenda, de um dia para outro, só o dia muda. dia-frente para um dia depois,
 * dia-tras para um dia antes e dia quando é o mesmo dia escrito de outra maneira
 * ("#agenda" e "#agenda/<hoje>"). Sem dia na rota, a agenda está em hoje.
 * @returns {'lado'|'frente'|'tras'|'dia-frente'|'dia-tras'|'dia'}
 */
export function direcaoEntre(antes, depois, agora = new Date()) {
  if (antes?.nome === 'agenda' && depois?.nome === 'agenda') {
    const a = antes.param ?? hoje(agora);
    const d = depois.param ?? hoje(agora);
    if (d > a) return 'dia-frente';
    if (d < a) return 'dia-tras';
    return 'dia';
  }
  const a = PROFUNDIDADE[antes?.nome] ?? 0;
  const d = PROFUNDIDADE[depois?.nome] ?? 0;
  if (d > a) return 'frente';
  if (d < a) return 'tras';
  return 'lado';
}

/* ---------------------------------------------------------
   Modo da página
   --------------------------------------------------------- */

/** Código curto de demonstração, por exemplo "malva-k7f3". Só letras, algarismos e hífenes. */
export function codigoValido(codigo) {
  return typeof codigo === 'string' && /^[a-z0-9][a-z0-9-]{0,47}$/i.test(codigo);
}

/**
 * Lê o endereço da página.
 * ?demo é a demonstração genérica, ?d=codigo a personalizada (código estragado cai na genérica).
 * ?comecar=codigo vem da ligação Já falei com o Fábio, configurar agora, e preenche a configuração com os serviços.
 * @param {string} search location.search
 * @returns {{demo:boolean, codigo:string|null, comecar:string|null}}
 */
export function modoDaPagina(search) {
  const p = new URLSearchParams(String(search ?? ''));
  const d = p.get('d');
  const comecar = p.get('comecar');
  const demo = p.has('demo') || p.has('d');
  return {
    demo,
    codigo: demo && codigoValido(d) ? d.toLowerCase() : null,
    // '' quer dizer que veio da demonstração genérica, sem código.
    comecar: demo || !p.has('comecar') ? null : (codigoValido(comecar) ? comecar.toLowerCase() : ''),
  };
}

/* ---------------------------------------------------------
   Listas de marcações
   --------------------------------------------------------- */

const porInicio = (a, b) => paraData(a.inicio).getTime() - paraData(b.inicio).getTime();

/** Momento em que a marcação acaba. */
export function fimDaMarcacao(m) {
  return somarHoras(m.inicio, (m.duracaoMin || 0) / 60);
}

/** Resultados em que a hora deixou de estar ocupada. */
export const RESULTADOS_CANCELADOS = ['desmarcou_a_tempo', 'desmarcou_tarde', 'libertada'];

/**
 * Marcações já acabadas que ainda não têm resultado, as mais antigas primeiro.
 * Inclui as de ontem e de antes. É a secção Por fechar de Hoje.
 */
export function porFechar(marcacoes, agora = new Date()) {
  const t = paraData(agora).getTime();
  return marcacoes.filter((m) => !m.resultado && fimDaMarcacao(m).getTime() <= t).sort(porInicio);
}

/** Todas as marcações de um dia, por hora. */
export function doDia(marcacoes, dia) {
  return marcacoes.filter((m) => diaLisboa(m.inicio) === dia).sort(porInicio);
}

/**
 * Marcações de hoje que não estão em Por fechar. As que ainda vão acontecer
 * e as que já têm resultado (aparecem fechadas).
 */
export function deHoje(marcacoes, agora = new Date()) {
  const abertas = new Set(porFechar(marcacoes, agora).map((m) => m.id));
  return doDia(marcacoes, hoje(agora)).filter((m) => !abertas.has(m.id));
}

/** Marcações de amanhã ainda de pé (sem resultado), por hora. */
export function deAmanha(marcacoes, agora = new Date()) {
  return doDia(marcacoes, amanha(agora)).filter((m) => !m.resultado);
}

/** Quantas marcações de uma lista ainda estão por lembrar. */
export function contarPorLembrar(lista) {
  return lista.filter((m) => estadoLembrete(m) === 'por_lembrar').length;
}

/**
 * Marcações depois de amanhã, agrupadas por dia, para a secção Próximos dias.
 * @returns {{dia:string, marcacoes:object[]}[]}
 */
export function proximosDias(marcacoes, agora = new Date()) {
  const depoisDeAmanha = somarDias(hoje(agora), 2);
  const grupos = new Map();
  for (const m of [...marcacoes].sort(porInicio)) {
    if (m.resultado) continue;
    const dia = diaLisboa(m.inicio);
    if (dia < depoisDeAmanha) continue;
    if (!grupos.has(dia)) grupos.set(dia, []);
    grupos.get(dia).push(m);
  }
  return [...grupos].map(([dia, lista]) => ({ dia, marcacoes: lista }));
}

/**
 * Marcações à espera de sinal, com o prazo e se já passou. As atrasadas ficam no topo,
 * depois as outras pelo prazo mais perto.
 * @returns {{marcacao:object, prazo:Date|null, atrasado:boolean}[]}
 */
export function sinaisPendentes(marcacoes, regra, agora = new Date()) {
  return marcacoes
    .filter((m) => m.sinal?.estado === 'pedido' && !m.resultado)
    .map((m) => ({ marcacao: m, prazo: prazoDoSinal(m, regra), atrasado: sinalAtrasado(m, regra, agora) }))
    .sort((a, b) => {
      if (a.atrasado !== b.atrasado) return a.atrasado ? -1 : 1;
      const pa = a.prazo ? a.prazo.getTime() : Infinity;
      const pb = b.prazo ? b.prazo.getTime() : Infinity;
      return pa - pb || porInicio(a.marcacao, b.marcacao);
    });
}

/** Quantos sinais estão atrasados. */
export function contarAtrasados(marcacoes, regra, agora = new Date()) {
  return marcacoes.filter((m) => sinalAtrasado(m, regra, agora)).length;
}

/* ---------------------------------------------------------
   Rótulos e linha do tempo
   --------------------------------------------------------- */

/** Etiqueta do estado do sinal, { classe, texto, icone }, ou null quando não há sinal. */
export function etiquetaDoSinal(marcacao, regra, agora = new Date()) {
  const e = marcacao?.sinal?.estado;
  if (e === 'pedido') {
    return sinalAtrasado(marcacao, regra, agora)
      ? { classe: 'etiqueta--atrasado', texto: 'Pré-pagamento atrasado', icone: 'relogio' }
      : { classe: 'etiqueta--sinal-pedido', texto: 'Pré-pagamento pedido', icone: 'sinais' };
  }
  if (e === 'recebido') return { classe: 'etiqueta--recebido', texto: 'Pré-pagamento recebido', icone: 'visto' };
  if (e === 'dispensado') return { classe: 'etiqueta--neutra', texto: 'Pré-pagamento dispensado', icone: 'sinais' };
  if (e === 'devolvido') return { classe: 'etiqueta--neutra', texto: 'Pré-pagamento devolvido', icone: 'sinais' };
  return null;
}

/** Etiqueta do lembrete da véspera. */
export function etiquetaDoLembrete(marcacao) {
  const e = estadoLembrete(marcacao);
  if (e === 'confirmou') return { classe: 'etiqueta--confirmou', texto: 'Confirmou', icone: 'visto' };
  if (e === 'lembrada') return { classe: 'etiqueta--lembrada', texto: 'Lembrada', icone: 'mensagem' };
  return { classe: 'etiqueta--por-lembrar', texto: 'Por lembrar', icone: 'mensagem' };
}

/** Texto curto de cada resultado. */
export const TEXTO_RESULTADO = Object.freeze({
  veio: 'Veio',
  faltou: 'Faltou',
  desmarcou_tarde: 'Desmarcou em cima da hora',
  desmarcou_a_tempo: 'Desmarcou a tempo',
  libertada: 'Hora libertada',
});

/** Etiqueta de um resultado já registado. */
export function etiquetaDoResultado(resultado) {
  if (!resultado) return null;
  const classe = {
    veio: 'etiqueta--veio',
    faltou: 'etiqueta--faltou',
    desmarcou_tarde: 'etiqueta--faltou',
    desmarcou_a_tempo: 'etiqueta--desmarcou',
    libertada: 'etiqueta--libertada',
  }[resultado];
  const icone = { veio: 'visto', faltou: 'falta', desmarcou_tarde: 'falta' }[resultado] ?? 'libertar';
  return { classe, texto: TEXTO_RESULTADO[resultado], icone };
}

/** "ontem, 21h10" ou "sábado, 12 de dezembro, 9h30". */
export function momentoCurto(x, agora = new Date()) {
  return `${formatarDiaRelativo(x, agora)}, ${formatarHora(x)}`;
}

/**
 * Passos da linha do tempo da ficha. Marcada, sinal pedido e recebido (só quando há sinal),
 * lembrada, confirmou e o resultado. Nas palavras do negócio ("Depois da sessão") e com o dia do
 * lembrete que as tarefas da ficha mostram ("Na sexta", "Na véspera"), quando vêm.
 * @param {object} marcacao
 * @param {Date|string} [agora]
 * @param {{palavra?:{singular:string, genero:'m'|'f'}, quandoLembrar?:string|null}} [opcoes]
 * @returns {{nome:string, quando:string, feito:boolean}[]}
 */
export function linhaDoTempo(marcacao, agora = new Date(), { palavra = PALAVRAS_GENERICAS.marcacao, quandoLembrar = null } = {}) {
  const f = palavra.genero === 'f';
  const m = marcacao;
  const passos = [];
  const maiuscula = (t) => t.replace(/^./, (c) => c.toUpperCase());
  const quando = (x) => (x ? maiuscula(momentoCurto(x, agora)) : '');
  passos.push({ nome: 'Marcada', quando: quando(m.criadaEm), feito: true });

  const s = m.sinal ?? {};
  if (s.estado === 'dispensado') {
    passos.push({ nome: 'Pré-pagamento dispensado', quando: 'Desta vez', feito: true });
  } else if (s.estado === 'recebido' && !s.recebidoEm && !s.pedidoEm) {
    passos.push({ nome: 'Pré-pagamento já pago', quando: `${f ? 'Numa' : 'Num'} ${palavra.singular} ${concordar('desmarcado', palavra)} a tempo`, feito: true });
  } else if (s.estado && s.estado !== 'nao_pedido') {
    passos.push({ nome: 'Pré-pagamento pedido', quando: quando(s.pedidoEm), feito: Boolean(s.pedidoEm) });
    if (s.estado === 'devolvido') {
      passos.push({ nome: 'Pré-pagamento devolvido', quando: quando(s.recebidoEm), feito: true });
    } else {
      passos.push({
        nome: 'Pré-pagamento recebido',
        quando: s.recebidoEm ? quando(s.recebidoEm) : 'À espera do MB WAY',
        feito: s.estado === 'recebido',
      });
    }
  }

  const l = m.lembrete ?? {};
  passos.push({ nome: 'Lembrada', quando: l.enviadoEm ? quando(l.enviadoEm) : quandoLembrar ?? 'Uns dias antes', feito: Boolean(l.enviadoEm) });
  if (l.segundoEm) passos.push({ nome: 'Lembrada outra vez', quando: quando(l.segundoEm), feito: true });
  passos.push({ nome: 'Confirmou', quando: l.confirmadoEm ? quando(l.confirmadoEm) : 'À espera do SIM', feito: Boolean(l.confirmadoEm) });

  if (m.resultado) {
    // Fechada, os passos que não chegaram a acontecer já não estão por fazer.
    const feitos = passos.filter((p) => p.feito);
    feitos.push({ nome: TEXTO_RESULTADO[m.resultado], quando: quando(m.fechadaEm), feito: true });
    return feitos;
  }
  const acabou = fimDaMarcacao(m).getTime() <= paraData(agora).getTime();
  passos.push({ nome: 'Resultado', quando: acabou ? 'Por fechar' : `Depois ${f ? 'da' : 'do'} ${palavra.singular}`, feito: false });
  return passos;
}

/* ---------------------------------------------------------
   Clientes e telefones
   --------------------------------------------------------- */

const semAcentos = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Procura clientes pelo nome (qualquer palavra começada pelo texto, sem acentos)
 * ou pelos algarismos do telemóvel.
 * @returns {object[]} no máximo limite clientes, por ordem alfabética
 */
export function procurarClientes(clientes, texto, limite = 5) {
  const t = semAcentos(texto).trim();
  if (t === '') return [];
  const digitos = t.replace(/\D/g, '');
  const soDigitos = /^[\d\s+]+$/.test(t);
  return clientes
    .filter((c) => {
      if (soDigitos) return digitos.length >= 3 && String(c.telefone).includes(digitos);
      const nome = semAcentos(c.nome);
      return nome.startsWith(t) || nome.split(/\s+/).some((p) => p.startsWith(t));
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))
    .slice(0, limite);
}

/** Telefone para mostrar. Na demonstração aparece sempre escondido. */
export function telefoneParaMostrar(telefone, demo = false) {
  if (!telefone) return '';
  return demo ? mascararTelefone(telefone) : formatarTelefone(telefone);
}

/**
 * Para quem vai a mensagem. Na demonstração, com o número da dona em Experimente,
 * vai sempre para ela. Sem número, o link abre sem destinatário.
 */
export function destinoWhatsApp(cliente, numeroExperimente = '') {
  // Com a mãe ou o pai na ficha, as mensagens vão para o telemóvel deles.
  const contacto = cliente?.contacto?.nome ? cliente.contacto : null;
  return numeroExperimente || (contacto ? contacto.telefone || cliente?.telefone : cliente?.telefone) || '';
}

/* ---------------------------------------------------------
   Euros, durações e textos escritos pela dona
   --------------------------------------------------------- */

/**
 * Euros escritos pela dona em cêntimos. "35", "35,5", "35,50", "35.50 €" dão 3500, 3550, 3550, 3550.
 * Vazio, negativo ou lixo dá null.
 */
export function centimosDeTexto(texto) {
  const t = String(texto ?? '').replace(/€/g, '').replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

/** Cêntimos para um campo de euros, 3500 dá "35" e 3550 dá "35,50". */
export function textoDeCentimos(cent) {
  if (!Number.isFinite(cent)) return '';
  const euros = Math.floor(cent / 100);
  const resto = Math.round(cent % 100);
  return resto ? `${euros},${String(resto).padStart(2, '0')}` : String(euros);
}

/** Duração para mostrar, 60 dá "1h", 90 dá "1h30", 45 dá "45 min". */
export function formatarDuracao(min) {
  const m = Math.round(Number(min) || 0);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h${String(r).padStart(2, '0')}` : `${h}h`;
}

/** Durações que se oferecem nos serviços, de 15 em 15 minutos até 4 horas. */
export const DURACOES = Object.freeze(Array.from({ length: 16 }, (_, i) => (i + 1) * 15));

/**
 * Valida os dados do espaço da configuração e das definições.
 * @returns {{ok:boolean, erros:Record<string,string>, valores:object}}
 */
export function validarEspaco({ nome, cidade, whatsapp, mbway }) {
  const erros = {};
  const valores = { nome: String(nome ?? '').trim(), cidade: String(cidade ?? '').trim(), whatsapp: '', mbway: '' };
  if (!valores.nome) erros.nome = 'Escreva o nome do espaço, como o conhecem.';
  else if (valores.nome.length > 80) erros.nome = 'O nome é comprido demais.';
  if (valores.cidade.length > 60) erros.cidade = 'A cidade é comprida demais.';
  for (const campo of ['whatsapp', 'mbway']) {
    const bruto = String(({ whatsapp, mbway })[campo] ?? '').trim();
    if (!bruto) continue;
    const n = normalizarTelefone(bruto);
    if (n) valores[campo] = n;
    else erros[campo] = 'Este número não parece um telemóvel português. Use um número começado por 9.';
  }
  return { ok: Object.keys(erros).length === 0, erros, valores };
}

/**
 * Valida um serviço escrito pela dona.
 * @returns {{ok:boolean, erros:Record<string,string>, valores:{nome:string, precoCent:number, duracaoMin:number}}}
 */
export function validarServico({ nome, preco, duracao }) {
  const erros = {};
  const n = String(nome ?? '').trim();
  const precoCent = centimosDeTexto(preco);
  const duracaoMin = Math.round(Number(duracao));
  if (!n) erros.nome = 'Escreva o nome do serviço.';
  else if (n.length > 60) erros.nome = 'O nome é comprido demais.';
  if (precoCent === null || precoCent <= 0) erros.preco = 'Escreva o preço em euros, por exemplo 35.';
  else if (precoCent > 100000) erros.preco = 'O preço parece alto demais.';
  if (!Number.isInteger(duracaoMin) || duracaoMin < 5 || duracaoMin > 600) erros.duracao = 'Escolha a duração.';
  return { ok: Object.keys(erros).length === 0, erros, valores: { nome: n, precoCent: precoCent ?? 0, duracaoMin } };
}

/** Telemóvel de uma cliente, opcional. Devolve { ok, telefone, erro }. */
export function validarTelefoneCliente(texto) {
  const t = String(texto ?? '').trim();
  if (!t) return { ok: true, telefone: '', erro: null };
  const n = normalizarTelefone(t);
  return n
    ? { ok: true, telefone: n, erro: null }
    : { ok: false, telefone: '', erro: 'Este número não parece um telemóvel português. Use um número começado por 9.' };
}

/** Palavra que a dona escreve para apagar tudo. */
export const PALAVRA_APAGAR = 'APAGAR';

/** A confirmação escrita para apagar tudo está certa? Aceita maiúsculas ou minúsculas. */
export function confirmacaoEscritaValida(texto) {
  return String(texto ?? '').trim().toUpperCase() === PALAVRA_APAGAR;
}

/* ---------------------------------------------------------
   Mensagens com as variáveis à vista
   --------------------------------------------------------- */

const VARIAVEL = /\{([^{}\s]+)\}/g;

/**
 * Parte um modelo em pedaços de texto e variáveis, para as mostrar destacadas.
 * Com valores, as variáveis preenchidas aparecem com o valor e continuam destacadas.
 * @param {string} modelo
 * @param {Record<string,string>} [valores]
 * @returns {{texto:string, variavel:boolean, emFalta?:boolean}[]}
 */
export function partesDaMensagem(modelo, valores = null) {
  const normal = {};
  for (const [k, v] of Object.entries(valores || {})) normal[semAcentos(k)] = v;
  const partes = [];
  let ultimo = 0;
  for (const m of String(modelo).matchAll(VARIAVEL)) {
    if (m.index > ultimo) partes.push({ texto: modelo.slice(ultimo, m.index), variavel: false });
    const v = valores ? normal[semAcentos(m[1])] : undefined;
    const temValor = v !== undefined && v !== null && v !== '';
    partes.push({ texto: temValor ? String(v) : m[0], variavel: true, nome: semAcentos(m[1]), emFalta: Boolean(valores) && !temValor });
    ultimo = m.index + m[0].length;
  }
  if (ultimo < modelo.length) partes.push({ texto: modelo.slice(ultimo), variavel: false });
  return partes;
}

/** Modelo em uso, com a assinatura do espaço já aplicada (o que a dona vê em Regra e mensagens). */
export function modeloParaMostrar(chave, doc) {
  return aplicarAssinatura(obterModelo(chave, doc.textos, doc.espaco), doc.espaco?.assinatura);
}

/* ---------------------------------------------------------
   Cópia de segurança, abertura e instalação
   --------------------------------------------------------- */

/**
 * Mostrar o aviso discreto da cópia? Só depois de 7 dias sem cópia. A quem nunca fez,
 * só depois de a app ter 7 dias. Nunca na demonstração.
 */
export function avisoCopia(doc, agora = new Date()) {
  if (!doc || doc.meta?.demo) return false;
  if (!doc.meta?.ultimaCopiaEm) {
    const criado = doc.meta?.criadoEm;
    return Boolean(criado && dataValida(criado) && diasEntre(criado, agora) > 7);
  }
  return copiaEmFalta(doc, agora);
}

/** Dias desde a última cópia, ou null se nunca houve. */
export function diasDesdeCopia(doc, agora = new Date()) {
  const u = doc?.meta?.ultimaCopiaEm;
  return u ? diasEntre(u, agora) : null;
}

/**
 * Mostrar a abertura com o símbolo? Na app, só na primeira abertura do dia.
 * Na demonstração, só no primeiro ecrã da visita (nunca depois, nem ao recarregar no mesmo separador).
 */
export function deveMostrarAbertura({ demo, diaDeHoje, ultimoDia, vistaNaSessao, menosMovimento = false }) {
  if (menosMovimento) return false;
  if (demo) return !vistaNaSessao;
  return ultimoDia !== diaDeHoje;
}

/** iPhone ou iPad (os iPad recentes dizem que são um Mac com ecrã tátil). */
export function ehIOS(userAgent = '', maxTouchPoints = 0) {
  return /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
}

/**
 * No iPhone, a configuração começa pelo passo de adicionar ao ecrã principal se a app
 * estiver aberta no Safari, porque o Safari e a app instalada não partilham os dados.
 */
export function precisaDeEcraPrincipal({ ios, standalone }) {
  return Boolean(ios && !standalone);
}

/** Contagens para a confirmação da importação. */
export function resumoDoDocumento(doc) {
  const ativos = (doc.servicos || []).filter((s) => s.ativo).length;
  return {
    nome: doc.espaco?.nome || '',
    servicos: ativos,
    clientes: (doc.clientes || []).length,
    marcacoes: (doc.marcacoes || []).length,
    perdas: (doc.perdas || []).length,
  };
}

/** "Veio 3 vezes, nunca faltou" a partir de historicoCliente. */
export function resumoHistorico(hist) {
  // Quem já vinha antes da app (jaCliente) não "ainda não veio".
  const semVindas = hist.jaCliente ? 'Já vinha antes da app' : 'Ainda não veio';
  const partes = [hist.vindas ? `Veio ${plural(hist.vindas, 'vez', 'vezes')}` : semVindas];
  partes.push(hist.faltas ? `faltou ${plural(hist.faltas, 'vez', 'vezes')}` : 'nunca faltou');
  if (hist.desmarcacoesTarde) partes.push(`desmarcou em cima da hora ${plural(hist.desmarcacoesTarde, 'vez', 'vezes')}`);
  return partes.join(', ');
}

/** "1 cliente", "3 clientes". */
export function plural(n, um, varios) {
  return `${n} ${n === 1 ? um : varios}`;
}

/** O serviço já foi usado em marcações ou perdas? Nesse caso não se apaga, desliga-se. */
export function servicoEmUso(doc, servicoId) {
  return doc.marcacoes.some((m) => m.servicoId === servicoId) || doc.perdas.some((p) => p.servicoId === servicoId);
}

/** A última hora que a folha propõe sozinha, 21h00, em minutos desde a meia-noite. */
const ULTIMA_HORA_PROPOSTA = 21 * 60;
/** Passo da procura, o mesmo do campo da hora (step 900). */
const PASSO_DA_HORA = 15;

/**
 * Hora proposta para uma nova marcação, "HH:MM" para o campo da hora.
 * Começa às 10h00, ou na próxima hora certa se o dia for hoje (nunca depois das 21h00).
 * Com as marcações, avança de 15 em 15 minutos até à primeira hora em que o serviço cabe sem
 * passar por cima de nenhuma marcação desse dia (as desmarcadas e libertadas não contam).
 * Até às 21h00. Se não houver espaço, fica a primeira, e a folha avisa da sobreposição.
 * @param {string} dia AAAA-MM-DD
 * @param {Date|string} [agora]
 * @param {{marcacoes?:object[], duracaoMin?:number, ignorarId?:string|null}} [opcoes]
 *   ignorarId é a marcação que está a ser mudada, que não ocupa a sua própria hora.
 * @returns {string}
 */
export function horaProposta(dia, agora = new Date(), { marcacoes = [], duracaoMin = 60, ignorarId = null } = {}) {
  let inicio = 10 * 60;
  if (dia === hoje(agora)) {
    const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Lisbon' }).format(paraData(agora)));
    inicio = Math.min(21, h + 1) * 60;
  }
  const texto = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  const doDiaEscolhido = doDia(marcacoes, dia);
  if (!doDiaEscolhido.length) return texto(inicio);
  for (let min = inicio; min <= ULTIMA_HORA_PROPOSTA; min += PASSO_DA_HORA) {
    if (!marcacoesSobrepostas(doDiaEscolhido, dataDeLisboa(dia, min), duracaoMin, ignorarId).length) return texto(min);
  }
  return texto(inicio);
}

/* ---------------------------------------------------------
   Descrição do MB WAY, clientes repetidas, sobreposições e sinais que transitam
   --------------------------------------------------------- */

/**
 * Descrição para a cliente pôr no MB WAY, que a dona reconhece no extrato.
 * "Carla 7 dez". Se já existir, junta a hora, "Carla 7 dez 15h00", e depois um número.
 * @param {string} nome nome da cliente
 * @param {Date|string} inicio início da marcação
 * @param {Iterable<string>} [existentes] descrições já usadas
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

/** Mesmo nome, sem contar acentos, maiúsculas nem espaços a mais. */
export function mesmoNome(a, b) {
  const limpo = (s) => semAcentos(s).replace(/\s+/g, ' ').trim();
  return limpo(a) !== '' && limpo(a) === limpo(b);
}

/**
 * A cliente já registada com este nome exato, quando há só uma. Serve para a dona que
 * escreve o nome todo sem tocar na sugestão não criar uma cliente repetida.
 */
export function clientePeloNome(clientes, nome) {
  const iguais = clientes.filter((c) => mesmoNome(c.nome, nome));
  return iguais.length === 1 ? iguais[0] : null;
}

/**
 * Marcações ainda de pé que ocupam a mesma hora que [inicio, inicio + duracaoMin).
 * @returns {object[]} por hora
 */
export function marcacoesSobrepostas(marcacoes, inicio, duracaoMin, excluirId = null) {
  if (!inicio) return [];
  const a = paraData(inicio).getTime();
  const b = a + (duracaoMin || 0) * 60000;
  return marcacoes
    .filter((m) => m.id !== excluirId && !RESULTADOS_CANCELADOS.includes(m.resultado))
    .filter((m) => {
      const ma = paraData(m.inicio).getTime();
      return ma < b && fimDaMarcacao(m).getTime() > a;
    })
    .sort(porInicio);
}

/**
 * Sinal pago numa marcação desmarcada a tempo que ainda não passou para outra.
 * Fica para a próxima marcação da mesma cliente.
 * @returns {object|null} a marcação desmarcada com o sinal
 */
export function sinalPorUsar(clienteId, marcacoes) {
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
 * Frequência das faltas em palavras, para quem não é de percentagens.
 * 0,083 dá "1 em cada 12 marcações", 0 dá "Nenhuma".
 */
export function frequenciaDeFaltas(taxa) {
  if (taxa === null || taxa === undefined) return '';
  if (taxa <= 0) return 'Nenhuma';
  const n = Math.max(1, Math.round(1 / taxa));
  return n === 1 ? 'Em todas as marcações' : `1 em cada ${n} marcações`;
}

/** Telemóvel com espaços que não partem, para "912 345 678" nunca ficar em duas linhas. */
export function semPartir(texto) {
  return String(texto ?? '').replace(/ /g, ' ');
}

/**
 * Pré-pagamento com o hífen que não parte (U+2011), para "pré-" nunca ficar no fim de uma linha e
 * "pagamento" no início da outra. Vale no singular, no plural e em maiúsculas. Só para o ecrã, porque
 * o texto copiado ou enviado pelo WhatsApp fica com o hífen normal. O h() de dom.js já o aplica a
 * todo o texto que põe na página.
 */
export function semPartirPrePagamento(texto) {
  return String(texto ?? '').replace(/(?<!\p{L})(pr[eé])-(?=pagamento)/giu, '$1\u2011');
}

/**
 * Um texto das mensagens pronto para o ecrã. MB WAY nunca se parte ao meio, o hífen dos pronomes
 * (devolvo-o, diga-me) não deixa o pronome sozinho no início da linha e o de pré-pagamento não parte
 * a palavra. Só para mostrar, o texto copiado ou enviado fica com espaços e hífenes normais.
 */
export function paraLer(texto) {
  return semPartirPrePagamento(String(texto ?? '')
    .replace(/MB WAY/g, 'MB\u00a0WAY')
    .replace(/(\p{L})-(o|a|os|as|lo|la|los|las|lhe|lhes|me|te|se|nos|vos)(?![\p{L}-])/gu, '$1\u2011$2'));
}

/* ---------------------------------------------------------
   Fila dos lembretes e agenda
   --------------------------------------------------------- */

/**
 * Frase curta da fila, por dia da marcação, a mais próxima primeiro.
 * "2 para amanhã e 4 para quarta".
 * @param {{marcacao:object}[]} fila
 * @param {Date|string} [agora]
 */
export function resumoDaFila(fila, agora = new Date()) {
  const grupos = new Map();
  for (const { marcacao } of fila) {
    const dia = formatarDiaPerto(marcacao.inicio, agora);
    grupos.set(dia, (grupos.get(dia) ?? 0) + 1);
  }
  const partes = [...grupos].map(([dia, n]) => `${n} para ${dia}`);
  if (partes.length <= 1) return partes.join('');
  return `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}`;
}

/**
 * O próximo dia em que há lembretes para mandar, para o ecrã sem nada por fazer dizer
 * "Os próximos lembretes saem na quarta". Null quando não há nenhum marcado.
 */
export function proximoDiaDeLembrar(marcacoes, regra, agora = new Date()) {
  let menor = null;
  for (const m of marcacoes) {
    if (faseDoLembrete(m, regra, agora) !== 'cedo') continue;
    const dia = diaDoPrimeiroLembrete(m, regra);
    if (dia && (!menor || dia < menor)) menor = dia;
  }
  return menor;
}

/**
 * Os dois estados do pré-pagamento por receber na etiqueta estreita da Agenda, da ficha e dos
 * Pré-pagamentos. "Falta o pré-pagamento" e "Pré-pagamento atrasado" partem em duas linhas a 360 px.
 * "Falta pagar" e "Não pagou" cabiam, mas ao lado de "Gelinho, 24 €" liam-se como o serviço por
 * pagar. Por isso a etiqueta fala do MB WAY, como "À espera do MB WAY" na linha do tempo, e do prazo,
 * como "Passou o prazo do pré-pagamento" no Hoje. A palavra pré-pagamento fica no título da tarefa da
 * ficha, no ecrã Pré-pagamentos e na linha do tempo, onde há espaço. MB WAY nunca parte ao meio.
 */
export const ESTADOS_DO_ADIANTAMENTO = Object.freeze({
  porPagar: Object.freeze({ texto: 'Falta o MB\u00a0WAY', tom: 'espera' }),
  atrasado: Object.freeze({ texto: 'Prazo passou', tom: 'fazer' }),
});

/**
 * Estado de uma marcação numa linha da agenda (e na ficha), em palavras curtas, com o tom para a cor.
 * O resultado manda. Sem resultado, o pré-pagamento por receber vem antes do lembrete, porque sem ele
 * a hora pode cair. Depois conta o lembrete. As palavras cabem numa etiqueta estreita, as compridas
 * ficam para a ficha ("Desmarcou tarde" aqui, "Desmarcou em cima da hora" na linha do tempo).
 * @returns {{texto:string, tom:'bom'|'mau'|'neutro'|'espera'|'fazer'}}
 */
export function estadoNaAgenda(marcacao, regra, agora = new Date()) {
  const r = marcacao.resultado;
  if (r === 'veio') return { texto: 'Veio', tom: 'neutro' };
  if (r === 'faltou') return { texto: 'Faltou', tom: 'mau' };
  if (r === 'desmarcou_tarde') return { texto: 'Desmarcou tarde', tom: 'mau' };
  if (r) return { texto: TEXTO_RESULTADO[r], tom: 'neutro' };
  const fase = faseDoLembrete(marcacao, regra, agora);
  // Durante a marcação ainda não se pergunta, como no Hoje, que só a põe em Veio ou faltou? no fim.
  if (fase === 'fechada' && fimDaMarcacao(marcacao).getTime() > paraData(agora).getTime()) return { texto: 'Agora', tom: 'espera' };
  if (fase === 'fechada') return { texto: 'Veio ou faltou?', tom: 'fazer' };
  if (marcacao.sinal?.estado === 'pedido') {
    return { ...(sinalAtrasado(marcacao, regra, agora) ? ESTADOS_DO_ADIANTAMENTO.atrasado : ESTADOS_DO_ADIANTAMENTO.porPagar) };
  }
  if (fase === 'confirmou') return { texto: 'Confirmou', tom: 'bom' };
  if (fase === 'a_espera') return { texto: 'À espera', tom: 'espera' };
  if (fase === 'segundo') return { texto: 'Sem resposta', tom: 'fazer' };
  if (fase === 'primeiro') return { texto: 'Lembrar hoje', tom: 'fazer' };
  if (fase === 'cedo') return { texto: `Lembrar ${diaDoLembrete(diaDoPrimeiroLembrete(marcacao, regra), agora)}`, tom: 'neutro' };
  // Marcada na véspera ou no próprio dia não leva lembrete. Diz quando foi, que é o porquê.
  const marcada = marcacao.criadaEm ? formatarDiaPerto(marcacao.criadaEm, agora) : null;
  if (marcada === 'hoje' || marcada === 'ontem') return { texto: `Marcada ${marcada}`, tom: 'neutro' };
  return { texto: 'Marcada há pouco', tom: 'neutro' };
}

/** "amanhã", "quarta" ou "dia 15", curto para caber na etiqueta. A semana à vista já diz o mês. */
function diaDoLembrete(dia, agora) {
  return diasEntre(hoje(agora), dia) < 7 ? formatarDiaPerto(dia, agora) : `dia ${Number(dia.slice(8))}`;
}
