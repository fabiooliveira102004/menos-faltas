// Autor: Fábio Daniel Araújo Oliveira
// Ecrã Hoje, o de entrada. É uma fila do que há para fazer, pela ordem em que a dona age.
// Por baixo do título, quantas marcações há hoje e a que horas é a próxima. Depois o quadro dos
// lembretes, com a próxima pessoa em palhetas, quantas pessoas já foram lembradas hoje numa barra
// fina e o botão que abre o WhatsApp dela (ao voltar, o quadro roda para a seguinte), quem ainda
// não respondeu (Confirmou), os pré-pagamentos por receber (Recebi), as marcações que passaram sem
// resultado (Veio ou faltou?) e por fim a agenda de hoje, ou a de amanhã quando o dia de hoje já
// acabou. Sem lembretes por mandar o quadro diz TUDO LEMBRADO, e quando também os outros grupos
// ficam vazios e as marcações de hoje já acabaram com resultado diz TUDO EM DIA, uma vez por dia,
// com os números reais do dia. No nível 1, só a regra e as faltas, fica o Registar falta.
// Tudo nas palavras do negócio (2 de 6 pacientes lembrados, Teve aula?, Aulas de hoje), com o
// sítio só quando há mais do que um e a mãe ou o pai a quem vai a mensagem.

import {
  formatarDia, formatarHora, formatarEuros, hoje as diaDeHoje, primeiroNome, formatarDiaPerto,
  filaDeLembretes, lembretesDoDia, formatarPrazo, somarDias, paraData, diaLisboa,
} from '../../nucleo/index.js';
import { h, icone, botao, botaoWhatsApp } from '../dom.js';
import { cabecalhoPrincipal, vazio } from './comum.js';
import { linhaDaAgenda } from './agenda.js';
import { palhetas, nomeNoQuadro, nomeCortado } from '../palhetas.js';
import { desenharVisto } from '../../../estilos/movimento.js';
import {
  linkPara, registarLembrete, registarSegundoLembrete, registarConfirmou, registarRecebi, botoesDeFecho,
} from '../acoes.js';
import {
  porFechar, deHoje, doDia, sinaisPendentes, avisoCopia, diasDesdeCopia, resumoDaFila, proximoDiaDeLembrar,
  fimDaMarcacao, RESULTADOS_CANCELADOS,
} from '../logica.js';
import {
  negocioDe, textoDosLembrados, textoDoResto, tituloDaAgenda, sitioComum, sitioDaLinha, servicoComPreco, paraQuemVai,
} from '../negocio.js';
import { quantos, concordar, sitioComPreposicao } from '../../nucleo/index.js';

const maiuscula = (t) => t.replace(/^./, (c) => c.toUpperCase());

// As palavras de quando ninguém diz o negócio (as funções exportadas, chamadas pelos testes).
const PESSOA = Object.freeze({ singular: 'pessoa', plural: 'pessoas', genero: 'f' });
const MARCACAO = Object.freeze({ singular: 'marcação', plural: 'marcações', genero: 'f' });

// Quantas palhetas tem a linha do nome no quadro. Cabe a 360 px com letra legível.
const CELULAS_DO_NOME = 14;
// Quanto tempo as linhas de Depois vêm levam a entrar, quando se abre a lista com um toque.
// Abre-se muitas vezes por dia, por isso é curto (quadro.css, --dur-abrir-resto).
const ABRIR_RESTO_MS = 250;
// Quanto a barra dos lembretes leva a encher, como --dur-progresso em quadro.css.
const DURACAO_DA_BARRA_MS = 300;

// A parte da barra de lembretes que a dona já viu, e de que dia. A barra só anda quando o número
// muda à vista dela, e na primeira abertura do dia aparece logo cheia até onde vai.
let progressoVisto = null;
// O dia em que o visto do fecho já se desenhou à vista da dona. Se o dia voltar a fechar (um
// Desfazer e outra vez Veio), o visto já lá está, porque o fecho é um momento por dia.
let fechoVisto = null;
// Quanto o visto do fecho leva a desenhar-se depois de o nome assentar (quadro.css, --dur-rapida
// de atraso e --dur-visto-quadro).
const VISTO_DO_FECHO_MS = 600;

/** "Segunda, 7 de dezembro", sem o "-feira", que não cabe no título. */
export function tituloDoDia(agora) {
  return maiuscula(formatarDia(agora).replace('-feira', ''));
}

export function ecraHoje(ctx) {
  const { loja } = ctx;
  const doc = loja.doc;
  const agora = ctx.agora();
  const negocio = negocioDe(doc);
  const temMarcacoes = doc.marcacoes.length > 0;
  const partes = [cabecalhoPrincipal(ctx, tituloDoDia(agora), temMarcacoes ? ligacaoDeHoje(doc, agora) : null, { nova: temMarcacoes })];
  const corpo = h('div', { class: 'pilha pilha--hoje' });
  partes.push(corpo);

  if (doc.regra.nivel === 1) {
    corpo.append(...nivelUm(ctx, agora));
    if (ctx.demo) corpo.append(ctx.cartaoDemo());
    return partes;
  }

  // O que há para fazer em cada grupo. Sem nada em nenhum, o quadro fecha o dia.
  const fila = filaDeLembretes(doc.marcacoes, doc.regra, agora);
  const { aEspera } = lembretesDoDia(doc.marcacoes, doc.regra, agora);
  const sinais = sinaisPendentes(doc.marcacoes, doc.regra, agora);
  const abertas = porFechar(doc.marcacoes, agora);
  const porAcabar = porAcabarHoje(doc.marcacoes, agora);

  // 1. Os lembretes.
  corpo.append(painelDosLembretes(ctx, agora, fila, diaArrumado({ fila, aEspera, sinais, abertas, porAcabar })));

  // 2. Quem foi lembrada e ainda não respondeu. A resposta chega pelo WhatsApp e a dona marca aqui.
  if (aEspera.length) {
    corpo.append(grupo('espera', 'À espera de resposta', aEspera.length,
      h('ul', { class: 'tarefas', role: 'list' }, aEspera.map((m) => linhaComAcao(ctx, m, {
        grupo: 'espera',
        detalhe: comSitio(quandoFoi(m, agora), m, doc.espaco),
        acao: botao('Confirmou', {
          classe: 'botao--secundario botao--pequeno', iconeNome: 'visto',
          'aria-label': `Confirmou, ${nomeDe(ctx, m, true)}`, onclick: () => registarConfirmou(ctx, m),
        }),
      })))));
  }

  // 3. Os pré-pagamentos por receber, os atrasados primeiro. O título é só Pré-pagamentos, como o
  // ecrã que Ver todos abre. Pré-pagamentos por receber empurrava o Ver todos para baixo a 360 px.
  if (sinais.length) {
    corpo.append(grupo('sinais', 'Pré-pagamentos', sinais.length,
      h('ul', { class: 'tarefas', role: 'list' }, sinais.map(({ marcacao: m, prazo, atrasado }) => linhaComAcao(ctx, m, {
        grupo: 'sinais',
        titulo: `${nomeDe(ctx, m, true)}, ${formatarEuros(m.sinal.valorCent)}`,
        detalhe: atrasado
          ? h('span', { class: 'texto-atencao' }, 'Passou o prazo do pré-pagamento')
          : `MB WAY até ${prazo ? formatarPrazo(prazo, agora) : 'à marcação'}`,
        acao: botao('Recebi', {
          classe: 'botao--secundario botao--pequeno', 'aria-label': `Recebi o pré-pagamento de ${nomeDe(ctx, m)}`,
          onclick: () => registarRecebi(ctx, m),
        }),
      }))),
      h('a', { class: 'grupo__ligacao', href: '#sinais' }, 'Ver todos')));
  }

  // 4. Marcações que já passaram e ainda não têm resultado. "Teve aula?" nas explicações.
  if (abertas.length) {
    corpo.append(grupo('fechar', negocio.textos.fecho, abertas.length,
      h('ul', { class: 'tarefas', role: 'list' }, abertas.map((m) => h('li', {
        class: 'tarefa tarefa--fecho', dataset: { id: m.id }, style: `view-transition-name: ${nomeDeTransicao('fechar', m.id)}`,
      },
      h('a', { class: 'tarefa__abrir', href: `#ficha/${encodeURIComponent(m.id)}` },
        h('span', { class: 'tarefa__titulo' }, nomeDe(ctx, m, true)),
        h('span', { class: 'tarefa__detalhe' },
          [quandoE(m, agora), servicoComPreco(loja.servico(m.servicoId), m), sitioDaLinha(m, doc.espaco)].filter(Boolean).join(', '))),
      botoesDeFecho(ctx, m))))));
  }

  // 5. O dia de hoje, ou o de amanhã quando hoje já não há mais nada.
  const agenda = grupoDaAgenda(ctx, agora);
  if (agenda) corpo.append(agenda);

  // A cópia de segurança, discreta, no fim. Antes da primeira marcação não há nada para guardar.
  if (temMarcacoes && avisoCopia(doc, agora)) {
    const dias = diasDesdeCopia(doc, agora);
    corpo.append(h('div', { class: 'aviso aviso--discreto', role: 'note' },
      icone('escudo', 'aviso__icone'),
      h('div', { class: 'aviso__texto' },
        h('p', {}, dias === null ? 'Ainda não fez nenhuma cópia de segurança.' : `A última cópia de segurança tem ${dias} dias.`)),
      h('a', { class: 'botao botao--fantasma botao--pequeno aviso__acao', href: '#definicoes' }, 'Fazer cópia')));
  }

  if (ctx.demo) corpo.append(ctx.cartaoDemo());
  return partes;
}

/** A linha por baixo do título, que abre a agenda de hoje. */
function ligacaoDeHoje(doc, agora) {
  const texto = resumoDeHoje(doc.marcacoes, agora, { palavra: negocioDe(doc).palavras.marcacao, espaco: doc.espaco });
  // As duas últimas palavras ficam com a seta, para ela nunca cair sozinha na linha de baixo.
  const corte = texto.lastIndexOf(' ', texto.lastIndexOf(' ') - 1) + 1;
  return h('a', { class: 'cabecalho__sub cabecalho__ligacao', href: `#agenda/${diaDeHoje(agora)}` },
    texto.slice(0, corte), h('span', { class: 'cabecalho__fim' }, texto.slice(corte), icone('seta')));
}

/**
 * Quantas marcações há hoje e a que horas é a próxima. "3 marcações, a próxima às 12h00",
 * "Hoje não há mais marcações" ou "Hoje não há marcações". As desmarcadas não contam. Com a
 * palavra do negócio ("3 aulas, a próxima às 16h00") e, entre vários sítios, o sítio quando são
 * todas no mesmo ("3 marcações em Braga, a próxima às 11h30").
 * @param {object[]} marcacoes
 * @param {Date} agora
 * @param {{palavra?:{singular:string, plural:string, genero:'m'|'f'}, espaco?:object|null}} [opcoes]
 */
export function resumoDeHoje(marcacoes, agora, { palavra = MARCACAO, espaco = null } = {}) {
  const t = paraData(agora).getTime();
  const dia = doDia(marcacoes, diaDeHoje(agora)).filter((m) => !RESULTADOS_CANCELADOS.includes(m.resultado));
  if (!dia.length) return `Hoje não há ${palavra.plural}`;
  const sitio = espaco ? sitioComum(dia, espaco) : null;
  const quantas = `${quantos(dia.length, palavra)}${sitio ? ` ${sitioComPreposicao('em', sitio)}` : ''}`;
  // "a próxima", "a última" (todas as palavras de marcação são femininas, mas fica certo nas outras).
  const a = palavra.genero === 'f' ? 'a' : 'o';
  const proxima = dia.find((m) => paraData(m.inicio).getTime() > t);
  if (proxima) return `${quantas}, ${dia.length === 1 ? 'às' : `${a} próxim${a} às`} ${formatarHora(proxima.inicio)}`;
  const aDecorrer = dia.filter((m) => fimDaMarcacao(m).getTime() > t).at(-1);
  if (aDecorrer) return `${quantas}, ${dia.length === 1 ? 'agora' : `${a} últim${a}`} até ${formatarHora(fimDaMarcacao(aDecorrer))}`;
  return `Hoje não há mais ${palavra.plural}`;
}

/**
 * O dia que a agenda do Hoje mostra. Hoje, enquanto houver marcações por acabar. Quando já
 * acabaram todas (ou não há nenhuma) e amanhã tem marcações, amanhã.
 */
export function diaDaAgendaNoHoje(marcacoes, agora) {
  const hojeDia = diaDeHoje(agora);
  const amanhaDia = somarDias(hojeDia, 1);
  const t = paraData(agora).getTime();
  const falta = doDia(marcacoes, hojeDia)
    .some((m) => !RESULTADOS_CANCELADOS.includes(m.resultado) && fimDaMarcacao(m).getTime() > t);
  if (falta) return hojeDia;
  return doDia(marcacoes, amanhaDia).length ? amanhaDia : hojeDia;
}

/**
 * A agenda de hoje (ou de amanhã), em colunas. Sem nada nesse dia, não aparece. "Aulas de hoje" nas
 * explicações. Entre vários sítios, quando todas são no mesmo, o sítio vai no título ("Agenda de
 * hoje, Braga") e sai das linhas.
 */
function grupoDaAgenda(ctx, agora) {
  const doc = ctx.loja.doc;
  const dia = diaDaAgendaNoHoje(doc.marcacoes, agora);
  const deAmanha = dia !== diaDeHoje(agora);
  const lista = deAmanha ? doDia(doc.marcacoes, dia) : deHoje(doc.marcacoes, agora);
  if (!lista.length) return null;
  const sitio = sitioComum(lista, doc.espaco);
  return grupo('agenda', tituloDaAgenda(negocioDe(doc), { amanha: deAmanha, sitio }), null,
    h('ol', { class: 'agenda', role: 'list' }, lista.map((m) => linhaDaAgenda(ctx, m, agora, { comSitio: !sitio }))),
    h('a', { class: 'grupo__ligacao', href: `#agenda/${dia}` }, 'Ver a semana'));
}

/**
 * O quadro dos lembretes. Com lembretes por mandar, mostra quantos são, quantas pessoas já foram
 * lembradas hoje, a próxima pessoa e o botão que abre o WhatsApp dela já com a mensagem. Tocar
 * regista o lembrete (com Desfazer) e, quando a dona volta, o quadro roda para a pessoa seguinte e
 * a barra anda. Sem nada por mandar, o quadro roda para TUDO LEMBRADO, e com o dia arrumado (nada
 * nos outros grupos) para TUDO EM DIA. Leva em data-anunciar a frase que o leitor de ecrã ouve
 * quando a dona volta.
 */
function painelDosLembretes(ctx, agora, fila, arrumado) {
  const doc = ctx.loja.doc;
  const negocio = negocioDe(doc);
  const registado = lembreteRegistado(ctx);
  if (!doc.marcacoes.length) return painelSemMarcacoes(ctx);
  if (!fila.length && arrumado) return painelEmDia(ctx, agora, registado);
  const barra = barraDoProgresso(progressoDosLembretes(doc.marcacoes, doc.regra, agora, fila), agora, negocio.palavras.pessoa);
  if (!fila.length) return painelFeito(ctx, agora, registado, barra);

  const [{ marcacao: m, qual }, ...resto] = fila;
  const servico = ctx.loja.servico(m.servicoId);
  const cliente = ctx.loja.cliente(m.clienteId);
  const nomeCompleto = cliente?.nome ?? 'Dados apagados';
  const segundo = qual === 'segundo';
  const cortado = nomeCortado(nomeCompleto, CELULAS_DO_NOME);
  // O sítio logo a seguir à hora (entre vários), e o preço antes do serviço, para a hora, o sítio e
  // o preço nunca ficarem cortados num serviço comprido. "Amanhã 10h30, Guimarães, 10,50 €, Corte habitual".
  const detalhe = [
    quandoE(m, agora), sitioDaLinha(m, doc.espaco), servico ? formatarEuros(m.precoCent ?? servico.precoCent) : null,
    servicoComPreco(servico, m),
  ].filter(Boolean).join(', ');
  // "3 para amanhã, em Guimarães", quando os lembretes todos são para o mesmo sítio, entre vários.
  const sitioDaFila = sitioComum(fila.map((x) => x.marcacao), doc.espaco);
  const resumo = `${resumoDaFila(fila, agora)}${sitioDaFila ? `, ${sitioComPreposicao('em', sitioDaFila)}` : ''}`;

  const volta = aVolta();
  const numero = palhetas('lembretes-numero', String(fila.length), {
    celulas: Math.max(2, String(fila.length).length), aDireita: true, classe: 'palhetas--numero', aoRodar: volta.comecar,
  });
  const nome = palhetas('lembretes-nome', nomeNoQuadro(nomeCompleto, CELULAS_DO_NOME), {
    celulas: CELULAS_DO_NOME, classe: 'palhetas--nome', aoRodar: volta.comecar,
  });
  const anda = ligarBarra(barra, volta, numero, nome);

  return volta.painel(h('section', {
    class: classesDoPainel('painel', numero, nome, anda),
    'aria-labelledby': 'painel-titulo',
    style: tempoDaVolta(numero, nome),
    dataset: {
      id: m.id,
      anunciar: fraseDoQuadro({ registado, proximo: { nome: nomeCompleto, inicio: m.inicio, segundo }, agora }),
    },
  },
  h('div', { class: 'painel__topo' },
    // O número e o nome em palhetas, como num quadro de partidas. Rodam quando mudam.
    numero,
    h('div', { class: 'painel__conta' },
      h('h2', { class: 'painel__titulo', id: 'painel-titulo' },
        h('span', { class: 'so-leitor' }, `${fila.length} `), fila.length === 1 ? 'lembrete por mandar' : 'lembretes por mandar'),
      h('p', { class: 'painel__resumo' }, resumo))),
  barra?.el,
  h('div', { class: 'painel__proximo' },
    h('p', { class: 'painel__nome' }, cortado ? null : h('span', { class: 'so-leitor' }, nomeCompleto), nome),
    // Com um nome comprido o quadro só mostra parte, por isso o nome inteiro vem por baixo.
    cortado ? h('p', { class: 'painel__inteiro' }, nomeCompleto) : null,
    h('p', { class: 'painel__detalhe' }, detalhe),
    segundo ? h('p', { class: 'painel__nota' }, 'Segundo lembrete, ainda sem resposta') : null),
  botaoWhatsApp(segundo ? 'Lembrar outra vez' : 'Lembrar no WhatsApp', linkPara(ctx, segundo ? 'lembrete_segundo' : 'lembrete', m), {
    classe: 'botao--primario botao--grande painel__botao',
    // O toast do Não mandei nunca o tapa (mostrarToast em estilos/movimento.js), porque é nele
    // que a dona toca quando volta do WhatsApp.
    'data-nao-tapar': true,
    'aria-label': `${segundo ? 'Lembrar outra vez' : 'Lembrar no WhatsApp'}, ${nomeCompleto}`,
    aoTocar: () => (segundo ? registarSegundoLembrete(ctx, m) : registarLembrete(ctx, m)),
  }),
  // Nas explicações a mensagem pode ir para a mãe ou o pai, e diz-se para quem.
  h('p', { class: 'painel__ajuda' }, paraQuemVai(cliente) ?? 'A mensagem abre já escrita, é só enviar.'),
  resto.length ? listaDoResto(ctx, resto, agora) : null));
}

/**
 * Sem nada por mandar, mas ainda com respostas, pré-pagamentos ou marcações por fechar. O quadro
 * roda para TUDO LEMBRADO, a barra acaba de encher e o visto verde desenha-se no fim.
 */
function painelFeito(ctx, agora, registado, barra) {
  const doc = ctx.loja.doc;
  const negocio = negocioDe(doc);
  const proximo = proximoDiaDeLembrar(doc.marcacoes, doc.regra, agora);
  const volta = aVolta();
  const nome = palhetas('lembretes-nome', 'Tudo lembrado', { celulas: CELULAS_DO_NOME, classe: 'palhetas--nome', aoRodar: volta.comecar });
  const anda = ligarBarra(barra, volta, null, nome);
  return volta.painel(h('section', {
    class: classesDoPainel('painel painel--feito', null, nome, anda),
    'aria-labelledby': 'painel-titulo',
    style: tempoDaVolta(null, nome),
    dataset: { anunciar: fraseDoQuadro({ registado, agora }) },
  },
  h('h2', { class: 'so-leitor', id: 'painel-titulo' }, 'Está tudo lembrado'),
  nome,
  barra?.el,
  h('div', { class: 'painel__fim' },
    vistoDoQuadro(nome),
    h('p', { class: 'painel__resumo' }, textoDoProximo(proximo, agora, negocio.palavras.marcacao)))));
}

/**
 * O dia arrumado. Nada por mandar, ninguém à espera de resposta, nenhum pré-pagamento por receber,
 * nada por fechar e as marcações de hoje acabadas, com resultado. O quadro roda para TUDO EM DIA e
 * mostra o que a dona fez hoje, só com números reais (quantas lembrou, quantas confirmaram, quanto
 * recebeu). O visto desenha-se uma vez por dia, na volta, sempre igual, e depois já lá está.
 */
function painelEmDia(ctx, agora, registado) {
  const doc = ctx.loja.doc;
  const negocio = negocioDe(doc);
  const proximo = proximoDiaDeLembrar(doc.marcacoes, doc.regra, agora);
  const numeros = numerosDoDia(resumoDoDia(doc.marcacoes, agora), negocio.palavras.pessoa);
  const volta = aVolta();
  const nome = palhetas('lembretes-nome', 'Tudo em dia', { celulas: CELULAS_DO_NOME, classe: 'palhetas--nome', aoRodar: volta.comecar });
  const dia = diaDeHoje(agora);
  const vistoHoje = fechoVisto === dia;
  if (!vistoHoje && nome.dataset.volta) volta.vigiar(Number(nome.dataset.volta) + VISTO_DO_FECHO_MS, () => { if (nome.isConnected) fechoVisto = dia; });
  return volta.painel(h('section', {
    class: classesDoPainel('painel painel--feito painel--em-dia', null, nome),
    'aria-labelledby': 'painel-titulo',
    style: tempoDaVolta(null, nome),
    dataset: { anunciar: fraseDoQuadro({ registado, emDia: true, agora }) },
  },
  h('h2', { class: 'so-leitor', id: 'painel-titulo' }, 'Está tudo em dia'),
  nome,
  numeros.length
    ? h('ul', { class: 'painel__dia', role: 'list' }, numeros.map(({ numero, rotulo }) => h('li', {},
      h('span', { class: 'painel__dia-numero' }, numero), ' ', h('span', { class: 'painel__dia-rotulo' }, rotulo))))
    : null,
  h('div', { class: 'painel__fim' },
    vistoDoQuadro(nome, vistoHoje),
    h('p', { class: 'painel__resumo' }, textoDoProximo(proximo, agora, negocio.palavras.marcacao)))));
}

/**
 * A palheta verde com o visto. Num desenho sem volta (a dona tocou noutra coisa), ou com o visto
 * já visto, já está feito.
 */
function vistoDoQuadro(nome, jaVisto = false) {
  const visto = h('span', { class: `painel__visto${nome.dataset.volta && !jaVisto ? '' : ' painel__visto--parado'}`, 'aria-hidden': 'true' });
  desenharVisto(visto);
  return visto;
}

/**
 * Antes da primeira marcação. O quadro diz SEM MARCAÇÕES (SEM AULAS, SEM SESSÕES) e o botão verde é
 * Nova marcação (Nova aula).
 */
function painelSemMarcacoes(ctx) {
  const negocio = negocioDe(ctx.loja.doc);
  const p = negocio.palavras.marcacao;
  const volta = aVolta();
  // As palhetas do nome têm 14 casas. "Sem consultas" cabe, e a palavra mais comprida é marcações.
  const nome = palhetas('lembretes-nome', `Sem ${p.plural}`, { celulas: CELULAS_DO_NOME, classe: 'palhetas--nome', aoRodar: volta.comecar });
  return volta.painel(h('section', {
    class: classesDoPainel('painel painel--feito', null, nome),
    'aria-labelledby': 'painel-titulo',
    style: tempoDaVolta(null, nome),
    dataset: { anunciar: fraseDoQuadro({ semMarcacoes: true }) },
  },
  h('h2', { class: 'so-leitor', id: 'painel-titulo' }, `Ainda não há ${p.plural}`),
  nome,
  h('p', { class: 'painel__resumo' }, `Passe ${p.genero === 'f' ? 'as' : 'os'} ${p.plural} dos próximos dias e a app diz quem lembrar e quando.`),
  botao(negocio.textos.nova, { classe: 'botao--primario painel__nova', iconeNome: 'mais', onclick: () => ctx.abrirNova({}) })));
}

/**
 * Liga o quadro às palhetas. O texto que muda com a volta (o resumo, o detalhe e a barra) fica
 * parado e escondido até as palhetas começarem a rodar mesmo, e entra quando elas assentam.
 * vigiar(ms, fn) corre fn ao fim de ms depois de a volta começar, só se a dona esteve sempre a
 * olhar, como as palhetas, que só ficam vistas se a página não se escondeu a meio.
 */
function aVolta() {
  let el = null;
  let comecou = false;
  const vigias = [];
  return {
    comecar: () => {
      el?.classList.add('painel--a-rodar');
      if (comecou) return;
      comecou = true;
      for (const [ms, fn] of vigias) seVisto(ms, fn);
    },
    vigiar: (ms, fn) => vigias.push([ms, fn]),
    painel: (painel) => { el = painel; return painel; },
  };
}

/** Corre fn ao fim de ms, se a página não se escondeu entretanto. */
function seVisto(ms, fn) {
  let escondeu = false;
  const aoEsconder = () => { if (document.visibilityState !== 'visible') escondeu = true; };
  document.addEventListener('visibilitychange', aoEsconder);
  setTimeout(() => {
    document.removeEventListener('visibilitychange', aoEsconder);
    if (!escondeu) fn();
  }, ms);
}

/**
 * A linha "2 de 6 pessoas lembradas" e a barra fina por baixo. Sem lembretes hoje, nada.
 * --de é a parte que a dona já viu e --para a de agora (quadro.css enche com scaleX).
 */
function barraDoProgresso(progresso, agora, pessoa = PESSOA) {
  const texto = textoDoProgresso(progresso, pessoa);
  if (!texto) return null;
  const dia = diaDeHoje(agora);
  const para = progresso.feitos / progresso.total;
  const de = progressoVisto?.dia === dia ? progressoVisto.fracao : para;
  return {
    el: h('div', { class: 'painel__progresso', style: `--de: ${de}; --para: ${para}` },
      h('p', { class: 'painel__progresso-texto' }, texto),
      h('span', { class: 'painel__barra', 'aria-hidden': 'true' }, h('span', { class: 'painel__enche' }))),
    muda: de !== para,
    ver: () => { progressoVisto = { dia, fracao: para }; },
  };
}

/**
 * A barra anda com a volta, quando as palhetas assentam, e dá-se como vista no fim, se a dona
 * esteve a olhar e o quadro ainda é este. Um Não mandei a meio da volta desenha outro quadro, e
 * o vigia deste já não grava o que deixou de ser verdade. Sem volta (nada roda, ou reduzir
 * movimento) fica logo no sítio. Devolve se a barra anda.
 */
function ligarBarra(barra, volta, numero, nome) {
  if (!barra) return false;
  const fim = fimDaVolta(numero, nome);
  if (barra.muda && fim > 0) {
    volta.vigiar(fim + DURACAO_DA_BARRA_MS, () => { if (barra.el.isConnected) barra.ver(); });
    return true;
  }
  barra.ver();
  return false;
}

/** Quando as palhetas do quadro assentam todas, em milissegundos. 0 quando nenhuma roda. */
function fimDaVolta(numero, nome) {
  return Math.max(Number(numero?.dataset.volta ?? 0), Number(nome?.dataset.volta ?? 0));
}

function classesDoPainel(base, numero, nome, barraAnda = false) {
  return [
    base,
    numero?.dataset.volta ? 'painel--muda-numero' : '',
    nome?.dataset.volta ? 'painel--muda-nome' : '',
    barraAnda ? 'painel--muda-progresso' : '',
  ].filter(Boolean).join(' ');
}

function tempoDaVolta(numero, nome) {
  return `--fim-numero: ${numero?.dataset.volta ?? 0}ms; --fim-nome: ${nome?.dataset.volta ?? 0}ms; --fim-barra: ${fimDaVolta(numero, nome)}ms`;
}

/** Quem vem depois, escondido até se abrir. Fica aberto entre desenhos, se a dona o abriu. */
function listaDoResto(ctx, resto, agora) {
  const doc = ctx.loja.doc;
  const detalhes = h('details', {
    class: 'painel__resto',
    open: Boolean(ctx.restoAberto),
    ontoggle: () => {
      // O toggle também chega quando o desenho já o traz aberto. Só conta o toque da dona.
      if (detalhes.open === Boolean(ctx.restoAberto)) return;
      ctx.restoAberto = detalhes.open;
      if (!detalhes.open) return;
      detalhes.classList.add('a-abrir');
      setTimeout(() => detalhes.classList.remove('a-abrir'), ABRIR_RESTO_MS);
    },
  },
  h('summary', {}, h('span', {}, textoDoResto(resto.length, negocioDe(doc).palavras.pessoa)), icone('abrir')),
  h('ul', { class: 'tarefas tarefas--painel', role: 'list' }, resto.map(({ marcacao: x, qual: q }) => {
    const nomeX = ctx.loja.cliente(x.clienteId)?.nome ?? 'Dados apagados';
    const outra = q === 'segundo';
    return h('li', { class: 'tarefa', dataset: { id: x.id }, style: `view-transition-name: ${nomeDeTransicao('resto', x.id)}` },
      h('a', { class: 'tarefa__abrir', href: `#ficha/${encodeURIComponent(x.id)}` },
        h('span', { class: 'tarefa__titulo' }, nomeX),
        h('span', { class: 'tarefa__detalhe' }, [quandoE(x, agora), sitioDaLinha(x, doc.espaco), outra ? 'outra vez' : null].filter(Boolean).join(', '))),
      botaoWhatsApp('', linkPara(ctx, outra ? 'lembrete_segundo' : 'lembrete', x), {
        classe: 'botao--icone-so botao--secundario',
        'aria-label': `${outra ? 'Lembrar outra vez' : 'Lembrar no WhatsApp'}, ${nomeX}`,
        aoTocar: () => (outra ? registarSegundoLembrete(ctx, x) : registarLembrete(ctx, x)),
      }));
  })));
  return detalhes;
}

/** O lembrete que a dona acabou de registar e ainda não viu o quadro rodar, se houver. */
function lembreteRegistado(ctx) {
  const d = ctx.destaque;
  if (!d?.aoVoltar) return null;
  const m = ctx.loja.doc.marcacoes.find((x) => x.id === d.id);
  if (!m?.lembrete?.enviadoEm) return null;
  return m.lembrete.segundoEm ? 'segundo' : 'primeiro';
}

/**
 * A frase que o leitor de ecrã ouve quando a dona volta do WhatsApp.
 * "Lembrete registado. A seguir, Inês Carvalho, amanhã 11h00." ou "Está tudo lembrado."
 * "Está tudo em dia." quando também os outros grupos ficaram vazios.
 * @param {{registado?:'primeiro'|'segundo'|null, proximo?:{nome:string, inicio:string, segundo?:boolean}|null,
 *   semMarcacoes?:boolean, emDia?:boolean, agora?:Date}} p
 */
export function fraseDoQuadro({ registado = null, proximo = null, semMarcacoes = false, emDia = false, agora = new Date() }) {
  if (semMarcacoes) return 'Ainda não há marcações.';
  const antes = registado === 'segundo' ? 'Segundo lembrete registado. ' : registado ? 'Lembrete registado. ' : '';
  if (!proximo) return `${antes}${emDia ? 'Está tudo em dia.' : 'Está tudo lembrado.'}`;
  const quando = `${formatarDiaPerto(proximo.inicio, agora)} ${formatarHora(proximo.inicio)}`;
  return `${antes}A seguir, ${proximo.nome}, ${quando}${proximo.segundo ? ', segundo lembrete' : ''}.`;
}

/** "Amanhã há mais lembretes para mandar." ou "Na sexta há mais lembretes para mandar." */
export function textoDoProximo(proximo, agora, palavra = MARCACAO) {
  if (!proximo) return `Quando passar mais ${palavra.plural}, a app diz quando lembrar ${palavra.genero === 'f' ? 'cada uma' : 'cada um'}.`;
  return `${maiuscula(comPreposicao(formatarDiaPerto(proximo, agora)))} há mais lembretes para mandar.`;
}

/**
 * Diz se a marcação foi lembrada hoje, com o primeiro lembrete ou com o da véspera. Confirmou sem
 * lembrete (na ficha) também põe a hora do lembrete, igual à da confirmação, e não conta, porque
 * ninguém foi lembrado.
 */
export function lembradaHoje(marcacao, agora = new Date()) {
  const l = marcacao.lembrete ?? {};
  const dia = diaDeHoje(agora);
  if (l.segundoEm && diaLisboa(l.segundoEm) === dia) return true;
  return Boolean(l.enviadoEm) && l.enviadoEm !== l.confirmadoEm && diaLisboa(l.enviadoEm) === dia;
}

/**
 * Quantos lembretes a dona já mandou hoje e quantos tem nesta altura, para a linha "2 de 6
 * pessoas lembradas". O total são os que ainda estão na fila mais os que mandou hoje. Nada é
 * oferecido, a barra só anda com trabalho feito, e Não mandei faz recuar. A fila, se já foi
 * calculada para o ecrã, não se calcula outra vez.
 * @returns {{feitos:number, total:number}}
 */
export function progressoDosLembretes(marcacoes, regra, agora = new Date(), fila = filaDeLembretes(marcacoes, regra, agora)) {
  const porMandar = fila.length;
  const feitos = marcacoes.filter((m) => lembradaHoje(m, agora)).length;
  return { feitos, total: porMandar + feitos };
}

/**
 * "2 de 6 pessoas lembradas", ou null sem lembretes hoje (a linha não aparece). Com a palavra do
 * negócio, "2 de 6 pacientes lembrados".
 */
export function textoDoProgresso({ feitos, total }, pessoa = PESSOA) {
  return textoDosLembrados({ feitos, total }, pessoa);
}

/**
 * O dia está arrumado quando não há lembretes por mandar, nada nos outros grupos do Hoje
 * (À espera de resposta, Pré-pagamentos, Veio ou faltou?) e nenhuma marcação de hoje por acabar.
 * Às 11h00 com tudo feito e marcações à tarde o quadro fica em TUDO LEMBRADO, e o fecho chega com
 * o toque no último Veio, e não com o relógio.
 */
export function diaArrumado({ fila = [], aEspera = [], sinais = [], abertas = [], porAcabar = [] }) {
  return !fila.length && !aEspera.length && !sinais.length && !abertas.length && !porAcabar.length;
}

/**
 * As marcações de hoje que ainda não acabaram e não têm resultado. As desmarcadas
 * (RESULTADOS_CANCELADOS) já têm resultado e não contam, nem uma marcação marcada Veio antes da
 * hora do fim.
 */
export function porAcabarHoje(marcacoes, agora = new Date()) {
  const t = paraData(agora).getTime();
  return doDia(marcacoes, diaDeHoje(agora)).filter((m) => !m.resultado && fimDaMarcacao(m).getTime() > t);
}

/**
 * O que a dona fez hoje, só com o que está registado. Quantas pessoas lembrou, quantas
 * confirmaram hoje e quanto recebeu hoje em pré-pagamentos (e de quantas pessoas). Sem estimativas.
 * @returns {{lembradas:number, confirmaram:number, recebidos:number, recebidoCent:number}}
 */
export function resumoDoDia(marcacoes, agora = new Date()) {
  const dia = diaDeHoje(agora);
  const hojeFoi = (momento) => Boolean(momento) && diaLisboa(momento) === dia;
  const r = { lembradas: 0, confirmaram: 0, recebidos: 0, recebidoCent: 0 };
  for (const m of marcacoes) {
    if (lembradaHoje(m, agora)) r.lembradas += 1;
    if (hojeFoi(m.lembrete?.confirmadoEm)) r.confirmaram += 1;
    if (m.sinal?.estado === 'recebido' && hojeFoi(m.sinal.recebidoEm)) {
      r.recebidos += 1;
      r.recebidoCent += m.sinal.valorCent || 0;
    }
  }
  return r;
}

/**
 * Os números do fecho do dia, pela ordem do trabalho, só os que não são zero, para nada soar a
 * falha. [{ numero: '6', rotulo: 'pessoas lembradas' }, { numero: '20 €', rotulo: 'de pré-pagamentos' }]
 */
export function numerosDoDia({ lembradas = 0, confirmaram = 0, recebidos = 0, recebidoCent = 0 }, pessoa = PESSOA) {
  const numeros = [];
  if (lembradas) {
    numeros.push({ numero: String(lembradas), rotulo: `${lembradas === 1 ? pessoa.singular : pessoa.plural} ${concordar('lembrado', pessoa, lembradas !== 1)}` });
  }
  if (confirmaram) numeros.push({ numero: String(confirmaram), rotulo: confirmaram === 1 ? 'confirmou' : 'confirmaram' });
  if (recebidoCent > 0) numeros.push({ numero: formatarEuros(recebidoCent), rotulo: recebidos === 1 ? 'de pré-pagamento' : 'de pré-pagamentos' });
  return numeros;
}

/** Nível 1, só a regra e as faltas. A dona regista a falta quando acontece. */
function nivelUm(ctx, agora) {
  const doc = ctx.loja.doc;
  const negocio = negocioDe(doc);
  const abertas = porFechar(doc.marcacoes, agora);
  const lista = deHoje(doc.marcacoes, agora);
  const registar = (classe) => botao('Registar falta', { classe, iconeNome: 'falta', onclick: () => ctx.abrirRegistarFalta() });
  if (!abertas.length && !lista.length) {
    return [vazio({
      iconeNome: 'hoje',
      frase: 'Quando alguém faltar, registe aqui',
      ajuda: 'Toque em Registar falta. O valor vem do serviço e conta logo nos Números.',
      acoes: [registar('botao--primario')],
    })];
  }
  return [
    h('div', { class: 'botoes' }, registar('botao--primario')),
    grupo('agenda', tituloDaAgenda(negocio), null,
      lista.length
        ? h('ol', { class: 'agenda', role: 'list' }, lista.map((m) => linhaDaAgenda(ctx, m, agora)))
        : h('p', { class: 'texto-secundario grupo__vazio' }, `Hoje não há mais ${negocio.palavras.marcacao.plural}.`)),
  ];
}

/**
 * Um grupo do Hoje. Título com o contador em palhetas lá dentro (o leitor de ecrã ouve
 * "À espera de resposta, 2"), filete e as linhas. O nome de transição deixa a View Transition
 * levar o grupo para o sítio novo quando um de cima desaparece.
 */
function grupo(nome, titulo, conta, conteudo, ligacao = null) {
  const id = `g-${nome}`;
  return h('section', { class: 'grupo', 'aria-labelledby': id, style: `view-transition-name: ${id}` },
    cabecalhoGrupo({ id, titulo, conta, chave: `conta-${nome}`, ligacao }),
    conteudo);
}

/** Título de grupo, com o contador numa palheta pequena que roda quando o número muda. */
function cabecalhoGrupo({ id, titulo, conta = null, chave, ligacao = null }) {
  return h('div', { class: 'grupo__topo' },
    h('h2', { class: 'grupo__titulo', id }, titulo,
      conta === null ? null : [
        h('span', { class: 'so-leitor' }, `, ${conta}`),
        palhetas(chave, String(conta), {
          celulas: String(conta).length, aDireita: true, classe: 'palhetas--conta grupo__conta', semVoltaInicial: true, rapida: true,
        }),
      ]),
    ligacao);
}

/** Nome de View Transition de uma linha, único no ecrã. Só letras, algarismos, hífen e sublinhado. */
export function nomeDeTransicao(grupoNome, id) {
  return `t-${grupoNome}-${String(id).replace(/[^A-Za-z0-9_-]/g, '')}`;
}

/** Uma linha com o nome, um detalhe e um botão à direita. O nome abre a ficha. */
function linhaComAcao(ctx, m, { grupo: g, titulo = null, detalhe, acao }) {
  return h('li', { class: 'tarefa', dataset: { id: m.id }, style: `view-transition-name: ${nomeDeTransicao(g, m.id)}` },
    h('a', { class: 'tarefa__abrir', href: `#ficha/${encodeURIComponent(m.id)}` },
      h('span', { class: 'tarefa__titulo' }, titulo ?? nomeDe(ctx, m, true)),
      h('span', { class: 'tarefa__detalhe' }, detalhe)),
    acao);
}

/** Junta o sítio ao fim de um detalhe, só entre vários sítios ou em casa. "Amanhã 9h30, Guimarães". */
function comSitio(texto, m, espaco) {
  const sitio = sitioDaLinha(m, espaco);
  return sitio ? `${texto}, ${sitio}` : texto;
}

/** "Amanhã 13h30", "Sexta 10h00", "Ontem 17h30". */
function quandoE(m, agora) {
  return `${maiuscula(formatarDiaPerto(m.inicio, agora))} ${formatarHora(m.inicio)}`;
}

/** Primeiro a marcação e depois o lembrete. "Amanhã 13h30, lembrete hoje". */
export function quandoFoi(m, agora) {
  const l = m.lembrete ?? {};
  const ultima = l.segundoEm ?? l.enviadoEm;
  if (!ultima) return quandoE(m, agora);
  return `${quandoE(m, agora)}, ${l.segundoEm ? 'segundo lembrete' : 'lembrete'} ${formatarDiaPerto(ultima, agora)}`;
}

/** "hoje", "amanhã", "ontem", "na quarta", "no sábado", "a 15 de dezembro". */
export function comPreposicao(dia) {
  if (dia === 'hoje' || dia === 'amanhã' || dia === 'ontem') return dia;
  if (dia === 'sábado' || dia === 'domingo') return `no ${dia}`;
  if (/^\d/.test(dia)) return `a ${dia}`;
  return `na ${dia}`;
}

function nomeDe(ctx, m, completo = false) {
  const nome = ctx.loja.cliente(m.clienteId)?.nome;
  if (!nome) return 'Dados apagados';
  return completo ? nome : primeiroNome(nome);
}
