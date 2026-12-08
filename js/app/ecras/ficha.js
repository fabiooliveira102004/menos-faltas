// Autor: Fábio Daniel Araújo Oliveira
// Ficha da marcação. Quem marcou (vindas e faltas), a mesma linha que a dona tocou na Agenda
// (hora, serviço, dia e o estado em palavra), o que falta fazer com um só botão verde no passo
// do momento (Recebi, Lembrar, Confirmou), Desmarcou e Mudar dia e hora, a linha do tempo,
// De confiança e, no fim e com confirmação, Apagar marcação.
// Nas palavras do negócio (a ficha de uma aula chama-se Aula), com o preço e o nome dele ("Habitual
// 10,50 €"), o sítio quando há mais do que um, a mãe ou o pai que recebe as mensagens e, nas aulas
// que se repetem, como vai a série, com Não repetir mais.

import {
  historicoCliente, formatarDia, formatarHora, formatarEuros, prazoDoSinal, formatarPrazo,
  sinalAtrasado, paraData, faseDoLembrete, diaDoPrimeiroLembrete, formatarDiaPerto,
  marcacoesDaSerie, resumoDaSerie, textoDaSerie, pararSerie, inicioDoCorte, diaLisboa, quantos, concordar,
  PALAVRAS_GENERICAS,
} from '../../nucleo/index.js';
import { h, botao, botaoWhatsApp } from '../dom.js';
import { cabecalhoCompacto, vazio } from './comum.js';
import { confirmar } from '../folhas.js';
import {
  linkPara, registarRecebi, registarLembrete, registarSegundoLembrete, registarConfirmou,
  fecharMarcacao, apagarMarcacao, botoesDeFecho,
} from '../acoes.js';
import { abrirDesmarcou, abrirMudarDiaHora } from '../nova.js';
import {
  linhaDoTempo, fimDaMarcacao, formatarDuracao, telefoneParaMostrar, resumoHistorico, estadoNaAgenda,
  RESULTADOS_CANCELADOS,
} from '../logica.js';
import {
  negocioDe, estadoDoNegocio, precoComNome, ondeNaFicha, contactoNaFicha, fraseDaSerie, artigoDe, artigoNasMensagens,
} from '../negocio.js';

const maiuscula = (t) => t.replace(/^./, (c) => c.toUpperCase());

export function ecraFicha(ctx, id) {
  const { loja } = ctx;
  const doc = loja.doc;
  const agora = ctx.agora();
  const m = loja.marcacao(id);
  const voltar = ctx.voltarPara ?? '#hoje';
  const p = negocioDe(doc).palavras.marcacao;
  const titulo = maiuscula(p.singular);

  if (!m) {
    return [cabecalhoCompacto(titulo, voltar), vazio({
      iconeNome: 'calendario',
      frase: `${p.genero === 'f' ? 'Esta' : 'Este'} ${p.singular} já não existe`,
      ajuda: 'Pode ter sido apagada, ou os dados da pessoa foram apagados com as marcações.',
      acoes: [h('a', { class: 'botao botao--primario', href: '#hoje' }, 'Voltar a Hoje')],
    })];
  }

  const cliente = loja.cliente(m.clienteId);
  const hist = cliente ? historicoCliente(cliente.id, doc.marcacoes, doc.perdas, { jaCliente: cliente.jaCliente }) : null;
  const futura = paraData(m.inicio).getTime() > agora.getTime();
  const nome = cliente?.nome ?? 'Dados apagados';

  const corpo = h('div', { class: 'pilha ficha' });

  // Quem marcou.
  const tel = telefoneParaMostrar(cliente?.telefone, ctx.demo);
  // O topo da ficha. Uma linha do Hoje cresce até aqui ao abrir (data-topo-ficha, movimento.css).
  corpo.append(h('section', { class: 'ficha-cliente', dataset: { topoFicha: 'cliente' } },
    h('h2', { class: 'ficha-cliente__nome' }, nome),
    h('p', { class: 'texto-secundario' }, [hist ? resumoHistorico(hist) : '', tel].filter(Boolean).join('. ')),
    // Quem recebe as mensagens, quando não é a própria pessoa (a mãe ou o pai de um aluno).
    contactoNaFicha(cliente, (t) => telefoneParaMostrar(t, ctx.demo))
      ? h('p', { class: 'ficha-cliente__contacto' }, contactoNaFicha(cliente, (t) => telefoneParaMostrar(t, ctx.demo)))
      : null,
    artigoDaPessoa(ctx, cliente),
    cliente?.deConfianca ? h('p', { class: 'ficha-cliente__confianca' }, h('span', { class: 'estado estado--neutro' }, 'De confiança'), 'Nunca lhe é pedido pré-pagamento') : null));

  // A marcação, na mesma linha da Agenda.
  corpo.append(linhaDaMarcacao(ctx, m, agora));

  // O que falta fazer. Só o passo do momento leva o verde.
  if (m.resultado) {
    corpo.append(fechada(ctx, m, cliente));
  } else {
    const tarefas = tarefasDaFicha(ctx, m, agora);
    let verde = false;
    const linhas = tarefas.map((t) => {
      const primario = t.momento && !verde;
      if (primario) verde = true;
      return h('li', { class: 'ficha-tarefa', dataset: { id: m.id } },
        h('p', { class: 'ficha-tarefa__titulo' }, t.titulo),
        t.detalhe.filter(Boolean).map((d) => h('p', { class: 'ficha-tarefa__detalhe' }, d)),
        // A tarefa que não é do momento leva botões pequenos, encostados à esquerda.
        t.botoes ? h('div', { class: t.momento ? 'botoes' : 'botoes botoes--esquerda' }, t.botoes(primario)) : null,
        t.extra ?? null);
    });
    corpo.append(h('section', { class: 'ficha-grupo', 'aria-labelledby': 'ficha-por-fazer' },
      h('div', { class: 'grupo__topo' }, h('h2', { class: 'grupo__titulo', id: 'ficha-por-fazer' }, 'Por fazer')),
      linhas.length
        ? h('ul', { class: 'ficha-tarefas', role: 'list' }, linhas)
        : h('p', { class: 'ficha-nada' }, `Nada por fazer até ${p.genero === 'f' ? 'à' : 'ao'} ${p.singular}.`)));

    // Quando a pessoa pede para mudar. Antes de a marcação começar, nunca depois.
    if (futura) {
      corpo.append(h('div', { class: 'botoes ficha-mudar' },
        botao('Desmarcou', { classe: 'botao--secundario', onclick: () => abrirDesmarcou(ctx, m) }),
        botao('Mudar dia e hora', { classe: 'botao--secundario', onclick: () => abrirMudarDiaHora(ctx, m) })));
    }
  }

  // As aulas que se repetem, quando esta é uma delas.
  const serie = blocoDaSerie(ctx, m, agora);
  if (serie) corpo.append(serie);

  // Linha do tempo.
  corpo.append(h('section', { class: 'ficha-grupo', 'aria-labelledby': 'ficha-tempo' },
    h('div', { class: 'grupo__topo' }, h('h2', { class: 'grupo__titulo', id: 'ficha-tempo' }, 'Linha do tempo')),
    h('ol', { class: 'linha-tempo', role: 'list' }, linhaDoTempo(m, agora, { palavra: p, quandoLembrar: quandoLembrarNaFicha(m, doc.regra, agora) }).map((p) => h('li', {
      class: `linha-tempo__passo${p.feito ? ' linha-tempo__passo--feito' : ''}`,
    }, h('span', { class: 'linha-tempo__nome' }, p.nome), h('span', { class: 'linha-tempo__quando' }, p.quando))))));

  // A pessoa e a marcação, longe das ações de todos os dias.
  const fim = h('div', { class: 'ficha-fim' });
  // De confiança só serve ao pré-pagamento. Com a regra sem ele, sai, a não ser que já esteja ligado.
  if (cliente && (doc.regra.pedirA !== 'ninguem' || cliente.deConfianca)) {
    const interruptor = h('input', { class: 'interruptor__controlo', type: 'checkbox', role: 'switch' });
    interruptor.checked = cliente.deConfianca;
    interruptor.addEventListener('change', () => {
      ctx.mudar((d) => {
        const c = d.clientes.find((x) => x.id === cliente.id);
        if (c) c.deConfianca = interruptor.checked;
      }, { texto: interruptor.checked ? `${nome} passa a ser de confiança.` : `${nome} deixa de ser de confiança.` });
    });
    fim.append(h('label', { class: 'interruptor' },
      h('span', { class: 'interruptor__texto' }, 'De confiança', h('small', {}, 'Nunca lhe é pedido pré-pagamento')),
      interruptor));
  }
  fim.append(h('div', { class: 'ficha-apagar' },
    botao(`Apagar ${p.singular}`, { classe: 'botao--fantasma', iconeNome: 'apagar', onclick: () => pedirParaApagar(ctx, m, voltar) }),
    h('p', { class: 'texto-legenda' }, `Para ${p.plural} ${concordar('feito', p, true)} por engano. Sai também dos Números.`)));
  corpo.append(fim);

  return [cabecalhoCompacto(titulo, voltar), corpo];
}

/**
 * O «do» ou «da» das mensagens para a mãe ou o pai, que se troca com um toque, como na Nova
 * marcação. Fica guardado na pessoa (cliente.artigo). null quando as mensagens vão para ela.
 */
function artigoDaPessoa(ctx, cliente) {
  const a = artigoNasMensagens(cliente);
  if (!a) return null;
  const trocar = () => ctx.mudar((d) => {
    const c = d.clientes.find((x) => x.id === cliente.id);
    if (c) c.artigo = a.outro;
  }, { texto: `As mensagens passam a dizer «${a.outroTexto}».` });
  return h('p', { class: 'ficha-cliente__contacto' },
    'As mensagens dizem ', h('button', { type: 'button', class: 'mensagem-previa__trocar', onclick: trocar }, a.texto),
    '. Se não soar bem, toque para trocar.');
}

/**
 * Como vai a série de aulas que se repetem, com Não repetir mais. "Todas as quintas, até 18 de
 * dezembro, 6 aulas" e "Veio a 2 aulas, 1 por fechar, 3 por vir." Não repetir mais apaga as que vêm
 * depois desta e ainda não aconteceram, com Desfazer. As que já passaram ficam, para os Números,
 * também as que ainda estão por fechar.
 */
function blocoDaSerie(ctx, m, agora) {
  if (!m.serieId) return null;
  const doc = ctx.loja.doc;
  const todas = marcacoesDaSerie(doc.marcacoes, m.serieId);
  if (todas.length < 2) return null;
  const p = negocioDe(doc).palavras.marcacao;
  const ultima = todas.at(-1);
  const titulo = textoDaSerie({ inicio: todas[0].inicio, ate: diaLisboa(ultima.inicio), palavra: p });
  const resumo = resumoDaSerie(doc.marcacoes, m.serieId, agora);
  const posicao = todas.findIndex((x) => x.id === m.id) + 1;
  // As que vêm depois desta e ainda não aconteceram. Esta e as que já passaram (mesmo por fechar) ficam.
  const depois = pararSerie(doc.marcacoes, m.serieId, inicioDoCorte(m, agora));
  const outras = (n) => `${quantos(n, p)} ${n === 1 ? 'seguinte' : 'seguintes'}`;
  return h('section', { class: 'ficha-grupo ficha-serie', 'aria-labelledby': 'ficha-serie' },
    h('div', { class: 'grupo__topo' }, h('h2', { class: 'grupo__titulo', id: 'ficha-serie' }, 'Repete todas as semanas')),
    h('p', { class: 'ficha-serie__quando' }, titulo),
    h('p', { class: 'ficha-serie__resumo' }, `${maiuscula(artigoDe(p) === 'a' ? 'esta' : 'este')} é ${artigoDe(p)} ${posicao}.${artigoDe(p) === 'a' ? 'ª' : 'º'} de ${todas.length}. ${fraseDaSerie(resumo, p)}`),
    depois.length ? h('div', { class: 'botoes botoes--esquerda' }, botao('Não repetir mais', {
      classe: 'botao--fantasma botao--pequeno', iconeNome: 'apagar',
      'aria-label': `Não repetir mais, apaga ${outras(depois.length)}`,
      onclick: () => pararDepoisDesta(ctx, depois, outras(depois.length), p),
    })) : null);
}

/** Apaga as aulas da série que vêm depois desta, com confirmação e Desfazer. */
async function pararDepoisDesta(ctx, ids, quais, p) {
  const sim = await confirmar({
    titulo: `Apagar ${quais}?`,
    texto: ['Saem da agenda. As que já passaram ficam, para os Números.'],
    sim: 'Apagar', nao: 'Cancelar', perigo: true,
  });
  if (!sim) return;
  const apagar = new Set(ids);
  ctx.mudar((d) => {
    d.marcacoes = d.marcacoes.filter((x) => !apagar.has(x.id));
  }, { texto: `${maiuscula(quais)} ${concordar('apagado', p, ids.length !== 1)}.` });
}

/**
 * A linha da marcação, como na Agenda. Hora grande à esquerda, o serviço, o dia, a duração e
 * o preço, e à direita o mesmo estado que a Agenda mostra. Por baixo, a frase do pré-pagamento.
 */
function linhaDaMarcacao(ctx, m, agora) {
  const doc = ctx.loja.doc;
  const servico = ctx.loja.servico(m.servicoId);
  const estado = estadoDoNegocio(estadoNaAgenda(m, doc.regra, agora), negocioDe(doc));
  const onde = ondeNaFicha(m, doc.espaco, ctx.loja.cliente(m.clienteId));
  const passou = fimDaMarcacao(m).getTime() <= agora.getTime();
  const riscada = RESULTADOS_CANCELADOS.includes(m.resultado) || m.resultado === 'faltou';
  const destacado = ctx.destaque?.id === m.id;
  // Com a regra sem pré-pagamento, "Sem pré-pagamento." não diz nada e não aparece.
  const semNada = doc.regra.pedirA === 'ninguem' && (m.sinal?.estado ?? 'nao_pedido') === 'nao_pedido';
  const p = negocioDe(doc).palavras.marcacao;
  const sinal = semNada ? null : fraseDoSinal(m, p);
  // Uma linha da Agenda cresce até aqui ao abrir, com a hora e o estado nos mesmos sítios.
  return h('section', { class: `ficha-linha${passou ? ' ficha-linha--passou' : ''}`, 'aria-label': maiuscula(p.singular), dataset: { topoFicha: 'linha' } },
    h('time', { class: 'ficha-linha__hora agenda-linha__hora', datetime: m.inicio }, formatarHora(m.inicio)),
    // O serviço e o estado lado a lado. Com letra grande o estado desce, sem partir palavras.
    h('div', { class: 'ficha-linha__topo' },
      h('p', { class: `ficha-linha__servico${riscada ? ' ficha-linha__servico--riscado' : ''}` }, servico?.nome ?? maiuscula(negocioDe(doc).palavras.servico.singular)),
      h('span', { class: `estado estado--${estado.tom}${destacado ? ' a-mudar' : ''}` }, estado.texto)),
    h('p', { class: 'ficha-linha__detalhe' },
      `${maiuscula(formatarDia(m.inicio).replace('-feira', ''))}, ${formatarDuracao(m.duracaoMin)}, ${precoComNome(servico, m)}`),
    // Onde é, só com mais do que um sítio ou em casa da pessoa. "Em Guimarães, Rua de Santo António 45".
    onde ? h('p', { class: 'ficha-linha__onde' }, onde) : null,
    sinal ? h('p', { class: 'ficha-linha__sinal' }, sinal) : null);
}

/**
 * A frase do pré-pagamento por baixo da linha. O pré-pagamento à espera fica nas tarefas, com o Recebi.
 * Nas palavras do negócio ("já pago numa aula desmarcada a tempo").
 * @param {object} m
 * @param {{singular:string, genero:'m'|'f'}} [p] a marcação do negócio
 */
export function fraseDoSinal(m, p = PALAVRAS_GENERICAS.marcacao) {
  const s = m.sinal ?? {};
  const valor = formatarEuros(s.valorCent ?? 0);
  const f = p.genero === 'f';
  if (s.estado === 'recebido' && !s.recebidoEm && !s.pedidoEm) return `Pré-pagamento de ${valor} já pago ${f ? 'numa' : 'num'} ${p.singular} ${concordar('desmarcado', p)} a tempo, a descontar no preço.`;
  if (s.estado === 'recebido' && m.resultado === 'desmarcou_a_tempo') return `Pré-pagamento de ${valor} recebido, fica para ${f ? 'a próxima' : 'o próximo'} ${p.singular}.`;
  if (s.estado === 'recebido' && (m.resultado === 'faltou' || m.resultado === 'desmarcou_tarde')) return `Pré-pagamento de ${valor} recebido, ficou consigo.`;
  if (s.estado === 'recebido' && m.resultado) return `Pré-pagamento de ${valor} recebido.`;
  if (s.estado === 'recebido') return `Pré-pagamento de ${valor} recebido, a descontar no preço.`;
  if (s.estado === 'pedido') return m.resultado ? `Pré-pagamento de ${valor} pedido, não chegou.` : null;
  if (s.estado === 'dispensado') return 'Pré-pagamento dispensado desta vez.';
  if (s.estado === 'devolvido') return `Pré-pagamento de ${valor} devolvido.`;
  return 'Sem pré-pagamento.';
}

/**
 * Quando sai o primeiro lembrete, para a linha do tempo, como no bloco "Lembrete na sexta" das
 * tarefas. "Na sexta", "Amanhã", "Na véspera" quando a regra lembra na véspera, e "Por mandar" quando
 * já é dia. null quando já saiu, não é preciso ou a marcação está fechada (fica o texto de sempre).
 * @param {object} m
 * @param {object} regra
 * @param {Date|string} agora
 * @returns {string|null}
 */
export function quandoLembrarNaFicha(m, regra, agora) {
  const fase = faseDoLembrete(m, regra, agora);
  if (fase === 'primeiro') return 'Por mandar';
  if (fase !== 'cedo') return null;
  const dia = diaDoPrimeiroLembrete(m, regra);
  if (!dia) return null;
  const frase = diaNaFrase(dia, agora);
  if (regra?.lembrarDiasAntes === 1 && frase !== 'hoje' && frase !== 'amanhã') return 'Na véspera';
  return maiuscula(frase);
}

/** "hoje", "amanhã", "ontem", "na segunda", "no sábado" ou "a 15 de dezembro", para as frases. */
export function diaNaFrase(valor, agora) {
  const perto = formatarDiaPerto(valor, agora);
  if (perto === 'hoje' || perto === 'amanhã' || perto === 'ontem') return perto;
  if (perto === 'sábado' || perto === 'domingo') return `no ${perto}`;
  if (/^\d/.test(perto)) return `a ${perto}`;
  return `na ${perto}`;
}

/**
 * O que falta fazer numa marcação aberta, pela ordem em que a dona age. Cada tarefa diz se é
 * do momento (momento), e a primeira do momento leva o botão verde.
 * @returns {{titulo:string, detalhe:string[], botoes?:(primario:boolean)=>Node[], extra?:Node, momento:boolean}[]}
 */
function tarefasDaFicha(ctx, m, agora) {
  const regra = ctx.loja.doc.regra;
  const p = negocioDe(ctx.loja.doc).palavras.marcacao;
  const nome = ctx.loja.cliente(m.clienteId)?.nome ?? 'a pessoa';
  const classe = (primario) => (primario ? 'botao--primario' : 'botao--secundario');
  const tarefas = [];

  // Já começou. Pergunta-se como correu (durante a marcação também, para quem não apareceu).
  if (paraData(m.inicio).getTime() <= agora.getTime()) {
    const aDecorrer = fimDaMarcacao(m).getTime() > agora.getTime();
    tarefas.push({
      titulo: negocioDe(ctx.loja.doc).textos.fecho,
      detalhe: [aDecorrer ? `Está a decorrer até às ${formatarHora(fimDaMarcacao(m))}.` : null],
      extra: botoesDeFecho(ctx, m),
      momento: true,
    });
  }

  // O pré-pagamento por receber.
  if (m.sinal?.estado === 'pedido') {
    const prazo = prazoDoSinal(m, regra);
    const atrasado = sinalAtrasado(m, regra, agora);
    const valor = formatarEuros(m.sinal.valorCent);
    tarefas.push({
      titulo: atrasado ? `Pré-pagamento de ${valor} atrasado` : `Pré-pagamento de ${valor} por receber`,
      detalhe: [
        atrasado
          ? `O prazo acabou ${formatarPrazo(prazo, agora)}.`
          : `Por MB WAY, até ${prazo ? formatarPrazo(prazo, agora) : `${p.genero === 'f' ? 'à' : 'ao'} ${p.singular}`}.`,
        m.sinal.ref ? `Com a descrição ${m.sinal.ref}.` : null,
        // Pedido por cima da regra, depois de uma falta.
        m.destaVez ? 'Pedido só desta vez. A regra continua igual para os outros.' : null,
      ],
      botoes: (primario) => [
        botaoWhatsApp('Lembrar', linkPara(ctx, 'lembrete_sinal', m), { classe: 'botao--secundario', 'aria-label': `Lembrar o pré-pagamento a ${nome}` }),
        botao('Recebi', { classe: classe(primario), iconeNome: 'visto', 'aria-label': `Recebi o pré-pagamento de ${nome}`, onclick: () => registarRecebi(ctx, m) }),
      ],
      // Libertar a hora só quando o pré-pagamento passou do prazo. Antes disso, quem não pode vir desmarca.
      extra: atrasado ? h('div', { class: 'botoes botoes--esquerda' }, botao('Libertar a hora, o pré-pagamento não chegou', {
        classe: 'botao--fantasma botao--pequeno ficha-libertar', iconeNome: 'libertar', onclick: () => fecharMarcacao(ctx, m, 'libertada'),
      })) : null,
      momento: true,
    });
  }

  // O lembrete, conforme a fase.
  const fase = faseDoLembrete(m, regra, agora);
  const l = m.lembrete ?? {};
  if (fase === 'primeiro') {
    tarefas.push({
      titulo: 'Lembrete por mandar',
      detalhe: ['Abre o WhatsApp já com a mensagem. Só tem de carregar em enviar.'],
      botoes: (primario) => [botaoWhatsApp('Lembrar no WhatsApp', linkPara(ctx, 'lembrete', m), {
        classe: classe(primario), 'aria-label': `Lembrar ${nome} no WhatsApp`, aoTocar: () => registarLembrete(ctx, m),
      })],
      momento: true,
    });
  } else if (fase === 'segundo') {
    tarefas.push({
      titulo: 'Ainda sem resposta',
      detalhe: [`Lembrete ${diaNaFrase(l.enviadoEm, agora)} às ${formatarHora(l.enviadoEm)}. Pode lembrar outra vez.`],
      botoes: (primario) => [
        botao('Confirmou', { classe: 'botao--secundario', iconeNome: 'visto', 'aria-label': `${nome} confirmou`, onclick: () => registarConfirmou(ctx, m) }),
        botaoWhatsApp('Lembrar outra vez', linkPara(ctx, 'lembrete_segundo', m), {
          classe: classe(primario), 'aria-label': `Lembrar ${nome} outra vez no WhatsApp`, aoTocar: () => registarSegundoLembrete(ctx, m),
        }),
      ],
      momento: true,
    });
  } else if (fase === 'a_espera') {
    const ultima = l.segundoEm ?? l.enviadoEm;
    tarefas.push({
      titulo: 'À espera de resposta',
      detalhe: [`Lembrete ${diaNaFrase(ultima, agora)} às ${formatarHora(ultima)}.`],
      botoes: (primario) => [botao('Confirmou', {
        classe: classe(primario), iconeNome: 'visto', 'aria-label': `${nome} confirmou`, onclick: () => registarConfirmou(ctx, m),
      })],
      // Abre o mesmo lembrete outra vez, sem mudar nada, para quando a mensagem não seguiu.
      extra: h('div', { class: 'botoes botoes--esquerda' }, botaoWhatsApp('Lembrar outra vez', linkPara(ctx, l.segundoEm ? 'lembrete_segundo' : 'lembrete', m), {
        classe: 'botao--fantasma botao--pequeno', 'aria-label': `Abrir outra vez o lembrete de ${nome} no WhatsApp`,
      })),
      momento: true,
    });
  } else if (fase === 'cedo') {
    const dia = diaDoPrimeiroLembrete(m, regra);
    tarefas.push({
      titulo: `Lembrete ${diaNaFrase(dia, agora)}`,
      detalhe: ['Aparece no Hoje nesse dia. Se preferir, pode lembrar já.'],
      botoes: () => [botaoWhatsApp('Lembrar já', linkPara(ctx, 'lembrete', m), {
        classe: 'botao--secundario botao--pequeno', 'aria-label': `Lembrar ${nome} já, no WhatsApp`, aoTocar: () => registarLembrete(ctx, m),
      })],
      momento: false,
    });
  }
  return tarefas;
}

/** Marcação já fechada. O resultado está no estado da linha, aqui fica só o Reabrir. */
function fechada(ctx, m, cliente) {
  const p = negocioDe(ctx.loja.doc).palavras.marcacao;
  const a = p.genero === 'f' ? 'a' : 'o';
  if (!cliente) {
    return h('p', { class: 'ficha-nada' }, `Os dados da pessoa foram apagados e ${a} ${p.singular} fica só para os Números.`);
  }
  return h('div', { class: 'ficha-fechada' },
    h('p', { class: 'texto-secundario' }, `Se se enganou no resultado, pode reabrir ${a} ${p.singular}.`),
    h('div', { class: 'botoes botoes--esquerda' }, botao('Reabrir', {
      classe: 'botao--secundario', iconeNome: 'repor',
      onclick: () => ctx.mudar((d) => {
        const x = d.marcacoes.find((y) => y.id === m.id);
        if (x) { x.resultado = null; x.fechadaEm = null; }
        d.perdas = d.perdas.filter((p) => p.marcacaoId !== m.id);
      }, { texto: `${maiuscula(negocioDe(ctx.loja.doc).palavras.marcacao.singular)} de ${cliente.nome} ${concordar('reaberto', negocioDe(ctx.loja.doc).palavras.marcacao)}.`, destaque: m.id }),
    })));
}

/** Apagar passa por uma folha, porque tira a marcação da agenda e dos Números. */
async function pedirParaApagar(ctx, m, voltar) {
  const p = negocioDe(ctx.loja.doc).palavras.marcacao;
  const texto = [`Use só para ${p.genero === 'f' ? 'uma' : 'um'} ${p.singular} ${concordar('feito', p)} por engano. Sai da agenda e dos Números.`];
  if (!m.resultado) texto.push('Se a pessoa desmarcou, toque antes em Desmarcou, para a conta das faltas ficar certa.');
  const sim = await confirmar({ titulo: `Apagar ${p.genero === 'f' ? 'esta' : 'este'} ${p.singular}?`, texto, sim: 'Apagar', nao: 'Cancelar', perigo: true });
  if (!sim) return;
  if (apagarMarcacao(ctx, m)) ctx.navegar(voltar);
}
