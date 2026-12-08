// Autor: Fábio Daniel Araújo Oliveira
// Ecrã Agenda. A faixa da semana (de segunda a domingo, com as setas para a semana anterior e a
// seguinte ao lado do título), o dia escolhido com as marcações por hora e o estado de cada uma em
// palavra (Lembrar quarta, Falta o MB WAY, Confirmou, Faltou), o tempo livre entre marcações e Nova
// marcação nesse dia. A linha do dia fica presa em cima enquanto a lista rola. Na troca de dia só
// o dia muda (as regras com html[data-direcao^="dia"] em estilos/quadro.css).
// O dia também passa com o dedo. Um deslize para o lado leva o bloco do dia atrás do dedo e, ao
// largar, acaba de sair com a mola do relatório de movimento (amortecimento 0,9 e rigidez 700) a
// partir da velocidade do dedo, ou volta ao sítio. Um deslize logo a seguir a outro, com a troca
// ainda a correr, acaba-a e apanha o dia novo. A linha cuja marcação mudou de estado desde a
// última vez que a dona a viu acende de leve e a etiqueta chega com a mola rápida.
// As palavras são as do negócio ("3 aulas", "Nova sessão", "Teve aula?"), o preço leva o nome
// ("Corte habitual") e, com mais do que um sítio, cada linha diz onde é.

import {
  hoje as diaDeHoje, diasDaSemana, somarDias, formatarDia, formatarHora, formatarEuros, DIAS_DA_SEMANA,
  diaDaSemana, MESES,
} from '../../nucleo/index.js';
import { h, icone, botao } from '../dom.js';
import { cabecalhoPrincipal } from './comum.js';
import {
  doDia, estadoNaAgenda, fimDaMarcacao, formatarDuracao, semPartir, RESULTADOS_CANCELADOS,
} from '../logica.js';
import { quantos } from '../../nucleo/index.js';
import {
  negocioDe, estadoDoNegocio, servicoComPreco, sitioDaLinha, umOuUma,
} from '../negocio.js';
import { prefereMenosMovimento } from '../../../estilos/movimento.js';

// Os dias na faixa, de segunda a domingo, em três letras (o CSS põe-nas em maiúsculas).
// O leitor de ecrã ouve o dia inteiro, no rótulo de cada dia.
const DIAS_CURTOS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
const maiuscula = (t) => t.replace(/^./, (c) => c.toUpperCase());

/** Resultados que riscam o nome, porque a pessoa já não vem. */
const RISCAM_O_NOME = ['faltou', 'desmarcou_tarde', 'desmarcou_a_tempo', 'libertada'];

export function ecraAgenda(ctx, param = null) {
  const agora = ctx.agora();
  const hoje = diaDeHoje(agora);
  const dia = param ?? hoje;
  // O toque numa seta, num dia ou o deslize que trouxe este dia, se foi mesmo agora.
  const pedido = tomarMudanca();
  const bloco = blocoDoDia(ctx, dia, hoje, agora, { semEscada: Boolean(pedido) });
  // Com menos movimento a troca de ecrã não anima, e o dia novo aparece num desvanecimento curto.
  if (pedido && prefereMenosMovimento()) aparecerDevagar(bloco);
  return [
    cabecalhoPrincipal(ctx, 'Agenda'),
    h('div', { class: 'pilha' }, faixaDaSemana(ctx.loja.doc, dia, hoje), bloco),
  ];
}

/**
 * A faixa da semana. Por cima, "7 a 13 de dezembro" e as setas. Cada dia é um link, com um
 * ponto quando tem marcações. As setas guardam o dia da semana (de quarta para a quarta
 * seguinte), para a palheta do dia escolhido ficar no sítio e só os números trocarem.
 */
function faixaDaSemana(doc, dia, hoje) {
  const semana = diasDaSemana(dia);
  const titulo = tituloDaSemana(semana);
  const seta = (dias, rotulo, nomeIcone) => h('a', {
    class: 'semana__seta botao-icone', href: `#agenda/${somarDias(dia, dias)}`, 'aria-label': rotulo,
  }, icone(nomeIcone));
  // Um toque numa seta ou num dia é uma troca de dia pedida agora, e nunca a de um deslize.
  const aoTocar = (e) => {
    if (!e.target.closest?.('a')) return;
    limparGesto();
    marcarMudanca('toque');
  };
  return h('nav', { class: 'semana', 'aria-label': `Semana de ${titulo}`, onclick: aoTocar },
    h('div', { class: 'semana__topo' },
      h('p', { class: 'semana__titulo' }, titulo),
      seta(-7, 'Semana anterior', 'voltar'),
      seta(7, 'Semana seguinte', 'seguinte')),
    h('ol', { class: 'semana__dias', role: 'list' }, semana.map((d, i) => diaDaFaixa(doc, d, i, dia, hoje))));
}

function diaDaFaixa(doc, d, i, escolhido, hoje) {
  const n = doDia(doc.marcacoes, d).length;
  const p = negocioDe(doc).palavras.marcacao;
  const rotulo = `${maiuscula(formatarDia(d))}${d === hoje ? ', hoje' : ''}, ${n ? quantos(n, p) : `sem ${p.plural}`}`;
  const classes = ['semana__dia'];
  if (d === escolhido) classes.push('semana__dia--escolhido');
  if (d === hoje) classes.push('semana__dia--hoje');
  if (d < hoje) classes.push('semana__dia--passado');
  return h('li', {}, h('a', {
    class: classes.join(' '), href: `#agenda/${d}`, 'aria-label': rotulo, ...(d === escolhido ? { 'aria-current': 'date' } : {}),
  },
  h('span', { class: 'semana__letra', 'aria-hidden': 'true' }, DIAS_CURTOS[i]),
  h('span', { class: 'semana__numero', 'aria-hidden': 'true' }, String(Number(d.slice(8)))),
  h('span', { class: `semana__ponto${n ? '' : ' semana__ponto--vazio'}`, 'aria-hidden': 'true' })));
}

/** O dia escolhido. A linha do dia (presa em cima), a cabeça das colunas e as marcações. */
function blocoDoDia(ctx, dia, hoje, agora, { semEscada = false } = {}) {
  const lista = doDia(ctx.loja.doc.marcacoes, dia);
  const negocio = negocioDe(ctx.loja.doc);
  const p = negocio.palavras.marcacao;
  // "Hoje", "Amanhã" ou "Quarta, dia 9". O mês já está por cima da faixa.
  const tituloDia = dia === hoje ? 'Hoje' : dia === somarDias(hoje, 1) ? 'Amanhã'
    : `${maiuscula(DIAS_DA_SEMANA[diaDaSemana(dia)].replace('-feira', ''))}, dia ${Number(dia.slice(8))}`;
  const topo = h('div', { class: 'agenda-dia__topo' },
    h('h2', { class: 'seccao-titulo' }, tituloDia,
      lista.length ? [
        // A vírgula só para o leitor de ecrã, que de outra maneira lia "Sexta, dia 11 3 marcações".
        h('span', { class: 'so-leitor' }, ', '),
        h('span', { class: 'seccao-titulo__conta' }, semPartir(quantos(lista.length, p))),
      ] : null),
    // Num ecrã estreito só se vê "Nova" (o CSS esconde o resto, que o leitor de ecrã continua a ler).
    // "Nova aula", "Novo..." se alguma palavra de marcação for masculina.
    botao(h('span', {}, negocio.textos.nova.split(' ')[0], h('span', { class: 'agenda-dia__nova-resto' }, ` ${p.singular}`)), {
      classe: 'botao--secundario botao--pequeno agenda-dia__nova', iconeNome: 'mais', onclick: () => ctx.abrirNova({ dia }),
    }));

  if (!lista.length) {
    return ligarGesto(ctx, dia, h('div', { class: 'agenda-dia' }, topo,
      h('p', { class: 'agenda-dia__vazio texto-secundario' },
        dia < hoje
          ? `Não houve ${p.plural} neste dia.`
          : `Ainda não há ${p.plural} neste dia. Toque em ${negocio.textos.nova} para passar ${umOuUma(p)} da agenda de papel ou da conversa.`)));
  }
  const escada = !semEscada && !trocaDeDia();
  return ligarGesto(ctx, dia, h('div', { class: 'agenda-dia' }, topo, cabecaDaAgenda(negocio.palavras.servico),
    h('ol', { class: `agenda${escada ? ' lista-escada' : ''}`, role: 'list' }, linhasDoDia(ctx, lista, agora))));
}

/**
 * As linhas do dia, com o tempo livre de meia hora ou mais entre marcações, onde cabe quem desmarcou.
 * As desmarcadas e libertadas não ocupam, e uma marcação longa que passa por cima da seguinte
 * conta até ao fim dela.
 */
function linhasDoDia(ctx, lista, agora) {
  const linhas = [];
  let ocupadoAte = null;
  for (const m of lista) {
    const cancelada = RESULTADOS_CANCELADOS.includes(m.resultado);
    if (ocupadoAte && !cancelada) {
      const livreMin = Math.round((new Date(m.inicio).getTime() - ocupadoAte.getTime()) / 60000);
      if (livreMin >= 30) {
        linhas.push(h('li', { class: 'agenda-livre' },
          h('span', { class: 'agenda-livre__texto' }, `Livre ${formatarDuracao(livreMin)}`)));
      }
    }
    if (!cancelada) {
      const fim = fimDaMarcacao(m);
      if (!ocupadoAte || fim > ocupadoAte) ocupadoAte = fim;
    }
    linhas.push(linhaDaAgenda(ctx, m, agora));
  }
  return linhas;
}

/**
 * A app está a trocar de dia dentro da Agenda? trocarEcra põe html[data-direcao] antes de desenhar
 * o ecrã novo. Nessa troca o bloco do dia já desliza, por isso a lista não entra em escada.
 * Desligar a escada só no CSS não chegava. Quando o atributo saísse, a escada recomeçava.
 */
function trocaDeDia() {
  return typeof document !== 'undefined' && (document.documentElement.dataset.direcao ?? '').startsWith('dia');
}

/**
 * A cabeça das colunas, como num quadro de horários. Só para os olhos, cada linha já diz tudo.
 * "Quem e disciplina" nas explicações.
 */
export function cabecaDaAgenda(servico = { singular: 'serviço' }) {
  return h('div', { class: 'agenda-cabeca', 'aria-hidden': 'true' },
    h('span', {}, 'Hora'), h('span', {}, `Quem e ${servico.singular}`), h('span', {}, 'Estado'));
}

/**
 * Uma linha da agenda, toda ela link para a ficha da marcação. Também no Hoje. Se a marcação
 * mudou de estado desde a última vez que a dona a viu, a linha leva agenda-linha--mudou.
 * Por baixo do nome, o serviço com o nome do preço ("Corte habitual, 10,50 €") e, entre vários
 * sítios, onde é ("Guimarães"). Com { comSitio: false } o sítio fica de fora, porque o título do
 * grupo já o diz ("Agenda de hoje, Braga").
 */
export function linhaDaAgenda(ctx, m, agora, { comSitio = true } = {}) {
  const { loja } = ctx;
  const cliente = loja.cliente(m.clienteId);
  const servico = loja.servico(m.servicoId);
  const estado = estadoDoNegocio(estadoNaAgenda(m, loja.doc.regra, agora), negocioDe(loja.doc));
  const preco = servico ? formatarEuros(m.precoCent ?? servico.precoCent) : '';
  const nomeDoServico = servicoComPreco(servico, m);
  const sitio = comSitio ? sitioDaLinha(m, loja.doc.espaco) : '';
  const nome = cliente?.nome ?? 'Dados apagados';
  const hora = formatarHora(m.inicio);
  const passou = fimDaMarcacao(m).getTime() <= agora.getTime();
  const mudou = !aEsperaDoRegresso(ctx, m.id) && mudouDesdeQueViu(estadosVistos, m.id, estado, paginaAVista());
  const classes = ['agenda-linha'];
  if (passou) classes.push('agenda-linha--passou');
  if (mudou) classes.push('agenda-linha--mudou');
  return h('li', { class: classes.join(' '), dataset: { id: m.id } },
    h('a', {
      class: 'agenda-linha__abrir', href: `#ficha/${encodeURIComponent(m.id)}`,
      'aria-label': [hora, nome, nomeDoServico, preco, sitio, estado.texto].filter(Boolean).join(', '),
    },
    h('time', { class: 'agenda-linha__hora', datetime: m.inicio }, hora),
    h('span', { class: 'agenda-linha__quem' },
      h('span', { class: `agenda-linha__nome${RISCAM_O_NOME.includes(m.resultado) ? ' agenda-linha__nome--riscado' : ''}` }, nome),
      h('span', { class: 'agenda-linha__servico' }, [nomeDoServico, preco, sitio].filter(Boolean).join(', '))),
    h('span', { class: `estado estado--${estado.tom}` }, estado.texto)));
}

/** "7 a 13 de dezembro" ou "28 de dezembro a 3 de janeiro". */
function tituloDaSemana(semana) {
  const [a, b] = [semana[0], semana[6]];
  const mes = (d) => MESES[Number(d.slice(5, 7)) - 1];
  const n = (d) => Number(d.slice(8));
  return a.slice(5, 7) === b.slice(5, 7)
    ? `${n(a)} a ${n(b)} de ${mes(b)}`
    : `${n(a)} de ${mes(a)} a ${n(b)} de ${mes(b)}`;
}

/* ---------------------------------------------------------
   A linha que mudou de estado
   --------------------------------------------------------- */

// O último estado que a dona viu em cada marcação, por id. Fica entre desenhos do ecrã e é o
// mesmo na Agenda e no Hoje, como o texto visto das palhetas. Recarregar a página esquece tudo,
// e da primeira vez nenhuma linha acende.
const estadosVistos = new Map();

const paginaAVista = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

/**
 * O estado como a dona o lê, sem o que muda só com o calendário. Nos estados neutros conta a
 * primeira palavra, porque "Lembrar quarta" passa a "Lembrar amanhã" e "Marcada hoje" a
 * "Marcada ontem" sem a marcação ter mudado. Nos outros conta o texto todo.
 * @param {{texto:string, tom:string}} estado
 */
export function chaveDoEstado({ texto, tom }) {
  const t = String(texto ?? '').trim();
  return `${tom}:${tom === 'neutro' ? t.split(/\s+/)[0] : t}`;
}

/**
 * A marcação que a dona acabou de mudar com um toque que abre o WhatsApp (Lembrar), enquanto ela
 * não volta. O WhatsApp leva mais do que o redesenho a tapar a app, e esse desenho, ainda à vista,
 * gravava o estado novo como visto e a linha já não acendia no regresso. Até lá a linha não grava
 * nem acende. O desenho do regresso (ctx.desenhoDeRegresso, posto em app.js) grava e acende.
 */
export function aEsperaDoRegresso(ctx, id) {
  const d = ctx.destaque;
  return Boolean(d?.aoVoltar && d.id === id && !ctx.desenhoDeRegresso);
}

/**
 * Diz se a marcação mudou de estado desde a última vez que a dona a viu e guarda o estado de
 * agora como visto. Com a página escondida (um desenho enquanto a dona está no WhatsApp) não
 * guarda, para a mudança se ver quando ela voltar. Da primeira vez nunca mudou.
 * @param {Map<string,string>} vistos
 * @param {string} id
 * @param {{texto:string, tom:string}} estado
 * @param {boolean} [aVista]
 */
export function mudouDesdeQueViu(vistos, id, estado, aVista = true) {
  const chave = chaveDoEstado(estado);
  const antes = vistos.get(id);
  if (aVista) vistos.set(id, chave);
  return antes !== undefined && antes !== chave;
}

/* ---------------------------------------------------------
   Passar o dia com o dedo
   O bloco do dia segue o dedo um para um (só transform). O eixo decide-se depois de 10 px, e
   o CSS põe touch-action pan-y no bloco, por isso o deslize na vertical continua a ser do
   browser. Ao largar, passou de um quarto da largura ou ia depressa e o dia muda, senão volta
   ao sítio. Um deslize nunca abre a ficha nem a Nova marcação onde começou.
   --------------------------------------------------------- */

/** Px que o dedo anda antes de se decidir se o gesto é para o lado ou para baixo. */
export const LIMIAR_DO_EIXO = 10;
/** Fração da largura do bloco a partir da qual largar muda de dia. */
export const FRACAO_PARA_MUDAR = 0.25;
/** Px por ms. Um deslize mais rápido do que isto muda de dia mesmo curto. */
export const VELOCIDADE_PARA_MUDAR = 0.4;
/** Um deslize rápido tem de andar pelo menos isto, para um toque tremido não mudar de dia. */
const DISTANCIA_MINIMA_RAPIDA = 24;
/** A velocidade ao largar mede-se nos últimos ms do gesto. */
const JANELA_DA_VELOCIDADE = 100;
/** A mola padrão do relatório de movimento, a mesma de --mola-padrao em tokens.css. */
export const MOLA_PADRAO = Object.freeze({ amortecimento: 0.9, rigidez: 700 });
/** Com menos movimento, o dia novo aparece num desvanecimento deste tamanho. */
const MS_DESVANECER = 150;
/** Curva de reserva onde o browser não conhece linear() nem a mola dos tokens. */
const CURVA_DE_RESERVA = 'cubic-bezier(0.2, 0, 0, 1)';

/**
 * O eixo do gesto, depois de o dedo andar mais do que o limiar. 'x' só quando anda claramente
 * mais para o lado do que para baixo, para nunca estragar o deslize da lista.
 * @returns {'x'|'y'|null} null enquanto não se sabe
 */
export function decidirEixo(dx, dy, limiar = LIMIAR_DO_EIXO) {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < limiar) return null;
  return ax > ay * 1.2 ? 'x' : 'y';
}

/**
 * A velocidade do dedo ao largar, em px por ms, pelas amostras dos últimos 100 ms. Se o dedo
 * parou antes de largar, é zero.
 * @param {{t:number, x:number}[]} amostras por ordem de tempo
 * @param {number} agora o tempo do largar, na mesma escala
 */
export function velocidadeDoDedo(amostras, agora) {
  const recentes = amostras.filter((a) => agora - a.t <= JANELA_DA_VELOCIDADE);
  if (recentes.length < 2) return 0;
  const [a, b] = [recentes[0], recentes.at(-1)];
  const dt = b.t - a.t;
  return dt > 0 ? (b.x - a.x) / dt : 0;
}

/**
 * O que acontece ao largar. 1 é o dia seguinte (o dedo foi para a esquerda), -1 o anterior,
 * 0 voltar ao sítio. Rápido manda a velocidade (para o lado contrário do arrasto, volta).
 * Devagar, muda se passou de um quarto da largura.
 */
export function decidirFim({ dx, largura, velocidade = 0 }) {
  if (Math.abs(velocidade) >= VELOCIDADE_PARA_MUDAR && Math.abs(dx) >= DISTANCIA_MINIMA_RAPIDA) {
    return Math.sign(velocidade) === Math.sign(dx) ? -Math.sign(dx) : 0;
  }
  if (largura > 0 && Math.abs(dx) >= largura * FRACAO_PARA_MUDAR) return -Math.sign(dx);
  return 0;
}

/** O deslize leva a outra semana (de domingo para segunda, ou ao contrário)? */
export function mudaDeSemana(dia, novo) {
  return diasDaSemana(dia)[0] !== diasDaSemana(novo)[0];
}

/**
 * A mola amortecida, de 0 a 1, com a velocidade de partida em frações por segundo (a do dedo
 * a dividir pela distância que falta). Fórmula fechada da mola com massa 1, sem passos de
 * integração. Acaba quando o que falta fica abaixo de um píxel na distância dada.
 * @returns {{pontos:number[], duracao:number}} pontos a cada 1/60 s e a duração em ms
 */
export function curvaDaMola({
  velocidade = 0, distancia = 400, amortecimento = MOLA_PADRAO.amortecimento, rigidez = MOLA_PADRAO.rigidez,
} = {}) {
  const w0 = Math.sqrt(rigidez);
  const z = Math.min(Math.max(amortecimento, 0.05), 0.999);
  const wd = w0 * Math.sqrt(1 - z * z);
  // Muito depressa, a mola passaria do sítio. Fica dentro do que ainda não parece ressalto.
  const v0 = Math.min(Math.max(velocidade, -10), 20);
  const a = -1;
  const b = (v0 + z * w0 * a) / wd;
  const falta = (t) => Math.exp(-z * w0 * t) * (a * Math.cos(wd * t) + b * Math.sin(wd * t));
  const margem = Math.min(0.01, 1 / Math.max(distancia, 1));
  const fim = Math.min(0.6, Math.max(0.12, Math.log(Math.hypot(a, b) / margem) / (z * w0)));
  const passo = 1 / 60;
  const n = Math.max(2, Math.ceil(fim / passo));
  const pontos = Array.from({ length: n + 1 }, (_, i) => (i === n ? 1 : 1 + falta((i * fim) / n)));
  return { pontos, duracao: Math.round(fim * 1000) };
}

/** A mola em linear() para o CSS e para a Web Animations API. */
export function linearDaMola(opcoes) {
  const { pontos, duracao } = curvaDaMola(opcoes);
  const texto = pontos.map((p) => String(Math.round(p * 1000) / 1000)).join(', ');
  return { curva: `linear(${texto})`, duracao };
}

const suportaLinear = () => typeof CSS !== 'undefined' && CSS.supports?.('animation-timing-function', 'linear(0, 1)');

/**
 * A curva para animar em JavaScript. A mola calculada onde o browser conhece linear(). Noutro
 * browser, a mola dos tokens se ele a perceber, e senão a curva padrão.
 */
function curvaParaAnimar(calculada) {
  if (suportaLinear()) return calculada;
  const token = getComputedStyle(document.documentElement).getPropertyValue('--mola-padrao').trim();
  return token && CSS.supports?.('animation-timing-function', token) ? token : CURVA_DE_RESERVA;
}

// A troca de dia pedida há pouco (um toque na faixa ou um deslize), para o ecrã novo saber que
// veio dela. Só vale um segundo, para nunca apanhar um desenho que não tem nada que ver.
let mudancaPedida = null;

function marcarMudanca(origem) {
  mudancaPedida = { origem, ate: performance.now() + 1000 };
}

function tomarMudanca() {
  const m = mudancaPedida;
  mudancaPedida = null;
  return m && typeof performance !== 'undefined' && performance.now() <= m.ate ? m : null;
}

// Conta os deslizes, para o limpar atrasado de um não apagar o seguinte.
let deslizes = 0;

/** Tira do html o que o último deslize lá pôs para a View Transition. */
function limparGesto() {
  if (typeof document === 'undefined') return;
  const raiz = document.documentElement;
  delete raiz.dataset.gesto;
  for (const p of ['--gesto-distancia', '--gesto-mola', '--gesto-dur']) raiz.style.removeProperty(p);
}

/** Com menos movimento, o dia novo aparece num desvanecimento curto, sem deslizar. */
function aparecerDevagar(bloco) {
  if (typeof requestAnimationFrame !== 'function') return;
  requestAnimationFrame(() => {
    // A Web Animations API, porque o CSS de base põe as animações a 1 ms com menos movimento.
    bloco.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: MS_DESVANECER, easing: CURVA_DE_RESERVA });
  });
}

// Durante a View Transition de uma troca de dia o browser entrega os toques ao html e não ao
// bloco, e um deslize logo a seguir ao outro perdia-se. Este ouvinte, um só para a app toda,
// entrega-o ao bloco do dia que está no ecrã (o último que ligarGesto ligou).
let diaNoEcra = null;
let apanharLigado = false;

function apanharDuranteATroca(e) {
  const raiz = document.documentElement;
  if (e.target !== raiz || !raiz.dataset.direcao?.startsWith('dia')) return;
  const atual = diaNoEcra;
  if (!atual?.bloco.isConnected) return;
  // Com uma folga como a que o browser dá ao dedo fora da transição, que num dia vazio apanha
  // o texto mesmo com o toque um pouco abaixo dele.
  const folga = e.pointerType === 'touch' ? 16 : 0;
  const r = atual.bloco.getBoundingClientRect();
  if (e.clientX < r.left - folga || e.clientX > r.right + folga || e.clientY < r.top - folga || e.clientY > r.bottom + folga) return;
  if (!atual.pousar(e)) return;
  try { atual.bloco.setPointerCapture(e.pointerId); } catch { /* sem captura perde-se, como antes */ }
}

/** Acaba já a troca de dia que ainda corre, para o dedo arrastar o dia novo e não a fotografia. */
function acabarTrocaEmCurso() {
  if (!document.documentElement.dataset.direcao?.startsWith('dia')) return;
  try { document.activeViewTransition?.skipTransition(); } catch { /* já tinha acabado */ }
}

/** Translação em x que o bloco tem agora, a meio de uma animação de volta. */
function translacaoAtual(el) {
  const t = getComputedStyle(el).transform;
  if (!t || t === 'none') return 0;
  try {
    return new DOMMatrixReadOnly(t).m41;
  } catch {
    return 0;
  }
}

/**
 * Liga o gesto ao bloco do dia e devolve o bloco. Só com o dedo ou a caneta, nunca com o rato,
 * que arrasta links e seleciona texto.
 */
function ligarGesto(ctx, dia, bloco) {
  // Nova marcação é o mesmo botão em todos os dias. Durante o arrasto fica quieto.
  const nova = bloco.querySelector('.agenda-dia__nova');
  let g = null;
  let volta = [];
  let ignorarCliquesAte = 0;

  const mover = (x) => {
    bloco.style.transform = x ? `translateX(${x}px)` : '';
    if (nova) nova.style.transform = x ? `translateX(${-x}px)` : '';
  };

  const pararVolta = () => {
    const x = volta.length ? translacaoAtual(bloco) : 0;
    for (const a of volta) a.cancel();
    volta = [];
    return x;
  };

  // Volta ao sítio com a mola, a partir de onde ficou e da velocidade do dedo.
  const voltar = (dx, velocidade = 0) => {
    mover(0);
    if (prefereMenosMovimento() || Math.abs(dx) < 0.5 || typeof bloco.animate !== 'function') return;
    const { curva, duracao } = linearDaMola({ velocidade: (-velocidade / dx) * 1000, distancia: Math.abs(dx) });
    const opcoes = { duration: duracao, easing: curvaParaAnimar(curva) };
    volta = [bloco.animate([{ transform: `translateX(${dx}px)` }, { transform: 'translateX(0px)' }], opcoes)];
    if (nova) volta.push(nova.animate([{ transform: `translateX(${-dx}px)` }, { transform: 'translateX(0px)' }], opcoes));
    const estas = volta;
    estas[0].finished.then(() => { if (volta === estas) volta = []; }, () => {});
  };

  // Muda de dia. Com View Transitions, o dia fica onde o dedo o largou até a transição o
  // fotografar, e o CSS (html[data-gesto]) leva-o daí para fora com a mola calculada aqui.
  const mudar = (passo, dx, velocidade, caixa) => {
    const novo = somarDias(dia, passo);
    const raiz = document.documentElement;
    const comTransicao = !prefereMenosMovimento() && typeof document.startViewTransition === 'function';
    limparGesto();
    if (comTransicao) {
      // Até sair do ecrã, sem atravessar a página inteira num ecrã largo.
      const fora = passo > 0 ? caixa.left : innerWidth - caixa.right;
      const distancia = Math.round(caixa.width + Math.min(Math.max(fora, 0), 24));
      // A velocidade de partida é a do dedo a dividir pelo que falta andar, no sentido da saída.
      const falta = Math.max(distancia - Math.abs(dx), 24);
      const { curva, duracao } = linearDaMola({ velocidade: ((-velocidade * passo) / falta) * 1000, distancia: falta });
      raiz.dataset.gesto = mudaDeSemana(dia, novo) ? 'semana' : 'dia';
      raiz.style.setProperty('--gesto-distancia', `${distancia}px`);
      raiz.style.setProperty('--gesto-dur', `${duracao}ms`);
      if (suportaLinear()) raiz.style.setProperty('--gesto-mola', curva);
      const vez = ++deslizes;
      setTimeout(() => { if (vez === deslizes) limparGesto(); }, 1200);
    }
    // Sem transição o bloco fica onde o dedo o largou até o dia novo o substituir, para não
    // voltar ao sítio num fotograma e só depois desaparecer.
    marcarMudanca('gesto');
    ctx.navegar(`#agenda/${novo}`);
  };

  const acabar = (e, cancelado) => {
    if (!g || e.pointerId !== g.id) return;
    const fim = g;
    g = null;
    if (fim.eixo !== 'x') {
      // Apanhou o bloco a voltar e depois rolou a lista. Acaba de voltar.
      if (fim.base) voltar(fim.base);
      return;
    }
    bloco.classList.remove('agenda-dia--a-arrastar');
    ignorarCliquesAte = performance.now() + 400;
    const velocidade = cancelado ? 0 : velocidadeDoDedo(fim.amostras, e.timeStamp);
    const passo = cancelado ? 0 : decidirFim({ dx: fim.dx, largura: fim.caixa.width, velocidade });
    if (passo) mudar(passo, fim.dx, velocidade, fim.caixa);
    else voltar(fim.dx, velocidade);
  };

  // Devolve verdadeiro quando o toque começa um arrasto.
  const pousar = (e) => {
    // Um segundo dedo (ampliar) acaba com o arrasto.
    if (g && !e.isPrimary) {
      acabar({ pointerId: g.id, timeStamp: e.timeStamp }, true);
      return false;
    }
    if (g || !e.isPrimary || e.pointerType === 'mouse') return false;
    // Apanhado a meio da volta, o bloco fica onde está e segue o dedo dali.
    const base = pararVolta();
    if (base) mover(base);
    g = {
      id: e.pointerId, x0: e.clientX, y0: e.clientY, eixo: null, base, dx: base, origem: 0, amostras: [], caixa: null,
    };
    return true;
  };

  bloco.addEventListener('pointerdown', pousar);
  if (typeof document !== 'undefined') {
    diaNoEcra = { bloco, pousar };
    if (!apanharLigado) {
      document.addEventListener('pointerdown', apanharDuranteATroca);
      apanharLigado = true;
    }
  }

  bloco.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    if (!g.eixo) {
      g.eixo = decidirEixo(e.clientX - g.x0, e.clientY - g.y0);
      if (g.eixo !== 'x') return;
      acabarTrocaEmCurso();
      // Parte de onde se decidiu, para o bloco não dar um salto de 10 px.
      g.origem = e.clientX;
      const r = bloco.getBoundingClientRect();
      g.caixa = { left: r.left - g.base, right: r.right - g.base, width: r.width };
      try { bloco.setPointerCapture(e.pointerId); } catch { /* sem captura segue na mesma */ }
      bloco.classList.add('agenda-dia--a-arrastar');
    }
    if (g.eixo !== 'x') return;
    g.dx = g.base + (e.clientX - g.origem);
    g.amostras.push({ t: e.timeStamp, x: e.clientX });
    if (g.amostras.length > 12) g.amostras.shift();
    // O bloco segue o dedo mesmo com menos movimento, que o gesto é da dona. Com menos movimento
    // só a saída muda, o dia novo aparece num desvanecimento curto e a volta é seca.
    mover(g.dx);
  });

  bloco.addEventListener('pointerup', (e) => acabar(e, false));
  bloco.addEventListener('pointercancel', (e) => acabar(e, true));

  // O toque que acaba um deslize não abre a ficha da linha nem a Nova marcação.
  bloco.addEventListener('click', (e) => {
    if (g?.eixo === 'x' || performance.now() < ignorarCliquesAte) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  return bloco;
}
