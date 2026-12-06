// Autor: Fábio Daniel Araújo Oliveira
// As folhas que mexem em marcações e faltas. Nova marcação (cliente, serviço, dia e hora,
// a decisão do sinal em letra grande e a mensagem que vai sair), Registar falta,
// Mudar dia e hora, e Desmarcou (a app vê pela regra se foi a tempo e propõe a resposta).

import {
  hoje, amanha, proximoSabado, dataDeLisboa, diaLisboa, horaLisboa, isoLisboa, formatarDiaCurto,
  formatarDia, formatarHora, formatarEuros, criarCliente, criarMarcacao, perdaRapida,
  variaveisPorPreencher, preencher, linkWhatsApp, somarDias,
  historicoCliente, resultadoDaDesmarcacao, chaveDaDesmarcacao, calcularPerda, horasEntre,
  primeiroNome, DIAS_DA_SEMANA, partesLisboa, prazoCurto, prazoDoSinal, formatarPrazo,
} from '../nucleo/index.js';
import { h, icone, campo, escolhas, valorEscolhido, limpar, botao } from './dom.js';
import { criarFolha } from './folhas.js';
import {
  procurarClientes, validarTelefoneCliente, partesDaMensagem, telefoneParaMostrar, destinoWhatsApp,
  centimosDeTexto, textoDeCentimos, horaProposta, plural, resumoHistorico, refDaMarcacao,
  clientePeloNome, marcacoesSobrepostas, fimDaMarcacao, semPartir,
} from './logica.js';
import {
  decisaoPara, fecharMarcacao, mensagemDa, modeloDa, valoresDa, semSinalSeguinte,
} from './acoes.js';

// Variáveis curtas que nunca se partem ao meio no fim da linha ("10 €", "912 345 678", "Carla 7 dez").
const SEM_PARTIR = new Set(['sinal', 'mbway', 'ref', 'hora', 'horas']);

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
      // "{sinal} €" e "{horas} horas": a unidade fica na mesma linha que o número.
      p.append(anterior?.variavel ? parte.texto.replace(/^ (€|%|h\b|horas\b)/, '\u00a0$1') : parte.texto);
    }
    anterior = parte;
  }
  return p;
}

/** Hora em texto da app, "Das 10h00 às 11h30". */
function textoDasHoras(inicio, duracaoMin) {
  const fim = new Date(inicio.getTime() + duracaoMin * 60000);
  return `Das ${formatarHora(inicio)} às ${formatarHora(fim)}`;
}

// Nome curto de um dia para os atalhos, "sábado, 12".
function diaCurto(dia) {
  const p = partesLisboa(dataDeLisboa(dia, '12:00'));
  return `${DIAS_DA_SEMANA[p.diaSemana].replace('-feira', '')}, ${p.dia}`;
}

/* ---------------------------------------------------------
   Nova marcação
   --------------------------------------------------------- */

/**
 * Abre a folha Nova marcação.
 * @param {object} ctx
 * @param {{dia?:string}} [opcoes] dia já escolhido (Amanhã abre com o dia de amanhã)
 */
export function abrirNovaMarcacao(ctx, { dia = null } = {}) {
  const { loja } = ctx;
  const agora = ctx.agora();
  const servicos = loja.servicosAtivos();

  if (!servicos.length) {
    criarFolha({
      titulo: 'Nova marcação',
      corpo: [h('div', { class: 'vazio' },
        h('div', { class: 'vazio__desenho' }, icone('regra')),
        h('p', { class: 'vazio__frase' }, 'Ainda não há serviços'),
        h('p', { class: 'vazio__ajuda' }, 'Acrescente os serviços e os preços nas Definições. Depois cada marcação faz-se em poucos toques.'),
        h('a', { class: 'botao botao--primario', href: '#definicoes', 'data-fechar-folha': true }, 'Abrir as Definições'))],
    });
    return;
  }

  const refs = loja.doc.marcacoes.map((m) => m.sinal?.ref).filter(Boolean);
  let selecionada = null; // cliente já registada, escolhida nas sugestões

  // Cliente.
  const fNome = campo({ rotulo: 'Cliente', prefixoIcone: 'procurar', atributos: { autocomplete: 'off', placeholder: 'Nome ou telemóvel', enterkeyhint: 'next', autocapitalize: 'words' } });
  const sugestoes = h('ul', { class: 'sugestoes', role: 'list', hidden: true, 'aria-label': 'Clientes encontradas' });
  const fTelefone = campo({ rotulo: 'Telemóvel', tipo: 'tel', opcional: true, atributos: { inputmode: 'tel', autocomplete: 'off', placeholder: '912 345 678' }, ajuda: ctx.demo ? 'Na demonstração, as mensagens vão para o seu número, que se põe na faixa do topo.' : 'Para abrir a conversa certa no WhatsApp.' });
  const infoCliente = h('p', { class: 'texto-secundario info-cliente', hidden: true });

  // Serviço.
  const fServico = escolhas({
    rotulo: 'Serviço', nome: 'nova-servico', valor: servicos[0].id,
    opcoes: servicos.map((s) => ({ valor: s.id, texto: s.nome, extra: formatarEuros(s.precoCent) })),
    aoMudar: atualizar,
  });

  // Dia e hora.
  const diaHoje = hoje(agora);
  const diaAmanha = amanha(agora);
  const sabado = proximoSabado(agora);
  const atalhos = [
    { valor: diaHoje, texto: 'Hoje' },
    { valor: diaAmanha, texto: 'Amanhã' },
  ];
  if (sabado !== diaAmanha) atalhos.push({ valor: sabado, texto: diaCurto(sabado).replace(/^./, (c) => c.toUpperCase()) });
  atalhos.push({ valor: 'outro', texto: 'Outro dia' });
  const diaInicial = dia ?? diaAmanha;
  const atalhoInicial = atalhos.some((a) => a.valor === diaInicial) ? diaInicial : 'outro';
  const fDiaAtalho = escolhas({ rotulo: 'Dia', nome: 'nova-dia', valor: atalhoInicial, opcoes: atalhos, rolar: true, aoMudar: () => { mostrarOutroDia(); atualizar(); } });
  const fOutroDia = campo({ rotulo: 'Escolha o dia', tipo: 'date', valor: diaInicial, atributos: { min: diaHoje } });
  const fHora = campo({ rotulo: 'Hora', tipo: 'time', valor: horaProposta(diaInicial, agora), ajuda: ' ', atributos: { step: 900 } });
  const ajudaHora = fHora.el.querySelector('.campo__ajuda');
  const fOutroDiaAjuda = h('p', { class: 'campo__ajuda' });
  fOutroDia.el.append(fOutroDiaAjuda);
  const avisoSobreposta = h('div', { class: 'aviso aviso--atencao', role: 'status', hidden: true });
  const avisoPrazo = h('div', { class: 'aviso aviso--atencao aviso--prazo-curto', role: 'status', hidden: true });
  function mostrarOutroDia() {
    fOutroDia.el.hidden = valorEscolhido(fDiaAtalho, 'nova-dia') !== 'outro';
  }
  mostrarOutroDia();

  // Decisão e mensagem.
  const decisaoEl = h('div', { class: 'decisao', 'aria-live': 'polite' });
  const dispensar = h('input', { class: 'interruptor__controlo', type: 'checkbox', role: 'switch' });
  const fDispensar = h('label', { class: 'interruptor' },
    h('span', { class: 'interruptor__texto' }, 'Dispensar o sinal desta vez', h('small', {}, 'A regra continua igual para as próximas')),
    dispensar);
  dispensar.addEventListener('change', atualizar);
  const previaCaixa = h('div', { class: 'pilha pilha--apertada' });
  const avisoFalta = h('p', { class: 'campo__ajuda aviso-falta', hidden: true });

  const enviar = h('a', { class: 'botao botao--primario', href: '#', target: '_blank', rel: 'noopener noreferrer' }, icone('mensagem'), 'Enviar confirmação');
  const guardar = botao('Guardar sem enviar', { classe: 'botao--secundario' });

  const { fechar } = criarFolha({
    titulo: 'Nova marcação',
    classe: 'folha--nova',
    corpo: [
      h('div', { class: 'pilha pilha--apertada' }, fNome.el, sugestoes, infoCliente),
      fTelefone.el,
      fServico,
      fDiaAtalho,
      fOutroDia.el,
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
  fHora.entrada.addEventListener('input', () => { fHora.mostrarErro(null); atualizar(); });
  fOutroDia.entrada.addEventListener('input', atualizar);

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
    fTelefone.entrada.readOnly = true; // o telemóvel de uma cliente registada muda-se na ficha dela
    sugestoes.hidden = true;
    atualizar();
    fHora.entrada.focus({ preventScroll: true });
  }

  function diaEscolhido() {
    const atalho = valorEscolhido(fDiaAtalho, 'nova-dia');
    return atalho === 'outro' ? fOutroDia.entrada.value : atalho;
  }

  // Monta a marcação a partir do formulário. Devolve também os erros.
  function rascunho() {
    const erros = {};
    const servico = loja.servico(valorEscolhido(fServico, 'nova-servico'));
    const nome = fNome.entrada.value.trim();
    if (!nome) erros.nome = 'Escreva o nome da cliente.';
    let telefone = selecionada?.telefone ?? '';
    if (!selecionada) {
      const t = validarTelefoneCliente(fTelefone.entrada.value);
      if (!t.ok) erros.telefone = t.erro;
      telefone = t.telefone;
    }
    // Uma cliente nova com o telemóvel de uma que já existe é a mesma cliente.
    const mesma = !selecionada && telefone ? loja.doc.clientes.find((c) => c.telefone === telefone) : null;
    // E o nome escrito por inteiro, sem tocar na sugestão, também (se o telemóvel não disser outra coisa).
    const peloNome = !selecionada && !mesma ? clientePeloNome(loja.doc.clientes, nome) : null;
    const mesmoNome = peloNome && (!telefone || !peloNome.telefone || peloNome.telefone === telefone) ? peloNome : null;
    const cliente = selecionada ?? mesma ?? mesmoNome ?? { id: null, nome, telefone, deConfianca: false };

    const d = diaEscolhido();
    const hora = fHora.entrada.value;
    let inicio = null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) erros.dia = 'Escolha o dia.';
    if (!/^\d{2}:\d{2}$/.test(hora || '')) erros.hora = 'Escolha a hora.';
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
    return { erros, servico, cliente, nome, telefone, decisao, sinal, marcacao, chave, inicio };
  }

  function atualizar() {
    const r = rascunho();
    const doc = loja.doc;

    // Informação sobre a cliente escolhida.
    const conhecida = r.cliente.id ? r.cliente : null;
    if (conhecida) {
      const hist = historicoCliente(conhecida.id, doc.marcacoes, doc.perdas);
      const jaRegistada = !selecionada ? 'Já está registada. ' : '';
      infoCliente.textContent = `${jaRegistada}${conhecida.deConfianca ? 'Cliente de confiança. ' : ''}${resumoHistorico(hist)}.`;
      infoCliente.hidden = false;
    } else {
      infoCliente.hidden = !r.nome;
      infoCliente.textContent = r.nome ? 'Cliente nova, fica registada ao guardar.' : '';
    }

    // Decisão em letra grande.
    const [oQue, ...porque] = r.decisao.texto.split(', ');
    const textoOQue = r.sinal.estado === 'dispensado' ? 'Sinal dispensado desta vez' : oQue;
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
    const textoPrazo = curto ? `A cliente tem até ${formatarPrazo(prazoDoSinal(r.marcacao, doc.regra), ctx.agora())} para enviar o sinal.` : '';
    avisoPrazo.hidden = !curto;
    if (curto && avisoPrazo.dataset.texto !== textoPrazo) {
      avisoPrazo.dataset.texto = textoPrazo;
      limpar(avisoPrazo).append(icone('relogio', 'aviso__icone'), h('div', { class: 'aviso__texto' },
        h('p', { class: 'aviso__titulo' }, 'O prazo do sinal é curto'),
        h('p', {}, `${textoPrazo} Diga-lhe que o envie logo.`)));
    }

    // A hora que já passou avisa-se logo, sem esperar pelo Guardar.
    if (r.erros.hora?.startsWith('Essa hora')) fHora.mostrarErro(r.erros.hora);
    else if (!r.erros.hora) fHora.mostrarErro(null);

    // A hora no formato da app, com a hora de acabar, e o dia escolhido por extenso.
    ajudaHora.textContent = r.inicio ? textoDasHoras(r.inicio, r.servico.duracaoMin) : '';
    const outro = fOutroDia.entrada.value;
    fOutroDiaAjuda.textContent = /^\d{4}-\d{2}-\d{2}$/.test(outro) ? formatarDia(dataDeLisboa(outro, '12:00')).replace(/^./, (c) => c.toUpperCase()) : '';

    // Outra marcação à mesma hora.
    const sobrepostas = r.inicio ? marcacoesSobrepostas(doc.marcacoes, r.inicio, r.servico.duracaoMin) : [];
    avisoSobreposta.hidden = !sobrepostas.length;
    if (sobrepostas.length) {
      const o = sobrepostas[0];
      const quem = primeiroNome(loja.cliente(o.clienteId)?.nome) || 'outra cliente';
      limpar(avisoSobreposta).append(icone('relogio', 'aviso__icone'), h('div', { class: 'aviso__texto' },
        h('p', { class: 'aviso__titulo' }, `Já tem ${quem === 'outra cliente' ? quem : `a ${quem}`} das ${formatarHora(o.inicio)} às ${formatarHora(fimDaMarcacao(o))}`),
        h('p', {}, sobrepostas.length > 1 ? `E mais ${plural(sobrepostas.length - 1, 'marcação', 'marcações')} a essa hora. Pode gravar na mesma.` : 'Pode gravar na mesma, se for de propósito.')));
    }

    // Mensagem que vai sair, só depois de haver nome, para não mostrar as chavetas.
    const contexto = {
      marcacao: r.marcacao ?? { inicio: null, precoCent: r.servico.precoCent, sinal: r.sinal },
      cliente: { nome: r.cliente.id ? r.cliente.nome : r.nome },
      servico: r.servico,
      espaco: doc.espaco,
      regra: doc.regra,
    };
    const valores = valoresDa(ctx, contexto);
    const modelo = modeloDa(ctx, r.chave, { marcacao: contexto.marcacao, cliente: r.cliente });
    limpar(previaCaixa).append(h('p', { class: 'campo__rotulo' }, 'Mensagem que vai sair'), r.nome
      ? previaDaMensagem(modelo, valores)
      : h('p', { class: 'texto-legenda' }, 'Aparece aqui quando escrever o nome da cliente.'));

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
    fHora.mostrarErro(erros.hora ?? erros.dia ?? null);
    const primeiro = erros.nome ? fNome.entrada : erros.telefone ? fTelefone.entrada : fHora.entrada;
    primeiro.focus();
  }

  // Grava a cliente (se for nova) e a marcação. Devolve falso se houver erros.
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
      ? `Marcada ${quando}. O sinal fica à espera em Sinais.`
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
  requestAnimationFrame(() => fNome.entrada.focus({ preventScroll: true }));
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
  const fTipo = escolhas({
    rotulo: 'O que aconteceu', nome: 'falta-tipo', valor: 'faltou',
    opcoes: [{ valor: 'faltou', texto: 'Faltou' }, { valor: 'desmarcou_tarde', texto: 'Desmarcou em cima da hora' }],
  });
  const fDia = campo({ rotulo: 'Dia', tipo: 'date', valor: hoje(agora), atributos: { max: hoje(agora) } });
  const fValor = campo({ rotulo: 'Valor perdido', valor: textoDeCentimos(servicos[0].precoCent), sufixo: '€', atributos: { inputmode: 'decimal' }, ajuda: 'Vem do preço do serviço. Se ficou algum sinal, desconte-o aqui.' });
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
  const fTipo = escolhas({
    rotulo: 'O que aconteceu', nome: 'corrigir-tipo', valor: perda.tipo,
    opcoes: [{ valor: 'faltou', texto: 'Faltou' }, { valor: 'desmarcou_tarde', texto: 'Desmarcou em cima da hora' }],
  });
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
  const fDia = campo({ rotulo: 'Dia', tipo: 'date', valor: diaLisboa(marcacao.inicio) });
  const fHora = campo({ rotulo: 'Hora', tipo: 'time', valor: horaLisboa(marcacao.inicio), atributos: { step: 900 } });
  const gravarBotao = botao('Gravar', { classe: 'botao--primario' });
  const { fechar } = criarFolha({
    titulo: 'Mudar dia e hora',
    corpo: [fDia.el, fHora.el, h('p', { class: 'campo__ajuda' }, 'O lembrete volta a ficar por enviar, porque a hora mudou.')],
    rodape: [botao('Cancelar', { classe: 'botao--secundario', 'data-fechar-folha': true }), gravarBotao],
  });
  gravarBotao.addEventListener('click', () => {
    const dia = fDia.entrada.value;
    const hora = fHora.entrada.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) { fDia.mostrarErro('Escolha o dia.'); return; }
    if (!/^\d{2}:\d{2}$/.test(hora)) { fHora.mostrarErro('Escolha a hora.'); return; }
    const inicio = dataDeLisboa(dia, hora);
    if (inicio.getTime() < ctx.agora().getTime()) { fHora.mostrarErro('Essa hora já passou. Escolha outra hora.'); return; }
    fHora.mostrarErro(null);
    ctx.mudar((doc) => {
      const m = doc.marcacoes.find((x) => x.id === marcacao.id);
      if (!m) return;
      m.inicio = isoLisboa(inicio);
      m.lembrete = { enviadoEm: null, confirmadoEm: null };
    }, { texto: `Mudada para ${formatarDia(inicio)} às ${formatarHora(inicio)}`, destaque: marcacao.id });
    fechar();
  });
}

/* ---------------------------------------------------------
   Desmarcou (na ficha e em Amanhã)
   --------------------------------------------------------- */

export function abrirDesmarcou(ctx, marcacao) {
  const { loja } = ctx;
  const regra = loja.doc.regra;
  const cliente = loja.cliente(marcacao.clienteId);
  const agora = ctx.agora();

  const fQuando = escolhas({
    rotulo: 'Quando avisou', nome: 'desmarcou-quando', valor: 'agora',
    opcoes: [{ valor: 'agora', texto: 'Agora' }, { valor: 'antes', texto: 'Mais cedo' }],
    aoMudar: () => { mostrarAntes(); atualizar(); },
  });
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
  const fSinal = escolhas({
    rotulo: `E o sinal de ${formatarEuros(marcacao.sinal?.valorCent ?? 0)}`, nome: 'desmarcou-sinal', valor: 'fica',
    opcoes: [{ valor: 'fica', texto: 'Fica para a próxima' }, { valor: 'devolvido', texto: 'Devolvi' }],
    aoMudar: () => atualizar(),
  });

  const { fechar } = criarFolha({
    titulo: `${primeiroNome(cliente?.nome) || 'A cliente'} desmarcou`,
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
      porque += sinalRetidoCent ? `, com ${formatarEuros(sinalRetidoCent)} do sinal retido.` : '.';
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
