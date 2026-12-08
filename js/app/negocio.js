// Autor: Fábio Daniel Araújo Oliveira
// O negócio da dona nos ecrãs. As palavras do tipo (paciente, aluno, sessão, aula) nas frases dos
// separadores e dos subecrãs, o preço com o nome ("Corte habitual"), o sítio só quando há mais do
// que um, a quem vai a mensagem quando é para a mãe ou o pai, as aulas que se repetem, quando se
// mostram os pré-pagamentos e a regra que um tipo novo propõe nas Definições. Funções sem página,
// que os ecrãs chamam e os testes também.

import {
  negocioDoEspaco, quantos, concordar, areasValidas, tipoDeNegocio, variosSitios, sitioDaMarcacao, nomeDoSitio,
  sitioComPreposicao, SITIO_CASA, precosDoServico, temVariosPrecos, mesmoNomeDePreco, PRECO_NORMAL, formatarEuros,
  primeiroNome, artigoDoNome, formatarTelefone,
} from '../nucleo/index.js';

/** "aula" dá "Aula". */
export const maiuscula = (t) => String(t ?? '').replace(/^./, (c) => c.toUpperCase());
const minuscula = (t) => String(t ?? '').replace(/^./, (c) => c.toLowerCase());

// O negócio de cada espaço guardado. O espaço muda de objeto a cada gravação (a loja copia o
// documento), por isso a memória nunca fica com palavras velhas.
const memoria = new WeakMap();

/**
 * O negócio do documento da dona, pelas áreas do espaço. Palavras, textos ("Teve aula?") e o que
 * aparece. Sem áreas é o genérico (cliente, marcação, espaço).
 * @param {{espaco?:object}} doc
 */
export function negocioDe(doc) {
  const espaco = doc?.espaco ?? {};
  if (typeof espaco !== 'object') return negocioDoEspaco(espaco);
  if (!memoria.has(espaco)) memoria.set(espaco, negocioDoEspaco(espaco));
  return memoria.get(espaco);
}

/** "um" ou "uma", pelo género da palavra ("uma aula", "um paciente"). */
export function umOuUma(p) {
  return p?.genero === 'f' ? 'uma' : 'um';
}

/** "a" ou "o", pelo género da palavra ("a aula", "o paciente"). */
export function artigoDe(p) {
  return p?.genero === 'f' ? 'a' : 'o';
}

/**
 * "2 de 6 pacientes lembrados", "0 de 1 aluno lembrado". Sem lembretes hoje, null.
 * @param {{feitos:number, total:number}} progresso
 * @param {{singular:string, plural:string, genero:'m'|'f'}} pessoa
 */
export function textoDosLembrados({ feitos, total }, pessoa) {
  if (!total) return null;
  return `${feitos} de ${quantos(total, pessoa)} ${concordar('lembrado', pessoa, total !== 1)}`;
}

/** "Depois vem 1 aluno", "Depois vêm 4 pacientes". */
export function textoDoResto(n, pessoa) {
  return `Depois ${n === 1 ? 'vem' : 'vêm'} ${quantos(n, pessoa)}`;
}

/**
 * Os títulos da agenda no Hoje. "Agenda de hoje", "Aulas de amanhã", e com o sítio quando todas
 * as marcações do dia são no mesmo, entre vários ("Agenda de hoje, Braga").
 * @param {ReturnType<typeof negocioDe>} negocio
 * @param {{amanha?:boolean, sitio?:{nome:string}|null}} [opcoes]
 */
export function tituloDaAgenda(negocio, { amanha = false, sitio = null } = {}) {
  const base = negocio?.textos?.agendaDeHoje ?? 'Agenda de hoje';
  const titulo = amanha ? base.replace(/\bhoje\b/, 'amanhã') : base;
  return sitio?.nome ? `${titulo}, ${sitio.nome}` : titulo;
}

/**
 * O estado de uma linha nas palavras do negócio. "Veio ou faltou?" passa a "Teve aula?" nas
 * explicações. Os outros ficam como o núcleo os dá.
 * @param {{texto:string, tom:string}} estado
 * @param {ReturnType<typeof negocioDe>} negocio
 */
export function estadoDoNegocio(estado, negocio) {
  const fecho = negocio?.textos?.fecho;
  if (estado?.texto === 'Veio ou faltou?' && fecho && fecho !== estado.texto) return { ...estado, texto: fecho };
  return estado;
}

/* ---------------------------------------------------------
   Preço com nome
   --------------------------------------------------------- */

/**
 * O nome do preço desta marcação quando vale a pena dizê-lo. Só nos serviços com mais do que um
 * preço, e nunca o Normal, que é o de sempre. Outro valor (sem nome) também não tem nome.
 * @param {object|null} servico
 * @param {{precoNome?:string|null}} marcacao
 * @returns {string|null}
 */
export function nomeDoPrecoAVista(servico, marcacao) {
  const nome = String(marcacao?.precoNome ?? '').trim();
  if (!nome || !servico || !temVariosPrecos(servico)) return null;
  return mesmoNomeDePreco(nome, PRECO_NORMAL) ? null : nome;
}

// Os nomes de preço que se leem de seguida ao serviço. Uma palavra acabada em -al ("Corte habitual",
// "Consulta semanal") ou um nome que começa por uma preposição ("Sessão ao domicílio", "Treino a
// pares", "Manutenção até 2 semanas"). Os outros vão depois de vírgula ("Matemática, mensalidade").
const DE_SEGUIDA = /^(?:\p{L}+al|(?:ao|aos|à|às|a|até|com|sem|para|de|do|da|em|no|na)\s.+)$/iu;

/**
 * O serviço com o nome do preço, como a dona o diz. "Corte habitual", "Manutenção de gel até
 * 2 semanas", "Sessão de fisioterapia, plano de 10 sessões", e só "Corte" no preço Normal ou num
 * serviço com um preço.
 * @param {object|null} servico
 * @param {object} marcacao
 */
export function servicoComPreco(servico, marcacao) {
  if (!servico) return '';
  const nome = nomeDoPrecoAVista(servico, marcacao);
  if (!nome) return servico.nome;
  return `${servico.nome}${DE_SEGUIDA.test(nome) ? ' ' : ', '}${minuscula(nome)}`;
}

/**
 * O preço da marcação para a ficha, com o nome à frente quando o serviço tem vários. "Habitual
 * 10,50 €", "Normal 15,50 €", e só "10,50 €" com um preço ou com outro valor escrito na hora.
 * @param {object|null} servico
 * @param {{precoCent:number, precoNome?:string|null}} marcacao
 */
export function precoComNome(servico, marcacao) {
  const valor = formatarEuros(marcacao?.precoCent ?? servico?.precoCent ?? 0);
  const nome = String(marcacao?.precoNome ?? '').trim();
  if (!nome || !servico || !temVariosPrecos(servico)) return valor;
  // Um nome que já não está na lista do serviço continua a valer, é o desta marcação.
  const daLista = precosDoServico(servico).find((p) => mesmoNomeDePreco(p.nome, nome));
  return `${daLista?.nome ?? nome} ${valor}`;
}

/* ---------------------------------------------------------
   Sítios
   --------------------------------------------------------- */

/**
 * O sítio da marcação a meio de uma linha ("Guimarães", "em casa"), ou "" com um sítio só. Vem
 * sempre depois da hora ou do serviço, por isso "em casa" vai com minúscula.
 */
export function sitioDaLinha(marcacao, espaco) {
  return marcacao?.sitioId === SITIO_CASA ? 'em casa' : nomeDoSitio(marcacao, espaco);
}

/**
 * O sítio de todas estas marcações, quando há vários sítios e são todas no mesmo (para o dizer uma
 * vez no título, "Agenda de hoje, Braga", e não em cada linha). null com um sítio só, sem
 * marcações, com sítios diferentes ou com alguma em casa da pessoa.
 * @param {object[]} marcacoes
 * @param {object} espaco
 * @returns {object|null}
 */
export function sitioComum(marcacoes, espaco) {
  if (!variosSitios(espaco) || !marcacoes?.length) return null;
  if (marcacoes.some((m) => m.sitioId === SITIO_CASA)) return null;
  const primeiro = sitioDaMarcacao(marcacoes[0], espaco);
  if (!primeiro?.nome) return null;
  return marcacoes.every((m) => sitioDaMarcacao(m, espaco)?.id === primeiro.id) ? primeiro : null;
}

/**
 * Onde é a marcação, para a ficha. "Em Guimarães, Rua de Santo António 45", "Em casa da pessoa,
 * Rua do Sol 3". Vazio com um sítio só, que não muda nada.
 * @param {object} marcacao
 * @param {object} espaco
 * @param {{morada?:string}|null} [cliente] a morada de casa da pessoa
 */
export function ondeNaFicha(marcacao, espaco, cliente = null) {
  if (marcacao?.sitioId === SITIO_CASA) {
    const morada = String(cliente?.morada ?? '').trim();
    return morada ? `Em casa da pessoa, ${morada}` : 'Em casa da pessoa';
  }
  if (!variosSitios(espaco)) return '';
  const sitio = sitioDaMarcacao(marcacao, espaco);
  if (!sitio?.nome) return '';
  const morada = String(sitio.morada ?? '').trim();
  return `${maiuscula(sitioComPreposicao('em', sitio))}${morada ? `, ${morada}` : ''}`;
}

/* ---------------------------------------------------------
   A mãe ou o pai
   --------------------------------------------------------- */

const RELACAO = { mae: 'a mãe', pai: 'o pai' };

/**
 * A quem vai a mensagem quando a ficha tem a mãe ou o pai. "A mensagem vai para a Sandra, a mãe do
 * Tomás." null quando vai para a própria pessoa.
 * @param {{nome:string, artigo?:string|null, contacto?:{nome:string, relacao:'mae'|'pai'}|null}|null} cliente
 */
export function paraQuemVai(cliente) {
  const c = cliente?.contacto;
  if (!c?.nome?.trim()) return null;
  const nome = primeiroNome(c.nome);
  const aluno = primeiroNome(cliente.nome);
  const de = artigoDoNome(cliente) === 'a' ? 'da' : 'do';
  const relacao = RELACAO[c.relacao] ?? RELACAO.mae;
  return `A mensagem vai para ${artigoDoNome(c.nome)} ${nome}, ${relacao}${aluno ? ` ${de} ${aluno}` : ''}.`;
}

/**
 * A linha da ficha com quem recebe as mensagens. "Mensagens para a Sandra Pires, a mãe, 913 552 104".
 * Na demonstração o telemóvel fica escondido (mostrar faz isso). null sem contacto.
 * @param {object|null} cliente
 * @param {(telefone:string) => string} [mostrar]
 */
export function contactoNaFicha(cliente, mostrar = formatarTelefone) {
  const c = cliente?.contacto;
  if (!c?.nome?.trim()) return null;
  // O número nunca se parte ao meio no fim da linha.
  const tel = c.telefone ? String(mostrar(c.telefone)).replace(/ /g, '\u00a0') : '';
  return [`Mensagens para ${artigoDoNome(c.nome)} ${c.nome.trim()}`, RELACAO[c.relacao] ?? RELACAO.mae, tel].filter(Boolean).join(', ');
}

/**
 * Como as mensagens para a mãe ou o pai falam da pessoa, "da Pilar" ou "do Pilar", para a ficha o
 * deixar trocar com um toque (cliente.artigo). null quando as mensagens vão para a própria pessoa.
 * @param {object|null} cliente
 * @returns {{texto:string, artigo:'o'|'a', outro:'o'|'a', outroTexto:string}|null}
 */
export function artigoNasMensagens(cliente) {
  if (!contactoNaFicha(cliente)) return null;
  const nome = primeiroNome(cliente.nome);
  if (!nome) return null;
  const artigo = artigoDoNome(cliente);
  const outro = artigo === 'a' ? 'o' : 'a';
  return { texto: `d${artigo} ${nome}`, artigo, outro, outroTexto: `d${outro} ${nome}` };
}

/* ---------------------------------------------------------
   Pré-pagamentos
   --------------------------------------------------------- */

/**
 * O grupo do Hoje, o subecrã e o menu dos pré-pagamentos só aparecem quando a regra pede algum ou
 * há algum por receber (pedido só desta vez, ou de antes de a regra mudar).
 * @param {{regra:object, marcacoes:object[]}} doc
 */
export function mostrarPrePagamentos(doc) {
  if (doc?.regra?.pedirA && doc.regra.pedirA !== 'ninguem') return true;
  return (doc?.marcacoes ?? []).some((m) => m.sinal?.estado === 'pedido' && !m.resultado);
}

/**
 * A frase do Pré-pagamentos vazio, pela regra. Diz quando um pedido lá aparece.
 * @param {object} regra
 * @param {ReturnType<typeof negocioDe>} negocio
 */
export function ajudaDosPrePagamentos(regra, negocio) {
  const m = negocio?.palavras?.marcacao ?? { singular: 'marcação', genero: 'f' };
  const fica = 'o pedido de pré-pagamento fica aqui até o MB WAY chegar.';
  if (regra?.pedirA === 'todas') return `Em cada ${m.singular} nova, ${fica}`;
  if (regra?.pedirA === 'so_faltosas') return `Quando marcar alguém que já faltou, ${fica}`;
  if (regra?.pedirA === 'novas_e_faltosas') return `Quando marcar alguém pela primeira vez, ou alguém que já faltou, ${fica}`;
  return 'A sua regra só manda lembretes. Quando pedir um pré-pagamento só desta vez, a quem já faltou, fica aqui até o MB WAY chegar.';
}

/* ---------------------------------------------------------
   Aulas que se repetem
   --------------------------------------------------------- */

/**
 * Como vai a série, numa frase. "Veio a 2 aulas, faltou a 1, 3 por vir.", "4 por fechar, 2 por
 * vir." (as que já passaram sem Veio nem Faltou) ou "Ainda nenhuma aconteceu, 6 por vir."
 * @param {{vieram:number, faltou:number, desmarcadas:number, porFechar?:number, porVir:number}} resumo de resumoDaSerie
 * @param {{singular:string, plural:string, genero:'m'|'f'}} marcacao a palavra do negócio
 */
export function fraseDaSerie(resumo, marcacao) {
  const partes = [];
  if (resumo.vieram) partes.push(`Veio a ${quantos(resumo.vieram, marcacao)}`);
  if (resumo.faltou) partes.push(`${partes.length ? 'faltou' : 'Faltou'} a ${resumo.faltou}`);
  if (resumo.desmarcadas) partes.push(`${partes.length ? 'desmarcou' : 'Desmarcou'} ${resumo.desmarcadas}`);
  if (resumo.porFechar) partes.push(`${resumo.porFechar} por fechar`);
  if (!partes.length) partes.push(`Ainda ${marcacao.genero === 'f' ? 'nenhuma' : 'nenhum'} aconteceu`);
  if (resumo.porVir) partes.push(`${resumo.porVir} por vir`);
  return `${partes.join(', ')}.`;
}

/* ---------------------------------------------------------
   A regra que um tipo novo propõe, nas Definições
   --------------------------------------------------------- */

// O que o tipo propõe da regra. O resto (o dia de início, o nível, o prazo, o MB WAY) fica.
const CAMPOS_DO_TIPO = ['pedirA', 'sinalTipo', 'sinalValor', 'horasAviso', 'lembrarDiasAntes'];

/**
 * A regra que a primeira área propõe, por cima da regra da dona, e se é diferente dela. Com Não no
 * pré-pagamento, o valor da dona fica (está escondido e volta se ela o ligar).
 * @param {object} regra a regra guardada
 * @param {string[]} areas
 * @returns {{regra:object, diferente:boolean, tipo:object}|null} null sem áreas
 */
export function regraProposta(regra, areas) {
  const ids = areasValidas(areas);
  if (!ids.length) return null;
  const tipo = tipoDeNegocio(ids[0]);
  const proposta = { ...regra };
  for (const campo of CAMPOS_DO_TIPO) proposta[campo] = tipo.regra[campo];
  if (tipo.regra.pedirA === 'ninguem') {
    proposta.sinalTipo = regra.sinalTipo;
    proposta.sinalValor = regra.sinalValor;
  }
  const diferente = CAMPOS_DO_TIPO.some((c) => proposta[c] !== regra[c]);
  return { regra: proposta, diferente, tipo };
}

/**
 * A regra numa frase curta, para a proposta das Definições. "Lembrete na véspera, nenhum pagamento
 * antes e em cima da hora é avisar com menos de 12 horas."
 * @param {object} regra
 */
export function regraNumaFrase(regra) {
  const lembrete = regra.lembrarDiasAntes === 1 ? 'Lembrete na véspera' : `Lembrete ${regra.lembrarDiasAntes} dias antes`;
  let antes = 'nenhum pagamento antes';
  if (regra.pedirA !== 'ninguem') {
    const quanto = regra.sinalTipo === 'percentagem' ? `${regra.sinalValor} % do preço` : formatarEuros(regra.sinalValor);
    const quem = { so_faltosas: 'a quem já faltou', novas_e_faltosas: 'a quem já faltou e a quem vem pela primeira vez', todas: 'a toda a gente' }[regra.pedirA] ?? '';
    antes = `pré-pagamento de ${quanto} ${quem}`.trim();
  }
  return `${lembrete}, ${antes} e em cima da hora é avisar com menos de ${regra.horasAviso} horas.`;
}
