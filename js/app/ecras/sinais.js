// Autor: Fábio Daniel Araújo Oliveira
// Ecrã Pré-pagamentos (a rota continua #sinais). As marcações à espera do pré-pagamento, em linhas
// como as da Agenda (hora e dia à esquerda, quem e serviço, o estado em palavra à direita), com o
// valor, a descrição do MB WAY e o prazo por baixo. Os atrasados ficam no topo, com Libertar a
// hora. Recebi e Lembrar (o pré-pagamento) em cada linha, e os que chegaram nesta visita ficam à
// vista com a mensagem de pré-pagamento recebido. O serviço leva o nome do preço e, com mais do
// que um sítio, onde é. O menu só traz este ecrã quando a regra pede pré-pagamento ou há algum por
// receber (mostrarPrePagamentos em negocio.js).

import { formatarEuros, formatarPrazo, formatarHora, formatarDiaPerto, primeiroNome, concordar } from '../../nucleo/index.js';
import { desenharVisto } from '../../../estilos/movimento.js';
import { h, icone, botao, botaoWhatsApp } from '../dom.js';
import { cabecalhoCompacto, vazio } from './comum.js';
import { linkPara, registarRecebi, fecharMarcacao } from '../acoes.js';
import { sinaisPendentes, semPartir, estadoNaAgenda, ESTADOS_DO_ADIANTAMENTO } from '../logica.js';
import { negocioDe, ajudaDosPrePagamentos, servicoComPreco, sitioDaLinha } from '../negocio.js';

const maiuscula = (t) => t.replace(/^./, (c) => c.toUpperCase());

/** "Amanhã", "Sexta" ou "15 dez", curto para caber por baixo da hora. */
export function diaPorBaixoDaHora(valor, agora) {
  const perto = formatarDiaPerto(valor, agora);
  const data = /^(\d+) de (\p{L}{3})/u.exec(perto);
  return data ? `${data[1]} ${data[2]}` : maiuscula(perto);
}

/**
 * O estado de uma linha dos Pré-pagamentos. É o da Agenda quando já fala do pré-pagamento, para as
 * duas dizerem o mesmo. Se não, Prazo passou (tinta cheia) ou Falta o MB WAY (com borda).
 */
export function estadoNosSinais(m, regra, agora, atrasado) {
  const daAgenda = estadoNaAgenda(m, regra, agora);
  const doAdiantamento = Object.values(ESTADOS_DO_ADIANTAMENTO).map((e) => e.texto);
  if (doAdiantamento.includes(daAgenda.texto)) return daAgenda;
  return { ...(atrasado ? ESTADOS_DO_ADIANTAMENTO.atrasado : ESTADOS_DO_ADIANTAMENTO.porPagar) };
}

export function ecraSinais(ctx) {
  const { loja } = ctx;
  const agora = ctx.agora();
  const regra = loja.doc.regra;
  const pendentes = sinaisPendentes(loja.doc.marcacoes, regra, agora);
  // Subecrã, aberto do Hoje (Pré-pagamentos, Ver todos) ou do menu.
  const partes = [cabecalhoCompacto('Pré-pagamentos', ctx.voltarPara ?? '#hoje')];
  const corpo = h('div', { class: 'pilha sinais' });
  partes.push(corpo);

  // Os que chegaram nesta visita ao ecrã ficam à vista, com a mensagem de pré-pagamento recebido.
  const recebidos = [...(ctx.recebidosAgora ?? [])]
    .map((id) => loja.marcacao(id))
    .filter((m) => m && m.sinal?.estado === 'recebido');
  if (recebidos.length) {
    const palavra = negocioDe(loja.doc).palavras.marcacao;
    corpo.append(grupo('sinais-recebidos', 'Recebidos agora', recebidos.length, recebidos.map((m) => {
      const nome = primeiroNome(loja.cliente(m.clienteId)?.nome) || 'a pessoa';
      const visto = h('span', { class: 'sinais-linha__visto' });
      if (ctx.destaque?.id === m.id && ctx.destaque.visto) requestAnimationFrame(() => desenharVisto(visto, { circulo: true }));
      else visto.append(icone('visto'));
      return linha(ctx, m, agora, {
        estado: { texto: 'Recebido', tom: 'bom' },
        detalhe: [h('span', { class: 'sinais-linha__recebido' }, visto, ` ${formatarEuros(m.sinal.valorCent)} recebidos, ${palavra.singular} ${concordar('confirmado', palavra)}`)],
        botoes: [botaoWhatsApp('Avisar que chegou', linkPara(ctx, 'sinal_recebido', m), {
          classe: 'botao--secundario botao--pequeno',
          'aria-label': `Enviar a ${nome} a mensagem de pré-pagamento recebido`,
        })],
      });
    })));
  }

  if (pendentes.length) {
    const linhaPendente = ({ marcacao: m, prazo, atrasado }) => {
      const nome = primeiroNome(loja.cliente(m.clienteId)?.nome) || 'a pessoa';
      const quando = prazo ? formatarPrazo(prazo, agora) : 'à marcação';
      return linha(ctx, m, agora, {
        estado: estadoNosSinais(m, regra, agora, atrasado),
        detalhe: [
          [h('strong', {}, formatarEuros(m.sinal.valorCent)), atrasado ? ` por MB WAY, o prazo acabou ${quando}` : ` por MB WAY, até ${quando}`],
          m.sinal.ref ? ['Descrição ', h('span', { class: 'sem-partir' }, semPartir(m.sinal.ref))] : null,
        ],
        botoes: [
          botaoWhatsApp('Lembrar', linkPara(ctx, 'lembrete_sinal', m), { classe: 'botao--secundario botao--pequeno', 'aria-label': `Lembrar o pré-pagamento a ${nome}` }),
          botao('Recebi', {
            classe: 'botao--secundario botao--pequeno', 'aria-label': `Recebi o pré-pagamento de ${nome}`,
            onclick: () => {
              ctx.recebidosAgora = new Set([...(ctx.recebidosAgora ?? []), m.id]);
              registarRecebi(ctx, m);
            },
          }),
        ],
        // Libertar a hora só quando o prazo do pré-pagamento já passou.
        extra: atrasado ? botao('Libertar a hora', {
          classe: 'botao--fantasma botao--pequeno sinais-linha__libertar', iconeNome: 'libertar',
          'aria-label': `Libertar a hora de ${nome}, o pré-pagamento não chegou`, onclick: () => fecharMarcacao(ctx, m, 'libertada'),
        }) : null,
      });
    };
    const atrasados = pendentes.filter((p) => p.atrasado);
    const noPrazo = pendentes.filter((p) => !p.atrasado);
    if (atrasados.length) corpo.append(grupo('sinais-atrasados', 'Atrasados', atrasados.length, atrasados.map(linhaPendente)));
    if (noPrazo.length) corpo.append(grupo('sinais-prazo', 'No prazo', noPrazo.length, noPrazo.map(linhaPendente)));
  } else if (!recebidos.length) {
    corpo.append(vazio({
      iconeNome: 'sinais',
      frase: 'Não há pré-pagamentos à espera',
      ajuda: ajudaDosPrePagamentos(regra, negocioDe(loja.doc)),
      acoes: [botao(negocioDe(loja.doc).textos.nova, { classe: 'botao--primario', iconeNome: 'mais', onclick: () => ctx.abrirNova() })],
    }));
  }
  return partes;
}

/**
 * Um grupo, com o título na letra do quadro, o contador em palheta logo a seguir (a mesma peça
 * dos títulos de secção, seccao-titulo__conta) e o filete por baixo. O leitor de ecrã ouve
 * o contador por extenso.
 */
function grupo(id, titulo, conta, linhas) {
  return h('section', { class: 'grupo', 'aria-labelledby': id },
    h('div', { class: 'grupo__topo' },
      h('h2', { class: 'grupo__titulo', id }, titulo,
        h('span', { class: 'seccao-titulo__conta', 'aria-hidden': 'true' }, String(conta)),
        h('span', { class: 'so-leitor' }, `, ${conta} ${conta === 1 ? 'pré-pagamento' : 'pré-pagamentos'}`))),
    h('ul', { class: 'sinais-lista lista-escada', role: 'list' }, linhas));
}

/**
 * Uma linha dos Pré-pagamentos. A hora e o dia à esquerda, o nome (que abre a ficha) e o estado na
 * primeira linha, o serviço e o detalhe por baixo, e os botões no fim.
 */
function linha(ctx, m, agora, { estado, detalhe = [], botoes = [], extra = null }) {
  const cliente = ctx.loja.cliente(m.clienteId);
  const servico = ctx.loja.servico(m.servicoId);
  const destacado = ctx.destaque?.id === m.id;
  return h('li', { class: 'sinais-linha', dataset: { id: m.id } },
    h('p', { class: 'sinais-linha__quando' },
      h('time', { class: 'sinais-linha__hora agenda-linha__hora', datetime: m.inicio }, formatarHora(m.inicio)),
      h('span', { class: 'sinais-linha__dia' }, diaPorBaixoDaHora(m.inicio, agora))),
    // O nome e o estado lado a lado. Com letra grande o estado desce, sem partir o nome.
    h('div', { class: 'sinais-linha__topo' },
      h('a', { class: 'sinais-linha__nome', href: `#ficha/${encodeURIComponent(m.id)}` }, cliente?.nome ?? 'Dados apagados'),
      h('span', { class: `estado estado--${estado.tom}${destacado ? ' a-mudar' : ''}` }, estado.texto)),
    h('div', { class: 'sinais-linha__detalhe' },
      h('p', { class: 'sinais-linha__servico' },
        [servico ? servicoComPreco(servico, m) : 'Serviço', formatarEuros(m.precoCent), sitioDaLinha(m, ctx.loja.doc.espaco)].filter(Boolean).join(', ')),
      detalhe.filter(Boolean).map((d) => h('p', { class: 'sinais-linha__sinal' }, d))),
    botoes.length ? h('div', { class: 'sinais-linha__botoes' }, botoes) : null,
    extra);
}
