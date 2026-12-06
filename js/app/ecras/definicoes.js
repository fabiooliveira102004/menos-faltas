// Autor: Fábio Daniel Araújo Oliveira
// Ecrã Definições e cópia de segurança. Os dados do espaço, a regra, o nível de uso,
// os serviços, o número do Fábio para o resumo e a data da última cópia, com o aviso
// de que os dados só existem neste telemóvel. Exportar e importar a cópia, apagar uma
// cliente e as marcações dela, e apagar tudo com confirmação escrita.

import {
  exportar, nomeDaCopia, registarCopia, importar, ErroDados, apagarCliente, criarServico,
  formatarDiaComAno, formatarHora, normalizarTelefone, formatarTelefone,
} from '../../nucleo/index.js';
import { h, icone, botao, campo, limpar } from '../dom.js';
import { cabecalhoCompacto, seccao } from './comum.js';
import { criarFolha, confirmar } from '../folhas.js';
import { formEspaco, formRegra, listaServicos } from './formularios.js';
import {
  resumoDoDocumento, plural, procurarClientes, confirmacaoEscritaValida, PALAVRA_APAGAR, servicoEmUso,
  telefoneParaMostrar, diasDesdeCopia,
} from '../logica.js';
import { FABIO_WHATSAPP, VERSAO_APP } from '../config.js';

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
      `O ficheiro tem ${r.nome ? `o espaço ${r.nome}, ` : ''}${plural(r.clientes, 'cliente', 'clientes')}, ${plural(r.marcacoes, 'marcação', 'marcações')} e ${plural(r.perdas, 'falta registada', 'faltas registadas')}.${quando}`,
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
  const fProcurar = campo({ rotulo: 'Procurar cliente', tipo: 'search', prefixoIcone: 'procurar', atributos: { placeholder: 'Nome ou telemóvel', autocomplete: 'off' } });
  const ul = h('ul', { class: 'lista', role: 'list' });
  const { fechar } = criarFolha({
    titulo: 'Apagar uma cliente',
    corpo: [h('p', { class: 'texto-secundario' }, 'Apaga o nome, o telemóvel e as marcações dela. As faltas continuam a contar nos Números, sem o nome.'), fProcurar.el, ul],
  });
  function desenhar() {
    limpar(ul);
    const t = fProcurar.entrada.value;
    const lista = t.trim() ? procurarClientes(loja.doc.clientes, t, 20) : [...loja.doc.clientes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).slice(0, 30);
    if (!lista.length) ul.append(h('li', { class: 'lista__vazia texto-secundario' }, loja.doc.clientes.length ? 'Nenhuma cliente com esse nome.' : 'Ainda não há clientes.'));
    for (const c of lista) {
      const n = loja.doc.marcacoes.filter((m) => m.clienteId === c.id).length;
      ul.append(h('li', {}, h('button', {
        type: 'button', class: 'lista__linha',
        onclick: async () => {
          await fechar();
          const ok = await confirmar({
            titulo: `Apagar ${c.nome}?`,
            texto: [`Apaga a cliente e ${plural(n, 'marcação', 'marcações')}. Não se pode desfazer.`],
            sim: 'Apagar cliente',
            perigo: true,
          });
          if (!ok) return;
          try {
            loja.substituir(apagarCliente(loja.doc, c.id));
            ctx.toast(`${c.nome} foi apagada`);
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
        h('p', {}, ctx.demo ? 'Na demonstração, a app volta ao início.' : 'Clientes, marcações, faltas, serviços e textos. Só se recuperam com uma cópia de segurança.'))),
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
  const corpo = h('div', { class: 'pilha' });

  corpo.append(h('div', { class: 'aviso', role: 'note' }, icone('escudo', 'aviso__icone'),
    h('div', { class: 'aviso__texto' },
      h('p', { class: 'aviso__titulo' }, 'Os dados só existem neste telemóvel'),
      h('p', {}, 'Não há cópia na nuvem. Se o telemóvel se perder, só a cópia de segurança os traz de volta.'))));

  // Cópia de segurança.
  const ultima = doc.meta.ultimaCopiaEm;
  const dias = diasDesdeCopia(doc, agora);
  corpo.append(seccao('Cópia de segurança'));
  corpo.append(h('div', { class: 'cartao pilha pilha--apertada' },
    h('p', {}, ultima
      ? `A última cópia foi a ${formatarDiaComAno(ultima)}, às ${formatarHora(ultima)}${dias > 0 ? `, há ${plural(dias, 'dia', 'dias')}` : ''}.`
      : 'Ainda não fez nenhuma cópia.'),
    h('p', { class: 'texto-legenda' }, 'Faça uma por semana e guarde o ficheiro onde quiser, por exemplo no email ou nos Ficheiros.'),
    h('div', { class: 'botoes' },
      botaoImportar(ctx),
      botao('Exportar cópia', { classe: 'botao--primario', iconeNome: 'exportar', onclick: () => exportarCopia(ctx) }))));

  // Espaço, regra e nível.
  const fEspaco = formEspaco(doc.espaco, { mbway: false, demo: ctx.demo });
  const fRegra = formRegra(doc.regra, doc.espaco, { inicio: true, marcacoesAntes: true, demo: ctx.demo });
  const fFabio = campo({
    rotulo: 'WhatsApp do Fábio, para o resumo', tipo: 'tel', opcional: true,
    valor: doc.espaco.whatsappDoFabio ? formatarTelefone(doc.espaco.whatsappDoFabio) : '',
    ajuda: FABIO_WHATSAPP ? 'Vazio, usa o número que vem com a app.' : 'O resumo do dia 30 vai para este número. Leva só totais.',
    atributos: { inputmode: 'tel', placeholder: '912 345 678' },
  });
  const gravar = botao('Gravar alterações', { classe: 'botao--primario botao--largo' });
  gravar.addEventListener('click', () => {
    const e = fEspaco.ler();
    const r = fRegra.ler();
    let fabio = '';
    const tf = fFabio.entrada.value.trim();
    if (tf) {
      fabio = normalizarTelefone(tf) ?? '';
      fFabio.mostrarErro(fabio ? null : 'Este número não parece um telemóvel português.');
    } else fFabio.mostrarErro(null);
    if (!e.ok || !r.ok || (tf && !fabio)) {
      ctx.toast('Há campos por corrigir');
      return;
    }
    ctx.formularioGravado?.();
    ctx.mudar((d) => {
      d.espaco = { ...d.espaco, ...e.valores, mbway: r.mbway, whatsappDoFabio: fabio };
      d.regra = r.regra;
    }, { texto: 'Definições gravadas' });
  });
  corpo.append(seccao('O espaço'), fEspaco.el);
  corpo.append(seccao('A regra'), fRegra.el);
  corpo.append(seccao('Resumo do dia 30'), fFabio.el);
  corpo.append(gravar);

  // Serviços, gravados um a um.
  corpo.append(seccao('Serviços'));
  corpo.append(listaServicos({
    obter: () => loja.doc.servicos,
    criar: (v) => ctx.mudar((d) => { d.servicos.push(criarServico(v)); }, { texto: 'Serviço acrescentado' }),
    editar: (id, v) => ctx.mudar((d) => {
      const s = d.servicos.find((x) => x.id === id);
      if (s) Object.assign(s, v);
    }, { texto: 'Serviço gravado' }),
    apagar: (id) => ctx.mudar((d) => {
      // Um serviço já usado só se desliga, para as marcações antigas continuarem a ter nome.
      if (servicoEmUso(d, id)) d.servicos = d.servicos.map((s) => (s.id === id ? { ...s, ativo: false } : s));
      else d.servicos = d.servicos.filter((s) => s.id !== id);
    }, { texto: 'Serviço apagado' }),
  }).el);

  // Clientes e apagar.
  corpo.append(seccao('Clientes'));
  corpo.append(h('p', { class: 'texto-secundario' }, `${plural(doc.clientes.length, 'cliente registada', 'clientes registadas')}. Se uma cliente pedir, apague os dados dela.`));
  corpo.append(h('div', { class: 'botoes' }, botao('Apagar uma cliente', { classe: 'botao--secundario', iconeNome: 'cliente', onclick: () => abrirApagarCliente(ctx) })));

  corpo.append(seccao('Apagar tudo'));
  corpo.append(h('div', { class: 'botoes' }, botao('Apagar tudo', { classe: 'botao--perigo', iconeNome: 'apagar', onclick: () => abrirApagarTudo(ctx) })));

  corpo.append(h('p', { class: 'texto-legenda versao' }, `Menos Faltas, versão ${VERSAO_APP}`));

  return [cabecalhoCompacto('Definições', ctx.voltarPara ?? '#hoje'), corpo];
}
