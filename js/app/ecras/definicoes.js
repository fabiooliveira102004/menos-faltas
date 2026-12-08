// Autor: Fábio Daniel Araújo Oliveira
// Ecrã Definições e cópia de segurança. O que faz (as áreas do negócio, várias de uma vez, que
// trocam as palavras e propõem a regra delas sem apagar nada), o nome do espaço com o exemplo da
// mensagem, onde atende, a regra, o nível de uso, os serviços, o número do Fábio para o resumo e a data da
// última cópia, com o aviso de que os dados só existem neste telemóvel. Exportar e importar a
// cópia, apagar os dados de uma pessoa e as marcações dela, e apagar tudo com confirmação
// escrita. Quando se mexe num campo, Gravar alterações fica preso em baixo até se gravar.

import {
  exportar, nomeDaCopia, registarCopia, importar, ErroDados, apagarCliente, criarServico,
  formatarDiaComAno, formatarHora, normalizarTelefone, formatarTelefone, sitioEmUso,
} from '../../nucleo/index.js';
import { h, icone, botao, campo, limpar } from '../dom.js';
import { cabecalhoCompacto, seccao } from './comum.js';
import { criarFolha, confirmar } from '../folhas.js';
import {
  formEspaco, formSitios, formRegra, listaServicos, servicoEditado, escolherAreas,
} from './formularios.js';
import { negocioDe, regraProposta, regraNumaFrase, maiuscula } from '../negocio.js';
import { quantos, concordar } from '../../nucleo/index.js';
import {
  resumoDoDocumento, plural, procurarClientes, confirmacaoEscritaValida, PALAVRA_APAGAR, servicoEmUso,
  telefoneParaMostrar, diasDesdeCopia,
} from '../logica.js';
import { FABIO_WHATSAPP, VERSAO_APP } from '../config.js';
import { vibrarLigado, mudarVibrar } from '../vibrar.js';

/** Exporta a cópia. Partilha do telemóvel quando existe, descarga quando não. */
export async function exportarCopia(ctx) {
  const agora = ctx.agora();
  const texto = exportar(ctx.loja.doc, agora);
  const nome = nomeDaCopia(agora);
  let feito = false;
  try {
    const ficheiro = new File([texto], nome, { type: 'application/json' });
    if (navigator.canShare?.({ files: [ficheiro] }) && navigator.share) {
      await navigator.share({ files: [ficheiro], title: 'Cópia do Menos Faltas' });
      feito = true;
    }
  } catch (e) {
    if (e?.name === 'AbortError') return; // a dona fechou a partilha
    feito = false;
  }
  if (!feito) {
    const url = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
    const a = h('a', { href: url, download: nome, hidden: true });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  try {
    ctx.loja.substituir(registarCopia(ctx.loja.doc, agora));
    ctx.toast(`Cópia guardada, ${nome}`);
  } catch {
    ctx.toast('A cópia saiu, mas não foi possível registar a data');
  }
}

/** Lê um ficheiro escolhido, verifica-o e pede confirmação antes de substituir os dados. */
export async function importarCopia(ctx, ficheiro, { depois } = {}) {
  let texto;
  try {
    texto = await ficheiro.text();
  } catch {
    ctx.toast('Não foi possível ler o ficheiro');
    return;
  }
  let novo;
  try {
    novo = importar(texto);
  } catch (e) {
    const msg = e instanceof ErroDados ? e.message : 'O ficheiro não se consegue ler.';
    criarFolha({
      titulo: 'Cópia recusada',
      corpo: [h('div', { class: 'aviso aviso--atencao', role: 'alert' }, icone('aviso', 'aviso__icone'), h('div', { class: 'aviso__texto' }, h('p', { class: 'aviso__titulo' }, msg), h('p', {}, 'Os dados deste telemóvel ficaram como estavam.')))],
      rodape: [botao('Fechar', { classe: 'botao--primario', 'data-fechar-folha': true })],
    });
    return;
  }
  const r = resumoDoDocumento(novo);
  const quando = novo.meta.ultimaCopiaEm ? ` A cópia é de ${formatarDiaComAno(novo.meta.ultimaCopiaEm)}.` : '';
  const ok = await confirmar({
    titulo: 'Substituir os dados?',
    texto: [
      `O ficheiro tem ${r.nome ? `o espaço ${r.nome}, ` : ''}${plural(r.clientes, 'pessoa', 'pessoas')}, ${plural(r.marcacoes, 'marcação', 'marcações')} e ${plural(r.perdas, 'falta registada', 'faltas registadas')}.${quando}`,
      'Os dados que estão agora neste telemóvel são substituídos e não se podem recuperar.',
    ],
    sim: 'Substituir',
    perigo: true,
  });
  if (!ok) return;
  try {
    ctx.loja.substituir(novo);
    ctx.toast('Cópia importada');
    depois?.();
  } catch (e) {
    ctx.toast(e instanceof ErroDados ? e.message : 'Não foi possível gravar a cópia.');
  }
}

/** Botão Importar cópia, com o seletor de ficheiros escondido. */
export function botaoImportar(ctx, { classe = 'botao--secundario', depois } = {}) {
  const entrada = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-hidden': 'true', tabindex: '-1' });
  entrada.addEventListener('change', () => {
    const f = entrada.files?.[0];
    entrada.value = '';
    if (f) importarCopia(ctx, f, { depois });
  });
  const b = botao('Importar cópia', { classe, iconeNome: 'importar', onclick: () => entrada.click() });
  return h('span', { class: 'importar' }, b, entrada);
}

function abrirApagarCliente(ctx) {
  const { loja } = ctx;
  const fProcurar = campo({ rotulo: 'Procurar pelo nome', tipo: 'search', prefixoIcone: 'procurar', atributos: { placeholder: 'Nome ou telemóvel', autocomplete: 'off' } });
  const ul = h('ul', { class: 'lista', role: 'list' });
  const { fechar } = criarFolha({
    titulo: 'Apagar os dados de uma pessoa',
    corpo: [h('p', { class: 'texto-secundario' }, 'Apaga o nome, o telemóvel e as marcações dessa pessoa. As faltas continuam a contar nos Números, sem o nome.'), fProcurar.el, ul],
  });
  function desenhar() {
    limpar(ul);
    const t = fProcurar.entrada.value;
    const lista = t.trim() ? procurarClientes(loja.doc.clientes, t, 20) : [...loja.doc.clientes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).slice(0, 30);
    if (!lista.length) ul.append(h('li', { class: 'lista__vazia texto-secundario' }, loja.doc.clientes.length ? 'Ninguém com esse nome.' : 'Ainda não há ninguém registado.'));
    for (const c of lista) {
      const n = loja.doc.marcacoes.filter((m) => m.clienteId === c.id).length;
      ul.append(h('li', {}, h('button', {
        type: 'button', class: 'lista__linha',
        onclick: async () => {
          await fechar();
          const ok = await confirmar({
            titulo: `Apagar ${c.nome}?`,
            texto: [`Apaga o nome, o telemóvel e ${plural(n, 'marcação', 'marcações')}. Não se pode desfazer.`],
            sim: 'Apagar os dados',
            perigo: true,
          });
          if (!ok) return;
          try {
            loja.substituir(apagarCliente(loja.doc, c.id));
            ctx.toast(`Dados de ${c.nome} apagados`);
          } catch (e) {
            ctx.toast(e instanceof ErroDados ? e.message : 'Não foi possível apagar.');
          }
        },
      },
      icone('cliente', 'lista__icone'),
      h('span', { class: 'lista__texto' }, c.nome, h('small', {}, [telefoneParaMostrar(c.telefone, ctx.demo), plural(n, 'marcação', 'marcações')].filter(Boolean).join(', '))),
      icone('apagar', 'lista__icone'))));
    }
  }
  fProcurar.entrada.addEventListener('input', desenhar);
  desenhar();
}

function abrirApagarTudo(ctx) {
  const fConfirmar = campo({
    rotulo: `Escreva ${PALAVRA_APAGAR} para confirmar`,
    atributos: { autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' },
  });
  const apagar = botao('Apagar tudo', { classe: 'botao--perigo', disabled: true });
  fConfirmar.entrada.addEventListener('input', () => { apagar.disabled = !confirmacaoEscritaValida(fConfirmar.entrada.value); });
  criarFolha({
    titulo: 'Apagar tudo',
    corpo: [
      h('div', { class: 'aviso aviso--atencao', role: 'note' }, icone('aviso', 'aviso__icone'), h('div', { class: 'aviso__texto' },
        h('p', { class: 'aviso__titulo' }, 'Apaga todos os dados deste telemóvel'),
        h('p', {}, ctx.demo ? 'Na demonstração, a app volta ao início.' : 'Pessoas, marcações, faltas, serviços e textos. Só se recuperam com uma cópia de segurança.'))),
      fConfirmar.el,
    ],
    rodape: [botao('Cancelar', { classe: 'botao--secundario', 'data-fechar-folha': true }), apagar],
  });
  apagar.addEventListener('click', () => {
    if (!confirmacaoEscritaValida(fConfirmar.entrada.value)) return;
    ctx.loja.apagarTudo();
    ctx.recomecar();
  });
}

export function ecraDefinicoes(ctx) {
  const { loja } = ctx;
  const doc = loja.doc;
  const agora = ctx.agora();
  const corpo = h('div', { class: 'pilha definicoes' });

  // O aviso de cima, sem caixa, só com o ícone e um filete por baixo.
  corpo.append(h('div', { class: 'aviso definicoes__nota', role: 'note' }, icone('escudo', 'aviso__icone'),
    h('div', { class: 'aviso__texto' },
      h('p', { class: 'aviso__titulo' }, 'Os dados só existem neste telemóvel'),
      h('p', {}, 'Não há cópia na nuvem. Se o telemóvel se perder, só a cópia de segurança os traz de volta.'))));

  // Cópia de segurança. Os dois botões são secundários, o verde do ecrã é Gravar alterações.
  const ultima = doc.meta.ultimaCopiaEm;
  const dias = diasDesdeCopia(doc, agora);
  corpo.append(seccao('Cópia de segurança'));
  corpo.append(h('div', { class: 'pilha pilha--apertada' },
    h('p', { class: 'definicoes__copia' }, ultima
      ? `A última cópia foi a ${formatarDiaComAno(ultima)}, às ${formatarHora(ultima)}${dias > 0 ? `, há ${plural(dias, 'dia', 'dias')}` : ''}.`
      : 'Ainda não fez nenhuma cópia.'),
    h('p', { class: 'texto-legenda' }, 'Faça uma por semana e guarde o ficheiro onde quiser, por exemplo no email ou nos Ficheiros.'),
    // Exportar é o que se faz todas as semanas, por isso vem primeiro.
    h('div', { class: 'botoes' },
      botao('Exportar cópia', { classe: 'botao--secundario', iconeNome: 'exportar', onclick: () => exportarCopia(ctx) }),
      botaoImportar(ctx))));

  // O que faz. Mudar troca as palavras ao gravar e propõe a regra da primeira área, sem a impor.
  const areasGuardadas = Array.isArray(doc.espaco.areas) ? doc.espaco.areas : [];
  const fAreas = escolherAreas({
    areas: areasGuardadas, rotulo: 'O que faz?', esconderRotulo: true,
    depois: 'Ao gravar, as palavras mudam. Os serviços, as pessoas e as marcações ficam como estão.',
    aoMudar: (areas) => mudarAreas(areas),
  });
  // O que a escolha propõe só aparece depois de a dona mexer, para não parecer que a regra dela mudou.
  const decisao = fAreas.el.querySelector('.decisao');
  if (decisao) decisao.hidden = true;
  const fraseDaProposta = h('p', { class: 'decisao__porque' });
  const usarProposta = botao('Usar a regra proposta', { classe: 'botao--secundario botao--pequeno', onclick: () => usarRegraProposta() });
  const acaoDaProposta = h('div', { class: 'decisao__acao', hidden: true }, fraseDaProposta, usarProposta);
  decisao?.append(acaoDaProposta);

  // Espaço, sítios, regra e nível. O exemplo da mensagem usa o primeiro serviço e os textos da dona.
  const fEspaco = formEspaco(doc.espaco, {
    regra: doc.regra, servico: doc.servicos.find((s) => s.ativo) ?? null, textos: doc.textos, agora,
  });
  const fSitios = formSitios(doc.espaco, {
    esconderRotulo: true,
    // Um sítio com marcações desliga-se em vez de se apagar, para elas continuarem a ter sítio.
    emUso: (id) => sitioEmUso(loja.doc, id),
    obterEspaco: () => fEspaco.atual(),
    aoMudar: ({ sitios }) => fEspaco.mudar({ sitios }),
  });
  const opcoesDaRegra = { inicio: true, marcacoesAntes: true, demo: ctx.demo };
  let fRegra = formRegra(doc.regra, doc.espaco, opcoesDaRegra);
  let areasEscolhidas = [...areasGuardadas];
  let propostaAtual = null;

  // As palavras do nome, a ida a casa das pessoas e a regra proposta seguem as áreas escolhidas.
  function mudarAreas(areas) {
    areasEscolhidas = areas;
    fEspaco.mudar({ areas });
    fSitios.mudar({ areas });
    const r = regraProposta(doc.regra, areas);
    const mudou = areas.join() !== areasGuardadas.join();
    propostaAtual = r && r.diferente && mudou ? r : null;
    acaoDaProposta.hidden = !propostaAtual;
    fraseDaProposta.textContent = propostaAtual ? `Regra proposta. ${regraNumaFrase(propostaAtual.regra)}` : '';
  }

  // Troca a regra de baixo pela proposta. Só fica com Gravar alterações.
  function usarRegraProposta() {
    if (!propostaAtual) return;
    const novo = formRegra(propostaAtual.regra, { ...doc.espaco, areas: areasEscolhidas }, opcoesDaRegra);
    fRegra.el.replaceWith(novo.el);
    fRegra = novo;
    acaoDaProposta.hidden = true;
    formulario.classList.add('definicoes__formulario--mudado');
    ctx.anunciar?.('A regra proposta ficou na secção A regra. Grave para ficar.');
    novo.el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  const fFabio = campo({
    rotulo: 'WhatsApp do Fábio, para o resumo', tipo: 'tel', opcional: true,
    valor: doc.espaco.whatsappDoFabio ? formatarTelefone(doc.espaco.whatsappDoFabio) : '',
    ajuda: FABIO_WHATSAPP ? 'Vazio, usa o número que vem com a app.' : 'O resumo do dia 30 vai para este número. Leva só totais.',
    atributos: { inputmode: 'tel', placeholder: '912 345 678' },
  });
  const gravar = botao('Gravar alterações', { classe: 'botao--primario botao--largo definicoes__gravar' });
  gravar.addEventListener('click', () => {
    const areas = fAreas.ler();
    // Quem já tinha áreas não fica sem nenhuma por engano. Os dados antigos, sem áreas, podem ficar.
    const semAreas = !areas.length && areasGuardadas.length > 0;
    fAreas.mostrarErro(semAreas ? 'Escolha pelo menos uma.' : null);
    const e = fEspaco.ler();
    const s = fSitios.ler();
    const r = fRegra.ler();
    let fabio = '';
    const tf = fFabio.entrada.value.trim();
    if (tf) {
      fabio = normalizarTelefone(tf) ?? '';
      fFabio.mostrarErro(fabio ? null : 'Este número não parece um telemóvel português.');
    } else fFabio.mostrarErro(null);
    if (semAreas || !e.ok || !s.ok || !r.ok || (tf && !fabio)) {
      ctx.toast('Há campos por corrigir');
      return;
    }
    ctx.formularioGravado?.();
    ctx.mudar((d) => {
      // A cidade e o WhatsApp do espaço já não se pedem, e ficam guardados como estavam.
      d.espaco = {
        ...d.espaco, ...e.valores, areas, sitios: s.sitios, domicilio: s.domicilio, mbway: r.mbway, whatsappDoFabio: fabio,
      };
      d.regra = r.regra;
    }, { texto: 'Definições gravadas' });
  });
  // Os três blocos gravam-se juntos. Depois de mexer num campo, o botão fica preso em baixo
  // enquanto se percorre o formulário, para nunca ser preciso descer até ao fim para gravar.
  const formulario = h('div', { class: 'pilha definicoes__formulario' },
    seccao('O que faz?'), fAreas.el,
    seccao('O espaço'), fEspaco.el,
    seccao('Onde atende'), fSitios.el,
    seccao('A regra'), fRegra.el,
    seccao('Resumo do dia 30'), fFabio.el,
    gravar);
  const mudou = () => formulario.classList.add('definicoes__formulario--mudado');
  formulario.addEventListener('input', mudou);
  formulario.addEventListener('change', mudou);
  corpo.append(formulario);

  // Serviços, gravados um a um.
  const ativos = loja.doc.servicos.filter((s) => s.ativo).length;
  corpo.append(seccao('Serviços', ativos, plural(ativos, 'serviço', 'serviços')));
  corpo.append(listaServicos({
    obter: () => loja.doc.servicos,
    criar: (v) => ctx.mudar((d) => { d.servicos.push(criarServico(v)); }, { texto: 'Serviço acrescentado' }),
    editar: (id, v) => ctx.mudar((d) => {
      // A lista de preços com nome inteira, a área, e deixa de ser sugestão.
      d.servicos = d.servicos.map((x) => (x.id === id ? servicoEditado(x, v) : x));
    }, { texto: 'Serviço gravado' }),
    apagar: (id) => ctx.mudar((d) => {
      // Um serviço já usado só se desliga, para as marcações antigas continuarem a ter nome.
      if (servicoEmUso(d, id)) d.servicos = d.servicos.map((s) => (s.id === id ? { ...s, ativo: false } : s));
      else d.servicos = d.servicos.filter((s) => s.id !== id);
    }, { texto: 'Serviço apagado' }),
    areas: () => loja.doc.espaco.areas ?? [],
  }).el);

  // Vibrar ao confirmar. Fica só neste telemóvel, fora dos dados e da cópia.
  const vibracao = h('input', { class: 'interruptor__controlo', type: 'checkbox', role: 'switch' });
  vibracao.checked = vibrarLigado();
  vibracao.addEventListener('change', () => mudarVibrar(vibracao.checked));
  corpo.append(seccao('Vibração'), h('label', { class: 'interruptor' },
    h('span', { class: 'interruptor__texto' }, 'Vibrar ao confirmar', h('small', {}, 'Só em telemóveis Android.')),
    vibracao));

  // Quem está registado e apagar. "Pacientes registados", "Alunos registados".
  const pessoas = doc.clientes.length;
  const pessoa = negocioDe(doc).palavras.pessoa;
  corpo.append(seccao(`${maiuscula(pessoa.plural)} ${concordar('registado', pessoa, true)}`, pessoas,
    `${quantos(pessoas, pessoa)} ${concordar('registado', pessoa, pessoas !== 1)}`));
  corpo.append(h('p', { class: 'texto-secundario' }, pessoas
    ? 'Se alguém pedir, apague os dados dessa pessoa.'
    : 'Ainda não há ninguém registado. Cada pessoa fica registada na primeira marcação.'));
  if (pessoas) corpo.append(h('div', { class: 'botoes' }, botao('Apagar os dados de uma pessoa', { classe: 'botao--secundario', iconeNome: 'cliente', onclick: () => abrirApagarCliente(ctx) })));

  corpo.append(seccao('Apagar tudo'));
  corpo.append(h('p', { class: 'texto-secundario' }, 'Apaga os dados todos deste telemóvel. Pede confirmação antes.'));
  corpo.append(h('div', { class: 'botoes' }, botao('Apagar tudo', { classe: 'botao--perigo', iconeNome: 'apagar', onclick: () => abrirApagarTudo(ctx) })));

  corpo.append(h('p', { class: 'texto-legenda versao' }, `Menos Faltas, versão ${VERSAO_APP}`));

  return [cabecalhoCompacto('Definições', ctx.voltarPara ?? '#hoje'), corpo];
}
