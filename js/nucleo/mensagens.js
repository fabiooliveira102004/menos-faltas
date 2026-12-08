// Autor: Fábio Daniel Araújo Oliveira
// As mensagens que a dona envia pelo WhatsApp. Modelos da especificação, preenchimento
// das variáveis, assinatura (obrigada ou obrigado), textos editados pela dona por cima
// dos originais, o link wa.me já codificado e a regra em três tamanhos.
// Os originais acertam-se ao negócio da dona (a sessão, o paciente, a aula), ao sítio da marcação
// (com a morada, ou em casa da pessoa) e, quando as mensagens vão para a mãe ou o pai, ao aluno
// ("a explicação de Matemática do Tomás").

import { formatarDia, formatarHora, formatarPrazo, diaLisboa, diasEntre, paraData } from './datas.js';
import { formatarValor, formatarEuros } from './contas.js';
import { normalizarTelefone, formatarTelefone, mascararTelefone } from './telefone.js';
import { REGRA_PADRAO, prazoDoSinal, valorDoSinal, pedeSinalNaProxima } from './regra.js';
import { limiteParaDesmarcar, prazoParaDesmarcarPassou } from './lembretes.js';
import { negocioDoEspaco, areaDoServico, PALAVRAS_GENERICAS } from './tipos.js';
import { SITIO_CASA, variosSitios, sitioDaMarcacao } from './sitios.js';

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
    'Olá {nome}. Tenho {dia}, às {hora}, para {serviço}, no {espaço}. Para guardar a hora peço um pré-pagamento de {pré-pagamento} € '
    + 'por MB WAY para o {mbway}, até {prazo}, com a descrição {ref}. O pré-pagamento é descontado no preço, no dia da marcação. '
    + 'Se desmarcar até {horas} horas antes, fica para outra marcação ou devolvo-o. '
    + 'Se faltar ou desmarcar mais tarde, fico com o pré-pagamento. '
    + 'Assim que o receber, a marcação fica confirmada. Obrigada.',
  // Marcação feita já dentro das horas de aviso. Não se promete devolver o que a regra não deixa.
  confirmacao_sinal_em_cima:
    'Olá {nome}. Tenho {dia}, às {hora}, para {serviço}, no {espaço}. Para guardar a hora peço um pré-pagamento de {pré-pagamento} € '
    + 'por MB WAY para o {mbway}, até {prazo}, com a descrição {ref}. O pré-pagamento é descontado no preço, no dia da marcação. '
    + 'Como a marcação é daqui a menos de {horas} horas, se não puder vir peço que avise o quanto antes. '
    + 'Se faltar ou desmarcar, fico com o pré-pagamento. '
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
    'Olá {nome}. Ainda não recebi o pré-pagamento de {pré-pagamento} € por MB WAY para o {mbway}, com a descrição {ref}, '
    + 'para a sua hora de {dia}, às {hora}, para {serviço}. Se ainda quiser a hora, peço que o envie '
    + 'assim que puder. Se já não puder vir, diga-me, que assim consigo dar a hora a outra pessoa. Obrigada.',
  sinal_recebido:
    'Olá {nome}. Recebi o pré-pagamento de {pré-pagamento} €. Fica confirmada a sua hora de {dia}, às {hora}, '
    + 'para {serviço}, e o pré-pagamento é descontado no preço nesse dia. Obrigada.',
  desmarcou_a_tempo:
    'Olá {nome}. Fica desmarcada a sua hora de {dia}, às {hora}, para {serviço}. '
    + 'Obrigada por avisar a tempo. Quando quiser marcar outro dia, é só dizer.',
  desmarcou_a_tempo_com_sinal:
    'Olá {nome}. Fica desmarcada a sua hora de {dia}, às {hora}, para {serviço}. '
    + 'Obrigada por avisar a tempo. O pré-pagamento de {pré-pagamento} € fica para a próxima marcação, ou devolvo-o, '
    + 'se preferir. Quando quiser marcar outro dia, é só dizer.',
  // A dona escolheu devolver o pré-pagamento.
  desmarcou_a_tempo_sinal_devolvido:
    'Olá {nome}. Fica desmarcada a sua hora de {dia}, às {hora}, para {serviço}. '
    + 'Obrigada por avisar a tempo. Devolvo-lhe o pré-pagamento de {pré-pagamento} € por MB WAY. '
    + 'Quando quiser marcar outro dia, é só dizer.',
  desmarcou_tarde_com_sinal:
    'Olá {nome}. Fica desmarcada a sua hora de {dia}, às {hora}, para {serviço}. '
    + 'Como o aviso chegou com menos de {horas} horas de antecedência, fico com o pré-pagamento de {pré-pagamento} €, '
    + 'como diz a regra de marcações. Da próxima vez que marcar, volto a pedir um pré-pagamento. Obrigada pela compreensão.',
  // Quando a regra não volta a pedir pré-pagamento a esta pessoa (regra Ninguém ou cliente de confiança).
  desmarcou_tarde_com_sinal_sem_pedido:
    'Olá {nome}. Fica desmarcada a sua hora de {dia}, às {hora}, para {serviço}. '
    + 'Como o aviso chegou com menos de {horas} horas de antecedência, fico com o pré-pagamento de {pré-pagamento} €, '
    + 'como dizia a mensagem da marcação. Obrigada pela compreensão.',
  desmarcou_tarde_sem_sinal:
    'Olá {nome}. Fica desmarcada a sua hora de {dia}, às {hora}, para {serviço}. '
    + 'Como o aviso chegou com menos de {horas} horas de antecedência, já não consigo dar a hora a outra pessoa. '
    + 'Da próxima vez que marcar, peço um pré-pagamento de {pré-pagamento} € por MB WAY para guardar a hora. '
    + 'Obrigada pela compreensão.',
  // Quando a regra não pede pré-pagamento a esta pessoa (regra Ninguém ou cliente de confiança).
  desmarcou_tarde_sem_pedido:
    'Olá {nome}. Fica desmarcada a sua hora de {dia}, às {hora}, para {serviço}. '
    + 'Como o aviso chegou com menos de {horas} horas de antecedência, já não consigo dar a hora a outra pessoa. '
    + 'Obrigada pela compreensão.',
});

/** Nome de cada mensagem para mostrar em Regra e mensagens, e o atalho das respostas rápidas. */
export const DESCRICAO_MODELOS = Object.freeze({
  confirmacao: { titulo: 'Confirmação', atalho: null },
  confirmacao_sinal: { titulo: 'Confirmação com pré-pagamento', atalho: '/pré-pagamento' },
  confirmacao_sinal_em_cima: { titulo: 'Confirmação com pré-pagamento, marcada em cima da hora', atalho: null },
  lembrete: { titulo: 'Lembrete, com pedido de confirmação', atalho: '/lembrete' },
  lembrete_em_cima: { titulo: 'Lembrete depois do prazo para desmarcar', atalho: null },
  lembrete_segundo: { titulo: 'Segundo lembrete, a quem não respondeu', atalho: '/confirmar' },
  lembrete_sinal: { titulo: 'Lembrete do pré-pagamento', atalho: null },
  sinal_recebido: { titulo: 'Pré-pagamento recebido', atalho: null },
  desmarcou_a_tempo: { titulo: 'Desmarcou a tempo', atalho: '/desmarcar' },
  desmarcou_a_tempo_com_sinal: { titulo: 'Desmarcou a tempo, com pré-pagamento', atalho: null },
  desmarcou_a_tempo_sinal_devolvido: { titulo: 'Desmarcou a tempo, com o pré-pagamento devolvido', atalho: null },
  desmarcou_tarde_com_sinal: { titulo: 'Desmarcou em cima da hora, com pré-pagamento', atalho: null },
  desmarcou_tarde_com_sinal_sem_pedido: { titulo: 'Desmarcou em cima da hora, com pré-pagamento e sem o voltar a pedir', atalho: null },
  desmarcou_tarde_sem_sinal: { titulo: 'Desmarcou em cima da hora, sem pré-pagamento', atalho: null },
  desmarcou_tarde_sem_pedido: { titulo: 'Desmarcou em cima da hora, sem pré-pagamento e sem o pedir', atalho: null },
});

export const CHAVES_MODELOS = Object.freeze(Object.keys(MODELOS));

/** O fim da chave das mensagens que vão para a mãe ou o pai, "confirmacao_familia". */
export const SUFIXO_FAMILIA = '_familia';

/**
 * As mesmas mensagens quando vão para a mãe ou o pai de quem tem a marcação (cliente.contacto).
 * {nome} é o primeiro nome da mãe ou do pai e {aluno} o de quem vem. Escrevem-se no masculino
 * ("do {aluno}", "o {aluno}") e acertam-se ao nome ("da Sofia") em modeloParaMarcacao.
 */
export const MODELOS_FAMILIA = Object.freeze({
  confirmacao_familia:
    'Olá {nome}. Fica marcada a hora de {serviço} do {aluno} para {dia}, às {hora}, no {espaço}. '
    + 'Se o {aluno} não puder vir, peço que avise até {horas} horas antes, para eu poder dar a hora a outra pessoa. Obrigada.',
  confirmacao_sinal_familia:
    'Olá {nome}. Tenho {dia}, às {hora}, para o {aluno}, para {serviço}, no {espaço}. Para guardar a hora peço um pré-pagamento de {pré-pagamento} € '
    + 'por MB WAY para o {mbway}, até {prazo}, com a descrição {ref}. O pré-pagamento é descontado no preço, no dia da marcação. '
    + 'Se desmarcar até {horas} horas antes, fica para outra marcação ou devolvo-o. '
    + 'Se o {aluno} faltar ou desmarcar mais tarde, fico com o pré-pagamento. '
    + 'Assim que o receber, a marcação fica confirmada. Obrigada.',
  confirmacao_sinal_em_cima_familia:
    'Olá {nome}. Tenho {dia}, às {hora}, para o {aluno}, para {serviço}, no {espaço}. Para guardar a hora peço um pré-pagamento de {pré-pagamento} € '
    + 'por MB WAY para o {mbway}, até {prazo}, com a descrição {ref}. O pré-pagamento é descontado no preço, no dia da marcação. '
    + 'Como a marcação é daqui a menos de {horas} horas, se o {aluno} não puder vir peço que avise o quanto antes. '
    + 'Se faltar ou desmarcar, fico com o pré-pagamento. '
    + 'Assim que o receber, a marcação fica confirmada. Obrigada.',
  lembrete_familia:
    'Olá {nome}. Lembro a hora de {serviço} do {aluno}, {dia}, às {hora}, no {espaço}. '
    + 'Pode responder SIM para confirmar? Se o {aluno} já não puder vir, peço que avise até {limite}, '
    + 'para eu ainda conseguir dar a hora a outra pessoa. Obrigada.',
  lembrete_em_cima_familia:
    'Olá {nome}. Lembro a hora de {serviço} do {aluno}, {dia}, às {hora}, no {espaço}. '
    + 'Pode responder SIM para confirmar? Se o {aluno} já não puder vir, diga-me o quanto antes, '
    + 'que ainda tento dar a hora a outra pessoa. Obrigada.',
  lembrete_segundo_familia:
    'Olá {nome}. Amanhã, {dia}, às {hora}, o {aluno} tem marcação para {serviço}. '
    + 'Ainda não tive resposta e quero guardar a hora. Pode confirmar com um SIM? '
    + 'Se o {aluno} já não puder vir, diga-me, que ainda consigo dar a hora a outra pessoa. Obrigada.',
  lembrete_sinal_familia:
    'Olá {nome}. Ainda não recebi o pré-pagamento de {pré-pagamento} € por MB WAY para o {mbway}, com a descrição {ref}, '
    + 'para a hora do {aluno} de {dia}, às {hora}, para {serviço}. Se ainda quiser a hora, peço que o envie '
    + 'assim que puder. Se o {aluno} já não puder vir, diga-me, que assim consigo dar a hora a outra pessoa. Obrigada.',
  sinal_recebido_familia:
    'Olá {nome}. Recebi o pré-pagamento de {pré-pagamento} €. Fica confirmada a hora do {aluno} de {dia}, às {hora}, '
    + 'para {serviço}, e o pré-pagamento é descontado no preço nesse dia. Obrigada.',
  desmarcou_a_tempo_familia:
    'Olá {nome}. Fica desmarcada a hora do {aluno} de {dia}, às {hora}, para {serviço}. '
    + 'Obrigada por avisar a tempo. Quando quiser marcar outro dia, é só dizer.',
  desmarcou_a_tempo_com_sinal_familia:
    'Olá {nome}. Fica desmarcada a hora do {aluno} de {dia}, às {hora}, para {serviço}. '
    + 'Obrigada por avisar a tempo. O pré-pagamento de {pré-pagamento} € fica para a próxima marcação, ou devolvo-o, '
    + 'se preferir. Quando quiser marcar outro dia, é só dizer.',
  desmarcou_a_tempo_sinal_devolvido_familia:
    'Olá {nome}. Fica desmarcada a hora do {aluno} de {dia}, às {hora}, para {serviço}. '
    + 'Obrigada por avisar a tempo. Devolvo-lhe o pré-pagamento de {pré-pagamento} € por MB WAY. '
    + 'Quando quiser marcar outro dia, é só dizer.',
  desmarcou_tarde_com_sinal_familia:
    'Olá {nome}. Fica desmarcada a hora do {aluno} de {dia}, às {hora}, para {serviço}. '
    + 'Como o aviso chegou com menos de {horas} horas de antecedência, fico com o pré-pagamento de {pré-pagamento} €, '
    + 'como diz a regra de marcações. Da próxima vez que marcar, volto a pedir um pré-pagamento. Obrigada pela compreensão.',
  desmarcou_tarde_com_sinal_sem_pedido_familia:
    'Olá {nome}. Fica desmarcada a hora do {aluno} de {dia}, às {hora}, para {serviço}. '
    + 'Como o aviso chegou com menos de {horas} horas de antecedência, fico com o pré-pagamento de {pré-pagamento} €, '
    + 'como dizia a mensagem da marcação. Obrigada pela compreensão.',
  desmarcou_tarde_sem_sinal_familia:
    'Olá {nome}. Fica desmarcada a hora do {aluno} de {dia}, às {hora}, para {serviço}. '
    + 'Como o aviso chegou com menos de {horas} horas de antecedência, já não consigo dar a hora a outra pessoa. '
    + 'Da próxima vez que marcar, peço um pré-pagamento de {pré-pagamento} € por MB WAY para guardar a hora. '
    + 'Obrigada pela compreensão.',
  desmarcou_tarde_sem_pedido_familia:
    'Olá {nome}. Fica desmarcada a hora do {aluno} de {dia}, às {hora}, para {serviço}. '
    + 'Como o aviso chegou com menos de {horas} horas de antecedência, já não consigo dar a hora a outra pessoa. '
    + 'Obrigada pela compreensão.',
});

/** As chaves das mensagens para a mãe ou o pai, pela mesma ordem de CHAVES_MODELOS. */
export const CHAVES_FAMILIA = Object.freeze(CHAVES_MODELOS.map((c) => `${c}${SUFIXO_FAMILIA}`));

/** Todas as chaves que doc.textos pode ter. */
export const TODAS_AS_CHAVES = Object.freeze([...CHAVES_MODELOS, ...CHAVES_FAMILIA]);

/** A mensagem é das que vão para a mãe ou o pai? */
export function ehDaFamilia(chave) {
  return String(chave).endsWith(SUFIXO_FAMILIA);
}

/** "confirmacao_familia" dá "confirmacao". */
export function chaveBase(chave) {
  return ehDaFamilia(chave) ? String(chave).slice(0, -SUFIXO_FAMILIA.length) : String(chave);
}

/** O nome e o atalho de qualquer mensagem, também das da família ("Confirmação, para a mãe ou o pai"). */
export function descricaoDaMensagem(chave) {
  const d = DESCRICAO_MODELOS[chaveBase(chave)];
  if (!d) return null;
  return ehDaFamilia(chave) ? { titulo: `${d.titulo}, para a mãe ou o pai`, atalho: null } : d;
}

/**
 * As mensagens que a dona vê em Regra e mensagens. As da mãe ou do pai só aparecem quando o
 * negócio tem quem receba as mensagens por outra pessoa (explicações).
 * @param {object} [espaco]
 */
export function chavesDoNegocio(espaco) {
  return negocioDoEspaco(espaco).mostra.contacto ? [...TODAS_AS_CHAVES] : [...CHAVES_MODELOS];
}

/**
 * Variáveis conhecidas, sem acentos (as chaves do objeto de valores). A dona vê {pré-pagamento},
 * que se lê com ou sem acento. Chamou-se {sinal} e depois {adiantamento}, e as duas continuam a ser
 * preenchidas para os textos que a dona editou antes das trocas, mas já não aparecem na lista.
 */
export const VARIAVEIS = Object.freeze([
  'nome', 'dia', 'hora', 'servico', 'espaco', 'onde', 'morada', 'aluno', 'horas', 'pre-pagamento', 'mbway', 'prazo', 'ref', 'limite',
]);

/** Como cada variável se escreve à vista da dona, com os acentos. As outras escrevem-se como a chave. */
export const VARIAVEIS_A_VISTA = Object.freeze({ servico: 'serviço', espaco: 'espaço', 'pre-pagamento': 'pré-pagamento' });

/** O que cada variável põe na mensagem, para a lista por baixo do texto em Editar. */
export const DESCRICAO_VARIAVEIS = Object.freeze({
  nome: 'primeiro nome da pessoa',
  dia: 'dia da marcação',
  hora: 'hora',
  servico: 'serviço',
  espaco: 'nome do espaço',
  onde: 'onde é, com a morada, ou em sua casa',
  morada: 'morada do sítio',
  aluno: 'primeiro nome de quem vem, quando a mensagem vai para a mãe ou o pai',
  horas: 'horas de aviso',
  'pre-pagamento': 'valor do pré-pagamento',
  mbway: 'número MB WAY',
  prazo: 'prazo do pré-pagamento',
  ref: 'descrição do MB WAY',
  limite: 'até quando pode desmarcar',
});

/**
 * As variáveis que fazem sentido no negócio da dona. {morada} só com algum sítio com morada,
 * {onde} com morada, vários sítios ou idas a casa, e {aluno} só com mensagens para a mãe ou o pai.
 * @param {object} [espaco]
 */
export function variaveisDoNegocio(espaco) {
  const comMorada = (espaco?.sitios ?? []).some((s) => s.ativo !== false && String(s.morada ?? '').trim());
  const onde = comMorada || variosSitios(espaco) || espaco?.domicilio === true;
  const aluno = negocioDoEspaco(espaco).mostra.contacto;
  return VARIAVEIS.filter((v) => (v === 'morada' ? comMorada : v === 'onde' ? onde : v === 'aluno' ? aluno : true));
}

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

// Palavras que já são o nome de uma marcação, para as frases dos serviços que começam por elas
// ("Sessão de fisioterapia", "Avaliação", "Primeira consulta"). Todas femininas, como "a sua hora".
const NOMES_DE_MARCACAO = /^(?:primeira |nova )?(?:sess[aã]o|consulta|aula|avalia[cç][aã]o|reavalia[cç][aã]o|explica[cç][aã]o)(?![\p{L}])/iu;
// As palavras que os originais usam para a marcação e que as frases dos serviços trocam.
const PALAVRA_DA_MARCACAO = '(?:hora|marcação|sessão|consulta|aula)';

/**
 * Acerta um original ao negócio da dona. "marcação" passa à palavra do negócio ("a sua sessão",
 * "no dia da aula"), "outra pessoa" a "outro paciente" ou "outro aluno", e, nas explicações,
 * "para eu poder dar a hora a outra pessoa" passa a "para a aula passar para outro dia".
 * "regra de marcações" fica, que é o nome da regra. Só serve aos originais, os textos da dona ficam.
 * @param {string} texto
 * @param {ReturnType<typeof negocioDoEspaco>} negocio
 */
export function adaptarAoNegocio(texto, negocio) {
  const p = negocio?.palavras ?? PALAVRAS_GENERICAS;
  let t = String(texto);
  if (negocio?.textos?.seNaoVier) {
    t = t.replace(/para eu (?:ainda )?(?:poder|conseguir) dar a hora a outra pessoa/g, negocio.textos.seNaoVier);
  }
  if (p.marcacao.singular !== 'marcação' && p.marcacao.genero === 'f') {
    t = t.replace(/(^|[^\p{L}])marcação(?![\p{L}])/gu, `$1${p.marcacao.singular}`);
  }
  if (p.pessoa.singular !== 'cliente') {
    const outro = p.pessoa.genero === 'f' ? 'outra' : 'outro';
    t = t.replace(/(^|[^\p{L}])outra pessoa(?![\p{L}])/gu, `$1${outro} ${p.pessoa.singular}`);
  }
  return t;
}

/**
 * O texto original de uma mensagem para o negócio da dona, antes da assinatura. Sem áreas é o de
 * sempre (MODELOS). Com áreas usa as palavras do negócio (adaptarAoNegocio).
 * @param {string} chave uma de TODAS_AS_CHAVES
 * @param {object} [espaco] doc.espaco
 */
export function modeloOriginal(chave, espaco = null) {
  const base = ehDaFamilia(chave) ? MODELOS_FAMILIA[chave] : MODELOS[chave];
  if (base === undefined) throw new RangeError(`Mensagem desconhecida: ${chave}`);
  if (!espaco?.areas?.length) return base;
  return adaptarAoNegocio(base, negocioDoEspaco(espaco));
}

/**
 * Modelo em uso, o editado pela dona se existir, senão o original do negócio dela.
 * @param {string} chave
 * @param {Record<string,string>} [textos] doc.textos
 * @param {object} [espaco] doc.espaco, para as palavras do negócio
 */
export function obterModelo(chave, textos = {}, espaco = null) {
  const editado = textos?.[chave];
  if (typeof editado === 'string' && editado.trim() !== '') return editado;
  return modeloOriginal(chave, espaco);
}

/** Diz se a dona mudou o texto original. */
export function foiEditado(chave, textos = {}, espaco = null) {
  const editado = textos?.[chave];
  if (typeof editado !== 'string' || editado.trim() === '') return false;
  const base = ehDaFamilia(chave) ? MODELOS_FAMILIA[chave] : MODELOS[chave];
  return editado !== base && editado !== modeloOriginal(chave, espaco);
}

/**
 * Acerta a frase do serviço quando o nome dele já é uma marcação ou uma disciplina.
 * "a sua sessão de {dia}, às {hora}, para {serviço}" com "Avaliação" fica "a sua {serviço} de {dia},
 * às {hora}" ("a sua avaliação de quinta"). Nas explicações, com "Matemática", fica "a sua explicação
 * de {serviço} de {dia}". O mesmo para "tem marcação para {serviço}", "a hora de {serviço}" e o
 * "para o {aluno}, para {serviço}" do pedido à mãe ou ao pai ("para a explicação de Português do Tomás").
 * Os outros serviços ("Corte") ficam como estão, "a sua hora de sábado, às 15h00, para corte".
 * @param {string} texto
 * @param {{nome?:string, area?:string|null}|null} servico
 * @param {ReturnType<typeof negocioDoEspaco>} [negocio]
 */
export function acertarServicoNaFrase(texto, servico, negocio = null) {
  const nome = String(servico?.nome ?? '').trim();
  if (!nome) return texto;
  let oQue = null;
  if (NOMES_DE_MARCACAO.test(nome)) oQue = '{serviço}';
  else {
    const disciplina = areaDoServico(servico)?.textos?.marcacaoDoServico ?? negocio?.textos?.marcacaoDoServico;
    if (disciplina) oQue = `${disciplina} de {serviço}`;
  }
  if (!oQue) return texto;
  const S = '\\{servi[cç]o\\}';
  return String(texto)
    .replace(new RegExp(`(a sua|a) ${PALAVRA_DA_MARCACAO}( d[oa] \\{aluno\\})? de \\{dia\\}, às \\{hora\\}, para ${S}`, 'gu'), (_, a, aluno = '') => `${a} ${oQue}${aluno} de {dia}, às {hora}`)
    .replace(new RegExp(`tem ${PALAVRA_DA_MARCACAO} para ${S}`, 'gu'), `tem ${oQue}`)
    // O pedido de pré-pagamento à mãe ou ao pai, "para a explicação de Português do Tomás".
    .replace(new RegExp(`para o \\{aluno\\}, para ${S}`, 'gu'), `para a ${oQue} do {aluno}`)
    .replace(new RegExp(`a hora de ${S}`, 'gu'), `a ${oQue}`);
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

// Nomes próprios que fogem à regra do "a" no fim. A lista não tem de ser completa, a dona muda o
// artigo na ficha (cliente.artigo) quando a app erra.
const NOMES_FEMININOS = new Set([
  'beatriz', 'ines', 'raquel', 'isabel', 'leonor', 'matilde', 'alice', 'iris', 'lurdes', 'ester', 'rute', 'ruth', 'liz',
  'carmen', 'clarice', 'denise', 'irene', 'rosario', 'luz', 'mercedes', 'dolores', 'conceicao', 'assuncao', 'graca', 'noemi',
  'abigail', 'miriam', 'madalen', 'yasmin', 'jasmin', 'sharon', 'karen', 'ingrid', 'nicole', 'michelle', 'caroline', 'charlotte',
  'chloe', 'zoe', 'leticia', 'aline', 'jaqueline', 'simone', 'lis', 'flor', 'consolacao', 'natividade', 'piedade', 'guadalupe',
  'pilar', 'dulce', 'ivone', 'jasmim', 'mel', 'rachel',
]);
const NOMES_MASCULINOS_EM_A = new Set([
  'luca', 'gianluca', 'joshua', 'nikita', 'elia', 'ilia', 'mustafa', 'akira', 'sasha', 'jona', 'garcia', 'saba', 'jeremias',
  'josue', 'tobias', 'matias', 'elias', 'isaias', 'zacarias', 'lucas',
]);

/**
 * O artigo do primeiro nome de uma pessoa, "o" ou "a", para "do Tomás" e "da Sofia". Usa o que a
 * dona escolheu na ficha (cliente.artigo) e, se não houver, adivinha pelo nome.
 * @param {{nome?:string, artigo?:string|null}|string} pessoa
 * @returns {'o'|'a'}
 */
export function artigoDoNome(pessoa) {
  const p = typeof pessoa === 'string' ? { nome: pessoa } : (pessoa ?? {});
  if (p.artigo === 'o' || p.artigo === 'a') return p.artigo;
  const n = semAcentos(primeiroNome(p.nome));
  if (!n) return 'o';
  if (NOMES_FEMININOS.has(n)) return 'a';
  if (NOMES_MASCULINOS_EM_A.has(n)) return 'o';
  return n.endsWith('a') ? 'a' : 'o';
}

// Terras e sítios que levam artigo ("do Porto", "da Maia"). As outras ficam sem ("de Guimarães").
const ARTIGO_DA_TERRA = new Map([
  ...['porto', 'algarve', 'funchal', 'entroncamento', 'cartaxo', 'barreiro', 'seixal', 'montijo', 'fundao', 'bombarral',
    'cadaval', 'sabugal', 'crato', 'redondo', 'alandroal', 'gaviao', 'peso da regua', 'pico', 'faial', 'centro', 'bairro',
    'largo', 'campo', 'parque', 'alto', 'monte', 'lumiar', 'restelo', 'chiado', 'rossio', 'areeiro', 'saldanha', 'bonfim'].map((t) => [t, 'o']),
  ...['guarda', 'maia', 'amadora', 'povoa de varzim', 'povoa de lanhoso', 'covilha', 'lourinha', 'nazare', 'trofa', 'moita',
    'golega', 'ericeira', 'batalha', 'marinha grande', 'mealhada', 'lousa', 'serta', 'horta', 'ribeira grande', 'figueira da foz',
    'praia da vitoria', 'baixa', 'graca', 'lapa', 'foz', 'boavista', 'avenida', 'rua', 'praca', 'quinta', 'vila', 'aldeia'].map((t) => [t, 'a']),
  ...['caldas da rainha', 'caldas de vizela'].map((t) => [t, 'as']),
]);

/**
 * O artigo do nome de um sítio, para "de Guimarães", "do Porto", "da Maia". Usa sitio.artigo se a
 * dona o escolheu e, se não houver, procura o nome inteiro e depois a primeira palavra.
 * @param {{nome?:string, artigo?:string|null}|string} sitio
 * @returns {'o'|'a'|'os'|'as'|''}
 */
export function artigoDoSitio(sitio) {
  const s = typeof sitio === 'string' ? { nome: sitio } : (sitio ?? {});
  if (typeof s.artigo === 'string' && ARTIGOS.includes(s.artigo)) return s.artigo;
  const nome = semAcentos(String(s.nome ?? '').trim().replace(/\s+/g, ' '));
  if (ARTIGO_DA_TERRA.has(nome)) return ARTIGO_DA_TERRA.get(nome);
  const primeira = nome.split(' ')[0] ?? '';
  return ARTIGO_POR_PALAVRA.get(primeira) ?? ARTIGO_DA_TERRA.get(primeira) ?? '';
}

/**
 * O nome do sítio com "em" ou "de" já contraído, "em Guimarães", "no Porto", "de Braga", "da Maia".
 * @param {'em'|'de'} preposicao
 * @param {{nome?:string, artigo?:string|null}} sitio
 */
export function sitioComPreposicao(preposicao, sitio) {
  const nome = String(sitio?.nome ?? '').trim();
  const letra = preposicao === 'de' ? 'd' : 'n';
  return `${CONTRACOES[letra][artigoDoSitio(sitio)]} ${nome}`;
}

// As palavras de antes de {aluno} que mudam com o artigo do nome.
const ANTES_DO_ALUNO = {
  o: { o: 'o', a: 'a' }, do: { o: 'do', a: 'da' }, ao: { o: 'ao', a: 'à' }, no: { o: 'no', a: 'na' }, pelo: { o: 'pelo', a: 'pela' },
};
const FORMA_BASE_DO_ALUNO = {
  o: 'o', a: 'o', do: 'do', da: 'do', ao: 'ao', 'à': 'ao', no: 'no', na: 'no', pelo: 'pelo', pela: 'pelo',
};

/**
 * Acerta as palavras antes de {aluno} ao artigo do nome. Com a Sofia, "o {aluno}" fica "a {aluno}",
 * "do {aluno}" fica "da {aluno}", "ao" fica "à", "no" fica "na" e "pelo" fica "pela".
 * @param {string} texto modelo ainda com as variáveis
 * @param {'o'|'a'} artigo
 */
export function acertarArtigoDaPessoa(texto, artigo) {
  const a = artigo === 'a' ? 'a' : 'o';
  return String(texto).replace(/(^|[^\p{L}])(O|o|A|a|Do|do|Da|da|Ao|ao|À|à|No|no|Na|na|Pelo|pelo|Pela|pela) (\{aluno\})/gu, (_, antes, palavra, variavel) => {
    const base = FORMA_BASE_DO_ALUNO[palavra.toLowerCase()];
    const nova = ANTES_DO_ALUNO[base][a];
    const inicial = palavra[0] === palavra[0].toUpperCase() ? nova[0].toUpperCase() + nova.slice(1) : nova;
    return `${antes}${inicial} ${variavel}`;
  });
}

/**
 * Onde é a marcação, já com a preposição, para {onde}. Com um sítio só, "no Estúdio Malva" e a
 * morada se houver ("no Estúdio Malva, Rua da Sé 12"). Com vários, o nome do sítio a seguir ao do
 * espaço ("na Barbearia Avenida de Guimarães, Rua de Santo António 45"). Em casa da pessoa, "em sua
 * casa", ou "em casa" quando a mensagem vai para a mãe ou o pai. Sem nome nenhum, "".
 * @param {object} p
 * @param {object} [p.marcacao]
 * @param {object} [p.espaco]
 * @param {object} [p.cliente]
 */
export function ondeNaMensagem({ marcacao = null, espaco = null, cliente = null } = {}) {
  if (marcacao?.sitioId === SITIO_CASA) return cliente?.contacto ? 'em casa' : 'em sua casa';
  const sitio = sitioDaMarcacao(marcacao, espaco);
  const nomeEspaco = String(espaco?.nome ?? '').trim();
  const nomeSitio = String(sitio?.nome ?? '').trim();
  let texto = '';
  if (nomeEspaco) {
    texto = espacoComPreposicao('em', espaco);
    if (nomeSitio && variosSitios(espaco)) texto += ` ${sitioComPreposicao('de', sitio)}`;
  } else if (nomeSitio) {
    texto = sitioComPreposicao('em', sitio);
  }
  const morada = String(sitio?.morada ?? '').trim();
  if (texto && morada) texto += `, ${morada}`;
  return texto;
}

// O sítio pede {onde} em vez de "no {espaço}"? Só quando há mais a dizer do que o nome do espaço,
// para os textos de quem tem um sítio só, sem morada, ficarem como sempre foram.
function precisaDeOnde(marcacao, espaco) {
  if (marcacao?.sitioId === SITIO_CASA) return true;
  if (variosSitios(espaco)) return true;
  return Boolean(String(sitioDaMarcacao(marcacao, espaco)?.morada ?? '').trim());
}

/**
 * Troca "no {espaço}" (ou na, nos, nas, em) por {onde}, que já traz a preposição, o sítio e a morada.
 * "do {espaço}" fica, que é o nome do espaço.
 * @param {string} texto
 */
export function trocarEspacoPorOnde(texto) {
  return String(texto).replace(/(^|[^\p{L}])(?:no|na|nos|nas|em) \{espa[cç]o\}/gu, '$1{onde}');
}

// "Gelinho" fica "gelinho" a meio da frase, mas "SPA" fica como está. As disciplinas das explicações
// ficam com maiúscula ("de Matemática").
function nomeDoServicoNaFrase(nome, comMaiuscula = false) {
  const n = String(nome ?? '').trim();
  // A maiúscula das disciplinas (Matemática) não vale para "Explicação de grupo", que é uma marcação.
  const maiuscula = comMaiuscula && !NOMES_DE_MARCACAO.test(n);
  if (!maiuscula && n.length > 1 && n[0] === n[0].toUpperCase() && n[1] === n[1].toLowerCase()) {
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
  const comMaiuscula = Boolean(areaDoServico(servico)?.servicosComMaiuscula)
    || (Boolean(espaco?.areas?.length) && negocioDoEspaco(espaco).servicosComMaiuscula);
  // Quando as mensagens vão para a mãe ou o pai, {nome} é o dela ou o dele e {aluno} o de quem vem.
  const contacto = cliente?.contacto?.nome ? cliente.contacto : null;
  return {
    nome: primeiroNome(contacto ? contacto.nome : cliente?.nome),
    aluno: primeiroNome(cliente?.nome),
    dia: marcacao?.inicio ? formatarDia(marcacao.inicio) : '',
    hora: marcacao?.inicio ? formatarHora(marcacao.inicio) : '',
    servico: nomeDoServicoNaFrase(servico?.nome, comMaiuscula),
    espaco: String(espaco?.nome ?? '').trim(),
    onde: ondeNaMensagem({ marcacao, espaco, cliente }),
    morada: marcacao?.sitioId === SITIO_CASA ? String(cliente?.morada ?? '').trim() : String(sitioDaMarcacao(marcacao, espaco)?.morada ?? '').trim(),
    horas: String(r.horasAviso),
    'pre-pagamento': formatarValor(sinalCent),
    // Os nomes antigos de {pré-pagamento}, para os textos editados pela dona antes das trocas.
    adiantamento: formatarValor(sinalCent),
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
 *   confirmacao_sinal_em_cima, que não promete devolver o pré-pagamento.
 * - desmarcou_tarde_sem_sinal passa a desmarcou_tarde_sem_pedido e desmarcou_tarde_com_sinal a
 *   desmarcou_tarde_com_sinal_sem_pedido quando a regra não volta a pedir pré-pagamento a esta pessoa
 *   (regra Ninguém ou cliente de confiança), para não prometer um pré-pagamento que não vem.
 * - desmarcou_a_tempo e desmarcou_a_tempo_com_sinal passam a desmarcou_a_tempo_sinal_devolvido
 *   quando o sinal da marcação já está como devolvido.
 * @param {string} chave
 * @param {object} contexto { marcacao, cliente, regra, agora }
 * @returns {string}
 */
export function chaveEfetiva(chave, contexto = {}) {
  const base = chaveDoCaso(chaveBase(chave), contexto);
  return paraAFamilia(contexto.cliente) ? `${base}${SUFIXO_FAMILIA}` : base;
}

// As mensagens vão para a mãe ou o pai quando a ficha tem o contacto com nome.
function paraAFamilia(cliente) {
  return Boolean(cliente?.contacto?.nome);
}

// A troca de chave de chaveEfetiva, sem a parte da família.
function chaveDoCaso(chave, contexto) {
  const r = { ...REGRA_PADRAO, ...contexto.regra };
  const m = contexto.marcacao;
  const sufixo = paraAFamilia(contexto.cliente) ? SUFIXO_FAMILIA : '';
  // Se a dona editou o lembrete e não a versão para depois do prazo, fica o texto dela.
  const usaOEditado = foiEditado(`lembrete${sufixo}`, contexto.textos, contexto.espaco)
    && !foiEditado(`lembrete_em_cima${sufixo}`, contexto.textos, contexto.espaco);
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
 * para o caso e para quem a recebe (chaveEfetiva, a da mãe ou do pai quando a ficha tem contacto),
 * o texto editado pela dona se houver, senão o original do negócio dela, a assinatura, a frase do
 * serviço ("a sua avaliação de quinta"), o sítio com a morada ({onde}, só quando há mais do que o
 * nome do espaço a dizer), o artigo do nome do espaço, o do aluno ("da Sofia") e o "amanhã" do
 * lembrete. É o que a app deve preencher e mostrar na prévia.
 * @param {string} chave uma de CHAVES_MODELOS (a da família escolhe-se sozinha)
 * @param {object} contexto { marcacao, cliente, servico, espaco, regra, textos, agora }
 * @returns {string}
 */
export function modeloParaMarcacao(chave, contexto = {}) {
  const efetiva = chaveEfetiva(chave, contexto);
  const espaco = contexto.espaco ?? null;
  const negocio = espaco?.areas?.length ? negocioDoEspaco(espaco) : null;
  let modelo = aplicarAssinatura(obterModelo(efetiva, contexto.textos, espaco), espaco?.assinatura);
  modelo = acertarServicoNaFrase(modelo, contexto.servico, negocio);
  if (precisaDeOnde(contexto.marcacao, espaco)) modelo = trocarEspacoPorOnde(modelo);
  modelo = acertarArtigoDoEspaco(modelo, artigoDoEspaco(espaco));
  if (/\{aluno\}/.test(modelo)) modelo = acertarArtigoDaPessoa(modelo, artigoDoNome(contexto.cliente));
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
 * @param {boolean} p.comSinal pré-pagamento recebido nesta marcação
 * @param {boolean} [p.devolvido] a dona devolve o pré-pagamento (só conta numa desmarcação a tempo)
 * @param {object} [p.regra] e p.cliente, para saber se a regra volta a pedir pré-pagamento a esta pessoa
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
 * "Marcações por mensagem. Quem marca pela primeira vez deixa um pré-pagamento de 10 € por MB WAY. Desmarcações até 24 h antes."
 */
export function regraParaBio(regra) {
  const r = { ...REGRA_PADRAO, ...regra };
  const partes = ['Marcações por mensagem.'];
  if (r.pedirA === 'novas_e_faltosas') partes.push(`Quem marca pela primeira vez deixa um pré-pagamento de ${descricaoDoSinal(r)} por MB WAY.`);
  if (r.pedirA === 'so_faltosas') partes.push(`Quem já faltou deixa um pré-pagamento de ${descricaoDoSinal(r)} por MB WAY.`);
  if (r.pedirA === 'todas') partes.push(`Pré-pagamento de ${descricaoDoSinal(r)} por MB WAY para guardar a hora.`);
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
  if (r.pedirA === 'novas_e_faltosas') partes.push(`A quem marca pela primeira vez peço um pré-pagamento de ${descricaoDoSinal(r)} por MB WAY, descontado no preço no dia da marcação.`);
  if (r.pedirA === 'so_faltosas') partes.push(`A quem já faltou ou desmarcou em cima da hora peço um pré-pagamento de ${descricaoDoSinal(r)} por MB WAY, descontado no preço no dia da marcação.`);
  if (r.pedirA === 'todas') partes.push(`Para guardar a hora peço um pré-pagamento de ${descricaoDoSinal(r)} por MB WAY, descontado no preço no dia da marcação.`);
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
    const aQuem = {
      todas: `Para guardar a hora, peço um pré-pagamento de ${valor} por MB WAY, com a descrição que indico na mensagem. O pré-pagamento é descontado no preço, no dia da marcação.`,
      so_faltosas: `A quem já faltou ou desmarcou em cima da hora, peço um pré-pagamento de ${valor} por MB WAY para guardar a hora, com a descrição que indico na mensagem. O pré-pagamento é descontado no preço, no dia da marcação. A quem nunca faltou não peço pré-pagamento.`,
      novas_e_faltosas: `A quem marca pela primeira vez, e a quem já faltou ou desmarcou em cima da hora, peço um pré-pagamento de ${valor} por MB WAY para guardar a hora, com a descrição que indico na mensagem. O pré-pagamento é descontado no preço, no dia da marcação. A quem já cá vem e nunca faltou não peço pré-pagamento.`,
    };
    paragrafos.push(aQuem[r.pedirA] ?? aQuem.novas_e_faltosas);
    paragrafos.push(`Se desmarcar até ${h} horas antes, o pré-pagamento fica para outra marcação ou devolvo-o, como preferir.`);
    paragrafos.push(`Se faltar ou desmarcar com menos de ${h} horas de antecedência, fico com o pré-pagamento.`);
    paragrafos.push('Se for eu a desmarcar, devolvo-lhe o pré-pagamento por inteiro. Isto não lhe tira nenhum direito que a lei lhe dê.');
    if (r.pedirA === 'novas_e_faltosas' || r.pedirA === 'so_faltosas') paragrafos.push('Quem faltar ou desmarcar em cima da hora passa a deixar um pré-pagamento nas marcações seguintes.');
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
