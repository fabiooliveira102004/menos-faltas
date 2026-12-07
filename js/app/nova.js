// Autor: Fábio Daniel Araújo Oliveira
// As folhas que mexem em marcações e faltas. Nova marcação (quem marca, serviço, dia e hora,
// a decisão do sinal em letra grande e a mensagem que vai sair), Registar falta,
// Mudar dia e hora, e Desmarcou (a app vê pela regra se foi a tempo e propõe a resposta).
// Quando a hora proposta muda sozinha, o valor novo chega a desvanecer, e os avisos que vão e
// vêm (outra marcação à mesma hora, prazo curto) entram e saem como os erros dos campos.

import {
  hoje, amanha, proximoSabado, dataDeLisboa, diaLisboa, horaLisboa, isoLisboa, formatarDiaCurto,
  formatarDia, formatarHora, formatarEuros, criarCliente, criarMarcacao, perdaRapida,
  variaveisPorPreencher, preencher, linkWhatsApp,
  historicoCliente, resultadoDaDesmarcacao, chaveDaDesmarcacao, calcularPerda, horasEntre,
  primeiroNome, DIAS_DA_SEMANA, partesLisboa, prazoCurto, prazoDoSinal, formatarPrazo, tipoDeNegocio,
} from '../nucleo/index.js';
import { h, icone, campo, escolhas, valorEscolhido, limpar, botao } from './dom.js';
import { criarFolha, lerToken } from './folhas.js';
import {
  procurarClientes, validarTelefoneCliente, partesDaMensagem, telefoneParaMostrar, destinoWhatsApp,
  centimosDeTexto, textoDeCentimos, horaProposta, plural, resumoHistorico, refDaMarcacao,
  clientePeloNome, marcacoesSobrepostas, fimDaMarcacao, semPartir, paraLer,
} from './logica.js';
import {
  decisaoPara, fecharMarcacao, mensagemDa, modeloDa, valoresDa, semSinalSeguinte,
} from './acoes.js';

// Variáveis curtas que nunca se partem ao meio no fim da linha ("10 €", "912 345 678", "Carla 7 dez").
const SEM_PARTIR = new Set(['adiantamento', 'sinal', 'mbway', 'ref', 'hora', 'horas']);

/** Pré-visualização de uma mensagem com as variáveis destacadas. */
export function previaDaMensagem(modelo, valores) {
  const p = h('p', { class: 'mensagem-previa' });
  let anterior = null;
  for (const parte of partesDaMensagem(modelo, valores)) {
    if (parte.variavel) {
      const classes = ['mensagem-previa__variavel'];
      if (parte.emFalta) classes.push('mensagem-previa__variavel--em-falta');
      if (SEM_PARTIR.has(parte.nome) && parte.texto.length <= 16) classes.push('mensagem-previa__variavel--inteira');
      p.append(h('span', { class: classes.join(' ') }, parte.texto));
    } else {
      // "{adiantamento} €" e "{horas} horas": a unidade fica na mesma linha que o número.
      // "MB WAY" e "devolvo-o" também nunca se partem ao meio.
      const texto = paraLer(parte.texto);
      p.append(anterior?.variavel ? texto.replace(/^ (€|%|h\b|horas\b)/, '\u00a0$1') : texto);
    }
    anterior = parte;
  }
  return p;
}

const DIA_VALIDO = /^\d{4}-\d{2}-\d{2}$/;
const HORA_VALIDA = /^\d{2}:\d{2}$/;
const maiuscula = (t) => t.replace(/^./, (c) => c.toUpperCase());

/** Põe um grupo de escolhas em grelha de duas colunas, como os dias. */
function emGrelha(grupo) {
  grupo.classList.add('escolhas--grelha');
  return grupo;
}

// Nome curto de um dia para os atalhos, "sábado, 12".
function diaCurto(dia) {
  const p = partesLisboa(dataDeLisboa(dia, '12:00'));
  return `${DIAS_DA_SEMANA[p.diaSemana].replace('-feira', '')}, ${p.dia}`;
}

/**
 * O dia e as horas como ficam na agenda, "Quarta, 9 de dezembro, das 12h00 às 13h00".
 * Sem hora, só o dia. Sem dia, nada.
 * @param {string} dia AAAA-MM-DD
 * @param {string} hora HH:MM
 * @param {number} duracaoMin
 */
export function textoDoHorario(dia, hora, duracaoMin) {
  if (!DIA_VALIDO.test(dia || '')) return '';
  const meioDia = dataDeLisboa(dia, '12:00');
  const textoDia = `${maiuscula(diaCurto(dia).split(',')[0])}, ${formatarDiaCurto(meioDia)}`;
  if (!HORA_VALIDA.test(hora || '')) return textoDia;
  const inicio = dataDeLisboa(dia, hora);
  const fim = new Date(inicio.getTime() + (duracaoMin || 0) * 60000);
  return `${textoDia}, das ${formatarHora(inicio)} às ${formatarHora(fim)}`;
}

/**
 * Os atalhos de dia das folhas, numa grelha de dois por dois. Hoje, Amanhã, um terceiro dia
 * e Outro dia. O terceiro é o dia pedido (o da Agenda ou o da marcação) quando vem depois de
 * amanhã, senão o próximo sábado. Se o sábado for amanhã, ficam só três.
 * @param {Date} agora
 * @param {string|null} [diaPedido] AAAA-MM-DD
 * @returns {{valor:string, texto:string}[]}
 */
export function atalhosDeDia(agora, diaPedido = null) {
  const diaHoje = hoje(agora);
  const diaAmanha = amanha(agora);
  const lista = [{ valor: diaHoje, texto: 'Hoje' }, { valor: diaAmanha, texto: 'Amanhã' }];
  const terceiro = DIA_VALIDO.test(diaPedido || '') && diaPedido > diaAmanha ? diaPedido : proximoSabado(agora);
  if (terceiro !== diaAmanha) lista.push({ valor: terceiro, texto: maiuscula(diaCurto(terceiro)) });
  lista.push({ valor: 'outro', texto: 'Outro dia' });
  return lista;
}

/**
 * O dia com que a Nova marcação abre. O dia pedido, se ainda não passou, senão amanhã.
 * @param {Date} agora
 * @param {string|null} diaPedido
 */
export function diaInicialDaNova(agora, diaPedido = null) {
  if (DIA_VALIDO.test(diaPedido || '') && diaPedido >= hoje(agora)) return diaPedido;
  return amanha(agora);
}

/**
 * A hora que a folha propõe para um dia. Pergunta a horaProposta da lógica com as marcações e a
 * duração do serviço (as versões novas devolvem a primeira hora livre, as antigas ignoram-nas).
 * Se a resposta não for uma hora, fica a reserva.
 * @param {(dia:string, agora:Date, opcoes:object) => string} proposta
 * @param {string} dia
 * @param {Date} agora
 * @param {{marcacoes:object[], duracaoMin:number, ignorarId?:string}} opcoes
 * @param {string} [reserva]
 */
export function horaParaODia(proposta, dia, agora, opcoes, reserva = '10:00') {
  if (!DIA_VALIDO.test(dia || '')) return reserva;
  const hora = proposta(dia, agora, opcoes);
  return HORA_VALIDA.test(hora || '') ? hora : reserva;
}

/**
 * O aviso de outra marcação à mesma hora, em texto. Sem o nome de ninguém no feminino.
 * @param {object[]} sobrepostas as marcações que se cruzam, por hora
 * @param {(id:string) => object|null} clientePorId
 * @returns {{titulo:string, texto:string}|null}
 */
export function textoDaSobreposicao(sobrepostas, clientePorId) {
  if (!sobrepostas.length) return null;
  const o = sobrepostas[0];
  const nome = clientePorId(o.clienteId)?.nome?.trim();
  const horas = `das ${formatarHora(o.inicio)} às ${formatarHora(fimDaMarcacao(o))}`;
  const quem = nome ? `${nome}, ${horas}` : maiuscula(`outra marcação, ${horas}`);
  const mais = sobrepostas.length > 1 ? `, e mais ${plural(sobrepostas.length - 1, 'marcação', 'marcações')}` : '';
  return { titulo: 'Já tem marcação a essa hora', texto: `${quem}${mais}. Pode gravar na mesma, se for de propósito.` };
}

/**
 * Diz se a hora proposta mudou sozinha e merece o desvanecimento. Só quando a dona ainda não lhe
 * mexeu e o valor é outro, nunca na primeira vez.
 * @param {string} antes
 * @param {string} depois
 * @param {boolean} horaMexida
 */
export function horaMudouSozinha(antes, depois, horaMexida) {
  return !horaMexida && Boolean(antes) && Boolean(depois) && antes !== depois;
}

// O valor novo chega com um desvanecimento curto, para a dona ver que mudou. Só opacidade, por
// isso fica também com menos movimento.
function assinalarMudanca(el) {
  if (typeof el.animate !== 'function') return;
  el.animate([{ opacity: 0.2 }, { opacity: 1 }], {
    duration: 200,
    easing: lerToken('--curva-saida', 'cubic-bezier(0.16, 1, 0.3, 1)'),
  });
}

/** Liga um aviso de sobreposição ao texto que lhe cabe, ou esconde-o. */
function mostrarSobreposicao(aviso, texto) {
  aviso.hidden = !texto;
  if (!texto || aviso.dataset.texto === `${texto.titulo}|${texto.texto}`) return;
  aviso.dataset.texto = `${texto.titulo}|${texto.texto}`;
  limpar(aviso).append(icone('relogio', 'aviso__icone'), h('div', { class: 'aviso__texto' },
    h('p', { class: 'aviso__titulo' }, texto.titulo),
    h('p', {}, texto.texto)));
}

/**
 * Os atalhos de dia em grelha, com o campo de data que aparece em Outro dia.
 * @returns {{grupo:HTMLElement, outro:{el:HTMLElement, entrada:HTMLInputElement, mostrarErro:Function}, dia:() => string, aoMudar:(f:Function) => void}}
 */
function escolherDia({ nome, agora, diaPedido, diaInicial }) {
  const atalhos = atalhosDeDia(agora, diaPedido);
  const inicial = atalhos.some((a) => a.valor === diaInicial) ? diaInicial : 'outro';
  const ouvintes = [];
  const avisar = () => { for (const f of ouvintes) f(); };
  const grupo = emGrelha(escolhas({
    rotulo: 'Dia', nome, valor: inicial, opcoes: atalhos,
    aoMudar: (v) => { if (v === 'outro') limparOutro(); mostrarOutro(); avisar(); },
  }));
  const outro = campo({ rotulo: 'Escolha o dia', tipo: 'date', valor: diaInicial, atributos: { min: hoje(agora) } });
  outro.entrada.addEventListener('input', () => { outro.mostrarErro(null); avisar(); });
  function mostrarOutro() { outro.el.hidden = valorEscolhido(grupo, nome) !== 'outro'; }
  // Um dia que já tem atalho não é outro dia. O campo fica vazio, à espera do calendário.
  function limparOutro() {
    if (atalhos.some((a) => a.valor === outro.entrada.value)) outro.entrada.value = '';
  }
  mostrarOutro();

  // Tocar em Outro dia abre logo o calendário. As setas do teclado (detail 0) só mudam a escolha.
  grupo.querySelector('input[value="outro"]').addEventListener('click', (e) => {
    if (e.detail === 0) return;
    limparOutro();
    outro.el.hidden = false;
    outro.entrada.focus();
    try { outro.entrada.showPicker?.(); } catch { /* sem calendário à mão, fica o campo com o foco */ }
  });
  return {
    grupo,
    outro,
    dia: () => {
      const atalho = valorEscolhido(grupo, nome);
      return atalho === 'outro' ? outro.entrada.value : atalho;
    },
    aoMudar: (f) => ouvintes.push(f),
  };
}

/* ---------------------------------------------------------
   Nova marcação
   --------------------------------------------------------- */

/**
 * Abre a folha Nova marcação.
 * @param {object} ctx
 * @param {{dia?:string}} [opcoes] dia já escolhido (a Agenda abre com o dia que está a ver, os outros com amanhã)
 */
export function abrirNovaMarcacao(ctx, { dia = null } = {}) {
  const { loja } = ctx;
  const agora = ctx.agora();
  const servicos = loja.servicosAtivos();

  if (!servicos.length) {
    criarFolha({
      titulo: 'Nova marcação',
      corpo: [h('div', { class: 'vazio' },
        h('p', { class: 'vazio__frase' }, 'Ainda não há serviços'),
        h('p', { class: 'vazio__ajuda' }, 'Acrescente os serviços e os preços nas Definições. Depois cada marcação faz-se em poucos toques.'),
        h('a', { class: 'botao botao--primario', href: '#definicoes', 'data-fechar-folha': true }, 'Abrir as Definições'))],
    });
    return;
  }

  const refs = loja.doc.marcacoes.map((m) => m.sinal?.ref).filter(Boolean);
  let selecionada = null; // pessoa já registada, escolhida nas sugestões
  // A palavra do negócio para quem marca (Cliente, Paciente, Aluno), só no rótulo do campo.
  const pessoa = tipoDeNegocio(loja.doc.regra?.tipo).pessoa;

  // Quem marca.
  const fNome = campo({ rotulo: maiuscula(pessoa.singular), prefixoIcone: 'procurar', atributos: { autocomplete: 'off', placeholder: 'Nome ou telemóvel', enterkeyhint: 'next', autocapitalize: 'words' } });
  const sugestoes = h('ul', { class: 'sugestoes', role: 'list', hidden: true, 'aria-label': 'Pessoas encontradas' });
  const fTelefone = campo({ rotulo: 'Telemóvel', tipo: 'tel', opcional: true, atributos: { inputmode: 'tel', autocomplete: 'off', placeholder: '912 345 678' }, ajuda: ctx.demo ? 'Na demonstração, as mensagens vão para o seu número, que se põe na faixa do topo.' : 'Para abrir a conversa certa no WhatsApp.' });
  const infoCliente = h('p', { class: 'texto-secundario info-cliente', hidden: true });

  // Serviço, numa lista com o preço em coluna à direita.
  const fServico = escolhas({
    rotulo: 'Serviço', nome: 'nova-servico', valor: servicos[0].id,
    opcoes: servicos.map((s) => ({ valor: s.id, texto: s.nome, extra: formatarEuros(s.precoCent) })),
    aoMudar: () => { proporHora(); atualizar(); },
  });
  fServico.classList.add('escolhas--servicos');

  // Dia e hora. A hora proposta acompanha o dia e o serviço até a dona lhe mexer.
  const diaInicial = diaInicialDaNova(agora, dia);
  const fDia = escolherDia({ nome: 'nova-dia', agora, diaPedido: dia, diaInicial });
  fDia.aoMudar(() => { proporHora(); atualizar(); });
  let horaMexida = false;
  const fHora = campo({
    rotulo: 'Hora', tipo: 'time', ajuda: ' ', atributos: { step: 900 },
    valor: horaParaODia(horaProposta, diaInicial, agora, { marcacoes: loja.doc.marcacoes, duracaoMin: servicos[0].duracaoMin }),
  });
  const ajudaHora = fHora.el.querySelector('.campo__ajuda');
  const avisoSobreposta = h('div', { class: 'aviso aviso--atencao aviso--vivo', role: 'status', hidden: true });
  const avisoPrazo = h('div', { class: 'aviso aviso--atencao aviso--prazo-curto aviso--vivo', role: 'status', hidden: true });

  function proporHora() {
    const d = fDia.dia();
    if (horaMexida || !DIA_VALIDO.test(d || '')) return;
    const servico = loja.servico(valorEscolhido(fServico, 'nova-servico'));
    const antes = fHora.entrada.value;
    fHora.entrada.value = horaParaODia(horaProposta, d, ctx.agora(), { marcacoes: loja.doc.marcacoes, duracaoMin: servico?.duracaoMin ?? 60 }, antes);
    if (horaMudouSozinha(antes, fHora.entrada.value, horaMexida)) assinalarMudanca(fHora.entrada);
  }

  // Decisão e mensagem.
  const decisaoEl = h('div', { class: 'decisao', 'aria-live': 'polite' });
  const dispensar = h('input', { class: 'interruptor__controlo', type: 'checkbox', role: 'switch' });
  const fDispensar = h('label', { class: 'interruptor' },
    h('span', { class: 'interruptor__texto' }, 'Sem adiantamento desta\u00a0vez', h('small', {}, 'A regra continua igual para as próximas')),
    dispensar);
  dispensar.addEventListener('change', atualizar);
  const previaCaixa = h('div', { class: 'pilha pilha--apertada' });
  const avisoFalta = h('p', { class: 'campo__ajuda aviso-falta', hidden: true });

  const enviar = h('a', { class: 'botao botao--primario', href: '#', target: '_blank', rel: 'noopener noreferrer' }, icone('mensagem'), 'Confirmar no WhatsApp');
  const guardar = botao('Gravar sem mensagem', { classe: 'botao--secundario' });

  const { fechar } = criarFolha({
    titulo: 'Nova marcação',
    classe: 'folha--nova',
    foco: fNome.entrada,
    corpo: [
      h('div', { class: 'pilha pilha--apertada' }, fNome.el, sugestoes, infoCliente),
      fTelefone.el,
      fServico,
      fDia.grupo,
      fDia.outro.el,
      fHora.el,
      avisoSobreposta,
      decisaoEl,
      avisoPrazo,
      fDispensar,
      previaCaixa,
      avisoFalta,
    ],
    rodape: [guardar, enviar],
  });

  // Procura enquanto escreve.
  fNome.entrada.addEventListener('input', () => {
    if (selecionada && fNome.entrada.value !== selecionada.nome) {
      selecionada = null;
      fTelefone.entrada.readOnly = false;
      fTelefone.entrada.value = '';
    }
    const texto = fNome.entrada.value;
    // Se escreveu um número, passa-o para o campo do telemóvel.
    if (/^[\d\s+]{9,}$/.test(texto.trim()) && !fTelefone.entrada.value) {
      fTelefone.entrada.value = texto.trim();
    }
    mostrarSugestoes(procurarClientes(loja.doc.clientes, texto));
    fNome.mostrarErro(null);
    atualizar();
  });
  fTelefone.entrada.addEventListener('input', () => {
    fTelefone.mostrarErro(null);
    if (!selecionada && fTelefone.entrada.value.replace(/\D/g, '').length >= 3) {
      mostrarSugestoes(procurarClientes(loja.doc.clientes, fTelefone.entrada.value));
    }
    atualizar();
  });
  fHora.entrada.addEventListener('input', () => { horaMexida = true; fHora.mostrarErro(null); atualizar(); });

  function mostrarSugestoes(lista) {
    limpar(sugestoes);
    const filtrada = lista.filter((c) => c !== selecionada);
    sugestoes.hidden = filtrada.length === 0;
    for (const c of filtrada) {
      const tel = telefoneParaMostrar(c.telefone, ctx.demo);
      sugestoes.append(h('li', {}, h('button', { type: 'button', class: 'sugestao', onclick: () => escolher(c) },
        icone('cliente', 'icone--medio'),
        h('span', { class: 'sugestao__texto' }, c.nome, tel ? h('small', {}, tel) : null))));
    }
  }

  function escolher(c) {
    selecionada = c;
    fNome.entrada.value = c.nome;
    fTelefone.entrada.value = telefoneParaMostrar(c.telefone, ctx.demo);
    fTelefone.entrada.readOnly = true; // o telemóvel de quem já está na app muda-se na ficha
    sugestoes.hidden = true;
    atualizar();
    fHora.entrada.focus({ preventScroll: true });
  }

  // Monta a marcação a partir do formulário. Devolve também os erros.
  function rascunho() {
    const erros = {};
    const servico = loja.servico(valorEscolhido(fServico, 'nova-servico'));
    const nome = fNome.entrada.value.trim();
    if (!nome) erros.nome = 'Escreva o nome.';
    let telefone = selecionada?.telefone ?? '';
    if (!selecionada) {
      const t = validarTelefoneCliente(fTelefone.entrada.value);
      if (!t.ok) erros.telefone = t.erro;
      telefone = t.telefone;
    }
    // Uma pessoa nova com o telemóvel de outra que já existe é a mesma pessoa.
    const mesma = !selecionada && telefone ? loja.doc.clientes.find((c) => c.telefone === telefone) : null;
    // E o nome escrito por inteiro, sem tocar na sugestão, também (se o telemóvel não disser outra coisa).
    const peloNome = !selecionada && !mesma ? clientePeloNome(loja.doc.clientes, nome) : null;
    const mesmoNome = peloNome && (!telefone || !peloNome.telefone || peloNome.telefone === telefone) ? peloNome : null;
    const cliente = selecionada ?? mesma ?? mesmoNome ?? { id: null, nome, telefone, deConfianca: false };

    const d = fDia.dia();
    const hora = fHora.entrada.value;
    let inicio = null;
    if (!DIA_VALIDO.test(d || '')) erros.dia = 'Escolha o dia.';
    if (!HORA_VALIDA.test(hora || '')) erros.hora = 'Escolha a hora.';
    if (!erros.dia && !erros.hora) {
      inicio = dataDeLisboa(d, hora);
      if (inicio.getTime() < ctx.agora().getTime()) erros.hora = 'Essa hora já passou. Escolha outra hora, ou use Registar falta para uma falta antiga.';
    }

    const decisao = decisaoPara(ctx, cliente.id ? cliente : null, servico, inicio);
    const dispensado = decisao.pedir && dispensar.checked;
    const ref = inicio ? refDaMarcacao(cliente.nome, inicio, refs) : null;
    const t = decisao.transitado?.sinal;
    const sinal = t
      // O sinal pago na marcação desmarcada passa para esta. Sem data de receção, para não contar duas vezes.
      ? { estado: 'recebido', valorCent: t.valorCent, pedidoEm: null, recebidoEm: null, ref: t.ref }
      : !decisao.pedir
        ? { estado: 'nao_pedido', valorCent: 0, pedidoEm: null, recebidoEm: null, ref: null }
        : dispensado
          ? { estado: 'dispensado', valorCent: decisao.valorCent, pedidoEm: null, recebidoEm: null, ref: null }
          : { estado: 'pedido', valorCent: decisao.valorCent, pedidoEm: isoLisboa(ctx.agora()), recebidoEm: null, ref };
    const marcacao = inicio
      ? { inicio: isoLisboa(inicio), duracaoMin: servico.duracaoMin, precoCent: servico.precoCent, sinal, servicoId: servico.id }
      : null;
    const chave = sinal.estado === 'pedido' ? 'confirmacao_sinal' : 'confirmacao';
    return { erros, servico, cliente, nome, telefone, decisao, sinal, marcacao, chave, inicio, dia: d, hora };
  }

  function atualizar() {
    const r = rascunho();
    const doc = loja.doc;

    // O que a app sabe de quem marca.
    const conhecida = r.cliente.id ? r.cliente : null;
    if (conhecida) {
      const hist = historicoCliente(conhecida.id, doc.marcacoes, doc.perdas);
      const jaRegistada = !selecionada ? 'Já está na app. ' : '';
      infoCliente.textContent = `${jaRegistada}${conhecida.deConfianca ? 'De confiança. ' : ''}${resumoHistorico(hist)}.`;
      infoCliente.hidden = false;
    } else {
      infoCliente.hidden = !r.nome;
      infoCliente.textContent = r.nome ? 'Primeira vez. Fica na app ao gravar.' : '';
    }

    // Decisão em letra grande.
    const [oQue, ...porque] = r.decisao.texto.split(', ');
    const textoOQue = r.sinal.estado === 'dispensado' ? 'Adiantamento dispensado desta vez' : oQue;
    const textoPorque = porque.join(', ').replace(/^./, (c) => c.toUpperCase());
    // Só se troca quando muda, para o leitor de ecrã não repetir a cada letra.
    if (decisaoEl.dataset.texto !== `${textoOQue}|${textoPorque}`) {
      decisaoEl.dataset.texto = `${textoOQue}|${textoPorque}`;
      limpar(decisaoEl).append(
        h('p', { class: 'decisao__o-que' }, textoOQue),
        h('p', { class: 'decisao__porque' }, textoPorque),
      );
    }
    fDispensar.hidden = !r.decisao.pedir;

    // Prazo do sinal curto (marcação perto, ou o prazo puxado para a noite anterior), em letra grande.
    const curto = r.sinal.estado === 'pedido' && r.marcacao && prazoCurto(r.marcacao, doc.regra);
    const textoPrazo = curto ? `O adiantamento tem de chegar até ${formatarPrazo(prazoDoSinal(r.marcacao, doc.regra), ctx.agora())}.` : '';
    avisoPrazo.hidden = !curto;
    if (curto && avisoPrazo.dataset.texto !== textoPrazo) {
      avisoPrazo.dataset.texto = textoPrazo;
      limpar(avisoPrazo).append(icone('relogio', 'aviso__icone'), h('div', { class: 'aviso__texto' },
        h('p', { class: 'aviso__titulo' }, 'O prazo do adiantamento é curto'),
        h('p', {}, `${textoPrazo} Peça-lhe que o envie logo.`)));
    }

    // A hora que já passou avisa-se logo, sem esperar pelo Gravar.
    if (r.erros.hora?.startsWith('Essa hora')) fHora.mostrarErro(r.erros.hora);
    else if (!r.erros.hora) fHora.mostrarErro(null);

    // O dia e as horas como ficam na agenda, "Quarta, 9 de dezembro, das 12h00 às 13h00".
    ajudaHora.textContent = textoDoHorario(r.dia, r.hora, r.servico.duracaoMin);

    // Outra marcação à mesma hora.
    const sobrepostas = r.inicio ? marcacoesSobrepostas(doc.marcacoes, r.inicio, r.servico.duracaoMin) : [];
    mostrarSobreposicao(avisoSobreposta, textoDaSobreposicao(sobrepostas, (id) => loja.cliente(id)));

    // Mensagem que vai sair, só depois de haver nome, para não mostrar as chavetas.
    // Sem dia ou sem hora ainda não há prazo do sinal, por isso o pedido fica sem data.
    const contexto = {
      marcacao: r.marcacao ?? { inicio: null, precoCent: r.servico.precoCent, sinal: { ...r.sinal, pedidoEm: null } },
      cliente: { nome: r.cliente.id ? r.cliente.nome : r.nome },
      servico: r.servico,
      espaco: doc.espaco,
      regra: doc.regra,
    };
    const valores = valoresDa(ctx, contexto);
    const modelo = modeloDa(ctx, r.chave, { marcacao: contexto.marcacao, cliente: r.cliente });
    limpar(previaCaixa).append(h('p', { class: 'campo__rotulo' }, 'Mensagem que vai sair'), r.nome
      ? previaDaMensagem(modelo, valores)
      : h('p', { class: 'texto-legenda' }, 'Aparece quando escrever o nome.'));

    const texto = preencher(modelo, valores);
    const emFalta = variaveisPorPreencher(texto).filter((v) => v !== 'nome' && v !== 'dia' && v !== 'hora');
    if (emFalta.includes('mbway')) {
      avisoFalta.hidden = false;
      avisoFalta.textContent = 'Falta o número MB WAY. Escreva-o nas Definições para sair na mensagem.';
    } else {
      avisoFalta.hidden = true;
    }
    enviar.href = linkWhatsApp(destinoWhatsApp({ telefone: r.telefone }, ctx.numeroExperimente), texto);
    return r;
  }

  function mostrarErros(erros) {
    fNome.mostrarErro(erros.nome ?? null);
    fTelefone.mostrarErro(erros.telefone ?? null);
    fDia.outro.mostrarErro(erros.dia ?? null);
    fHora.mostrarErro(erros.dia ? null : erros.hora ?? null);
    const primeiro = erros.nome ? fNome.entrada : erros.telefone ? fTelefone.entrada : erros.dia ? fDia.outro.entrada : fHora.entrada;
    primeiro.focus();
  }

  // Grava a pessoa (se for nova) e a marcação. Devolve falso se houver erros.
  // aoVoltar guarda o visto para quando a dona voltar do WhatsApp.
  function gravar(r, aoVoltar = false) {
    if (Object.keys(r.erros).length) {
      mostrarErros(r.erros);
      return false;
    }
    const agoraGravar = ctx.agora();
    const clienteNova = r.cliente.id ? null : criarCliente({ nome: r.nome, telefone: r.telefone, agora: agoraGravar });
    const clienteId = r.cliente.id ?? clienteNova.id;
    const marcacao = criarMarcacao({ clienteId, servico: r.servico, inicio: r.inicio, sinal: r.sinal, agora: agoraGravar });
    const dia = diaLisboa(r.inicio) === hoje(agoraGravar) ? 'hoje' : diaLisboa(r.inicio) === amanha(agoraGravar) ? 'amanhã' : `para ${formatarDia(r.inicio)},`;
    const quando = `${dia} às ${formatarHora(r.inicio)}`;
    const texto = r.sinal.estado === 'pedido'
      ? `Marcada ${quando}. O adiantamento fica à espera em Adiantamentos.`
      : `Marcada ${quando}`;
    ctx.mudar((doc) => {
      if (clienteNova) doc.clientes.push(clienteNova);
      doc.marcacoes.push(marcacao);
    }, { texto, destaque: marcacao.id, visto: true, aoVoltar });
    return true;
  }

  enviar.addEventListener('click', (e) => {
    const r = atualizar(); // o link fica com o texto final antes de abrir
    if (!gravar(r, true)) {
      e.preventDefault();
      return;
    }
    fechar();
  });
  guardar.addEventListener('click', () => {
    const r = rascunho();
    if (gravar(r)) fechar();
  });

  atualizar();
  infoCliente.hidden = true;
}

/* ---------------------------------------------------------
   Registar falta (que não estava na app)
   --------------------------------------------------------- */

export function abrirRegistarFalta(ctx) {
  const { loja } = ctx;
  const agora = ctx.agora();
  const servicos = loja.servicosAtivos();
  if (!servicos.length) {
    abrirNovaMarcacao(ctx); // mostra o ecrã vazio a pedir os serviços
    return;
  }
  let valorMexido = false;
  const fServico = escolhas({
    rotulo: 'Serviço', nome: 'falta-servico', valor: servicos[0].id,
    opcoes: servicos.map((s) => ({ valor: s.id, texto: s.nome, extra: formatarEuros(s.precoCent) })),
    aoMudar: (id) => { if (!valorMexido) fValor.entrada.value = textoDeCentimos(loja.servico(id).precoCent); },
  });
  fServico.classList.add('escolhas--servicos');
  const fTipo = emGrelha(escolhas({
    rotulo: 'O que aconteceu', nome: 'falta-tipo', valor: 'faltou',
    opcoes: [{ valor: 'faltou', texto: 'Faltou' }, { valor: 'desmarcou_tarde', texto: 'Desmarcou em cima da hora' }],
  }));
  const fDia = campo({ rotulo: 'Dia', tipo: 'date', valor: hoje(agora), atributos: { max: hoje(agora) } });
  const fValor = campo({ rotulo: 'Valor perdido', valor: textoDeCentimos(servicos[0].precoCent), sufixo: '€', atributos: { inputmode: 'decimal' }, ajuda: 'Vem do preço do serviço. Se ficou com algum adiantamento, desconte-o aqui.' });
  fValor.entrada.addEventListener('input', () => { valorMexido = true; fValor.mostrarErro(null); });

  const gravarBotao = botao('Registar falta', { classe: 'botao--primario' });
  const { fechar } = criarFolha({
    titulo: 'Registar falta',
    corpo: [h('p', { class: 'texto-secundario' }, 'Para uma falta que não estava na app. Conta nos Números como as outras.'), fServico, fTipo, fDia.el, fValor.el],
    rodape: [botao('Cancelar', { classe: 'botao--secundario', 'data-fechar-folha': true }), gravarBotao],
  });
  gravarBotao.addEventListener('click', () => {
    const servico = loja.servico(valorEscolhido(fServico, 'falta-servico'));
    const valorCent = centimosDeTexto(fValor.entrada.value);
    const dia = fDia.entrada.value;
    let ok = true;
    if (valorCent === null) { fValor.mostrarErro('Escreva o valor em euros, por exemplo 35.'); ok = false; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia > hoje(ctx.agora())) { fDia.mostrarErro('Escolha um dia até hoje.'); ok = false; } else fDia.mostrarErro(null);
    if (!ok) return;
    const tipo = valorEscolhido(fTipo, 'falta-tipo');
    const perda = perdaRapida({ servico, data: dia, tipo, origem: 'rapida', valorCent });
    ctx.mudar((doc) => { doc.perdas.push(perda); }, {
      texto: `${tipo === 'faltou' ? 'Falta registada' : 'Desmarcação registada'}, ${formatarEuros(valorCent)} perdidos`,
    });
    fechar();
  });
}

/* ---------------------------------------------------------
   Corrigir uma falta (nos Números)
   --------------------------------------------------------- */

export function abrirCorrigirFalta(ctx, perda) {
  const fTipo = emGrelha(escolhas({
    rotulo: 'O que aconteceu', nome: 'corrigir-tipo', valor: perda.tipo,
    opcoes: [{ valor: 'faltou', texto: 'Faltou' }, { valor: 'desmarcou_tarde', texto: 'Desmarcou em cima da hora' }],
  }));
  const fDia = campo({ rotulo: 'Dia', tipo: 'date', valor: diaLisboa(perda.data) });
  const fValor = campo({ rotulo: 'Valor perdido', valor: textoDeCentimos(perda.valorCent), sufixo: '€', atributos: { inputmode: 'decimal' } });
  const gravarBotao = botao('Gravar', { classe: 'botao--primario' });
  const apagarBotao = botao('Apagar falta', { classe: 'botao--perigo', iconeNome: 'apagar' });
  const { fechar } = criarFolha({
    titulo: 'Corrigir falta',
    corpo: [fTipo, fDia.el, fValor.el, apagarBotao],
    rodape: [botao('Cancelar', { classe: 'botao--secundario', 'data-fechar-folha': true }), gravarBotao],
  });
  gravarBotao.addEventListener('click', () => {
    const valorCent = centimosDeTexto(fValor.entrada.value);
    const dia = fDia.entrada.value;
    if (valorCent === null) { fValor.mostrarErro('Escreva o valor em euros, por exemplo 35.'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) { fDia.mostrarErro('Escolha o dia.'); return; }
    const tipo = valorEscolhido(fTipo, 'corrigir-tipo');
    ctx.mudar((doc) => {
      const p = doc.perdas.find((x) => x.id === perda.id);
      if (!p) return;
      p.tipo = tipo;
      p.valorCent = valorCent;
      // Se o dia mudou, guarda-se o dia. Se não, fica o momento original.
      if (diaLisboa(p.data) !== dia) p.data = dia;
      const m = p.marcacaoId ? doc.marcacoes.find((x) => x.id === p.marcacaoId) : null;
      if (m && m.resultado !== tipo) m.resultado = tipo;
    }, { texto: 'Falta corrigida' });
    fechar();
  });
  apagarBotao.addEventListener('click', () => {
    ctx.mudar((doc) => {
      doc.perdas = doc.perdas.filter((x) => x.id !== perda.id);
      // Uma falta de uma marcação volta a ficar por fechar.
      const m = perda.marcacaoId ? doc.marcacoes.find((x) => x.id === perda.marcacaoId) : null;
      if (m) { m.resultado = null; m.fechadaEm = null; }
    }, { texto: 'Falta apagada' });
    fechar();
  });
}

/* ---------------------------------------------------------
   Mudar dia e hora (na ficha)
   --------------------------------------------------------- */

export function abrirMudarDiaHora(ctx, marcacao) {
  const { loja } = ctx;
  const agora = ctx.agora();
  const diaAntes = diaLisboa(marcacao.inicio);
  const horaAntes = horaLisboa(marcacao.inicio);
  // Um lembrete já mandado, ou uma confirmação, deixam de valer quando a hora muda.
  const jaLembrada = Boolean(marcacao.lembrete?.enviadoEm || marcacao.lembrete?.confirmadoEm);

  const fDia = escolherDia({ nome: 'mudar-dia', agora, diaPedido: diaAntes, diaInicial: diaAntes });
  const fHora = campo({ rotulo: 'Hora', tipo: 'time', valor: horaAntes, ajuda: ' ', atributos: { step: 900 } });
  const ajudaHora = fHora.el.querySelector('.campo__ajuda');
  const avisoSobreposta = h('div', { class: 'aviso aviso--atencao aviso--vivo', role: 'status', hidden: true });
  const notaLembrete = h('p', { class: 'campo__ajuda nota-lembrete', role: 'status', hidden: true });
  const gravarBotao = botao('Gravar', { classe: 'botao--primario' });
  const { fechar } = criarFolha({
    titulo: 'Mudar dia e hora',
    corpo: [fDia.grupo, fDia.outro.el, fHora.el, avisoSobreposta, notaLembrete],
    rodape: [botao('Cancelar', { classe: 'botao--secundario', 'data-fechar-folha': true }), gravarBotao],
  });

  // Lê a folha. Devolve o início novo (ou null) e o erro, se houver.
  function ler() {
    const dia = fDia.dia();
    const hora = fHora.entrada.value;
    if (!DIA_VALIDO.test(dia || '')) return { dia, hora, inicio: null, erro: { onde: 'dia', texto: 'Escolha o dia.' } };
    if (!HORA_VALIDA.test(hora || '')) return { dia, hora, inicio: null, erro: { onde: 'hora', texto: 'Escolha a hora.' } };
    const inicio = dataDeLisboa(dia, hora);
    if (inicio.getTime() < ctx.agora().getTime()) return { dia, hora, inicio, erro: { onde: 'hora', texto: 'Essa hora já passou. Escolha outra hora.' } };
    return { dia, hora, inicio, erro: null };
  }

  function atualizar() {
    const r = ler();
    ajudaHora.textContent = textoDoHorario(r.dia, r.hora, marcacao.duracaoMin);
    if (r.erro?.texto.startsWith('Essa hora')) fHora.mostrarErro(r.erro.texto);
    else if (!r.erro) fHora.mostrarErro(null);
    // Outra marcação à mesma hora, sem contar com esta.
    const sobrepostas = r.inicio && !r.erro ? marcacoesSobrepostas(loja.doc.marcacoes, r.inicio, marcacao.duracaoMin, marcacao.id) : [];
    mostrarSobreposicao(avisoSobreposta, textoDaSobreposicao(sobrepostas, (id) => loja.cliente(id)));
    const mudou = Boolean(r.inicio) && (r.dia !== diaAntes || r.hora !== horaAntes);
    notaLembrete.hidden = !(mudou && jaLembrada);
    notaLembrete.textContent = 'O lembrete volta a ficar por mandar, para a pessoa confirmar a hora nova.';
    return { ...r, mudou };
  }

  fDia.aoMudar(atualizar);
  fHora.entrada.addEventListener('input', atualizar);

  gravarBotao.addEventListener('click', () => {
    const r = atualizar();
    fDia.outro.mostrarErro(r.erro?.onde === 'dia' ? r.erro.texto : null);
    if (r.erro?.onde === 'hora') fHora.mostrarErro(r.erro.texto);
    if (r.erro) {
      (r.erro.onde === 'dia' ? fDia.outro.entrada : fHora.entrada).focus();
      return;
    }
    // Sem nada mudado, o lembrete fica como estava.
    if (!r.mudou) {
      fechar();
      return;
    }
    ctx.mudar((doc) => {
      const m = doc.marcacoes.find((x) => x.id === marcacao.id);
      if (!m) return;
      m.inicio = isoLisboa(r.inicio);
      m.lembrete = { enviadoEm: null, confirmadoEm: null };
    }, { texto: `Mudada para ${formatarDia(r.inicio)} às ${formatarHora(r.inicio)}`, destaque: marcacao.id });
    fechar();
  });
  atualizar();
}

/* ---------------------------------------------------------
   Desmarcou (na ficha e em Amanhã)
   --------------------------------------------------------- */

export function abrirDesmarcou(ctx, marcacao) {
  const { loja } = ctx;
  const regra = loja.doc.regra;
  const cliente = loja.cliente(marcacao.clienteId);
  const agora = ctx.agora();

  const fQuando = emGrelha(escolhas({
    rotulo: 'Quando avisou', nome: 'desmarcou-quando', valor: 'agora',
    opcoes: [{ valor: 'agora', texto: 'Agora' }, { valor: 'antes', texto: 'Mais cedo' }],
    aoMudar: () => { mostrarAntes(); atualizar(); },
  }));
  const fDia = campo({ rotulo: 'Dia do aviso', tipo: 'date', valor: hoje(agora), atributos: { max: hoje(agora) } });
  const fHora = campo({ rotulo: 'Hora do aviso', tipo: 'time', valor: horaLisboa(agora) });
  const antes = h('div', { class: 'campos-lado' }, fDia.el, fHora.el);
  function mostrarAntes() { antes.hidden = valorEscolhido(fQuando, 'desmarcou-quando') !== 'antes'; }
  mostrarAntes();
  fDia.entrada.addEventListener('input', atualizar);
  fHora.entrada.addEventListener('input', atualizar);

  const decisaoEl = h('div', { class: 'decisao', 'aria-live': 'polite' });
  const previaCaixa = h('div', { class: 'pilha pilha--apertada' });
  const responder = h('a', { class: 'botao botao--primario', href: '#', target: '_blank', rel: 'noopener noreferrer' }, icone('mensagem'), 'Registar e responder');
  const semResponder = botao('Registar sem responder', { classe: 'botao--secundario' });

  // Desmarcou a tempo com o sinal pago. Fica para a próxima marcação ou foi devolvido.
  const comSinal = marcacao.sinal?.estado === 'recebido';
  const fSinal = emGrelha(escolhas({
    rotulo: `E o adiantamento de ${formatarEuros(marcacao.sinal?.valorCent ?? 0)}`, nome: 'desmarcou-sinal', valor: 'fica',
    opcoes: [{ valor: 'fica', texto: 'Fica para a próxima' }, { valor: 'devolvido', texto: 'Devolvi' }],
    aoMudar: () => atualizar(),
  }));

  const { fechar } = criarFolha({
    titulo: `${primeiroNome(cliente?.nome) || 'A pessoa'} desmarcou`,
    corpo: [fQuando, antes, decisaoEl, fSinal, previaCaixa],
    rodape: [semResponder, responder],
  });

  function momentoDoAviso() {
    if (valorEscolhido(fQuando, 'desmarcou-quando') !== 'antes') return ctx.agora();
    const d = fDia.entrada.value;
    const t = fHora.entrada.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^\d{2}:\d{2}$/.test(t)) return ctx.agora();
    return dataDeLisboa(d, t);
  }

  function atualizar() {
    const momento = momentoDoAviso();
    const resultado = resultadoDaDesmarcacao(marcacao.inicio, momento, regra.horasAviso);
    const aTempo = resultado === 'desmarcou_a_tempo';
    fSinal.hidden = !(aTempo && comSinal);
    const devolvido = aTempo && comSinal && valorEscolhido(fSinal, 'desmarcou-sinal') === 'devolvido';
    const horas = Math.max(0, Math.floor(horasEntre(momento, marcacao.inicio)));
    const antecedencia = horas >= 1 ? `Avisou ${plural(horas, 'hora', 'horas')} antes` : 'Avisou com menos de uma hora';
    let porque = `${antecedencia}, e a regra pede ${plural(regra.horasAviso, 'hora', 'horas')}.`;
    if (!aTempo) {
      const { valorCent, sinalRetidoCent } = calcularPerda(marcacao);
      porque += ` Fica registada a perda de ${formatarEuros(valorCent)}`;
      porque += sinalRetidoCent ? `, já descontados os ${formatarEuros(sinalRetidoCent)} do adiantamento, que ficam consigo.` : '.';
    }
    limpar(decisaoEl).append(
      h('p', { class: 'decisao__o-que' }, aTempo ? 'Foi a tempo' : 'Foi em cima da hora'),
      h('p', { class: 'decisao__porque' }, porque),
    );
    const semSinal = !aTempo && semSinalSeguinte(ctx, cliente);
    const chave = chaveDaDesmarcacao({ aTempo, comSinal: comSinal && !devolvido, pedeSinal: !semSinal });
    const opcoes = { semSinalSeguinte: semSinal };
    const doc = loja.doc;
    const servico = loja.servico(marcacao.servicoId);
    const valores = valoresDa(ctx, { marcacao, cliente, servico, espaco: doc.espaco, regra });
    limpar(previaCaixa).append(h('p', { class: 'campo__rotulo' }, 'Resposta proposta'), previaDaMensagem(modeloDa(ctx, chave, { marcacao, cliente, ...opcoes }), valores));
    responder.href = linkWhatsApp(destinoWhatsApp(cliente, ctx.numeroExperimente), mensagemDa(ctx, chave, marcacao, opcoes));
    return { resultado, devolvido };
  }

  responder.addEventListener('click', () => {
    const { resultado, devolvido } = atualizar();
    fecharMarcacao(ctx, marcacao, resultado, { sinalDevolvido: devolvido });
    fechar();
  });
  semResponder.addEventListener('click', () => {
    const { resultado, devolvido } = atualizar();
    fecharMarcacao(ctx, marcacao, resultado, { sinalDevolvido: devolvido });
    fechar();
  });
  atualizar();
}
