// Autor: Fábio Daniel Araújo Oliveira
// Formulários partilhados pela Primeira configuração e pelas Definições. Os dados do espaço,
// a regra (adiantamento, a quem se pede, horas de aviso, prazo, MB WAY e nível de uso) e a lista
// de serviços com preço e duração, que se editam numa folha. As escolhas compridas (a quem se
// pede, nível de uso) vão em linhas inteiras, com o nome e uma explicação curta por baixo.

import {
  formatarEuros, normalizarTelefone, formatarTelefone, SINAL_MINIMO_CENT, ARTIGOS, espacoComPreposicao,
} from '../../nucleo/index.js';
import { h, icone, campo, escolhas, valorEscolhido, botao, limpar } from '../dom.js';
import { criarFolha, confirmar } from '../folhas.js';
import {
  validarEspaco, validarServico, centimosDeTexto, textoDeCentimos, formatarDuracao, DURACOES,
} from '../logica.js';

/** Texto de um telemóvel guardado para pôr num campo. */
const paraCampo = (t) => (t && normalizarTelefone(t) ? formatarTelefone(t) : '');

/* ---------------------------------------------------------
   Espaço
   --------------------------------------------------------- */

// A palavra antes do nome nas mensagens. "auto" deixa a app adivinhar pela primeira palavra do nome.
const ARTIGO_AUTOMATICO = 'auto';
const OPCOES_ARTIGO = [
  { valor: ARTIGO_AUTOMATICO, texto: 'A app escolhe' },
  { valor: 'o', texto: 'no' },
  { valor: 'a', texto: 'na' },
  { valor: 'os', texto: 'nos' },
  { valor: 'as', texto: 'nas' },
  { valor: '', texto: 'em' },
];

/**
 * Campos do espaço. ler() valida e devolve { ok, valores } e mostra os erros nos campos.
 * @param {object} espaco
 * @param {{mbway?:boolean, assinatura?:boolean}} [mostrar]
 */
export function formEspaco(espaco, { mbway = false, assinatura = true, demo = false } = {}) {
  const fNome = campo({ rotulo: 'Nome do espaço', valor: espaco.nome, ajuda: 'Aparece nas mensagens que envia.', atributos: { autocomplete: 'organization', autocapitalize: 'words' } });
  const fCidade = campo({ rotulo: 'Cidade', valor: espaco.cidade, opcional: true, atributos: { autocomplete: 'address-level2', autocapitalize: 'words' } });
  const fWhatsapp = campo({ rotulo: 'WhatsApp do espaço', tipo: 'tel', valor: demo ? '' : paraCampo(espaco.whatsapp), opcional: true, ajuda: 'O telemóvel de onde envia as mensagens.', atributos: { inputmode: 'tel', autocomplete: 'tel', placeholder: '912 345 678' } });
  const fMbway = mbway ? campoMbway(espaco, demo) : null;
  const fAssinatura = assinatura ? escolhas({
    rotulo: 'As mensagens terminam com', nome: 'assinatura', valor: espaco.assinatura,
    opcoes: [{ valor: 'obrigada', texto: 'Obrigada' }, { valor: 'obrigado', texto: 'Obrigado' }],
  }) : null;

  // "no Estúdio Malva", "nas Unhas da Sé", "em Sandra Nails". Opcional, sem escolher a app adivinha.
  const artigoGuardado = typeof espaco.artigo === 'string' && ARTIGOS.includes(espaco.artigo) ? espaco.artigo : ARTIGO_AUTOMATICO;
  const fArtigo = escolhas({ rotulo: 'Antes do nome', nome: 'espaco-artigo', valor: artigoGuardado, opcoes: OPCOES_ARTIGO, rolar: true, aoMudar: mostrarExemplo });
  fArtigo.querySelector('legend')?.append(h('span', { class: 'campo__opcional' }, ' (opcional)'));
  const exemploArtigo = h('p', { class: 'campo__ajuda', 'aria-live': 'polite' });
  fArtigo.append(exemploArtigo);
  function artigoEscolhido() {
    const v = valorEscolhido(fArtigo, 'espaco-artigo');
    return v === null || v === ARTIGO_AUTOMATICO ? undefined : v;
  }
  function mostrarExemplo() {
    const nome = fNome.entrada.value.trim();
    exemploArtigo.textContent = nome
      ? `Nas mensagens fica «${espacoComPreposicao('em', { nome, artigo: artigoEscolhido() })}».`
      : 'Por exemplo «no Estúdio Malva» ou «nas Unhas da Sé».';
  }
  fNome.entrada.addEventListener('input', mostrarExemplo);
  mostrarExemplo();

  const el = h('div', { class: 'pilha' }, fNome.el, fArtigo, fCidade.el, fWhatsapp.el, fMbway?.el, fAssinatura);

  function ler() {
    const r = validarEspaco({
      nome: fNome.entrada.value, cidade: fCidade.entrada.value, whatsapp: fWhatsapp.entrada.value,
      mbway: fMbway ? fMbway.entrada.value : '',
    });
    fNome.mostrarErro(r.erros.nome ?? null);
    fCidade.mostrarErro(r.erros.cidade ?? null);
    fWhatsapp.mostrarErro(r.erros.whatsapp ?? null);
    fMbway?.mostrarErro(r.erros.mbway ?? null);
    const valores = { nome: r.valores.nome, cidade: r.valores.cidade, whatsapp: r.valores.whatsapp };
    if (fMbway) valores.mbway = r.valores.mbway;
    if (fAssinatura) valores.assinatura = valorEscolhido(fAssinatura, 'assinatura') ?? 'obrigada';
    // Sem escolha fica sem artigo guardado (undefined), para o núcleo adivinhar pelo nome.
    valores.artigo = artigoEscolhido();
    // Na demonstração os números inventados ficam como estão se os campos ficarem vazios.
    if (demo && !valores.whatsapp) valores.whatsapp = espaco.whatsapp;
    if (demo && fMbway && !valores.mbway) valores.mbway = espaco.mbway;
    const primeiro = [fNome, fCidade, fWhatsapp, fMbway].find((f) => f && f.el.classList.contains('campo--erro'));
    primeiro?.entrada.focus();
    return { ok: r.ok, valores };
  }
  return { el, ler };
}

function campoMbway(espaco, demo) {
  // Na demonstração as mensagens dizem «número do Estúdio Malva» (acoes.js, valoresDa).
  const doEspaco = espaco.nome?.trim() ? `número ${espacoComPreposicao('de', espaco)}` : 'número do espaço';
  return campo({
    rotulo: 'Número MB WAY', tipo: 'tel', valor: demo ? '' : paraCampo(espaco.mbway),
    ajuda: demo ? `Na demonstração as mensagens dizem «${doEspaco}», ou o seu número se o puser em Experimente.` : 'O número para onde lhe enviam o adiantamento.',
    atributos: { inputmode: 'tel', placeholder: '912 345 678' },
  });
}

/* ---------------------------------------------------------
   Regra
   --------------------------------------------------------- */

// A quem se pede o adiantamento. Uma linha por opção, com o que ela quer dizer por baixo.
const OPCOES_PEDIR_A = [
  { valor: 'novas_e_faltosas', texto: 'Primeira vez e quem já faltou', extra: 'Quem já veio e nunca faltou não paga.' },
  { valor: 'todas', texto: 'Toda a gente', extra: 'Também quem já veio e nunca faltou.' },
  { valor: 'ninguem', texto: 'Ninguém', extra: 'Só lembretes, sem adiantamento.' },
];

// Os três níveis de uso. O 2 é o que a configuração propõe.
const OPCOES_NIVEL = [
  { valor: '1', texto: 'Só a regra e as faltas', extra: 'Regista cada falta quando acontece.' },
  { valor: '2', texto: 'Com os lembretes dos próximos dias', extra: 'Proposto. Passa para a app as marcações dos próximos dias e ela diz quem lembrar e quando.' },
  { valor: '3', texto: 'Cada marcação na app', extra: 'A agenda inteira fica aqui.' },
];

/**
 * Campos da regra. Com { mbway: true } inclui o número MB WAY (fica em espaco.mbway).
 * ler() devolve { ok, regra, mbway }.
 */
export function formRegra(regra, espaco, { mbway = true, inicio = false, nivel = true, marcacoesAntes = false, demo = false } = {}) {
  const fTipo = escolhas({
    rotulo: 'Adiantamento', nome: 'sinal-tipo', valor: regra.sinalTipo,
    opcoes: [{ valor: 'fixo', texto: 'Valor fixo' }, { valor: 'percentagem', texto: 'Percentagem do preço' }],
    aoMudar: (v) => mudarTipo(v),
  });
  const valorInicial = regra.sinalTipo === 'percentagem' ? String(regra.sinalValor) : textoDeCentimos(regra.sinalValor);
  const fValor = campo({ rotulo: 'Valor do adiantamento', valor: valorInicial, sufixo: regra.sinalTipo === 'percentagem' ? '%' : '€', atributos: { inputmode: 'decimal' }, ajuda: 'Arredondado ao euro, nunca abaixo de 5 €.' });
  function mudarTipo(tipo) {
    const sufixo = fValor.el.querySelector('.campo__sufixo');
    if (sufixo) sufixo.textContent = tipo === 'percentagem' ? '%' : '€';
    fValor.entrada.value = tipo === 'percentagem' ? '30' : '10';
  }

  const fPedirA = escolhas({
    rotulo: 'A quem se pede', nome: 'pedir-a', valor: regra.pedirA,
    opcoes: OPCOES_PEDIR_A,
  });
  fPedirA.classList.add('escolhas--lista');
  const notaConfianca = h('p', { class: 'campo__ajuda' }, 'A quem é de confiança nunca se pede adiantamento.');
  const fHoras = campo({ rotulo: 'Desmarcar até quantas horas antes', tipo: 'number', valor: String(regra.horasAviso), sufixo: 'horas', atributos: { inputmode: 'numeric', min: 1, max: 168 } });
  const fPrazo = campo({ rotulo: 'Prazo para o adiantamento chegar', tipo: 'number', valor: String(regra.prazoSinalHoras), sufixo: 'horas', atributos: { inputmode: 'numeric', min: 1, max: 168 }, ajuda: 'O prazo acaba sempre, no máximo, duas horas antes da marcação.' });
  const fMbway = mbway ? campoMbway(espaco, demo) : null;
  const fNivel = nivel ? escolhas({
    rotulo: 'Nível de uso', nome: 'nivel', valor: String(regra.nivel),
    opcoes: OPCOES_NIVEL,
  }) : null;
  fNivel?.classList.add('escolhas--lista');
  const fInicio = inicio ? campo({ rotulo: 'Dia de início da regra', tipo: 'date', valor: regra.inicio ?? '', ajuda: 'Os Números comparam as quatro semanas antes deste dia com as quatro semanas depois.' }) : null;
  const fAntes = marcacoesAntes ? campo({ rotulo: 'Marcações nas quatro semanas antes', tipo: 'number', valor: String(regra.marcacoesAntes), atributos: { inputmode: 'numeric', min: 0, max: 2000 }, ajuda: 'Serve para calcular a percentagem de faltas.' }) : null;

  const el = h('div', { class: 'pilha' }, fTipo, fValor.el, fPedirA, notaConfianca, fHoras.el, fPrazo.el, fMbway?.el, fInicio?.el, fAntes?.el, fNivel);

  function ler() {
    let ok = true;
    const tipo = valorEscolhido(fTipo, 'sinal-tipo');
    let sinalValor;
    if (tipo === 'percentagem') {
      sinalValor = Math.round(Number(fValor.entrada.value.replace(',', '.')));
      if (!Number.isInteger(sinalValor) || sinalValor < 1 || sinalValor > 100) { fValor.mostrarErro('Escreva uma percentagem entre 1 e 100.'); ok = false; } else fValor.mostrarErro(null);
    } else {
      sinalValor = centimosDeTexto(fValor.entrada.value);
      if (sinalValor === null || sinalValor < SINAL_MINIMO_CENT) { fValor.mostrarErro(`Escreva um valor de pelo menos ${formatarEuros(SINAL_MINIMO_CENT)}.`); ok = false; } else fValor.mostrarErro(null);
    }
    // Campo vazio não pode passar a 0 horas, que tornava todas as desmarcações a tempo.
    const horasAviso = fHoras.entrada.value.trim() === '' ? NaN : Number(fHoras.entrada.value);
    if (!Number.isInteger(horasAviso) || horasAviso < 1 || horasAviso > 168) { fHoras.mostrarErro('Escreva um número de horas, por exemplo 24.'); ok = false; } else fHoras.mostrarErro(null);
    const prazoSinalHoras = fPrazo.entrada.value.trim() === '' ? NaN : Number(fPrazo.entrada.value);
    if (!Number.isInteger(prazoSinalHoras) || prazoSinalHoras < 1 || prazoSinalHoras > 168) { fPrazo.mostrarErro('Escreva um número de horas, por exemplo 24.'); ok = false; } else fPrazo.mostrarErro(null);

    const novo = { ...regra, sinalTipo: tipo, sinalValor, pedirA: valorEscolhido(fPedirA, 'pedir-a'), horasAviso, prazoSinalHoras };
    if (fNivel) novo.nivel = Number(valorEscolhido(fNivel, 'nivel'));
    if (fInicio) {
      const d = fInicio.entrada.value;
      if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) { fInicio.mostrarErro('Escolha o dia.'); ok = false; } else { fInicio.mostrarErro(null); novo.inicio = d || null; }
    }
    if (fAntes) {
      const n = Number(fAntes.entrada.value || 0);
      if (!Number.isInteger(n) || n < 0) { fAntes.mostrarErro('Escreva um número inteiro.'); ok = false; } else { fAntes.mostrarErro(null); novo.marcacoesAntes = n; }
    }
    let mbwayValor = espaco.mbway;
    if (fMbway) {
      const t = fMbway.entrada.value.trim();
      if (!t) mbwayValor = demo ? espaco.mbway : '';
      else {
        const n = normalizarTelefone(t);
        if (!n) { fMbway.mostrarErro('O MB WAY tem de ser um telemóvel português, começado por 9.'); ok = false; } else { fMbway.mostrarErro(null); mbwayValor = n; }
      }
    }
    el.querySelector('.campo--erro .campo__entrada')?.focus();
    return { ok, regra: novo, mbway: mbwayValor };
  }
  return { el, ler };
}

/* ---------------------------------------------------------
   Serviços
   --------------------------------------------------------- */

/**
 * Folha para editar ou criar um serviço.
 * @param {object|null} servico
 * @param {(valores:{nome,precoCent,duracaoMin}) => void} aoGravar
 * @param {() => void} [aoApagar]
 */
export function abrirServico(servico, aoGravar, aoApagar = null) {
  const fNome = campo({ rotulo: 'Nome do serviço', valor: servico?.nome ?? '', atributos: { autocapitalize: 'sentences' } });
  const fPreco = campo({ rotulo: 'Preço', valor: servico ? textoDeCentimos(servico.precoCent) : '', sufixo: '€', atributos: { inputmode: 'decimal' } });
  const seletor = h('select', { class: 'campo__entrada' }, DURACOES.map((m) => h('option', { value: String(m) }, formatarDuracao(m))));
  seletor.value = String(servico?.duracaoMin ?? 60);
  if (seletor.value === '' && servico) {
    seletor.append(h('option', { value: String(servico.duracaoMin) }, formatarDuracao(servico.duracaoMin)));
    seletor.value = String(servico.duracaoMin);
  }
  const fDuracao = campo({ rotulo: 'Duração', entrada: seletor, valor: null });
  const gravar = botao('Gravar', { classe: 'botao--primario' });
  const corpo = [fNome.el, h('div', { class: 'campos-lado' }, fPreco.el, fDuracao.el)];
  if (servico && aoApagar) corpo.push(botao('Apagar serviço', { classe: 'botao--fantasma texto-erro', iconeNome: 'apagar', onclick: async () => {
    await fechar();
    aoApagar();
  } }));
  const { fechar } = criarFolha({
    titulo: servico ? 'Editar serviço' : 'Novo serviço',
    corpo,
    rodape: [botao('Cancelar', { classe: 'botao--secundario', 'data-fechar-folha': true }), gravar],
  });
  gravar.addEventListener('click', () => {
    const r = validarServico({ nome: fNome.entrada.value, preco: fPreco.entrada.value, duracao: seletor.value });
    fNome.mostrarErro(r.erros.nome ?? null);
    fPreco.mostrarErro(r.erros.preco ?? null);
    fDuracao.mostrarErro(r.erros.duracao ?? null);
    if (!r.ok) {
      (r.erros.nome ? fNome : fPreco).entrada.focus();
      return;
    }
    aoGravar(r.valores);
    fechar();
  });
  requestAnimationFrame(() => fNome.entrada.focus({ preventScroll: true }));
}

/**
 * Lista de serviços com Editar e Novo serviço. Só mostra os ativos. Cada serviço é uma linha
 * sem cartão, o nome à esquerda e o preço e a duração à direita, na letra do quadro.
 * @param {object} p
 * @param {() => object[]} p.obter lista atual
 * @param {(valores) => void} p.criar
 * @param {(id, valores) => void} p.editar
 * @param {(id) => void} p.apagar
 * @returns {{el:HTMLElement, redesenhar:() => void}}
 */
export function listaServicos({ obter, criar, editar, apagar }) {
  const ul = h('ul', { class: 'servicos', role: 'list' });
  const el = h('div', { class: 'pilha pilha--apertada' }, ul,
    botao('Novo serviço', { classe: 'botao--secundario', iconeNome: 'mais', onclick: () => abrirServico(null, (v) => { criar(v); redesenhar(); }) }));
  function redesenhar() {
    limpar(ul);
    const ativos = obter().filter((s) => s.ativo);
    if (!ativos.length) {
      ul.append(h('li', { class: 'servicos__vazio texto-secundario' }, 'Ainda não há serviços. Acrescente pelo menos um.'));
    }
    for (const s of ativos) {
      ul.append(h('li', {}, h('button', {
        type: 'button', class: 'servico-linha', 'aria-label': `Editar ${s.nome}, ${formatarEuros(s.precoCent)}, ${formatarDuracao(s.duracaoMin)}`,
        onclick: () => abrirServico(s, (v) => { editar(s.id, v); redesenhar(); }, async () => {
          const ok = await confirmar({ titulo: 'Apagar serviço', texto: `O serviço ${s.nome} deixa de aparecer nas marcações novas. As marcações e as faltas que já o usam ficam como estão.`, sim: 'Apagar', perigo: true });
          if (ok) { apagar(s.id); redesenhar(); }
        }),
      },
      h('span', { class: 'servico-linha__nome' }, s.nome),
      h('span', { class: 'servico-linha__preco' }, `${formatarEuros(s.precoCent)}, ${formatarDuracao(s.duracaoMin)}`),
      icone('editar', 'servico-linha__icone'))));
    }
  }
  redesenhar();
  return { el, redesenhar };
}
