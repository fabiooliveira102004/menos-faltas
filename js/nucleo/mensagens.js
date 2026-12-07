// Autor: Fábio Daniel Araújo Oliveira
// As mensagens que a dona envia pelo WhatsApp. Modelos da especificação, preenchimento
// das variáveis, assinatura (obrigada ou obrigado), textos editados pela dona por cima
// dos originais, o link wa.me já codificado e a regra em três tamanhos.

import { formatarDia, formatarHora, formatarPrazo, diaLisboa, diasEntre, paraData } from './datas.js';
import { formatarValor, formatarEuros } from './contas.js';
import { normalizarTelefone, formatarTelefone, mascararTelefone } from './telefone.js';
import { REGRA_PADRAO, prazoDoSinal, valorDoSinal, pedeSinalNaProxima } from './regra.js';
import { limiteParaDesmarcar, prazoParaDesmarcarPassou } from './lembretes.js';

/**
 * Modelos originais. As variáveis ficam à vista da dona, entre chavetas.
 * Os três primeiros são os textos da especificação. O dia e a hora dizem-se sempre da mesma
 * forma em todos, "{dia}, às {hora}, para {serviço}" ("sábado, 12 de dezembro, às 15h00, para gelinho").
 * Mudar um original não mexe nos textos que a dona editou (doc.textos), que continuam a valer.
 */
export const MODELOS = Object.freeze({
  confirmacao:
    'Olá {nome}. Fica marcada a sua hora de {dia}, às {hora}, para {serviço}, no {espaço}. '
    + 'Se precisar de desmarcar, peço que avise até {horas} horas antes. Obrigada.',
  confirmacao_sinal:
    'Olá {nome}. Tenho {dia}, às {hora}, para {serviço}. Para guardar a hora peço um adiantamento de {adiantamento} € '
    + 'por MB WAY para o {mbway}, até {prazo}, com a descrição {ref}. O adiantamento é descontado no preço, no dia da marcação. '
    + 'Se desmarcar até {horas} horas antes, fica para outra marcação ou devolvo-o. '
    + 'Se faltar ou desmarcar mais tarde, fico com o adiantamento. '
    + 'Assim que o receber, a marcação fica confirmada. Obrigada.',
  // Marcação feita já dentro das horas de aviso. Não se promete devolver o que a regra não deixa.
  confirmacao_sinal_em_cima:
    'Olá {nome}. Tenho {dia}, às {hora}, para {serviço}. Para guardar a hora peço um adiantamento de {adiantamento} € '
    + 'por MB WAY para o {mbway}, até {prazo}, com a descrição {ref}. O adiantamento é descontado no preço, no dia da marcação. '
    + 'Como a marcação é daqui a menos de {horas} horas, se não puder vir peço que avise o quanto antes. '
    + 'Se faltar ou desmarcar, fico com o adiantamento. '
    + 'Assim que o receber, a marcação fica confirmada. Obrigada.',
  // O primeiro lembrete sai uns dias antes, ainda dentro do prazo para desmarcar, e diz até quando.
  lembrete:
    'Olá {nome}. Lembro a sua marcação de {dia}, às {hora}, para {serviço}, no {espaço}. '
    + 'Pode responder SIM para confirmar? Se já não puder vir, peço que avise até {limite}, '
    + 'para eu ainda conseguir dar a hora a outra pessoa. Obrigada.',
  // Lembrete mandado depois de acabar o prazo para desmarcar. Não promete um prazo que já passou.
  lembrete_em_cima:
    'Olá {nome}. Lembro a sua marcação de {dia}, às {hora}, para {serviço}, no {espaço}. '
    + 'Pode responder SIM para confirmar? Se já não puder vir, diga-me o quanto antes, '
    + 'que ainda tento dar a hora a outra pessoa. Obrigada.',
  // Na véspera, só a quem não respondeu ao primeiro.
  lembrete_segundo:
    'Olá {nome}. Amanhã, {dia}, às {hora}, tem marcação para {serviço}. '
    + 'Ainda não tive resposta e quero guardar-lhe a hora. Pode confirmar com um SIM? '
    + 'Se já não puder vir, diga-me, que ainda consigo dar a hora a outra pessoa. Obrigada.',
  lembrete_sinal:
    'Olá {nome}. Ainda não recebi o adiantamento de {adiantamento} € por MB WAY para o {mbway}, com a descrição {ref}, '
    + 'para a sua hora de {dia}, às {hora}, para {serviço}. Se ainda quiser a hora, peço que o envie '
    + 'assim que puder. Se já não puder vir, diga-me, que assim consigo dar a hora a outra pessoa. Obrigada.',
  sinal_recebido:
    'Olá {nome}. Recebi o adiantamento de {adiantamento} €. Fica confirmada a sua hora de {dia}, às {hora}, '
    + 'para {serviço}, e o adiantamento é descontado no preço nesse dia. Obrigada.',
  desmarcou_a_tempo:
    'Olá {nome}. Fica desmarcada a sua hora de {dia}, às {hora}, para {serviço}. '
    + 'Obrigada por avisar a tempo. Quando quiser marcar outro dia, é só dizer.',
  desmarcou_a_tempo_com_sinal:
    'Olá {nome}. Fica desmarcada a sua hora de {dia}, às {hora}, para {serviço}. '
    + 'Obrigada por avisar a tempo. O adiantamento de {adiantamento} € fica para a próxima marcação, ou devolvo-o, '
    + 'se preferir. Quando quiser marcar outro dia, é só dizer.',
  // A dona escolheu devolver o adiantamento.
  desmarcou_a_tempo_sinal_devolvido:
    'Olá {nome}. Fica desmarcada a sua hora de {dia}, às {hora}, para {serviço}. '
    + 'Obrigada por avisar a tempo. Devolvo-lhe o adiantamento de {adiantamento} € por MB WAY. '
    + 'Quando quiser marcar outro dia, é só dizer.',
  desmarcou_tarde_com_sinal:
    'Olá {nome}. Fica desmarcada a sua hora de {dia}, às {hora}, para {serviço}. '
    + 'Como o aviso chegou com menos de {horas} horas de antecedência, fico com o adiantamento de {adiantamento} €, '
    + 'como diz a regra de marcações. Da próxima vez que marcar, volto a pedir um adiantamento. Obrigada pela compreensão.',
  // Quando a regra não volta a pedir adiantamento a esta pessoa (regra Ninguém ou cliente de confiança).
  desmarcou_tarde_com_sinal_sem_pedido:
    'Olá {nome}. Fica desmarcada a sua hora de {dia}, às {hora}, para {serviço}. '
    + 'Como o aviso chegou com menos de {horas} horas de antecedência, fico com o adiantamento de {adiantamento} €, '
    + 'como diz a regra de marcações. Obrigada pela compreensão.',
  desmarcou_tarde_sem_sinal:
    'Olá {nome}. Fica desmarcada a sua hora de {dia}, às {hora}, para {serviço}. '
    + 'Como o aviso chegou com menos de {horas} horas de antecedência, já não consigo dar a hora a outra pessoa. '
    + 'Da próxima vez que marcar, peço um adiantamento de {adiantamento} € por MB WAY para guardar a hora. '
    + 'Obrigada pela compreensão.',
  // Quando a regra não pede adiantamento a esta pessoa (regra Ninguém ou cliente de confiança).
  desmarcou_tarde_sem_pedido:
    'Olá {nome}. Fica desmarcada a sua hora de {dia}, às {hora}, para {serviço}. '
    + 'Como o aviso chegou com menos de {horas} horas de antecedência, já não consigo dar a hora a outra pessoa. '
    + 'Obrigada pela compreensão.',
});

/** Nome de cada mensagem para mostrar em Regra e mensagens, e o atalho das respostas rápidas. */
export const DESCRICAO_MODELOS = Object.freeze({
  confirmacao: { titulo: 'Confirmação', atalho: null },
  confirmacao_sinal: { titulo: 'Confirmação com adiantamento', atalho: '/adiantamento' },
  confirmacao_sinal_em_cima: { titulo: 'Confirmação com adiantamento, marcada em cima da hora', atalho: null },
  lembrete: { titulo: 'Lembrete, com pedido de confirmação', atalho: '/lembrete' },
  lembrete_em_cima: { titulo: 'Lembrete depois do prazo para desmarcar', atalho: null },
  lembrete_segundo: { titulo: 'Segundo lembrete, a quem não respondeu', atalho: '/confirmar' },
  lembrete_sinal: { titulo: 'Lembrete do adiantamento', atalho: null },
  sinal_recebido: { titulo: 'Adiantamento recebido', atalho: null },
  desmarcou_a_tempo: { titulo: 'Desmarcou a tempo', atalho: '/desmarcar' },
  desmarcou_a_tempo_com_sinal: { titulo: 'Desmarcou a tempo, com adiantamento', atalho: null },
  desmarcou_a_tempo_sinal_devolvido: { titulo: 'Desmarcou a tempo, com o adiantamento devolvido', atalho: null },
  desmarcou_tarde_com_sinal: { titulo: 'Desmarcou em cima da hora, com adiantamento', atalho: null },
  desmarcou_tarde_com_sinal_sem_pedido: { titulo: 'Desmarcou em cima da hora, com adiantamento e sem o voltar a pedir', atalho: null },
  desmarcou_tarde_sem_sinal: { titulo: 'Desmarcou em cima da hora, sem adiantamento', atalho: null },
  desmarcou_tarde_sem_pedido: { titulo: 'Desmarcou em cima da hora, sem adiantamento e sem o pedir', atalho: null },
});

export const CHAVES_MODELOS = Object.freeze(Object.keys(MODELOS));

/**
 * Variáveis conhecidas, sem acentos (as chaves do objeto de valores). {adiantamento} chamava-se
 * {sinal}, que continua a ser preenchida para os textos que a dona editou antes da troca.
 */
export const VARIAVEIS = Object.freeze(['nome', 'dia', 'hora', 'servico', 'espaco', 'horas', 'adiantamento', 'mbway', 'prazo', 'ref', 'limite']);

const PADRAO_VARIAVEL = /\{([^{}\s]+)\}/g;

// "{serviço}" e "{servico}" são a mesma variável.
const semAcentos = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Preenche as variáveis de um texto. Aceita {serviço} ou {servico}, {espaço} ou {espaco}.
 * Valores em falta (null, undefined ou "") deixam a variável por preencher,
 * para a app avisar, e nunca escrevem "undefined".
 * @param {string} modelo
 * @param {Record<string, string|number|null|undefined>} valores
 * @returns {string}
 */
export function preencher(modelo, valores) {
  const normalizados = {};
  for (const [k, v] of Object.entries(valores || {})) normalizados[semAcentos(k)] = v;
  return String(modelo).replace(PADRAO_VARIAVEL, (inteiro, nome) => {
    const v = normalizados[semAcentos(nome)];
    if (v === null || v === undefined || v === '') return inteiro;
    // {Dia} com maiúscula, no início de uma frase, põe o valor com maiúscula ("Sábado, 12 de dezembro").
    if (/^\p{Lu}/u.test(nome)) return String(v).replace(/^./u, (c) => c.toUpperCase());
    return String(v);
  });
}

/**
 * Variáveis que ficaram por preencher num texto, por exemplo ["mbway"].
 * @param {string} texto
 * @returns {string[]}
 */
export function variaveisPorPreencher(texto) {
  return [...String(texto).matchAll(PADRAO_VARIAVEL)].map((m) => m[1]);
}

/**
 * Troca obrigada por obrigado (ou o contrário) conforme a assinatura do espaço.
 * @param {string} texto
 * @param {'obrigada'|'obrigado'} [assinatura]
 */
export function aplicarAssinatura(texto, assinatura = 'obrigada') {
  const final = assinatura === 'obrigado' ? 'o' : 'a';
  return String(texto).replace(/\b([Oo])brigad[ao]\b/g, (_, o) => `${o}brigad${final}`);
}

/**
 * Modelo em uso, o editado pela dona se existir, senão o original.
 * @param {string} chave
 * @param {Record<string,string>} [textos] doc.textos
 */
export function obterModelo(chave, textos = {}) {
  const editado = textos?.[chave];
  if (typeof editado === 'string' && editado.trim() !== '') return editado;
  if (!(chave in MODELOS)) throw new RangeError(`Mensagem desconhecida: ${chave}`);
  return MODELOS[chave];
}

/** Diz se a dona mudou o texto original. */
export function foiEditado(chave, textos = {}) {
  const editado = textos?.[chave];
  return typeof editado === 'string' && editado.trim() !== '' && editado !== MODELOS[chave];
}

// O artigo do nome do espaço, para "no Estúdio Malva" e "nas Unhas da Sé".

/** Artigos aceites em espaco.artigo. "" quer dizer sem artigo ("em Sandra Nails"). */
export const ARTIGOS = Object.freeze(['o', 'a', 'os', 'as', '']);

// Primeira palavra do nome e o artigo que costuma levar. O que não está aqui fica sem artigo.
const ARTIGO_POR_PALAVRA = new Map([
  ...['estudio', 'studio', 'salao', 'espaco', 'atelier', 'atelie', 'instituto', 'centro', 'gabinete',
    'cantinho', 'canto', 'recanto', 'mundo', 'clube', 'cabeleireiro', 'consultorio', 'spa'].map((p) => [p, 'o']),
  ...['casa', 'clinica', 'academia', 'oficina', 'boutique', 'loja', 'barbearia', 'estetica'].map((p) => [p, 'a']),
  ...['unhas', 'pestanas', 'sobrancelhas', 'maos'].map((p) => [p, 'as']),
]);

/**
 * Artigo do nome do espaço. Usa o que a dona escolheu (espaco.artigo) e, se não houver,
 * adivinha pela primeira palavra. "Estúdio Malva" dá "o", "Unhas da Sé" dá "as",
 * "Sandra Nails" dá "" (sem artigo).
 * @param {{nome?:string, artigo?:string|null}|string} espaco
 * @returns {'o'|'a'|'os'|'as'|''}
 */
export function artigoDoEspaco(espaco) {
  const e = typeof espaco === 'string' ? { nome: espaco } : (espaco ?? {});
  if (typeof e.artigo === 'string' && ARTIGOS.includes(e.artigo)) return e.artigo;
  const primeira = semAcentos(String(e.nome ?? '').trim().split(/\s+/)[0] ?? '');
  return ARTIGO_POR_PALAVRA.get(primeira) ?? '';
}

const CONTRACOES = {
  n: { o: 'no', a: 'na', os: 'nos', as: 'nas', '': 'em' },
  d: { o: 'do', a: 'da', os: 'dos', as: 'das', '': 'de' },
};

/**
 * Acerta "no {espaço}" e "do {espaço}" ao artigo do nome. Com "Unhas da Sé" fica
 * "nas {espaço}" e "das {espaço}", sem artigo fica "em {espaço}" e "de {espaço}".
 * @param {string} texto modelo ainda com as variáveis
 * @param {string} artigo um de ARTIGOS
 */
export function acertarArtigoDoEspaco(texto, artigo) {
  const a = ARTIGOS.includes(artigo) ? artigo : 'o';
  return String(texto).replace(/(^|[^\p{L}])([NnDd])o (\{espa[cç]o\})/gu, (_, antes, letra, variavel) => {
    const palavra = CONTRACOES[letra.toLowerCase()][a];
    const inicial = letra === letra.toUpperCase() ? palavra[0].toUpperCase() + palavra.slice(1) : palavra;
    return `${antes}${inicial} ${variavel}`;
  });
}

/**
 * O nome do espaço com "em" ou "de" já contraído, "nas Unhas da Sé", "do Estúdio Malva",
 * "de Sandra Nails". Para textos da app fora dos modelos (por exemplo "número do ...").
 * @param {'em'|'de'} preposicao
 * @param {{nome?:string, artigo?:string|null}} espaco
 */
export function espacoComPreposicao(preposicao, espaco) {
  const nome = String(espaco?.nome ?? '').trim();
  const letra = preposicao === 'de' ? 'd' : 'n';
  return `${CONTRACOES[letra][artigoDoEspaco(espaco)]} ${nome}`;
}

/** Primeiro nome da cliente, para o "Olá {nome}". */
export function primeiroNome(nome) {
  return String(nome ?? '').trim().split(/\s+/)[0] || '';
}

// "Gelinho" fica "gelinho" a meio da frase, mas "SPA" fica como está.
function nomeDoServicoNaFrase(nome) {
  const n = String(nome ?? '').trim();
  if (n.length > 1 && n[0] === n[0].toUpperCase() && n[1] === n[1].toLowerCase()) {
    return n[0].toLowerCase() + n.slice(1);
  }
  return n;
}

/**
 * Número MB WAY para escrever na mensagem. Válido aparece inteiro, inventado (demonstração)
 * aparece mascarado, vazio fica em falta.
 */
export function mbwayParaTexto(mbway) {
  if (!mbway) return '';
  const valido = normalizarTelefone(mbway);
  return valido ? formatarTelefone(valido) : mascararTelefone(mbway);
}

/**
 * Valores das variáveis a partir dos dados da app.
 * @param {object} p
 * @param {object} p.marcacao
 * @param {object} p.cliente
 * @param {object} p.servico
 * @param {object} p.espaco
 * @param {object} p.regra
 * @param {Date|string} [p.agora]
 * @returns {Record<string,string>}
 */
export function valoresDaMarcacao({ marcacao, cliente, servico, espaco, regra, agora = new Date() }) {
  const r = { ...REGRA_PADRAO, ...regra };
  const preco = marcacao?.precoCent ?? servico?.precoCent ?? 0;
  const sinalCent = marcacao?.sinal?.valorCent > 0 ? marcacao.sinal.valorCent : valorDoSinal(r, preco);
  const prazo = marcacao ? prazoDoSinal(marcacao, r) : null;
  return {
    nome: primeiroNome(cliente?.nome),
    dia: marcacao?.inicio ? formatarDia(marcacao.inicio) : '',
    hora: marcacao?.inicio ? formatarHora(marcacao.inicio) : '',
    servico: nomeDoServicoNaFrase(servico?.nome),
    espaco: String(espaco?.nome ?? '').trim(),
    horas: String(r.horasAviso),
    adiantamento: formatarValor(sinalCent),
    // O nome antigo de {adiantamento}, para os textos editados pela dona antes da troca.
    sinal: formatarValor(sinalCent),
    mbway: mbwayParaTexto(espaco?.mbway),
    prazo: prazo ? formatarPrazo(prazo, agora) : '',
    ref: marcacao?.sinal?.ref ?? '',
    limite: marcacao?.inicio ? formatarPrazo(limiteParaDesmarcar(marcacao, r), agora) : '',
  };
}

// Horas entre dois momentos.
const horasEntreMomentos = (a, b) => (paraData(b).getTime() - paraData(a).getTime()) / 3600000;

/**
 * A mensagem que serve de facto a esta marcação. A app pede a mensagem "de sempre" e o núcleo
 * troca-a quando o caso o pede.
 * - confirmacao_sinal numa marcação que já está dentro das horas de aviso passa a
 *   confirmacao_sinal_em_cima, que não promete devolver o adiantamento.
 * - desmarcou_tarde_sem_sinal passa a desmarcou_tarde_sem_pedido e desmarcou_tarde_com_sinal a
 *   desmarcou_tarde_com_sinal_sem_pedido quando a regra não volta a pedir adiantamento a esta pessoa
 *   (regra Ninguém ou cliente de confiança), para não prometer um adiantamento que não vem.
 * - desmarcou_a_tempo e desmarcou_a_tempo_com_sinal passam a desmarcou_a_tempo_sinal_devolvido
 *   quando o sinal da marcação já está como devolvido.
 * @param {string} chave
 * @param {object} contexto { marcacao, cliente, regra, agora }
 * @returns {string}
 */
export function chaveEfetiva(chave, contexto = {}) {
  const r = { ...REGRA_PADRAO, ...contexto.regra };
  const m = contexto.marcacao;
  // Se a dona editou o lembrete e não a versão para depois do prazo, fica o texto dela.
  const usaOEditado = foiEditado('lembrete', contexto.textos) && !foiEditado('lembrete_em_cima', contexto.textos);
  if (chave === 'lembrete' && m?.inicio && !usaOEditado && prazoParaDesmarcarPassou(m, r, contexto.agora ?? new Date())) {
    return 'lembrete_em_cima';
  }
  if (chave === 'confirmacao_sinal' && m?.inicio) {
    const desde = m.sinal?.pedidoEm ?? contexto.agora ?? new Date();
    if (horasEntreMomentos(desde, m.inicio) < r.horasAviso) return 'confirmacao_sinal_em_cima';
  }
  if (!pedeSinalNaProxima(r, contexto.cliente)) {
    if (chave === 'desmarcou_tarde_sem_sinal') return 'desmarcou_tarde_sem_pedido';
    if (chave === 'desmarcou_tarde_com_sinal') return 'desmarcou_tarde_com_sinal_sem_pedido';
  }
  if ((chave === 'desmarcou_a_tempo' || chave === 'desmarcou_a_tempo_com_sinal') && m?.sinal?.estado === 'devolvido') {
    return 'desmarcou_a_tempo_sinal_devolvido';
  }
  return chave;
}

/**
 * O lembrete diz "amanhã, {dia}". Se a marcação não for amanhã, fica "hoje" ou só o dia,
 * para a cliente nunca receber um amanhã errado.
 * @param {string} texto modelo ainda com as variáveis
 * @param {Date|string|undefined} inicio da marcação
 * @param {Date|string} agora
 */
export function acertarDiaDoLembrete(texto, inicio, agora = new Date()) {
  if (!inicio) return texto;
  const dif = diasEntre(diaLisboa(agora), diaLisboa(inicio));
  if (dif === 1) return texto;
  const troca = dif === 0 ? 'hoje' : '{dia}';
  return String(texto).replace(/(^|[^\p{L}])([Aa])manhã, (\{dia\})/gu, (_, antes, a) => {
    const t = a === 'A' ? (troca === '{dia}' ? '{Dia}' : troca[0].toUpperCase() + troca.slice(1)) : troca;
    return `${antes}${t}`;
  });
}

/**
 * O modelo pronto para uma marcação, ainda com as variáveis entre chavetas: a mensagem certa
 * para o caso (chaveEfetiva), o texto editado pela dona se houver, a assinatura, o artigo do
 * nome do espaço e o "amanhã" do lembrete. É o que a app deve preencher e mostrar na prévia.
 * @param {string} chave uma de CHAVES_MODELOS
 * @param {object} contexto { marcacao, cliente, espaco, regra, textos, agora }
 * @returns {string}
 */
export function modeloParaMarcacao(chave, contexto = {}) {
  const efetiva = chaveEfetiva(chave, contexto);
  let modelo = aplicarAssinatura(obterModelo(efetiva, contexto.textos), contexto.espaco?.assinatura);
  modelo = acertarArtigoDoEspaco(modelo, artigoDoEspaco(contexto.espaco));
  modelo = acertarDiaDoLembrete(modelo, contexto.marcacao?.inicio, contexto.agora ?? new Date());
  return modelo;
}

/**
 * Texto final de uma mensagem, pronto a enviar (modeloParaMarcacao preenchido).
 * @param {string} chave uma de CHAVES_MODELOS
 * @param {object} contexto { marcacao, cliente, servico, espaco, regra, textos, agora }
 * @returns {string}
 */
export function montarMensagem(chave, contexto) {
  return preencher(modeloParaMarcacao(chave, contexto), valoresDaMarcacao(contexto));
}

/**
 * Que resposta dar a quem desmarca.
 * @param {object} p
 * @param {boolean} p.aTempo
 * @param {boolean} p.comSinal adiantamento recebido nesta marcação
 * @param {boolean} [p.devolvido] a dona devolve o adiantamento (só conta numa desmarcação a tempo)
 * @param {object} [p.regra] e p.cliente, para saber se a regra volta a pedir adiantamento a esta pessoa
 *   (não com a regra Ninguém nem a uma cliente de confiança)
 * @param {object|null} [p.cliente]
 * @param {boolean} [p.pedeSinal] para forçar a resposta, por cima da regra e da cliente
 * @returns {string} chave do modelo
 */
export function chaveDaDesmarcacao({ aTempo, comSinal, devolvido = false, regra, cliente = null, pedeSinal }) {
  if (aTempo) {
    if (devolvido) return 'desmarcou_a_tempo_sinal_devolvido';
    return comSinal ? 'desmarcou_a_tempo_com_sinal' : 'desmarcou_a_tempo';
  }
  const pede = pedeSinal ?? pedeSinalNaProxima(regra, cliente);
  if (comSinal) return pede ? 'desmarcou_tarde_com_sinal' : 'desmarcou_tarde_com_sinal_sem_pedido';
  return pede ? 'desmarcou_tarde_sem_sinal' : 'desmarcou_tarde_sem_pedido';
}

/**
 * Link wa.me com o texto codificado. Sem número válido (ou número inventado da
 * demonstração) abre o WhatsApp sem destinatário, "https://wa.me/?text=...".
 * @param {string|null|undefined} numero
 * @param {string} texto
 * @returns {string}
 */
export function linkWhatsApp(numero, texto) {
  const destino = normalizarTelefone(numero ?? '');
  const t = encodeURIComponent(String(texto ?? ''));
  return destino ? `https://wa.me/${destino}?text=${t}` : `https://wa.me/?text=${t}`;
}

/**
 * Frase pronta do botão Quero isto no meu salão, para o WhatsApp do Fábio.
 * @param {string|null} [nomeEspaco] nome do salão quando a demonstração é personalizada
 */
export function textoQueroIsto(nomeEspaco = null) {
  return nomeEspaco
    ? `Olá Fábio. Vi a demonstração do Menos Faltas feita para ${nomeEspaco} e quero isto no meu negócio.`
    : 'Olá Fábio. Vi a demonstração do Menos Faltas e quero isto no meu negócio.';
}

// A regra em três tamanhos.

function descricaoDoSinal(r) {
  return r.sinalTipo === 'percentagem' ? `${r.sinalValor}% do valor` : formatarEuros(Math.round(r.sinalValor / 100) * 100);
}

/**
 * Regra curta para a bio do Instagram.
 * "Marcações por mensagem. Quem marca pela primeira vez deixa um adiantamento de 10 € por MB WAY. Desmarcações até 24 h antes."
 */
export function regraParaBio(regra) {
  const r = { ...REGRA_PADRAO, ...regra };
  const partes = ['Marcações por mensagem.'];
  if (r.pedirA === 'novas_e_faltosas') partes.push(`Quem marca pela primeira vez deixa um adiantamento de ${descricaoDoSinal(r)} por MB WAY.`);
  if (r.pedirA === 'todas') partes.push(`Adiantamento de ${descricaoDoSinal(r)} por MB WAY para guardar a hora.`);
  partes.push(`Desmarcações até ${r.horasAviso} h antes.`);
  return partes.join(' ');
}

/**
 * Regra para a saudação do WhatsApp Business.
 * @param {object} regra
 * @param {'obrigada'|'obrigado'} [assinatura]
 */
export function regraParaSaudacao(regra, assinatura = 'obrigada') {
  const r = { ...REGRA_PADRAO, ...regra };
  const partes = [
    'Olá, obrigada pela mensagem.',
    'Para marcar, diga o serviço e o dia que prefere.',
  ];
  if (r.pedirA === 'novas_e_faltosas') partes.push(`A quem marca pela primeira vez peço um adiantamento de ${descricaoDoSinal(r)} por MB WAY, descontado no preço no dia da marcação.`);
  if (r.pedirA === 'todas') partes.push(`Para guardar a hora peço um adiantamento de ${descricaoDoSinal(r)} por MB WAY, descontado no preço no dia da marcação.`);
  partes.push(`Se precisar de desmarcar, avise até ${r.horasAviso} horas antes.`);
  return aplicarAssinatura(partes.join(' '), assinatura);
}

/**
 * Regra completa para o Booksy, o Fresha ou a ficha do Google, com o que acontece
 * em cada caso, a devolução se for o salão a desmarcar e os dados guardados.
 * Escrita na primeira pessoa, como as mensagens, e sem artigo antes do nome do espaço.
 * @param {object} regra
 * @param {object} [espaco] para o nome e a assinatura
 * @returns {string} parágrafos separados por linha em branco
 */
export function regraCompleta(regra, espaco = {}) {
  const r = { ...REGRA_PADRAO, ...regra };
  const nome = String(espaco?.nome ?? '').trim();
  const valor = descricaoDoSinal(r);
  const h = r.horasAviso;
  const paragrafos = [];
  paragrafos.push(nome ? `${nome}. Regra de marcações.` : 'Regra de marcações.');
  if (r.pedirA === 'ninguem') {
    paragrafos.push(`Se precisar de desmarcar, peço que avise até ${h} horas antes, para a hora poder ir para outra pessoa.`);
  } else {
    paragrafos.push(r.pedirA === 'todas'
      ? `Para guardar a hora, peço um adiantamento de ${valor} por MB WAY, com a descrição que indico na mensagem. O adiantamento é descontado no preço, no dia da marcação.`
      : `A quem marca pela primeira vez, e a quem já faltou ou desmarcou em cima da hora, peço um adiantamento de ${valor} por MB WAY para guardar a hora, com a descrição que indico na mensagem. O adiantamento é descontado no preço, no dia da marcação. A quem já cá vem e nunca faltou não peço adiantamento.`);
    paragrafos.push(`Se desmarcar até ${h} horas antes, o adiantamento fica para outra marcação ou devolvo-o, como preferir.`);
    paragrafos.push(`Se faltar ou desmarcar com menos de ${h} horas de antecedência, fico com o adiantamento.`);
    paragrafos.push('Se for eu a desmarcar, devolvo-lhe o adiantamento por inteiro. Isto não lhe tira nenhum direito que a lei lhe dê.');
    if (r.pedirA === 'novas_e_faltosas') paragrafos.push('Quem faltar ou desmarcar em cima da hora passa a deixar um adiantamento nas marcações seguintes.');
  }
  paragrafos.push('Para gerir as marcações, guardo o nome, o telemóvel e as marcações de cada pessoa, incluindo as faltas. Pode pedir a qualquer momento para ver ou apagar estes dados.');
  paragrafos.push('Obrigada pela compreensão.');
  return aplicarAssinatura(paragrafos.join('\n\n'), espaco?.assinatura);
}

/**
 * As três versões da regra de uma vez, para o ecrã Regra e mensagens.
 * @returns {{bio:string, saudacao:string, completa:string}}
 */
export function versoesDaRegra(regra, espaco = {}) {
  return {
    bio: regraParaBio(regra),
    saudacao: regraParaSaudacao(regra, espaco?.assinatura),
    completa: regraCompleta(regra, espaco),
  };
}
