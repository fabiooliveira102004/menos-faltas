// Autor: Fábio Daniel Araújo Oliveira
// Ficha da marcação. Quem marcou (vindas e faltas), a mesma linha que a dona tocou na Agenda
// (hora, serviço, dia e o estado em palavra), o que falta fazer com um só botão verde no passo
// do momento (Recebi, Lembrar, Confirmou), Desmarcou e Mudar dia e hora, a linha do tempo,
// De confiança e, no fim e com confirmação, Apagar marcação.

import {
  historicoCliente, formatarDia, formatarHora, formatarEuros, prazoDoSinal, formatarPrazo,
  sinalAtrasado, paraData, faseDoLembrete, diaDoPrimeiroLembrete, formatarDiaPerto,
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

const maiuscula = (t) => t.replace(/^./, (c) => c.toUpperCase());

export function ecraFicha(ctx, id) {
  const { loja } = ctx;
  const doc = loja.doc;
  const agora = ctx.agora();
  const m = loja.marcacao(id);
  const voltar = ctx.voltarPara ?? '#hoje';

  if (!m) {
    return [cabecalhoCompacto('Marcação', voltar), vazio({
      iconeNome: 'calendario',
      frase: 'Esta marcação já não existe',
      ajuda: 'Pode ter sido apagada, ou os dados da pessoa foram apagados com as marcações.',
      acoes: [h('a', { class: 'botao botao--primario', href: '#hoje' }, 'Voltar a Hoje')],
    })];
  }

  const cliente = loja.cliente(m.clienteId);
  const hist = cliente ? historicoCliente(cliente.id, doc.marcacoes, doc.perdas) : null;
  const futura = paraData(m.inicio).getTime() > agora.getTime();
  const nome = cliente?.nome ?? 'Dados apagados';

  const corpo = h('div', { class: 'pilha ficha' });

  // Quem marcou.
  const tel = telefoneParaMostrar(cliente?.telefone, ctx.demo);
  // O topo da ficha. Uma linha do Hoje cresce até aqui ao abrir (data-topo-ficha, movimento.css).
  corpo.append(h('section', { class: 'ficha-cliente', dataset: { topoFicha: 'cliente' } },
    h('h2', { class: 'ficha-cliente__nome' }, nome),
    h('p', { class: 'texto-secundario' }, [hist ? resumoHistorico(hist) : '', tel].filter(Boolean).join('. ')),
    cliente?.deConfianca ? h('p', { class: 'ficha-cliente__confianca' }, h('span', { class: 'estado estado--neutro' }, 'De confiança'), 'Nunca lhe é pedido adiantamento') : null));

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
        : h('p', { class: 'ficha-nada' }, 'Nada por fazer até à marcação.')));

    // Quando a pessoa pede para mudar. Antes de a marcação começar, nunca depois.
    if (futura) {
      corpo.append(h('div', { class: 'botoes ficha-mudar' },
        botao('Desmarcou', { classe: 'botao--secundario', onclick: () => abrirDesmarcou(ctx, m) }),
        botao('Mudar dia e hora', { classe: 'botao--secundario', onclick: () => abrirMudarDiaHora(ctx, m) })));
    }
  }

  // Linha do tempo.
  corpo.append(h('section', { class: 'ficha-grupo', 'aria-labelledby': 'ficha-tempo' },
    h('div', { class: 'grupo__topo' }, h('h2', { class: 'grupo__titulo', id: 'ficha-tempo' }, 'Linha do tempo')),
    h('ol', { class: 'linha-tempo', role: 'list' }, linhaDoTempo(m, agora).map((p) => h('li', {
      class: `linha-tempo__passo${p.feito ? ' linha-tempo__passo--feito' : ''}`,
    }, h('span', { class: 'linha-tempo__nome' }, p.nome), h('span', { class: 'linha-tempo__quando' }, p.quando))))));

  // A pessoa e a marcação, longe das ações de todos os dias.
  const fim = h('div', { class: 'ficha-fim' });
  if (cliente) {
    const interruptor = h('input', { class: 'interruptor__controlo', type: 'checkbox', role: 'switch' });
    interruptor.checked = cliente.deConfianca;
    interruptor.addEventListener('change', () => {
      ctx.mudar((d) => {
        const c = d.clientes.find((x) => x.id === cliente.id);
        if (c) c.deConfianca = interruptor.checked;
      }, { texto: interruptor.checked ? `${nome} passa a ser de confiança.` : `${nome} deixa de ser de confiança.` });
    });
    fim.append(h('label', { class: 'interruptor' },
      h('span', { class: 'interruptor__texto' }, 'De confiança', h('small', {}, 'Nunca lhe é pedido adiantamento')),
      interruptor));
  }
  fim.append(h('div', { class: 'ficha-apagar' },
    botao('Apagar marcação', { classe: 'botao--fantasma', iconeNome: 'apagar', onclick: () => pedirParaApagar(ctx, m, voltar) }),
    h('p', { class: 'texto-legenda' }, 'Para marcações feitas por engano. Sai também dos Números.')));
  corpo.append(fim);

  return [cabecalhoCompacto('Marcação', voltar), corpo];
}

/**
 * A linha da marcação, como na Agenda. Hora grande à esquerda, o serviço, o dia, a duração e
 * o preço, e à direita o mesmo estado que a Agenda mostra. Por baixo, a frase do adiantamento.
 */
function linhaDaMarcacao(ctx, m, agora) {
  const servico = ctx.loja.servico(m.servicoId);
  const estado = estadoNaAgenda(m, ctx.loja.doc.regra, agora);
  const passou = fimDaMarcacao(m).getTime() <= agora.getTime();
  const riscada = RESULTADOS_CANCELADOS.includes(m.resultado) || m.resultado === 'faltou';
  const destacado = ctx.destaque?.id === m.id;
  const sinal = fraseDoSinal(m);
  // Uma linha da Agenda cresce até aqui ao abrir, com a hora e o estado nos mesmos sítios.
  return h('section', { class: `ficha-linha${passou ? ' ficha-linha--passou' : ''}`, 'aria-label': 'Marcação', dataset: { topoFicha: 'linha' } },
    h('time', { class: 'ficha-linha__hora agenda-linha__hora', datetime: m.inicio }, formatarHora(m.inicio)),
    // O serviço e o estado lado a lado. Com letra grande o estado desce, sem partir palavras.
    h('div', { class: 'ficha-linha__topo' },
      h('p', { class: `ficha-linha__servico${riscada ? ' ficha-linha__servico--riscado' : ''}` }, servico?.nome ?? 'Serviço'),
      h('span', { class: `estado estado--${estado.tom}${destacado ? ' a-mudar' : ''}` }, estado.texto)),
    h('p', { class: 'ficha-linha__detalhe' },
      `${maiuscula(formatarDia(m.inicio).replace('-feira', ''))}, ${formatarDuracao(m.duracaoMin)}, ${formatarEuros(m.precoCent)}`),
    sinal ? h('p', { class: 'ficha-linha__sinal' }, sinal) : null);
}

/** A frase do adiantamento por baixo da linha. O adiantamento à espera fica nas tarefas, com o Recebi. */
export function fraseDoSinal(m) {
  const s = m.sinal ?? {};
  const valor = formatarEuros(s.valorCent ?? 0);
  if (s.estado === 'recebido' && !s.recebidoEm && !s.pedidoEm) return `Adiantamento de ${valor} já pago numa marcação desmarcada a tempo, a descontar no preço.`;
  if (s.estado === 'recebido' && m.resultado === 'desmarcou_a_tempo') return `Adiantamento de ${valor} recebido, fica para a próxima marcação.`;
  if (s.estado === 'recebido' && (m.resultado === 'faltou' || m.resultado === 'desmarcou_tarde')) return `Adiantamento de ${valor} recebido, ficou consigo.`;
  if (s.estado === 'recebido' && m.resultado) return `Adiantamento de ${valor} recebido.`;
  if (s.estado === 'recebido') return `Adiantamento de ${valor} recebido, a descontar no preço.`;
  if (s.estado === 'pedido') return m.resultado ? `Adiantamento de ${valor} pedido, não chegou.` : null;
  if (s.estado === 'dispensado') return 'Adiantamento dispensado desta vez.';
  if (s.estado === 'devolvido') return `Adiantamento de ${valor} devolvido.`;
  return 'Sem adiantamento.';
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
  const nome = ctx.loja.cliente(m.clienteId)?.nome ?? 'a pessoa';
  const classe = (primario) => (primario ? 'botao--primario' : 'botao--secundario');
  const tarefas = [];

  // Já começou. Pergunta-se como correu (durante a marcação também, para quem não apareceu).
  if (paraData(m.inicio).getTime() <= agora.getTime()) {
    const aDecorrer = fimDaMarcacao(m).getTime() > agora.getTime();
    tarefas.push({
      titulo: 'Veio ou faltou?',
      detalhe: [aDecorrer ? `Está a decorrer até às ${formatarHora(fimDaMarcacao(m))}.` : null],
      extra: botoesDeFecho(ctx, m),
      momento: true,
    });
  }

  // O adiantamento por receber.
  if (m.sinal?.estado === 'pedido') {
    const prazo = prazoDoSinal(m, regra);
    const atrasado = sinalAtrasado(m, regra, agora);
    const valor = formatarEuros(m.sinal.valorCent);
    tarefas.push({
      titulo: atrasado ? `Adiantamento de ${valor} atrasado` : `Adiantamento de ${valor} por receber`,
      detalhe: [
        atrasado
          ? `O prazo acabou ${formatarPrazo(prazo, agora)}.`
          : `Por MB WAY, até ${prazo ? formatarPrazo(prazo, agora) : 'à marcação'}.`,
        m.sinal.ref ? `Com a descrição ${m.sinal.ref}.` : null,
      ],
      botoes: (primario) => [
        botaoWhatsApp('Lembrar', linkPara(ctx, 'lembrete_sinal', m), { classe: 'botao--secundario', 'aria-label': `Lembrar o adiantamento a ${nome}` }),
        botao('Recebi', { classe: classe(primario), iconeNome: 'visto', 'aria-label': `Recebi o adiantamento de ${nome}`, onclick: () => registarRecebi(ctx, m) }),
      ],
      // Libertar a hora só quando o adiantamento passou do prazo. Antes disso, quem não pode vir desmarca.
      extra: atrasado ? h('div', { class: 'botoes botoes--esquerda' }, botao('Libertar a hora, o adiantamento não chegou', {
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
  if (!cliente) {
    return h('p', { class: 'ficha-nada' }, 'Os dados da pessoa foram apagados e a marcação fica só para os Números.');
  }
  return h('div', { class: 'ficha-fechada' },
    h('p', { class: 'texto-secundario' }, 'Se se enganou no resultado, pode reabrir a marcação.'),
    h('div', { class: 'botoes botoes--esquerda' }, botao('Reabrir', {
      classe: 'botao--secundario', iconeNome: 'repor',
      onclick: () => ctx.mudar((d) => {
        const x = d.marcacoes.find((y) => y.id === m.id);
        if (x) { x.resultado = null; x.fechadaEm = null; }
        d.perdas = d.perdas.filter((p) => p.marcacaoId !== m.id);
      }, { texto: `Marcação de ${cliente.nome} reaberta.`, destaque: m.id }),
    })));
}

/** Apagar passa por uma folha, porque tira a marcação da agenda e dos Números. */
async function pedirParaApagar(ctx, m, voltar) {
  const texto = ['Use só para uma marcação feita por engano. Sai da agenda e dos Números.'];
  if (!m.resultado) texto.push('Se a pessoa desmarcou, toque antes em Desmarcou, para a conta das faltas ficar certa.');
  const sim = await confirmar({ titulo: 'Apagar esta marcação?', texto, sim: 'Apagar', nao: 'Cancelar', perigo: true });
  if (!sim) return;
  if (apagarMarcacao(ctx, m)) ctx.navegar(voltar);
}
