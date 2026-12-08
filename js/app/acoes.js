// Autor: Fábio Daniel Araújo Oliveira
// Ações sobre as marcações partilhadas pelos ecrãs (Veio, Faltou, Desmarcou, Lembrar,
// Confirmou, Recebi, Libertar, Apagar), cada uma com um aviso que diz o nome de quem e dá
// Desfazer (Não mandei, depois de Lembrar), os links do WhatsApp já com a mensagem certa e
// os botões de fecho usados no Hoje e na ficha.

import {
  registarResultado, isoLisboa, linkWhatsApp, formatarEuros, formatarTelefone,
  decidirSinal, valoresDaMarcacao, preencher, modeloParaMarcacao,
  espacoComPreposicao, formatarDiaCurto, pedeSinalNaProxima, concordar, paraData,
  proximasDaSerie, proximaParaOPrePagamento,
} from '../nucleo/index.js';
import { mostrarToast } from '../../estilos/movimento.js';
import { h, botao, botaoWhatsApp, semQuebra } from './dom.js';
import { destinoWhatsApp, TEXTO_RESULTADO, sinalPorUsar } from './logica.js';
import { trocarMarcacao } from './loja.js';
import { vibrar } from './vibrar.js';
import { negocioDe, maiuscula } from './negocio.js';

// A frase que promete pedir sinal da próxima vez. O núcleo já troca a resposta sem sinal pela
// que não promete nada, mas a resposta com sinal retido (ou um texto editado pela dona) ainda
// a pode ter, por isso tira-se aqui a quem a app nunca o vai pedir.
const FRASE_SINAL_SEGUINTE = /\s*Da próxima vez que marcar,[^.]*\./;

/**
 * Modelo de uma mensagem para uma marcação, com as variáveis ainda por preencher. O núcleo
 * escolhe a mensagem certa para o caso, aplica a assinatura, o artigo do nome do espaço
 * ("nas Unhas da Sé") e o "amanhã" do lembrete. semSinalSeguinte tira a promessa de pedir
 * sinal da próxima vez, para as clientes de confiança e para a regra que não pede sinal.
 * @param {object} ctx
 * @param {string} chave
 * @param {{marcacao?:object, cliente?:object, semSinalSeguinte?:boolean}} [opcoes]
 */
export function modeloDa(ctx, chave, { marcacao = null, cliente = null, servico = null, semSinalSeguinte = false } = {}) {
  const doc = ctx.loja.doc;
  // O serviço acerta a frase ("a sua avaliação de quinta"). Sem ele vai o da marcação.
  const doServico = servico ?? (marcacao?.servicoId ? doc.servicos.find((s) => s.id === marcacao.servicoId) ?? null : null);
  const modelo = modeloParaMarcacao(chave, {
    marcacao, cliente, servico: doServico, espaco: doc.espaco, regra: doc.regra, textos: doc.textos, agora: ctx.agora(),
  });
  return semSinalSeguinte ? modelo.replace(FRASE_SINAL_SEGUINTE, '') : modelo;
}

/**
 * Valores das variáveis de uma mensagem. Na demonstração o MB WAY nunca aparece como um
 * número com asteriscos, que parece uma burla. Com o número de Experimente aparece esse
 * número, sem ele aparece "número do Estúdio Malva" (ou "número das Unhas da Sé").
 */
export function valoresDa(ctx, contexto) {
  const valores = valoresDaMarcacao({ ...contexto, agora: contexto.agora ?? ctx.agora() });
  if (ctx.demo) {
    const espaco = ctx.loja.doc.espaco;
    valores.mbway = ctx.numeroExperimente
      ? formatarTelefone(ctx.numeroExperimente)
      : (espaco.nome?.trim() ? `número ${espacoComPreposicao('de', espaco)}` : 'número do estúdio');
  }
  return valores;
}

/** A desmarcação em cima da hora não deve prometer sinal a quem a app nunca o vai pedir. */
export function semSinalSeguinte(ctx, cliente) {
  return ctx.loja.doc.regra.pedirA === 'ninguem' || Boolean(cliente?.deConfianca);
}

/** Texto de uma mensagem para uma marcação. */
export function mensagemDa(ctx, chave, marcacao, opcoes = {}) {
  const { loja } = ctx;
  const cliente = loja.cliente(marcacao.clienteId);
  const valores = valoresDa(ctx, {
    marcacao,
    cliente,
    servico: loja.servico(marcacao.servicoId),
    espaco: loja.doc.espaco,
    regra: loja.doc.regra,
  });
  return preencher(modeloDa(ctx, chave, { marcacao, cliente, ...opcoes }), valores);
}

/** Link wa.me para a cliente da marcação (ou para a dona, na demonstração com o número dela). */
export function linkPara(ctx, chave, marcacao) {
  const cliente = ctx.loja.cliente(marcacao.clienteId);
  return linkWhatsApp(destinoWhatsApp(cliente, ctx.numeroExperimente), mensagemDa(ctx, chave, marcacao));
}

/* ---------------------------------------------------------
   Ações. Cada aviso começa pelo nome de quem, para a dona ver logo se tocou na linha certa,
   e dá 5 segundos para Desfazer.
   --------------------------------------------------------- */

/** O nome completo de quem marcou, ou null se os dados da pessoa foram apagados. */
function nomeDa(ctx, marcacao) {
  return ctx.loja.cliente(marcacao.clienteId)?.nome?.trim() || null;
}

/** Mostra um aviso com uma ação própria, fora do ctx.mudar (que só sabe dar Desfazer). */
function mostrarAviso({ texto, rotuloAcao, aoDesfazer }) {
  if (typeof document === 'undefined') return null;
  return mostrarToast({
    texto: semQuebra(texto), rotuloAcao, aoDesfazer, onde: document.getElementById('zona-toast') ?? document.body,
  });
}

/**
 * Fecha uma marcação com um resultado. Faltou e Desmarcou em cima da hora registam a perda.
 * Numa aula de uma série desmarcada a tempo, com o pré-pagamento recebido e não devolvido, o
 * pré-pagamento passa para a próxima aula da série ainda sem nenhum (proximaParaOPrePagamento), com a
 * mesma descrição, e o aviso diz para qual.
 */
export function fecharMarcacao(ctx, marcacao, resultado, { textoExtra = '', sinalDevolvido = false } = {}) {
  const agora = ctx.agora();
  const { marcacao: nova, perda } = registarResultado(marcacao, resultado, agora);
  if (sinalDevolvido) nova.sinal = { ...nova.sinal, estado: 'devolvido' };
  const cliente = ctx.loja.cliente(marcacao.clienteId);
  const nomeCompleto = nomeDa(ctx, marcacao);
  const nome = nomeCompleto ?? 'A pessoa';
  const doc = ctx.loja.doc;
  const p = negocioDe(doc).palavras.marcacao;
  const paraAProxima = resultado === 'desmarcou_a_tempo' && !sinalDevolvido
    ? proximaParaOPrePagamento(doc.marcacoes ?? [], marcacao)
    : null;

  // Curto. Quando há perda e a regra volta a pedir sinal a esta pessoa, diz-se já, numa
  // segunda frase. O valor decide-se na Nova marcação, onde a dona o pode dispensar.
  let texto = `${nome} ${TEXTO_RESULTADO[resultado].toLowerCase()}`;
  if (perda) {
    texto = `${nome} ${TEXTO_RESULTADO[resultado].toLowerCase()}, ${formatarEuros(perda.valorCent)} perdidos`;
    if (perda.sinalRetidoCent) texto += `, e o pré-pagamento de ${formatarEuros(perda.sinalRetidoCent)} fica consigo`;
  }
  if (resultado === 'libertada') {
    texto = nomeCompleto ? `Hora de ${nomeCompleto} libertada, não conta como falta` : 'Hora libertada, não conta como falta';
  }
  if (resultado === 'desmarcou_a_tempo' && marcacao.sinal?.estado === 'recebido') {
    if (sinalDevolvido) texto += ', e o pré-pagamento foi devolvido';
    else if (paraAProxima) texto += `, e o pré-pagamento passa para ${p.genero === 'f' ? 'a' : 'o'} ${p.singular} de ${formatarDiaCurto(paraAProxima.inicio)}`;
    else texto += ', e o pré-pagamento fica para a próxima';
  }
  if (textoExtra) texto += textoExtra;
  texto = texto.replace(/[.\s]*$/, '.');
  if (perda && pedeSinalNaProxima(doc.regra, cliente)) {
    // As aulas seguintes da série já estão marcadas e nada lhes pede o pré-pagamento sozinho.
    const seguintes = marcacao.serieId
      ? proximasDaSerie(doc.marcacoes ?? [], marcacao.serieId, new Date(paraData(marcacao.inicio).getTime() + 1)).filter((x) => x.id !== marcacao.id)
      : [];
    const semPre = seguintes.some((x) => (x.sinal?.estado ?? 'nao_pedido') === 'nao_pedido');
    texto += semPre
      ? ` ${p.genero === 'f' ? 'As próximas' : 'Os próximos'} ${p.plural} já ${concordar('marcado', p, true)} continuam sem pré-pagamento.`
      : ' Da próxima vez pede-se um pré-pagamento.';
  }

  const r = ctx.mudar((d) => {
    trocarMarcacao(d, nova);
    if (perda) d.perdas.push(perda);
    const proxima = paraAProxima ? d.marcacoes.find((x) => x.id === paraAProxima.id) : null;
    // O pré-pagamento pago passa como já pago, sem datas, para não contar duas vezes.
    if (proxima) proxima.sinal = { estado: 'recebido', valorCent: marcacao.sinal.valorCent, pedidoEm: null, recebidoEm: null, ref: marcacao.sinal.ref };
  }, { texto, destaque: marcacao.id, visto: resultado === 'veio' });
  // Vibra só no Veio, que é uma confirmação. Faltou, Desmarcou e Libertar não.
  if (r && resultado === 'veio') vibrar();
  return r;
}

/**
 * O aviso depois de Lembrar. Diz para onde a pessoa passou e, em vez de Desfazer, dá
 * Não mandei, que apaga a hora do lembrete para a pessoa voltar aos lembretes por mandar
 * (o WhatsApp abriu mas a mensagem não seguiu, o número estava errado, entrou alguém).
 * @param {object} ctx
 * @param {object} marcacao
 * @param {'primeiro'|'segundo'} [qual]
 * @returns {{texto:string, rotuloAcao:string, aoDesfazer:() => void}}
 */
export function avisoDoLembrete(ctx, marcacao, qual = 'primeiro') {
  const campo = qual === 'segundo' ? 'segundoEm' : 'enviadoEm';
  const nome = nomeDa(ctx, marcacao) ?? 'A pessoa';
  return {
    texto: `${nome} passou para À espera de resposta.`,
    rotuloAcao: 'Não mandei',
    aoDesfazer: () => {
      const r = ctx.mudar((doc) => {
        const m = doc.marcacoes.find((x) => x.id === marcacao.id);
        if (m?.lembrete) m.lembrete[campo] = null;
      });
      if (r) ctx.anunciar?.(`${nome} volta aos lembretes por mandar`);
    },
  };
}

/** Regista a hora em que a dona abriu o WhatsApp com o lembrete (o primeiro ou o da véspera). */
function registarUmLembrete(ctx, marcacao, qual) {
  const campo = qual === 'segundo' ? 'segundoEm' : 'enviadoEm';
  if (marcacao.lembrete?.[campo]) return null;
  // Sem texto, o ctx.mudar não mostra o aviso com Desfazer. Este leva Não mandei.
  const r = ctx.mudar((doc) => {
    const m = doc.marcacoes.find((x) => x.id === marcacao.id);
    if (m) m.lembrete[campo] = isoLisboa(ctx.agora());
  }, { destaque: marcacao.id, visto: true, aoVoltar: true });
  if (r) mostrarAviso(avisoDoLembrete(ctx, marcacao, qual));
  return r;
}

/** Regista a hora do envio do primeiro lembrete. */
export function registarLembrete(ctx, marcacao) {
  return registarUmLembrete(ctx, marcacao, 'primeiro');
}

/** Regista a hora do segundo lembrete, o da véspera a quem ainda não respondeu ao primeiro. */
export function registarSegundoLembrete(ctx, marcacao) {
  return registarUmLembrete(ctx, marcacao, 'segundo');
}

/** A pessoa respondeu SIM. */
export function registarConfirmou(ctx, marcacao) {
  const r = ctx.mudar((doc) => {
    const m = doc.marcacoes.find((x) => x.id === marcacao.id);
    if (!m) return;
    const agora = isoLisboa(ctx.agora());
    m.lembrete.confirmadoEm = agora;
    if (!m.lembrete.enviadoEm) m.lembrete.enviadoEm = agora;
  }, { texto: `${nomeDa(ctx, marcacao) ?? 'A pessoa'} confirmou.`, destaque: marcacao.id, visto: true });
  if (r) vibrar();
  return r;
}

/** O pré-pagamento chegou ao MB WAY. "Sessão confirmada", "Aula confirmada", pela palavra do negócio. */
export function registarRecebi(ctx, marcacao) {
  const p = negocioDe(ctx.loja.doc).palavras.marcacao;
  const texto = `${nomeDa(ctx, marcacao) ?? 'A pessoa'} fez o pré-pagamento de ${formatarEuros(marcacao.sinal.valorCent)}. ${maiuscula(p.singular)} ${concordar('confirmado', p)}.`;
  const r = ctx.mudar((doc) => {
    const m = doc.marcacoes.find((x) => x.id === marcacao.id);
    if (!m) return;
    m.sinal.estado = 'recebido';
    m.sinal.recebidoEm = isoLisboa(ctx.agora());
  }, { texto, destaque: marcacao.id, visto: true });
  if (r) vibrar();
  return r;
}

/** Tira a marcação da app, com as perdas dela. A ficha pede confirmação antes. */
export function apagarMarcacao(ctx, marcacao) {
  const nome = nomeDa(ctx, marcacao);
  const p = negocioDe(ctx.loja.doc).palavras.marcacao;
  const apagada = `${maiuscula(p.singular)}${nome ? ` de ${nome}` : ''} ${concordar('apagado', p)}.`;
  return ctx.mudar((doc) => {
    doc.marcacoes = doc.marcacoes.filter((m) => m.id !== marcacao.id);
    doc.perdas = doc.perdas.filter((x) => x.marcacaoId !== marcacao.id);
  }, { texto: apagada });
}

/* ---------------------------------------------------------
   Botões de fecho
   --------------------------------------------------------- */

/**
 * Botões para fechar uma marcação passada, todos secundários (o verde fica para o que a
 * dona tem mesmo de tocar a seguir). Veio e Faltou à vista, e Desmarcou abre as duas
 * hipóteses no mesmo sítio (em cima da hora ou a tempo).
 */
export function botoesDeFecho(ctx, m) {
  const caixa = h('div', { class: 'fecho' });
  const principais = () => [
    botao('Desmarcou', { classe: 'botao--secundario botao--pequeno', 'aria-expanded': 'false', onclick: mostrarDesmarcou }),
    botao('Faltou', { classe: 'botao--secundario botao--pequeno', iconeNome: 'falta', onclick: () => fecharMarcacao(ctx, m, 'faltou') }),
    botao('Veio', { classe: 'botao--secundario botao--pequeno', iconeNome: 'visto', onclick: () => fecharMarcacao(ctx, m, 'veio') }),
  ];
  function mostrarDesmarcou() {
    caixa.replaceChildren(
      botao('Voltar', { classe: 'botao--fantasma botao--pequeno', iconeNome: 'voltar', onclick: mostrarPrincipais }),
      botao('Desmarcou a tempo', { classe: 'botao--secundario botao--pequeno', onclick: () => fecharMarcacao(ctx, m, 'desmarcou_a_tempo') }),
      botao('Desmarcou em cima da hora', { classe: 'botao--secundario botao--pequeno', onclick: () => fecharMarcacao(ctx, m, 'desmarcou_tarde') }),
    );
    caixa.querySelector('.botao:nth-child(2)')?.focus();
  }
  function mostrarPrincipais() {
    caixa.replaceChildren(...principais());
    caixa.querySelector('.botao')?.focus();
  }
  caixa.replaceChildren(...principais());
  return caixa;
}

// Abaixo disto o sinal não tem tempo de chegar. O prazo acaba duas horas antes da marcação
// e dura pelo menos uma hora.
const HORAS_MINIMAS_PARA_SINAL = 3;

/**
 * Decisão do sinal para uma cliente e um serviço, com os dados guardados. Acrescenta ao
 * núcleo dois casos. O sinal pago numa marcação desmarcada a tempo passa para esta, e uma
 * marcação daqui a menos de 3 horas não pede sinal, porque não haveria prazo.
 * @returns {{pedir:boolean, valorCent:number, motivo:string, texto:string, transitado?:object}}
 */
export function decisaoPara(ctx, cliente, servico, inicio = null) {
  const { doc } = ctx.loja;
  const decisao = decidirSinal({ cliente, regra: doc.regra, precoCent: servico?.precoCent ?? 0, marcacoes: doc.marcacoes, perdas: doc.perdas });
  const anterior = sinalPorUsar(cliente?.id, doc.marcacoes);
  if (anterior) {
    const valor = formatarEuros(anterior.sinal.valorCent);
    const quando = anterior.sinal.recebidoEm ? ` a ${formatarDiaCurto(anterior.sinal.recebidoEm)}` : '';
    return { pedir: false, valorCent: 0, motivo: 'pré-pagamento já pago', texto: `Pré-pagamento já pago, ${valor} recebidos${quando}, de uma marcação desmarcada a tempo`, transitado: anterior };
  }
  if (decisao.pedir && inicio) {
    const horas = (inicio.getTime() - ctx.agora().getTime()) / 3600000;
    if (horas < HORAS_MINIMAS_PARA_SINAL) {
      return { pedir: false, valorCent: 0, motivo: 'marcação muito perto', texto: `Sem pré-pagamento, a marcação é daqui a menos de ${HORAS_MINIMAS_PARA_SINAL} horas e o pré-pagamento não chegava a tempo` };
    }
  }
  return decisao;
}

export { botaoWhatsApp };
