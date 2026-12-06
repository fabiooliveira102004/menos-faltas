// Autor: Fábio Daniel Araújo Oliveira
// Ações sobre as marcações partilhadas pelos ecrãs (Veio, Faltou, Desmarcou, Lembrar,
// Confirmou, Recebi, Libertar), cada uma com Desfazer, os links do WhatsApp já com a
// mensagem certa e o cartão de marcação usado em Hoje, Amanhã, Sinais e Números.

import {
  registarResultado, isoLisboa, linkWhatsApp, formatarEuros, formatarHora, formatarTelefone,
  primeiroNome, decidirSinal, formatarDiaRelativo, valoresDaMarcacao, preencher, modeloParaMarcacao,
  espacoComPreposicao, formatarDiaCurto, pedeSinalNaProxima,
} from '../nucleo/index.js';
import { desenharVisto } from '../../estilos/movimento.js';
import { h, icone, etiqueta, botao, botaoWhatsApp } from './dom.js';
import {
  etiquetaDoSinal, etiquetaDoLembrete, etiquetaDoResultado, formatarDuracao, destinoWhatsApp,
  TEXTO_RESULTADO, sinalPorUsar,
} from './logica.js';
import { trocarMarcacao } from './loja.js';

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
export function modeloDa(ctx, chave, { marcacao = null, cliente = null, semSinalSeguinte = false } = {}) {
  const doc = ctx.loja.doc;
  const modelo = modeloParaMarcacao(chave, {
    marcacao, cliente, espaco: doc.espaco, regra: doc.regra, textos: doc.textos, agora: ctx.agora(),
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
   Ações, todas com Desfazer durante 5 segundos
   --------------------------------------------------------- */

/** Fecha uma marcação com um resultado. Faltou e Desmarcou em cima da hora registam a perda. */
export function fecharMarcacao(ctx, marcacao, resultado, { textoExtra = '', sinalDevolvido = false } = {}) {
  const agora = ctx.agora();
  const { marcacao: nova, perda } = registarResultado(marcacao, resultado, agora);
  if (sinalDevolvido) nova.sinal = { ...nova.sinal, estado: 'devolvido' };
  const cliente = ctx.loja.cliente(marcacao.clienteId);
  const nome = primeiroNome(cliente?.nome) || 'A cliente';

  // Curto. Quando há perda e a regra volta a pedir sinal a esta cliente, diz-se já, numa
  // segunda frase. O valor decide-se na Nova marcação, onde a dona o pode dispensar.
  let texto = `${nome} ${TEXTO_RESULTADO[resultado].toLowerCase()}`;
  if (perda) {
    texto = `${nome} ${TEXTO_RESULTADO[resultado].toLowerCase()}, ${formatarEuros(perda.valorCent)} perdidos`;
    if (perda.sinalRetidoCent) texto += `, e o sinal de ${formatarEuros(perda.sinalRetidoCent)} fica consigo`;
  }
  if (resultado === 'libertada') texto = 'Hora libertada, não conta como falta';
  if (resultado === 'desmarcou_a_tempo' && marcacao.sinal?.estado === 'recebido') {
    texto += sinalDevolvido ? ', e o sinal foi devolvido' : ', e o sinal fica para a próxima';
  }
  if (textoExtra) texto += textoExtra;
  texto = texto.replace(/[.\s]*$/, '.');
  if (perda && pedeSinalNaProxima(ctx.loja.doc.regra, cliente)) texto += ' Da próxima vez pede-se sinal.';

  return ctx.mudar((doc) => {
    trocarMarcacao(doc, nova);
    if (perda) doc.perdas.push(perda);
  }, { texto, destaque: marcacao.id, visto: resultado === 'veio' });
}

/** Regista a hora do envio do lembrete da véspera. */
export function registarLembrete(ctx, marcacao) {
  if (marcacao.lembrete?.enviadoEm) return null;
  return ctx.mudar((doc) => {
    const m = doc.marcacoes.find((x) => x.id === marcacao.id);
    if (m) m.lembrete.enviadoEm = isoLisboa(ctx.agora());
  }, { texto: 'Lembrete registado', destaque: marcacao.id, visto: true, aoVoltar: true });
}

/** A cliente respondeu SIM. */
export function registarConfirmou(ctx, marcacao) {
  return ctx.mudar((doc) => {
    const m = doc.marcacoes.find((x) => x.id === marcacao.id);
    if (!m) return;
    const agora = isoLisboa(ctx.agora());
    m.lembrete.confirmadoEm = agora;
    if (!m.lembrete.enviadoEm) m.lembrete.enviadoEm = agora;
  }, { texto: 'Marcada como confirmada', destaque: marcacao.id, visto: true });
}

/** O sinal chegou ao MB WAY. */
export function registarRecebi(ctx, marcacao) {
  return ctx.mudar((doc) => {
    const m = doc.marcacoes.find((x) => x.id === marcacao.id);
    if (!m) return;
    m.sinal.estado = 'recebido';
    m.sinal.recebidoEm = isoLisboa(ctx.agora());
  }, { texto: `Sinal de ${formatarEuros(marcacao.sinal.valorCent)} recebido, marcação confirmada.`, destaque: marcacao.id, visto: true });
}

/** Tira a marcação da app. */
export function apagarMarcacao(ctx, marcacao) {
  return ctx.mudar((doc) => {
    doc.marcacoes = doc.marcacoes.filter((m) => m.id !== marcacao.id);
    doc.perdas = doc.perdas.filter((p) => p.marcacaoId !== marcacao.id);
  }, { texto: 'Marcação apagada' });
}

/* ---------------------------------------------------------
   Cartão de marcação
   --------------------------------------------------------- */

/**
 * Cartão de uma marcação. O nome abre a ficha.
 * @param {object} ctx
 * @param {object} m marcação
 * @param {object} [opcoes]
 * @param {Node[]} [opcoes.acoes] botões por baixo
 * @param {boolean} [opcoes.mostrarDia] escreve o dia por cima da hora (Por fechar, Sinais)
 * @param {boolean} [opcoes.lembrete] mostra o estado do lembrete
 * @param {string} [opcoes.estado] 'por-fechar', 'atrasado' ou 'fechado'
 * @param {Node[]} [opcoes.extra] linhas a mais no corpo
 */
export function cartaoMarcacao(ctx, m, { acoes = [], mostrarDia = false, lembrete = false, estado = null, extra = [] } = {}) {
  const { loja } = ctx;
  const agora = ctx.agora();
  const cliente = loja.cliente(m.clienteId);
  const servico = loja.servico(m.servicoId);
  const etiquetas = [];
  const resultado = etiquetaDoResultado(m.resultado);
  if (resultado) etiquetas.push(resultado);
  else {
    const s = etiquetaDoSinal(m, loja.doc.regra, agora);
    if (s) etiquetas.push(s);
    if (lembrete) etiquetas.push(etiquetaDoLembrete(m));
  }
  if (cliente?.deConfianca && !m.resultado) etiquetas.push({ classe: 'etiqueta--neutra', texto: 'De confiança', icone: 'escudo' });

  const destacado = ctx.destaque?.id === m.id;
  const horaEl = h('time', { class: 'cartao-marcacao__hora', datetime: m.inicio },
    formatarHora(m.inicio),
    h('span', { class: 'cartao-marcacao__duracao' }, formatarDuracao(m.duracaoMin)));

  const cartao = h('article', {
    class: `cartao-marcacao${estado ? ` cartao-marcacao--${estado}` : ''}`,
    dataset: { id: m.id },
  },
  horaEl,
  h('div', { class: 'cartao-marcacao__corpo' },
    mostrarDia ? h('p', { class: 'cartao-marcacao__quando' }, formatarDiaRelativo(m.inicio, agora).replace(/^./, (c) => c.toUpperCase())) : null,
    h('h3', { class: 'cartao-marcacao__cliente' },
      h('a', { class: 'cartao-marcacao__abrir', href: `#ficha/${encodeURIComponent(m.id)}` }, cliente?.nome ?? 'Cliente apagada')),
    h('p', { class: 'cartao-marcacao__servico' }, `${servico?.nome ?? 'Serviço'}, ${formatarEuros(m.precoCent)}`),
    extra,
    etiquetas.length
      ? h('div', { class: 'cartao-marcacao__estados' }, etiquetas.map((e) => {
        const el = etiqueta(e);
        if (destacado) el.classList.add('a-mudar');
        return el;
      }))
      : null),
  acoes.length ? h('div', { class: 'cartao-marcacao__acoes' }, acoes) : null);

  if (destacado && ctx.destaque.visto) {
    const alvo = h('span', { class: 'cartao-marcacao__visto' });
    cartao.append(alvo);
    requestAnimationFrame(() => desenharVisto(alvo, { circulo: true }));
  }
  return cartao;
}

/**
 * Botões para fechar uma marcação passada. Veio e Faltou à vista, e Desmarcou abre
 * as duas hipóteses no mesmo sítio (em cima da hora ou a tempo).
 */
export function botoesDeFecho(ctx, m) {
  const caixa = h('div', { class: 'fecho' });
  const principais = () => [
    botao('Desmarcou', { classe: 'botao--secundario botao--pequeno', 'aria-expanded': 'false', onclick: mostrarDesmarcou }),
    botao('Faltou', { classe: 'botao--secundario botao--pequeno', iconeNome: 'falta', onclick: () => fecharMarcacao(ctx, m, 'faltou') }),
    botao('Veio', { classe: 'botao--primario botao--pequeno', iconeNome: 'visto', onclick: () => fecharMarcacao(ctx, m, 'veio') }),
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
    return { pedir: false, valorCent: 0, motivo: 'sinal já pago', texto: `Sinal já pago, ${valor} recebidos${quando}, de uma marcação desmarcada a tempo`, transitado: anterior };
  }
  if (decisao.pedir && inicio) {
    const horas = (inicio.getTime() - ctx.agora().getTime()) / 3600000;
    if (horas < HORAS_MINIMAS_PARA_SINAL) {
      return { pedir: false, valorCent: 0, motivo: 'marcação muito perto', texto: `Sem sinal, a marcação é daqui a menos de ${HORAS_MINIMAS_PARA_SINAL} horas e o sinal não chegava a tempo` };
    }
  }
  return decisao;
}

/** Ícone pequeno com texto, para linhas de informação. */
export function info(nomeIcone, texto) {
  return h('p', { class: 'info' }, icone(nomeIcone, 'icone--pequeno'), texto);
}

export { botaoWhatsApp };
