// Autor: Fábio Daniel Araújo Oliveira
// Ficha da marcação. A cliente (vindas e faltas), o serviço, o dia e a hora, o preço,
// o sinal e o estado dele, e a linha do tempo. Ações Recebi o sinal, Lembrar o sinal,
// Libertar a hora, Lembrar, Confirmou, Desmarcou, Veio ou Faltou, Mudar dia e hora,
// Apagar marcação e Marcar a cliente como de confiança.

import {
  historicoCliente, formatarDia, formatarHora, formatarEuros, estadoLembrete, prazoDoSinal,
  formatarPrazo, sinalAtrasado, paraData,
} from '../../nucleo/index.js';
import { h, icone, botao, botaoWhatsApp } from '../dom.js';
import { cabecalhoCompacto, seccao, vazio } from './comum.js';
import {
  linkPara, registarRecebi, registarLembrete, registarConfirmou, fecharMarcacao, apagarMarcacao,
  botoesDeFecho, info,
} from '../acoes.js';
import { abrirDesmarcou, abrirMudarDiaHora } from '../nova.js';
import {
  linhaDoTempo, fimDaMarcacao, etiquetaDoSinal, etiquetaDoResultado, formatarDuracao, plural,
  telefoneParaMostrar, TEXTO_RESULTADO, resumoHistorico,
} from '../logica.js';
import { etiqueta } from '../dom.js';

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
      ajuda: 'Pode ter sido apagada, ou a cliente foi apagada com as marcações dela.',
      acoes: [h('a', { class: 'botao botao--primario', href: '#hoje' }, 'Voltar a Hoje')],
    })];
  }

  const cliente = loja.cliente(m.clienteId);
  const servico = loja.servico(m.servicoId);
  const hist = cliente ? historicoCliente(cliente.id, doc.marcacoes, doc.perdas) : null;
  const passou = fimDaMarcacao(m).getTime() <= agora.getTime();
  const futura = paraData(m.inicio).getTime() > agora.getTime();
  const nome = cliente?.nome ?? 'Cliente apagada';

  const corpo = h('div', { class: 'pilha' });

  // Cliente.
  const resumoCliente = hist ? resumoHistorico(hist) : '';
  const tel = telefoneParaMostrar(cliente?.telefone, ctx.demo);
  corpo.append(h('section', { class: 'ficha-cliente' },
    h('h2', { class: 'ficha-cliente__nome' }, nome),
    h('p', { class: 'texto-secundario' }, [resumoCliente, tel].filter(Boolean).join('. ')),
    cliente?.deConfianca ? h('div', { class: 'cartao-marcacao__estados' }, etiqueta({ classe: 'etiqueta--neutra', texto: 'De confiança, nunca paga sinal', icone: 'escudo' })) : null));

  // Marcação.
  const estados = [];
  const er = etiquetaDoResultado(m.resultado);
  if (er) estados.push(er);
  const es = m.resultado ? null : etiquetaDoSinal(m, doc.regra, agora);
  if (es) estados.push(es);
  let linhaSinal = 'Sem sinal';
  const valorSinal = formatarEuros(m.sinal.valorCent);
  if (m.sinal.estado === 'recebido' && !m.sinal.recebidoEm && !m.sinal.pedidoEm) {
    linhaSinal = `Sinal de ${valorSinal} já pago numa marcação desmarcada a tempo, descontado no dia`;
  } else if (m.sinal.estado === 'recebido' && m.resultado === 'desmarcou_a_tempo') {
    linhaSinal = `Sinal de ${valorSinal} recebido, fica para a próxima marcação`;
  } else if (m.sinal.estado === 'recebido' && (m.resultado === 'faltou' || m.resultado === 'desmarcou_tarde')) {
    linhaSinal = `Sinal de ${valorSinal} recebido, ficou retido`;
  } else if (m.sinal.estado === 'recebido' && m.resultado === 'libertada') {
    linhaSinal = `Sinal de ${valorSinal} recebido`;
  } else if (m.sinal.estado === 'pedido' && m.resultado) {
    linhaSinal = `Sinal de ${formatarEuros(m.sinal.valorCent)} pedido, não chegou`;
  } else if (m.sinal.estado === 'pedido') {
    const prazo = prazoDoSinal(m, doc.regra);
    linhaSinal = `Sinal de ${formatarEuros(m.sinal.valorCent)} pedido, com a descrição ${m.sinal.ref}${prazo ? `, prazo ${formatarPrazo(prazo, agora)}` : ''}`;
  } else if (m.sinal.estado === 'recebido') linhaSinal = `Sinal de ${formatarEuros(m.sinal.valorCent)} recebido, descontado no dia`;
  else if (m.sinal.estado === 'dispensado') linhaSinal = 'Sinal dispensado desta vez';
  else if (m.sinal.estado === 'devolvido') linhaSinal = `Sinal de ${formatarEuros(m.sinal.valorCent)} devolvido`;

  corpo.append(h('section', { class: 'cartao pilha pilha--apertada' },
    h('p', { class: 'ficha-servico' }, servico?.nome ?? 'Serviço'),
    info('calendario', formatarDia(m.inicio).replace(/^./, (c) => c.toUpperCase())),
    info('relogio', `${formatarHora(m.inicio)}, ${formatarDuracao(m.duracaoMin)}`),
    info('sinais', `${formatarEuros(m.precoCent)}. ${linhaSinal}`),
    estados.length ? h('div', { class: 'cartao-marcacao__estados' }, estados.map(etiqueta)) : null));

  // Ações principais, conforme o estado.
  const acoes = h('div', { class: 'pilha pilha--apertada' });
  if (!m.resultado) {
    if (m.sinal.estado === 'pedido') {
      acoes.append(h('div', { class: 'botoes' },
        botaoWhatsApp('Lembrar o sinal', linkPara(ctx, 'lembrete_sinal', m), { classe: 'botao--secundario' }),
        botao('Recebi o sinal', { classe: 'botao--primario', iconeNome: 'visto', onclick: () => registarRecebi(ctx, m) })));
    }
    if (passou) {
      acoes.append(h('div', { class: 'ficha-como-correu pilha pilha--apertada' }, seccao('Como correu'), botoesDeFecho(ctx, m)));
    } else {
      const lem = estadoLembrete(m);
      const linha = h('div', { class: 'botoes' });
      if (lem === 'por_lembrar') linha.append(botaoWhatsApp('Lembrar', linkPara(ctx, 'lembrete', m), { classe: 'botao--secundario', aoTocar: () => registarLembrete(ctx, m) }));
      if (lem !== 'confirmou') linha.append(botao('Confirmou', { classe: 'botao--secundario', iconeNome: 'visto', onclick: () => registarConfirmou(ctx, m) }));
      linha.append(botao('Desmarcou', { classe: 'botao--secundario', onclick: () => abrirDesmarcou(ctx, m) }));
      acoes.append(linha);
    }
    if (m.sinal.estado === 'pedido' || futura) {
      acoes.append(h('div', { class: 'botoes' },
        botao('Libertar a hora', { classe: 'botao--fantasma', iconeNome: 'libertar', onclick: () => fecharMarcacao(ctx, m, 'libertada') }),
        botao('Mudar dia e hora', { classe: 'botao--fantasma', iconeNome: 'calendario', onclick: () => abrirMudarDiaHora(ctx, m) })));
      acoes.append(h('p', { class: 'texto-legenda' }, 'Libertar a hora não conta como falta.'));
    }
  } else {
    // Sem cliente (foi apagada) a marcação já não pode voltar a ficar aberta.
    acoes.append(h('p', { class: 'texto-secundario' }, cliente
      ? `Já fechada, com o resultado ${TEXTO_RESULTADO[m.resultado]}. Se se enganou, toque em Reabrir.`
      : `Já fechada, com o resultado ${TEXTO_RESULTADO[m.resultado]}. A cliente foi apagada e a marcação fica só para os Números.`));
    if (cliente) acoes.append(h('div', { class: 'botoes' }, botao('Reabrir', {
      classe: 'botao--secundario', iconeNome: 'repor',
      onclick: () => ctx.mudar((d) => {
        const x = d.marcacoes.find((y) => y.id === m.id);
        if (x) { x.resultado = null; x.fechadaEm = null; }
        d.perdas = d.perdas.filter((p) => p.marcacaoId !== m.id);
      }, { texto: 'Marcação reaberta', destaque: m.id }),
    })));
  }
  corpo.append(acoes);

  // Linha do tempo.
  corpo.append(seccao('Linha do tempo'));
  corpo.append(h('ol', { class: 'linha-tempo', role: 'list' }, linhaDoTempo(m, agora).map((p) => h('li', {
    class: `linha-tempo__passo${p.feito ? ' linha-tempo__passo--feito' : ''}`,
  }, p.nome, h('span', { class: 'linha-tempo__quando' }, p.quando)))));

  // Cliente e marcação.
  const outras = h('div', { class: 'pilha pilha--apertada ficha-fim' });
  if (cliente) {
    const interruptor = h('input', { class: 'interruptor__controlo', type: 'checkbox', role: 'switch' });
    interruptor.checked = cliente.deConfianca;
    interruptor.addEventListener('change', () => {
      ctx.mudar((d) => {
        const c = d.clientes.find((x) => x.id === cliente.id);
        if (c) c.deConfianca = interruptor.checked;
      }, { texto: interruptor.checked ? `${nome} passa a ser de confiança` : `${nome} deixa de ser de confiança` });
    });
    outras.append(h('label', { class: 'interruptor' },
      h('span', { class: 'interruptor__texto' }, 'Cliente de confiança', h('small', {}, 'Nunca lhe é pedido sinal')),
      interruptor));
  }
  outras.append(h('div', { class: 'botoes' }, botao('Apagar marcação', {
    classe: 'botao--fantasma texto-erro', iconeNome: 'apagar',
    onclick: () => { apagarMarcacao(ctx, m); ctx.navegar(voltar); },
  })));
  if (sinalAtrasado(m, doc.regra, agora)) {
    corpo.prepend(h('div', { class: 'aviso aviso--atencao', role: 'status' },
      icone('relogio', 'aviso__icone'),
      h('div', { class: 'aviso__texto' },
        h('p', { class: 'aviso__titulo' }, 'Sinal atrasado'),
        h('p', {}, 'Passou o prazo. Pode lembrar a cliente ou libertar a hora.'))));
  }
  corpo.append(outras);

  return [cabecalhoCompacto('Marcação', voltar), corpo];
}
