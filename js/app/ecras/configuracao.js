// Autor: Fábio Daniel Araújo Oliveira
// Primeira configuração, em cinco passos com barra de progresso. O espaço, os serviços
// (sugeridos ou lidos do código curto da demonstração), a regra, as faltas das quatro
// semanas anteriores e o dia de início. No iPhone aberto no Safari aparece antes o passo
// de adicionar a app ao ecrã principal. No fim grava tudo e abre Regra e mensagens.

import {
  documentoVazio, criarServico, perdaRapida, SERVICOS_SUGERIDOS, REGRA_PADRAO, validarDemoPersonalizada,
  hoje, somarDias, formatarDiaCurto, formatarEuros, ErroDados, novoId, espacoComPreposicao,
} from '../../nucleo/index.js';
import { trocarEcra } from '../../../estilos/movimento.js';
import { h, icone, botao, campo, escolhas, valorEscolhido, limpar } from '../dom.js';
import { formEspaco, formRegra, listaServicos } from './formularios.js';
import { botaoImportar } from './definicoes.js';
import { codigoValido, plural } from '../logica.js';

const NOMES_PASSOS = ['O espaço', 'Os serviços', 'A regra', 'As quatro semanas antes', 'O dia de início'];

// O que já se preencheu fica guardado entre passos, para não se perder se o telemóvel
// fechar a app a meio (numa videochamada, por exemplo). Apaga-se ao gravar.
const CHAVE_RASCUNHO = 'menos-faltas.configuracao';

const NOMES_NIVEIS = {
  1: 'Só a regra e as faltas',
  2: 'Com a lista de amanhã',
  3: 'Cada marcação na app',
};

function lerRascunho() {
  try {
    const r = JSON.parse(localStorage.getItem(CHAVE_RASCUNHO) ?? 'null');
    if (!r || typeof r !== 'object' || !r.rascunho?.espaco || !Array.isArray(r.rascunho.servicos)) return null;
    return r;
  } catch {
    return null;
  }
}

function apagarRascunho() {
  try { localStorage.removeItem(CHAVE_RASCUNHO); } catch { /* sem acesso */ }
}

/** Lê os serviços de uma demonstração personalizada, d/<codigo>.json. */
export async function lerDemoPersonalizada(codigo) {
  if (!codigoValido(codigo)) return null;
  try {
    const r = await fetch(`../d/${encodeURIComponent(codigo.toLowerCase())}.json`, { cache: 'no-cache' });
    if (!r.ok) return null;
    return validarDemoPersonalizada(await r.json());
  } catch {
    return null;
  }
}

/**
 * Cria a configuração. Guarda o rascunho entre passos.
 * @param {object} ctx
 * @param {{comecar:string|null, ecraPrincipal:boolean, aoAcabar:(doc)=>void}} opcoes
 */
export function criarConfiguracao(ctx, { comecar = null, ecraPrincipal = false, aoAcabar }) {
  const agora = ctx.agora();
  const base = documentoVazio(agora);
  const guardado = lerRascunho();
  const rascunho = guardado?.rascunho ?? {
    espaco: { ...base.espaco },
    regra: { ...REGRA_PADRAO, inicio: hoje(agora) },
    servicos: SERVICOS_SUGERIDOS.map((s) => criarServico(s)),
    faltas: [], // { id, dia, servicoId, tipo }
    codigo: comecar || '',
  };
  if (!Array.isArray(rascunho.faltas)) rascunho.faltas = [];
  // Começa no passo 0 (ecrã principal) só no iPhone fora da app instalada.
  let passo = guardado && Number.isInteger(guardado.passo) && guardado.passo >= 1 && guardado.passo <= 5
    ? guardado.passo
    : (ecraPrincipal ? 0 : 1);
  let raiz = null;

  function guardarRascunho() {
    try { localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify({ passo, rascunho })); } catch { /* sem espaço */ }
  }

  // Vindo da demonstração, os serviços (e o nome) chegam do código curto.
  if (comecar && !guardado) {
    lerDemoPersonalizada(comecar).then((dados) => {
      if (!dados) return;
      aplicarDemo(dados);
      guardarRascunho();
      if (raiz?.isConnected && passo <= 2) desenhar('lado');
    });
  }

  function aplicarDemo(dados) {
    rascunho.servicos = dados.servicos.map((s) => criarServico(s));
    if (!rascunho.espaco.nome) {
      rascunho.espaco.nome = dados.nome;
      if (typeof dados.artigo === 'string') rascunho.espaco.artigo = dados.artigo;
    }
    if (!rascunho.espaco.cidade) rascunho.espaco.cidade = dados.cidade;
  }

  function progresso() {
    if (passo === 0) {
      return h('div', { class: 'passos' }, h('div', { class: 'passos__topo' }, h('span', { class: 'passos__conta' }, 'Antes de começar'), h('span', { class: 'passos__nome' }, 'No iPhone')));
    }
    return h('div', { class: 'passos' },
      h('div', { class: 'passos__topo' },
        h('span', { class: 'passos__conta' }, `Passo ${passo} de 5`),
        h('span', { class: 'passos__nome' }, NOMES_PASSOS[passo - 1])),
      h('div', {
        class: 'passos__barra', role: 'progressbar', 'aria-label': 'Progresso da configuração',
        'aria-valuemin': '1', 'aria-valuemax': '5', 'aria-valuenow': String(passo), 'aria-valuetext': `Passo ${passo} de 5, ${NOMES_PASSOS[passo - 1]}`,
      }, [1, 2, 3, 4, 5].map((i) => h('span', { class: `passos__seg${i < passo ? ' passos__seg--feito' : ''}${i === passo ? ' passos__seg--atual' : ''}` }))));
  }

  function navegacao(avancar, { textoAvancar = 'Avançar', recuar = passo > 1 } = {}) {
    return h('div', { class: 'passos__navegacao' },
      recuar ? botao('Recuar', { classe: 'botao--fantasma', iconeNome: 'voltar', onclick: () => irPara(passo - 1) }) : h('span'),
      botao(textoAvancar, { classe: 'botao--primario', onclick: avancar }));
  }

  function irPara(n) {
    const direcao = n > passo ? 'frente' : 'tras';
    passo = n;
    guardarRascunho();
    desenhar(direcao);
  }

  /* ----- Passo 0, no iPhone ----- */
  function passoEcraPrincipal() {
    return [
      h('h1', { class: 'config__titulo', tabindex: '-1' }, 'Primeiro, ponha a app no ecrã principal'),
      h('p', { class: 'texto-secundario' }, 'No iPhone, o Safari e a app no ecrã principal não partilham os dados. Por isso a configuração faz-se já na app.'),
      h('ol', { class: 'passo-a-passo cartao' },
        h('li', {}, 'Toque no botão de partilhar do Safari, o quadrado com a seta para cima.'),
        h('li', {}, 'Escolha Adicionar ao ecrã principal e toque em Adicionar.'),
        h('li', {}, 'Feche o Safari e abra o Menos Faltas a partir do ícone novo.')),
      h('div', { class: 'passos__navegacao' },
        h('span'),
        botao('Continuar no Safari', { classe: 'botao--fantasma', onclick: () => irPara(1) })),
    ];
  }

  /* ----- Passo 1, o espaço ----- */
  function passoEspaco() {
    const f = formEspaco(rascunho.espaco, { mbway: false });
    return [
      h('h1', { class: 'config__titulo', tabindex: '-1' }, 'O seu espaço'),
      h('p', { class: 'texto-secundario' }, 'Cinco passos curtos. Pode mudar tudo depois nas Definições.'),
      f.el,
      navegacao(() => {
        const r = f.ler();
        if (!r.ok) return;
        Object.assign(rascunho.espaco, r.valores);
        irPara(2);
      }),
      h('div', { class: 'config__importar' },
        h('p', { class: 'texto-legenda' }, 'Já usava a app noutro telemóvel?'),
        botaoImportar(ctx, { classe: 'botao--fantasma botao--pequeno', depois: () => { apagarRascunho(); aoAcabar(ctx.loja.doc, { importado: true }); } })),
    ];
  }

  /* ----- Passo 2, os serviços ----- */
  function passoServicos() {
    const erro = h('p', { class: 'campo__erro', hidden: true, role: 'alert' });
    const lista = listaServicos({
      obter: () => rascunho.servicos,
      criar: (v) => { rascunho.servicos.push(criarServico(v)); erro.hidden = true; guardarRascunho(); },
      editar: (id, v) => { Object.assign(rascunho.servicos.find((s) => s.id === id), v); guardarRascunho(); },
      apagar: (id) => { rascunho.servicos = rascunho.servicos.filter((s) => s.id !== id); guardarRascunho(); },
    });
    const fCodigo = campo({ rotulo: 'Código da demonstração', valor: rascunho.codigo, opcional: true, ajuda: 'O que vem no fim do link que o Fábio enviou, depois de d=.', atributos: { autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: 'malva-k7f3' } });
    const usar = botao('Usar os serviços da demonstração', { classe: 'botao--secundario' });
    usar.addEventListener('click', async () => {
      const codigo = fCodigo.entrada.value.trim().toLowerCase();
      if (!codigoValido(codigo)) { fCodigo.mostrarErro('Escreva o código como vem no link, só letras, algarismos e hífenes.'); return; }
      usar.setAttribute('aria-busy', 'true');
      const dados = await lerDemoPersonalizada(codigo);
      usar.removeAttribute('aria-busy');
      if (!dados) { fCodigo.mostrarErro('Não foi possível ler esse código. Confirme as letras ou continue com os serviços acima.'); return; }
      fCodigo.mostrarErro(null);
      rascunho.codigo = codigo;
      rascunho.servicos = dados.servicos.map((s) => criarServico(s));
      guardarRascunho();
      lista.redesenhar();
      ctx.toast(`${plural(dados.servicos.length, 'serviço lido', 'serviços lidos')} ${espacoComPreposicao('de', { nome: dados.nome, artigo: dados.artigo })}`);
    });
    return [
      h('h1', { class: 'config__titulo', tabindex: '-1' }, 'Os seus serviços'),
      h('p', { class: 'texto-secundario' }, 'Com o preço e a duração. Toque num serviço para o mudar.'),
      lista.el,
      erro,
      h('details', { class: 'dobravel' }, h('summary', {}, 'Usar os serviços da demonstração', icone('abrir')),
        h('div', { class: 'pilha pilha--apertada config__codigo' }, fCodigo.el, usar)),
      navegacao(() => {
        if (!rascunho.servicos.some((s) => s.ativo)) {
          erro.textContent = 'Acrescente pelo menos um serviço.';
          erro.hidden = false;
          return;
        }
        irPara(3);
      }),
    ];
  }

  /* ----- Passo 3, a regra ----- */
  function passoRegra() {
    const f = formRegra(rascunho.regra, rascunho.espaco, { mbway: true, nivel: true });
    return [
      h('h1', { class: 'config__titulo', tabindex: '-1' }, 'A sua regra'),
      h('p', { class: 'texto-secundario' }, 'Os valores já vêm sugeridos. A app decide em cada marcação se pede sinal e diz porquê.'),
      f.el,
      h('div', { class: 'aviso', role: 'note' }, icone('regra', 'aviso__icone'), h('div', { class: 'aviso__texto' },
        h('p', { class: 'aviso__titulo' }, 'O sinal e a fatura'),
        h('p', {}, 'O sinal recebido é um adiantamento e pode ter de ser faturado quando o recebe. Confirme com a sua contabilista. A app não passa faturas.'))),
      navegacao(() => {
        const r = f.ler();
        if (!r.ok) return;
        rascunho.regra = { ...rascunho.regra, ...r.regra };
        rascunho.espaco.mbway = r.mbway;
        irPara(4);
      }),
    ];
  }

  /* ----- Passo 4, as quatro semanas antes ----- */
  function passoAntes() {
    const diaHoje = hoje(ctx.agora());
    const servicos = rascunho.servicos.filter((s) => s.ativo);
    const ul = h('ul', { class: 'lista', role: 'list', 'aria-live': 'polite' });
    const total = h('p', { class: 'texto-secundario' });
    // As quatro semanas antes acabam ontem. Por isso o dia vem a meio delas, há uma semana.
    const fDia = campo({ rotulo: 'Dia', tipo: 'date', valor: somarDias(diaHoje, -7), atributos: { min: somarDias(diaHoje, -28), max: somarDias(diaHoje, -1) } });
    const fServico = escolhas({
      rotulo: 'Serviço', nome: 'antes-servico', valor: servicos[0]?.id,
      opcoes: servicos.map((s) => ({ valor: s.id, texto: s.nome, extra: formatarEuros(s.precoCent) })),
    });
    const fTipo = escolhas({
      rotulo: 'O que aconteceu', nome: 'antes-tipo', valor: 'faltou',
      opcoes: [{ valor: 'faltou', texto: 'Faltou' }, { valor: 'desmarcou_tarde', texto: 'Desmarcou em cima da hora' }],
    });
    const fMarcacoes = campo({ rotulo: 'Quantas marcações teve nessas quatro semanas', tipo: 'number', valor: rascunho.regra.marcacoesAntes ? String(rascunho.regra.marcacoesAntes) : '', opcional: true, ajuda: 'Conte na agenda. Serve para mostrar quantas vezes as clientes faltam.', atributos: { inputmode: 'numeric', min: 0, max: 2000 } });

    function desenharLista() {
      limpar(ul);
      const soma = rascunho.faltas.reduce((s, f) => s + (rascunho.servicos.find((x) => x.id === f.servicoId)?.precoCent ?? 0), 0);
      total.textContent = rascunho.faltas.length
        ? `${plural(rascunho.faltas.length, 'falta', 'faltas')}, ${formatarEuros(soma)} perdidos.`
        : 'Ainda não acrescentou nenhuma falta. Se não houve faltas nessas semanas, avance.';
      total.className = rascunho.faltas.length ? 'campo__rotulo' : 'texto-secundario config__sem-faltas';
      for (const f of [...rascunho.faltas].sort((a, b) => a.dia.localeCompare(b.dia))) {
        const s = rascunho.servicos.find((x) => x.id === f.servicoId);
        const tipo = f.tipo === 'faltou' ? 'Faltou' : 'Desmarcou em cima da hora';
        ul.append(h('li', { class: 'lista__linha', dataset: { id: f.id } },
          h('span', { class: 'lista__texto' }, `${tipo}, ${s?.nome ?? ''}`, h('small', {}, `${formatarDiaCurto(f.dia)}, ${formatarEuros(s?.precoCent ?? 0)}`)),
          h('button', {
            type: 'button', class: 'botao-icone', 'aria-label': `Tirar ${tipo.toLowerCase()} de ${formatarDiaCurto(f.dia)}`,
            onclick: () => { rascunho.faltas = rascunho.faltas.filter((x) => x.id !== f.id); guardarRascunho(); desenharLista(); },
          }, icone('apagar'))));
      }
    }
    desenharLista();

    const acrescentar = botao('Acrescentar falta', { classe: 'botao--secundario', iconeNome: 'mais' });
    acrescentar.addEventListener('click', () => {
      const dia = fDia.entrada.value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia >= diaHoje || dia < somarDias(diaHoje, -28)) {
        fDia.mostrarErro('Escolha um dia das últimas quatro semanas, até ontem.');
        return;
      }
      fDia.mostrarErro(null);
      const id = novoId();
      rascunho.faltas.push({ id, dia, servicoId: valorEscolhido(fServico, 'antes-servico'), tipo: valorEscolhido(fTipo, 'antes-tipo') });
      guardarRascunho();
      desenharLista();
      ctx.toast(`Falta de ${formatarDiaCurto(dia)} acrescentada`);
      // A lista fica por baixo do formulário. Desce até à falta nova, para se ver que entrou.
      ul.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    return [
      h('h1', { class: 'config__titulo', tabindex: '-1' }, 'As quatro semanas antes'),
      h('p', { class: 'texto-secundario' }, 'Abra a agenda e passe as faltas e as desmarcações em cima da hora das últimas quatro semanas. É com elas que se compara depois.'),
      h('div', { class: 'cartao pilha' }, fDia.el, fServico, fTipo, acrescentar),
      total,
      ul,
      fMarcacoes.el,
      navegacao(() => {
        const n = Number(fMarcacoes.entrada.value || 0);
        if (!Number.isInteger(n) || n < 0) { fMarcacoes.mostrarErro('Escreva um número inteiro.'); fMarcacoes.entrada.focus(); return; }
        rascunho.regra.marcacoesAntes = n;
        irPara(5);
      }),
    ];
  }

  /* ----- Passo 5, o dia de início ----- */
  function passoInicio() {
    const diaHoje = hoje(ctx.agora());
    // A regra começa hoje ou mais tarde. Um rascunho antigo com um dia que já passou volta a hoje.
    const inicioGuardado = rascunho.regra.inicio && rascunho.regra.inicio >= diaHoje ? rascunho.regra.inicio : diaHoje;
    const fInicio = campo({ rotulo: 'Dia de início da regra', tipo: 'date', valor: inicioGuardado, ajuda: 'Normalmente hoje. Os Números comparam as quatro semanas antes deste dia com as quatro semanas depois.', atributos: { min: diaHoje } });
    const resumo = h('ul', { class: 'config__resumo' },
      h('li', {}, rascunho.espaco.nome + (rascunho.espaco.cidade ? `, ${rascunho.espaco.cidade}` : '')),
      h('li', {}, plural(rascunho.servicos.filter((s) => s.ativo).length, 'serviço', 'serviços')),
      h('li', {}, rascunho.regra.pedirA === 'ninguem' ? 'Sem sinal' : `Sinal de ${rascunho.regra.sinalTipo === 'fixo' ? formatarEuros(rascunho.regra.sinalValor) : `${rascunho.regra.sinalValor}%`}, desmarcações até ${rascunho.regra.horasAviso} horas antes`),
      h('li', {}, `${plural(rascunho.faltas.length, 'falta', 'faltas')} nas quatro semanas antes`),
      h('li', {}, NOMES_NIVEIS[rascunho.regra.nivel] ?? 'Com a lista de amanhã'));
    return [
      h('h1', { class: 'config__titulo', tabindex: '-1' }, 'Quando começa a regra'),
      fInicio.el,
      h('div', { class: 'cartao pilha pilha--apertada' }, h('p', { class: 'campo__rotulo' }, 'Fica assim'), resumo),
      navegacao(() => {
        const dia = fInicio.entrada.value;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) { fInicio.mostrarErro('Escolha o dia.'); fInicio.entrada.focus(); return; }
        if (dia < diaHoje) { fInicio.mostrarErro('A regra começa hoje ou num dia que ainda vem.'); fInicio.entrada.focus(); return; }
        rascunho.regra.inicio = dia;
        gravarTudo();
      }, { textoAvancar: 'Gravar e começar' }),
    ];
  }

  function gravarTudo() {
    const doc = documentoVazio(ctx.agora());
    doc.espaco = { ...doc.espaco, ...rascunho.espaco };
    doc.regra = { ...rascunho.regra };
    doc.servicos = rascunho.servicos;
    doc.perdas = rascunho.faltas.map((f) => perdaRapida({
      servico: rascunho.servicos.find((s) => s.id === f.servicoId), data: f.dia, tipo: f.tipo, origem: 'historico',
    }));
    try {
      ctx.loja.substituir(doc);
      apagarRascunho();
    } catch (e) {
      ctx.toast(e instanceof ErroDados ? e.message : 'Não foi possível gravar. Tente outra vez.');
      return;
    }
    aoAcabar(doc, { importado: false });
  }

  const PASSOS = [passoEcraPrincipal, passoEspaco, passoServicos, passoRegra, passoAntes, passoInicio];

  function desenhar(direcao = 'lado') {
    const atualizar = () => {
      limpar(raiz);
      raiz.append(h('div', { class: 'pilha config' }, progresso(), ...PASSOS[passo]()));
      raiz.querySelector('.config__titulo')?.focus({ preventScroll: true });
    };
    trocarEcra(atualizar, { direcao });
  }

  return {
    /** Desenha o passo atual dentro de el (o main da app). */
    montar(el) {
      raiz = el;
      limpar(raiz);
      raiz.append(h('div', { class: 'pilha config' }, progresso(), ...PASSOS[passo]()));
    },
    get passo() { return passo; },
  };
}

