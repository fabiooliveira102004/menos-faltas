// Autor: Fábio Daniel Araújo Oliveira
// As folhas que mexem em marcações e faltas, com as palavras do negócio da dona (Nova aula,
// Paciente, Disciplina). Nova marcação (quem marca com a última vez à vista, Já veio antes? a
// quem é novo na app, quem recebe as mensagens nas explicações, o serviço agrupado por área, o
// preço com os preços com nome e o último preço da pessoa proposto, onde quando há mais de um
// sítio ou ida a casa, dia e hora, as aulas que se repetem todas as semanas, a decisão do
// pré-pagamento em letra grande, o pré-pagamento só desta vez depois de uma falta e a mensagem que
// vai sair), Registar falta com a pessoa primeiro, Mudar dia e hora, e Desmarcou (a app vê pela
// regra se foi a tempo e propõe a resposta). Quando a hora proposta muda sozinha, o valor novo
// chega a desvanecer, e os avisos que vão e vêm (outra marcação à mesma hora, prazo curto, aulas
// por cima de outras) entram e saem como os erros dos campos.

import {
  hoje, amanha, proximoSabado, dataDeLisboa, diaLisboa, horaLisboa, isoLisboa, formatarDiaCurto,
  formatarDia, formatarHora, formatarEuros, criarCliente, criarContacto, criarMarcacao, perdaRapida,
  preencher, linkWhatsApp, resultadoDaDesmarcacao, chaveDaDesmarcacao, calcularPerda, horasEntre,
  primeiroNome, DIAS_DA_SEMANA, partesLisboa, prazoCurto, prazoDoSinal, formatarPrazo, negocioDoEspaco,
  historicoCliente, decidirSinal, propostaDestaVez, pedeSinalNaProxima, HORAS_MINIMAS_PARA_SINAL,
  precosDoServico, precoProposto, textoDoPrecoProposto, mesmoNomeDePreco, ultimaMarcacao, PRECO_MAXIMO_CENT,
  perguntarOnde, opcoesDeOnde, sitioProposto, sitiosAtivos, SITIO_CASA,
  servicoDaPrimeiraVez, tipoDeNegocio, areasValidas, quantos, concordar, juntarComE, TEXTOS_GENERICOS,
  criarSerie, datasDaSerie, conflitosDaSerie, textoDaRepeticao, MAXIMO_DA_SERIE,
  artigoDoNome, somarDias, normalizarTelefone, haQuantoTempo,
} from '../nucleo/index.js';
import { h, icone, campo, escolhas, valorEscolhido, limpar, botao, semQuebra, anunciar } from './dom.js';
import { criarFolha, lerToken } from './folhas.js';
import {
  validarTelefoneCliente, partesDaMensagem, telefoneParaMostrar, destinoWhatsApp,
  centimosDeTexto, textoDeCentimos, horaProposta, plural, refDaMarcacao,
  marcacoesSobrepostas, fimDaMarcacao, paraLer,
} from './logica.js';
import {
  fecharMarcacao, mensagemDa, modeloDa, valoresDa, semSinalSeguinte,
} from './acoes.js';
import { escolherPessoa, gruposDaLista } from './ecras/formularios.js';


// Variáveis curtas que nunca se partem ao meio no fim da linha ("10 €", "912 345 678", "Carla 7 dez").
// adiantamento e sinal são os nomes antigos de pre-pagamento, nos textos que a dona editou antes.
const SEM_PARTIR = new Set(['pre-pagamento', 'adiantamento', 'sinal', 'mbway', 'ref', 'hora', 'horas']);

// O artigo antes do nome do aluno, no fim de um bocado de texto ("Fica marcada a explicação do ").
const ARTIGO_ANTES_DO_ALUNO = /(^|[^\p{L}])(o|a|do|da|ao|à|no|na|pelo|pela) $/iu;

/**
 * Pré-visualização de uma mensagem com as variáveis destacadas. Com aoTrocarArtigo, o primeiro «do»
 * ou «da» antes do nome do aluno (nas mensagens para a mãe ou o pai) fica tocável, como o «na» do
 * exemplo do espaço, e o toque troca o artigo.
 * @param {string} modelo
 * @param {object} valores
 * @param {{aoTrocarArtigo?:() => void}} [opcoes]
 */
export function previaDaMensagem(modelo, valores, { aoTrocarArtigo = null } = {}) {
  const p = h('p', { class: 'mensagem-previa' });
  const partes = partesDaMensagem(modelo, valores);
  let anterior = null;
  let trocaFeita = !aoTrocarArtigo;
  for (const [i, parte] of partes.entries()) {
    const seguinte = partes[i + 1];
    const artigo = !trocaFeita && !parte.variavel && seguinte?.variavel && seguinte.nome === 'aluno' && !seguinte.emFalta
      ? ARTIGO_ANTES_DO_ALUNO.exec(parte.texto)
      : null;
    if (artigo) {
      trocaFeita = true;
      const inicio = parte.texto.slice(0, artigo.index + artigo[1].length);
      if (inicio) p.append(paraLer(inicio));
      p.append(h('button', { type: 'button', class: 'mensagem-previa__trocar', onclick: aoTrocarArtigo }, artigo[2]), ' ');
      anterior = parte;
      continue;
    }
    if (parte.variavel) {
      const classes = ['mensagem-previa__variavel'];
      if (parte.emFalta) classes.push('mensagem-previa__variavel--em-falta');
      if (SEM_PARTIR.has(parte.nome) && parte.texto.length <= 16) classes.push('mensagem-previa__variavel--inteira');
      p.append(h('span', { class: classes.join(' ') }, parte.texto));
    } else {
      // "{pré-pagamento} €" e "{horas} horas": a unidade fica na mesma linha que o número.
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
   Peças da Nova marcação, em funções puras que os testes chamam sem página
   --------------------------------------------------------- */

const minuscula = (t) => String(t ?? '').replace(/^./, (c) => c.toLowerCase());

/** O valor da escolha Outro valor no grupo dos preços. */
export const PRECO_OUTRO = 'outro';
/** Quem recebe as mensagens nas explicações. A própria pessoa, a mãe ou o pai. */
export const QUEM_RECEBE = Object.freeze(['proprio', 'mae', 'pai']);
/** As aulas que se repetem propõem-se até daqui a tantas semanas (quatro aulas). */
export const SEMANAS_DA_SERIE_PROPOSTAS = 3;

/**
 * A palavra de quem marca no género do nome. "aluna" para a Rita, "aluno" para o Tomás. Cliente e
 * paciente não mudam. Sem nome, a palavra como está.
 * @param {{singular:string}} palavra
 * @param {string} [nome]
 */
export function pessoaNoGenero(palavra, nome = '') {
  if (!temNome(nome) || artigoDoNome(nome) !== 'a' || !palavra.singular.endsWith('o')) return palavra.singular;
  return `${palavra.singular.slice(0, -1)}a`;
}

// O nome pode vir escrito ou como pessoa ({ nome, artigo }), com o artigo trocado à mão.
const temNome = (pessoa) => (typeof pessoa === 'object' && pessoa !== null
  ? Boolean(String(pessoa.nome ?? '').trim()) || pessoa.artigo === 'o' || pessoa.artigo === 'a'
  : Boolean(String(pessoa ?? '').trim()));

/** "Já é paciente", "Já é aluna" (para a Rita), a partir de "Já é" e da palavra do negócio. */
export function textoJaE(palavra, nome = '') {
  return `Já é ${pessoaNoGenero(palavra, nome)}`;
}

/**
 * As escolhas de Quem recebe as mensagens. "O próprio aluno", ou "A própria aluna" quando o nome
 * escrito é de rapariga (ou o artigo trocado à mão é «a»), a mãe e o pai.
 * @param {{singular:string, genero:'m'|'f'}} palavra a pessoa do negócio
 * @param {string|{nome?:string, artigo?:string|null}} [nome]
 */
export function opcoesDeQuemRecebe(palavra, nome = '') {
  const feminino = temNome(nome) ? artigoDoNome(nome) === 'a' : palavra.genero === 'f';
  const proprio = feminino ? `A própria ${pessoaNoGenero(palavra, nome)}` : `O próprio ${palavra.singular}`;
  return [{ valor: 'proprio', texto: proprio }, { valor: 'mae', texto: 'A mãe' }, { valor: 'pai', texto: 'O pai' }];
}

/** Os rótulos dos campos da mãe ou do pai. */
export function rotulosDoContacto(relacao) {
  return relacao === 'pai'
    ? { nome: 'Nome do pai', telefone: 'Telemóvel do pai', erroNome: 'Escreva o nome do pai.' }
    : { nome: 'Nome da mãe', telefone: 'Telemóvel da mãe', erroNome: 'Escreva o nome da mãe.' };
}

/**
 * Quem recebe as mensagens quando a folha abre para uma pessoa nova. A mãe, quando todas as áreas
 * do negócio têm quem receba por outra pessoa (explicações). Num negócio misto com treino ou
 * psicologia, a própria pessoa.
 * @param {string[]} areas espaco.areas
 */
export function quemRecebePorOmissao(areas) {
  const ids = areasValidas(areas);
  return ids.length > 0 && ids.every((id) => tipoDeNegocio(id).mostra.contacto) ? 'mae' : 'proprio';
}

/**
 * As escolhas do Preço para um serviço. Os preços com nome (o principal primeiro) e Outro valor,
 * ou o texto próprio do negócio (Orçamento na tatuagem).
 * @param {object} servico
 * @param {string} [textoOutro]
 * @returns {{valor:string, texto:string, extra?:string}[]}
 */
export function opcoesDePreco(servico, textoOutro = TEXTOS_GENERICOS.outroValor) {
  const precos = precosDoServico(servico).map((p, i) => ({ valor: `p${i}`, texto: p.nome, extra: formatarEuros(p.precoCent) }));
  return [...precos, { valor: PRECO_OUTRO, texto: textoOutro }];
}

/**
 * A escolha de preço que corresponde à proposta (de precoProposto). O preço com o mesmo nome, ou
 * Outro valor quando a pessoa pagou um valor sem nome ou um nome que já não existe. Sem proposta,
 * o preço principal.
 * @param {object} servico
 * @param {{nome:string|null, precoCent:number}|null} proposta
 * @returns {string} p0, p1 ou outro
 */
export function valorDaProposta(servico, proposta) {
  if (!proposta) return 'p0';
  if (proposta.nome === null) return PRECO_OUTRO;
  const i = precosDoServico(servico).findIndex((p) => mesmoNomeDePreco(p.nome, proposta.nome));
  return i >= 0 ? `p${i}` : PRECO_OUTRO;
}

/**
 * O preço escolhido na folha, { nome, precoCent }, com nome null em Outro valor. Um valor escrito
 * que não se lê dá { erro }. Zero vale, para uma aula experimental grátis.
 * @param {object} servico
 * @param {string|null} valor a escolha marcada (p0, p1, outro)
 * @param {string} [textoOutro] o que a dona escreveu em Outro valor
 */
export function precoDaEscolha(servico, valor, textoOutro = '') {
  if (valor === PRECO_OUTRO) {
    const precoCent = centimosDeTexto(textoOutro);
    if (precoCent === null) return { erro: 'Escreva o valor em euros, por exemplo 35.' };
    if (precoCent > PRECO_MAXIMO_CENT) return { erro: 'O valor parece alto demais.' };
    return { nome: null, precoCent };
  }
  const precos = precosDoServico(servico);
  const p = precos[Number(String(valor ?? 'p0').slice(1))] ?? precos[0];
  return { nome: p.nome, precoCent: p.precoCent };
}

/**
 * O serviço que a folha propõe para quem marca. O da última marcação dessa pessoa, se ainda
 * estiver em uso. A quem vem pela primeira vez, o serviço da primeira vez das áreas (a Avaliação na
 * fisioterapia). Nos outros casos, o primeiro serviço que não é o da primeira vez.
 * @param {object} p
 * @param {object[]} p.servicos os serviços em uso
 * @param {object|null} [p.cliente] a pessoa já registada
 * @param {boolean} [p.primeiraVez] pessoa nova que vem pela primeira vez
 * @param {object[]} [p.marcacoes]
 * @param {string[]} [p.areas]
 * @param {Date|string} [p.agora]
 * @returns {{id:string, motivo:'ultima'|'primeira'|null}}
 */
export function servicoProposto({ servicos, cliente = null, primeiraVez = false, marcacoes = [], areas = [], agora = new Date() }) {
  const ids = new Set(servicos.map((s) => s.id));
  if (cliente?.id) {
    const ultima = ultimaMarcacao({ clienteId: cliente.id, marcacoes, agora });
    if (ultima && ids.has(ultima.servicoId)) return { id: ultima.servicoId, motivo: 'ultima' };
  }
  const daPrimeira = servicoDaPrimeiraVez(servicos, areas);
  if (!cliente?.id && primeiraVez && daPrimeira) return { id: daPrimeira.id, motivo: 'primeira' };
  const outro = servicos.find((s) => s.id !== daPrimeira?.id) ?? servicos[0];
  return { id: outro.id, motivo: null };
}

/**
 * A frase por baixo do serviço quando a app propõe o da primeira vez. Os serviços da primeira vez
 * dos tipos são todos femininos (Avaliação, Primeira consulta, Avaliação física).
 */
export function ajudaDoServico(servico, motivo) {
  if (motivo !== 'primeira' || !servico) return '';
  return `A ${minuscula(servico.nome)} vem proposta para a primeira vez.`;
}

/**
 * A frase por baixo de Onde. A morada que vai na mensagem, ou o que a mensagem diz quando é em
 * casa da pessoa. Um sítio sem morada não diz nada (vai só o nome).
 * @param {{valor:string, morada?:string}|null} opcao de opcoesDeOnde
 */
export function ajudaDoOnde(opcao) {
  if (!opcao) return '';
  if (opcao.valor === SITIO_CASA) return 'A mensagem diz que vai a casa da pessoa.';
  const morada = String(opcao.morada ?? '').trim();
  return morada ? `${morada}. Vai na mensagem.` : '';
}

/** O último dia que a folha propõe para as aulas que se repetem, três semanas depois da primeira. */
export function ateDaSerieProposto(dia) {
  return somarDias(dia, 7 * SEMANAS_DA_SERIE_PROPOSTAS);
}

/**
 * O interruptor de Repetir, "Repetir todas as quintas" com "Até 30 de dezembro, 4 aulas." por baixo.
 * Desligado diz o que faz. Sem dia, "Repetir todas as semanas".
 * @param {object} p
 * @param {string} p.dia AAAA-MM-DD
 * @param {string} [p.ate] AAAA-MM-DD
 * @param {boolean} [p.ligado]
 * @param {{singular:string, plural:string}} p.palavra a marcação do negócio (aula, sessão)
 */
export function textoDoRepetir({ dia, ate = '', ligado = false, palavra }) {
  const desligado = 'À mesma hora, até ao dia que escolher.';
  if (!DIA_VALIDO.test(dia || '')) return { titulo: 'Repetir todas as semanas', detalhe: desligado };
  const inicio = dataDeLisboa(dia, '12:00');
  const titulo = textoDaRepeticao(inicio);
  if (!ligado) return { titulo, detalhe: desligado };
  if (!DIA_VALIDO.test(ate || '') || ate < dia) return { titulo, detalhe: 'Escolha até quando.' };
  const datas = datasDaSerie({ inicio, ate });
  return { titulo, detalhe: `Até ${formatarDiaCurto(datas.at(-1))}, ${quantos(datas.length, palavra)}.` };
}

/**
 * O aviso das aulas de uma série que calham por cima de outras marcações (sem contar a primeira,
 * que tem o aviso de sempre). null sem nenhuma.
 * @param {{inicio:Date}[]} conflitos de conflitosDaSerie
 * @param {{singular:string, plural:string}} palavra
 * @returns {{titulo:string, texto:string}|null}
 */
export function textoDosConflitos(conflitos, palavra) {
  if (!conflitos.length) return null;
  const dias = conflitos.map((c) => formatarDiaCurto(c.inicio));
  const outras = conflitos.length === 1 ? 'outra marcação' : 'outras marcações';
  return {
    titulo: `${maiuscula(quantos(conflitos.length, palavra))} por cima de ${outras}`,
    texto: `${conflitos.length === 1 ? 'Calha' : 'Calham'} a ${juntarComE(dias)}. Pode gravar na mesma, se for de propósito.`,
  };
}

// "faltou há 1 semana", "desmarcou em cima da hora ontem".
function fraseDaFalta(falta, agora) {
  const quando = haQuantoTempo(falta.data, agora);
  return falta.tipo === 'faltou' ? `faltou ${quando}` : `desmarcou em cima da hora ${quando}`;
}

/**
 * A decisão do pré-pagamento em letra grande, com o porquê por baixo, nas palavras da dona.
 * "Sem pré-pagamento" com "A sua regra só manda lembretes. O Pedro nunca faltou.", ou
 * "Pedir pré-pagamento de 5 €" com "A sua regra só manda lembretes, mas o Tiago faltou há 1 semana."
 * Quando pede pela regra, diz também como se paga.
 * @param {object} p
 * @param {object} p.decisao de decidirSinal
 * @param {object|null} [p.cliente] a pessoa já registada
 * @param {object|null} [p.hist] de historicoCliente
 * @param {boolean} [p.dispensado] a dona dispensou o pré-pagamento desta vez
 * @param {{singular:string, genero:'m'|'f'}} [p.palavra] a marcação do negócio
 * @param {Date|string} [p.agora]
 * @returns {{oQue:string, porque:string}}
 */
export function textoDaDecisao({ decisao, cliente = null, hist = null, dispensado = false, palavra = { singular: 'marcação', genero: 'f' }, agora = new Date() }) {
  if (dispensado) return { oQue: 'Pré-pagamento dispensado desta vez', porque: 'A regra continua igual para as próximas.' };
  const [oQue, ...resto] = String(decisao.texto).split(', ');
  const nome = primeiroNome(cliente?.nome);
  const quem = nome ? `${artigoDoNome(cliente)} ${nome}` : '';
  const falta = hist?.ultimaFalta ? fraseDaFalta(hist.ultimaFalta, agora) : '';
  switch (decisao.motivo) {
    case 'pedido desta vez': {
      if (!falta) return { oQue, porque: 'Só desta vez. A regra continua igual para os outros.' };
      if (cliente?.deConfianca) return { oQue, porque: `${maiuscula(quem || 'esta pessoa')} é de confiança, mas ${falta}.` };
      return { oQue, porque: `A sua regra só manda lembretes, mas ${quem || 'esta pessoa'} ${falta}.` };
    }
    case 'a regra não pede pré-pagamento': {
      let porque = 'A sua regra só manda lembretes.';
      if (quem && hist) porque += hist.faltosa ? ` ${maiuscula(quem)} ${falta}.` : ` ${maiuscula(quem)} nunca faltou.`;
      return { oQue, porque };
    }
    case 'nunca faltou':
      return { oQue, porque: quem ? `A sua regra só pede a quem já faltou, e ${quem} nunca faltou.` : 'A sua regra só pede a quem já faltou.' };
    case 'marcação muito perto': {
      const a = palavra.genero === 'f' ? 'A' : 'O';
      return { oQue, porque: `${a} ${palavra.singular} é daqui a menos de ${HORAS_MINIMAS_PARA_SINAL} horas e o pré-pagamento não chegava a tempo.` };
    }
    default: {
      let porque = resto.length ? `${maiuscula(resto.join(', '))}.` : '';
      if (decisao.pedir) porque = `${porque} Pago por MB WAY e descontado no preço, no dia. Fica consigo se faltar ou desmarcar em cima da hora.`.trim();
      return { oQue, porque };
    }
  }
}

/**
 * O aviso depois de gravar. "Marcada amanhã às 10h30", e numa série "4 aulas marcadas, todas as
 * quintas até 30 de dezembro." Com o pré-pagamento pedido diz onde fica à espera.
 * @param {object} p
 * @param {Date} p.inicio da primeira
 * @param {Date|string} p.agora
 * @param {boolean} [p.pedido]
 * @param {number} [p.quantas]
 * @param {string} [p.ate] o dia da última da série
 * @param {{singular:string, plural:string, genero:'m'|'f'}} [p.palavra]
 */
export function textoDaMarcacaoGravada({ inicio, agora, pedido = false, quantas = 1, ate = '', palavra = { singular: 'marcação', plural: 'marcações', genero: 'f' } }) {
  const espera = pedido ? ' O pré-pagamento fica à espera em Pré-pagamentos.' : '';
  if (quantas > 1) {
    const quando = minuscula(textoDaRepeticao(inicio).replace(/^Repetir /, ''));
    return `${maiuscula(quantos(quantas, palavra))} ${concordar('marcado', palavra, true)}, ${quando} até ${formatarDiaCurto(dataDeLisboa(ate, '12:00'))}.${espera}`;
  }
  const dia = diaLisboa(inicio) === hoje(agora) ? 'hoje' : diaLisboa(inicio) === amanha(agora) ? 'amanhã' : `para ${formatarDia(inicio)},`;
  const texto = `${maiuscula(concordar('marcado', palavra))} ${dia} às ${formatarHora(inicio)}`;
  return pedido ? `${texto}.${espera}` : texto;
}

/**
 * O aviso depois de Registar falta. Sem pessoa, como sempre. Com pessoa, diz quem e o que a app
 * faz da próxima vez que ela marcar (a regra pede, ou a app propõe pedir só desta vez).
 * @param {object} p
 * @param {string} [p.nome]
 * @param {'faltou'|'desmarcou_tarde'} p.tipo
 * @param {number} p.valorCent
 * @param {object} [p.regra]
 * @param {object|null} [p.cliente]
 */
export function textoDaFaltaRegistada({ nome = '', tipo, valorCent, regra = {}, cliente = null }) {
  const euros = formatarEuros(valorCent);
  const n = String(nome ?? '').trim();
  if (!n) return `${tipo === 'faltou' ? 'Falta registada' : 'Desmarcação registada'}, ${euros} perdidos`;
  const oQue = tipo === 'faltou' ? 'faltou' : 'desmarcou em cima da hora';
  const proxima = pedeSinalNaProxima(regra, cliente)
    ? 'Da próxima vez pede-se um pré-pagamento.'
    : 'Da próxima vez a app propõe pedir um pré-pagamento.';
  return `${n} ${oQue}, ${euros} perdidos. ${proxima}`;
}

/* ---------------------------------------------------------
   Peças de página da Nova marcação
   --------------------------------------------------------- */

/**
 * A lista dos serviços com o preço em coluna à direita. Com várias áreas, agrupada por área, com o
 * nome de cada uma por cima, como nas Definições.
 */
function grupoDeServicos({ rotulo, nome, servicos, areas, valor, aoMudar }) {
  const fs = h('fieldset', { class: 'escolhas escolhas--servicos' }, h('legend', { class: 'campo__rotulo' }, rotulo));
  for (const g of gruposDaLista(servicos, areas)) {
    if (g.nome) fs.append(h('p', { class: 'servicos__grupo' }, g.nome));
    for (const s of g.servicos) {
      const input = h('input', { type: 'radio', name: nome, value: s.id });
      if (s.id === valor) input.checked = true;
      input.addEventListener('change', () => aoMudar(s.id));
      fs.append(h('label', { class: 'escolha' }, input, h('span', {}, s.nome), h('span', { class: 'escolha__extra' }, formatarEuros(s.precoCent))));
    }
  }
  return fs;
}

/** Marca uma escolha de um grupo de rádios, sem avisar ninguém (a app propõe, não muda à força). */
function marcar(raiz, nome, valor) {
  const alvo = [...raiz.querySelectorAll(`input[name="${nome}"]`)].find((i) => i.value === valor);
  if (alvo) alvo.checked = true;
}

/** Troca o texto de um rótulo de campo, sem tocar no "(opcional)". */
function mudarRotulo(f, texto) {
  const rotulo = f.el.querySelector('.campo__rotulo');
  if (rotulo?.firstChild) rotulo.firstChild.nodeValue = texto;
}

/** Interruptor com o texto e a explicação pequena, como nas Definições. */
function interruptor(titulo, detalhe) {
  const entrada = h('input', { class: 'interruptor__controlo', type: 'checkbox', role: 'switch' });
  const tituloEl = h('span', {}, titulo);
  const detalheEl = h('small', {}, detalhe);
  const el = h('label', { class: 'interruptor' }, h('span', { class: 'interruptor__texto' }, tituloEl, detalheEl), entrada);
  return { el, entrada, tituloEl, detalheEl };
}

/** Texto de uma pessoa ou de uma frase posto na página, com o hífen do pré-pagamento que não parte. */
function porTexto(el, texto) {
  const t = semQuebra(texto);
  if (el.textContent !== t) el.textContent = t;
}

/* ---------------------------------------------------------
   Nova marcação
   --------------------------------------------------------- */

/**
 * Abre a folha Nova marcação (Nova aula, Nova sessão, Nova consulta, pelo negócio da dona).
 * @param {object} ctx
 * @param {{dia?:string}} [opcoes] dia já escolhido (a Agenda abre com o dia que está a ver, os outros com amanhã)
 */
export function abrirNovaMarcacao(ctx, { dia = null } = {}) {
  const { loja } = ctx;
  const agora = ctx.agora();
  const servicos = loja.servicosAtivos();
  const inicial = loja.doc;
  const espaco = inicial.espaco;
  const negocio = negocioDoEspaco(espaco);
  const { palavras, textos, mostra } = negocio;

  if (!servicos.length) {
    const os = palavras.servico.genero === 'f' ? 'as' : 'os';
    criarFolha({
      titulo: textos.nova,
      corpo: [h('div', { class: 'vazio' },
        h('p', { class: 'vazio__frase' }, `Ainda não há ${palavras.servico.plural}`),
        h('p', { class: 'vazio__ajuda' }, `Acrescente ${os} ${palavras.servico.plural} e os preços nas Definições. Depois cada ${palavras.marcacao.singular} faz-se em poucos toques.`),
        h('a', { class: 'botao botao--primario', href: '#definicoes', 'data-fechar-folha': true }, 'Abrir as Definições'))],
    });
    return;
  }

  const refs = inicial.marcacoes.map((m) => m.sinal?.ref).filter(Boolean);
  // O que a dona já escolheu à mão. A partir daí a app deixa de propor nesse campo.
  const mexido = { servico: false, preco: false, onde: false, destaVez: false, ate: false, telContacto: false };
  let chaveDaPessoa = '';
  let idDaPessoa = null;
  // O «do» ou «da» trocado com um toque na mensagem. null, a app adivinha pelo nome (ou usa o guardado).
  let artigoEscolhido = null;
  let servicoDosPrecos = null;
  let motivoDoServico = null;

  // Quem marca, com a última vez e a última falta por baixo.
  const fPessoa = escolherPessoa({
    clientes: inicial.clientes, marcacoes: inicial.marcacoes, perdas: inicial.perdas, espaco, agora, demo: ctx.demo,
    aoMudar: ({ nome }) => {
      // Se escreveu um número, passa-o para o campo do telemóvel.
      if (/^[\d\s+]{9,}$/.test(nome) && !fTelefone.entrada.value) fTelefone.entrada.value = nome;
      aoMudarPessoa();
    },
  });
  const sugestoesAbertas = () => fPessoa.el.querySelector('.sugestoes')?.hidden === false;

  const fJaVeio = escolhas({
    rotulo: textos.jaVeioAntes, nome: 'nova-ja-veio', valor: 'primeira',
    opcoes: [{ valor: 'primeira', texto: textos.primeiraVez }, { valor: 'ja', texto: textoJaE(palavras.pessoa) }],
    aoMudar: () => aoMudarPessoa(),
  });
  fJaVeio.hidden = true;

  // Quem recebe as mensagens (explicações). A mãe ou o pai com nome e telemóvel.
  const nomeQuem = 'nova-quem';
  const fQuem = mostra.contacto ? escolhas({
    rotulo: 'Quem recebe as mensagens', nome: nomeQuem, valor: quemRecebePorOmissao(espaco.areas),
    opcoes: opcoesDeQuemRecebe(palavras.pessoa), aoMudar: () => atualizar(),
  }) : null;
  const ajudaDoTelefone = ctx.demo
    ? 'Na demonstração, as mensagens vão para o seu número, que se põe na faixa do topo.'
    : 'As mensagens vão para este número.';
  const fNomeContacto = campo({ rotulo: 'Nome da mãe', atributos: { autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'next' } });
  const fTelContacto = campo({ rotulo: 'Telemóvel da mãe', tipo: 'tel', opcional: true, ajuda: ajudaDoTelefone, atributos: { inputmode: 'tel', autocomplete: 'off', placeholder: '912 345 678' } });
  fNomeContacto.el.hidden = true;
  fTelContacto.el.hidden = true;
  fNomeContacto.entrada.addEventListener('input', () => { fNomeContacto.mostrarErro(null); atualizar(); });
  fTelContacto.entrada.addEventListener('input', () => { mexido.telContacto = true; fTelContacto.mostrarErro(null); atualizar(); });

  const fTelefone = campo({ rotulo: 'Telemóvel', tipo: 'tel', opcional: true, atributos: { inputmode: 'tel', autocomplete: 'off', placeholder: '912 345 678' }, ajuda: ctx.demo ? ajudaDoTelefone : 'Para abrir a conversa certa no WhatsApp.' });
  const notaTelefone = h('p', { class: 'campo__ajuda', role: 'status', hidden: true });
  fTelefone.entrada.addEventListener('input', () => { fTelefone.mostrarErro(null); atualizar(); });

  // Serviço (ou Disciplina), agrupado por área quando há várias.
  const nomeServico = 'nova-servico';
  const fServico = grupoDeServicos({
    rotulo: maiuscula(palavras.servico.singular), nome: nomeServico, servicos, areas: espaco.areas, valor: servicos[0].id,
    aoMudar: () => { mexido.servico = true; motivoDoServico = null; proporPreco(); proporHora(); atualizar(); },
  });
  const ajudaServico = h('p', { class: 'campo__ajuda', hidden: true });
  const servicoAtual = () => loja.servico(valorEscolhido(fServico, nomeServico)) ?? servicos[0];

  // Preço, com os preços com nome do serviço e Outro valor.
  const nomePreco = 'nova-preco';
  let fPreco = null;
  const ajudaPreco = h('p', { class: 'campo__ajuda', hidden: true });
  const generico = textos.outroValor === TEXTOS_GENERICOS.outroValor;
  const fOutro = campo({
    rotulo: generico ? 'Valor desta vez' : textos.outroValor, sufixo: '€', atributos: { inputmode: 'decimal', autocomplete: 'off' },
    ajuda: generico
      ? `Fica só ${palavras.marcacao.genero === 'f' ? 'nesta' : 'neste'} ${palavras.marcacao.singular}. Os preços ${palavras.servico.genero === 'f' ? 'da' : 'do'} ${palavras.servico.singular} mudam-se nas Definições.`
      : `O preço ${palavras.marcacao.genero === 'f' ? 'desta' : 'deste'} ${palavras.marcacao.singular}.`,
  });
  fOutro.el.hidden = true;
  fOutro.entrada.addEventListener('input', () => { mexido.preco = true; fOutro.mostrarErro(null); atualizar(); });
  const precoCaixa = h('div', { class: 'pilha pilha--apertada' }, ajudaPreco, fOutro.el);

  function desenharPrecos(servico, valor) {
    const novo = escolhas({
      rotulo: 'Preço', nome: nomePreco, valor, opcoes: opcoesDePreco(servico, textos.outroValor),
      aoMudar: (v) => {
        mexido.preco = true;
        if (v === PRECO_OUTRO && !fOutro.entrada.value) fOutro.entrada.value = textoDeCentimos(servico.precoCent);
        atualizar();
        if (v === PRECO_OUTRO) fOutro.entrada.focus({ preventScroll: true });
      },
    });
    if (fPreco) fPreco.replaceWith(novo); else precoCaixa.prepend(novo);
    fPreco = novo;
  }

  // Onde, só com mais de um sítio ou com ida a casa das pessoas.
  const nomeOnde = 'nova-onde';
  const opcoesOnde = perguntarOnde(espaco) ? opcoesDeOnde(espaco) : [];
  const fOnde = opcoesOnde.length ? escolhas({
    rotulo: 'Onde', nome: nomeOnde, valor: sitioProposto({ clienteId: null, marcacoes: inicial.marcacoes, espaco }),
    opcoes: opcoesOnde.map((o) => ({ valor: o.valor, texto: o.texto })), aoMudar: () => { mexido.onde = true; atualizar(); },
  }) : null;
  const ajudaOnde = h('p', { class: 'campo__ajuda', hidden: true });
  const fMorada = campo({ rotulo: 'Morada', opcional: true, ajuda: 'Fica na ficha, para saber onde ir.', atributos: { autocomplete: 'off', autocapitalize: 'sentences', maxlength: 120 } });
  fMorada.el.hidden = true;
  fMorada.entrada.addEventListener('input', () => atualizar());

  // Dia e hora. A hora proposta acompanha o dia e o serviço até a dona lhe mexer.
  const diaInicial = diaInicialDaNova(agora, dia);
  const fDia = escolherDia({ nome: 'nova-dia', agora, diaPedido: dia, diaInicial });
  fDia.aoMudar(() => {
    // As aulas que se repetem acompanham o primeiro dia, até a dona escolher o último.
    const d = fDia.dia();
    if (fRepetir?.entrada.checked && !mexido.ate && DIA_VALIDO.test(d || '')) fAte.entrada.value = ateDaSerieProposto(d);
    proporHora();
    atualizar();
  });
  let horaMexida = false;
  const fHora = campo({
    rotulo: 'Hora', tipo: 'time', ajuda: ' ', atributos: { step: 900 },
    valor: horaParaODia(horaProposta, diaInicial, agora, { marcacoes: inicial.marcacoes, duracaoMin: servicos[0].duracaoMin }),
  });
  const ajudaHora = fHora.el.querySelector('.campo__ajuda');
  const avisoSobreposta = h('div', { class: 'aviso aviso--atencao aviso--vivo', role: 'status', hidden: true });
  const avisoPrazo = h('div', { class: 'aviso aviso--atencao aviso--prazo-curto aviso--vivo', role: 'status', hidden: true });

  function proporHora() {
    const d = fDia.dia();
    if (horaMexida || !DIA_VALIDO.test(d || '')) return;
    const antes = fHora.entrada.value;
    fHora.entrada.value = horaParaODia(horaProposta, d, ctx.agora(), { marcacoes: loja.doc.marcacoes, duracaoMin: servicoAtual().duracaoMin ?? 60 }, antes);
    if (horaMudouSozinha(antes, fHora.entrada.value, horaMexida)) assinalarMudanca(fHora.entrada);
  }

  // Repetir todas as semanas, até um dia (explicações, treino, consultas semanais).
  const fRepetir = mostra.repetir ? interruptor('Repetir todas as semanas', '') : null;
  const fAte = campo({ rotulo: 'Até quando', tipo: 'date', valor: '' });
  fAte.el.hidden = true;
  const avisoSerie = h('div', { class: 'aviso aviso--atencao aviso--vivo', role: 'status', hidden: true });
  fRepetir?.entrada.addEventListener('change', () => {
    const d = fDia.dia();
    if (fRepetir.entrada.checked && !fAte.entrada.value && DIA_VALIDO.test(d || '')) fAte.entrada.value = ateDaSerieProposto(d);
    fAte.mostrarErro(null);
    atualizar();
  });
  fAte.entrada.addEventListener('input', () => { mexido.ate = true; fAte.mostrarErro(null); atualizar(); });

  // Decisão, pré-pagamento só desta vez, dispensar, MB WAY e mensagem.
  const decisaoEl = h('div', { class: 'decisao', 'aria-live': 'polite' });
  const fDestaVez = interruptor('Pedir pré-pagamento desta vez', 'Pago por MB WAY e descontado no preço. Fica consigo se faltar ou desmarcar em cima da hora. A regra continua igual para os outros.');
  fDestaVez.el.hidden = true;
  fDestaVez.entrada.addEventListener('change', () => { mexido.destaVez = true; atualizar(); });
  const fDispensar = interruptor('Sem pré-pagamento desta vez', 'A regra continua igual para as próximas');
  fDispensar.entrada.addEventListener('change', () => atualizar());
  const fMbway = campo({
    rotulo: 'O seu número MB WAY', tipo: 'tel', ajuda: 'Só se pede uma vez. Vai nas mensagens que pedem o pré-pagamento.',
    atributos: { inputmode: 'tel', autocomplete: 'tel', placeholder: '912 345 678' },
  });
  fMbway.el.hidden = true;
  fMbway.entrada.addEventListener('input', () => { fMbway.mostrarErro(null); atualizar(); });
  const previaCaixa = h('div', { class: 'pilha pilha--apertada' });

  const enviar = h('a', { class: 'botao botao--primario', href: '#', target: '_blank', rel: 'noopener noreferrer' }, icone('mensagem'), 'Confirmar no WhatsApp');
  const guardar = botao('Gravar sem mensagem', { classe: 'botao--secundario' });

  desenharPrecos(servicos[0], 'p0');
  servicoDosPrecos = servicos[0].id;

  const { fechar } = criarFolha({
    titulo: textos.nova,
    classe: 'folha--nova',
    foco: fPessoa.entrada,
    corpo: [
      fPessoa.el,
      fJaVeio,
      fQuem,
      fNomeContacto.el,
      fTelContacto.el,
      fTelefone.el,
      notaTelefone,
      h('div', { class: 'pilha pilha--apertada' }, fServico, ajudaServico),
      precoCaixa,
      fOnde ? h('div', { class: 'pilha pilha--apertada' }, fOnde, ajudaOnde) : null,
      fMorada.el,
      fDia.grupo,
      fDia.outro.el,
      fHora.el,
      avisoSobreposta,
      fRepetir?.el ?? null,
      fRepetir ? fAte.el : null,
      fRepetir ? avisoSerie : null,
      decisaoEl,
      avisoPrazo,
      fDestaVez.el,
      fDispensar.el,
      fMbway.el,
      previaCaixa,
    ].filter(Boolean),
    rodape: [guardar, enviar],
  });

  fHora.entrada.addEventListener('input', () => { horaMexida = true; fHora.mostrarErro(null); atualizar(); });

  /**
   * Quem marca, lido da folha. A pessoa já registada (tocada nas sugestões, com o nome escrito por
   * inteiro, ou com o telemóvel de alguém que já está na app), o nome, o telemóvel e quem recebe.
   */
  function pessoaAtual() {
    const { cliente: pelaProcura, nome } = fPessoa.ler();
    const relacao = fQuem ? valorEscolhido(fQuem, nomeQuem) ?? 'proprio' : 'proprio';
    // O telemóvel de quem já está na app muda-se na ficha. Só se pede a quem não o tem.
    const pedeTelefone = relacao === 'proprio' && !pelaProcura?.telefone;
    let telefone = pelaProcura?.telefone ?? '';
    let erroTelefone = null;
    if (pedeTelefone) {
      const t = validarTelefoneCliente(fTelefone.entrada.value);
      telefone = t.telefone;
      erroTelefone = t.ok ? null : t.erro;
    }
    // Uma pessoa nova com o telemóvel de outra que já existe é a mesma pessoa.
    const peloTelefone = !pelaProcura && telefone ? loja.doc.clientes.find((c) => c.telefone === telefone) ?? null : null;
    const conhecida = pelaProcura ?? peloTelefone;
    const jaCliente = !conhecida && valorEscolhido(fJaVeio, 'nova-ja-veio') === 'ja';
    return { conhecida, peloTelefone, nome, telefone, erroTelefone, relacao, pedeTelefone, jaCliente };
  }

  // A pessoa mudou (outra pessoa da app, ou uma nova). Acerta a mãe ou o pai e volta a propor.
  function aoMudarPessoa() {
    const p = pessoaAtual();
    const chave = p.conhecida?.id ?? (p.nome ? `nova:${p.jaCliente}` : '');
    if (chave !== chaveDaPessoa) {
      const antes = idDaPessoa;
      chaveDaPessoa = chave;
      idDaPessoa = p.conhecida?.id ?? null;
      // Outra pessoa da app, outro artigo.
      if (idDaPessoa !== antes) artigoEscolhido = null;
      if (fQuem && p.conhecida) {
        const c = p.conhecida.contacto;
        marcar(fQuem, nomeQuem, c?.nome ? c.relacao : 'proprio');
        fNomeContacto.entrada.value = c?.nome ?? '';
        fTelContacto.entrada.value = c?.telefone ? telefoneParaMostrar(c.telefone, ctx.demo) : '';
        mexido.telContacto = false;
      } else if (fQuem && antes) {
        // De uma pessoa da app para uma nova, os campos da mãe ou do pai voltam ao início.
        marcar(fQuem, nomeQuem, quemRecebePorOmissao(espaco.areas));
        fNomeContacto.entrada.value = '';
        fTelContacto.entrada.value = '';
        mexido.telContacto = false;
      }
      if (p.conhecida) fMorada.entrada.value = p.conhecida.morada ?? '';
      mexido.destaVez = false;
      proporServico(p);
      proporPreco();
      proporOnde(p);
      proporHora();
    }
    atualizar();
  }

  function proporServico(p = pessoaAtual()) {
    if (mexido.servico) return;
    const proposta = servicoProposto({
      servicos, cliente: p.conhecida, primeiraVez: Boolean(p.nome) && !p.conhecida && !p.jaCliente,
      marcacoes: loja.doc.marcacoes, areas: espaco.areas, agora: ctx.agora(),
    });
    marcar(fServico, nomeServico, proposta.id);
    motivoDoServico = proposta.motivo;
  }

  // O preço proposto, o que a pessoa pagou da última vez neste serviço. Muda de serviço, muda a lista.
  function proporPreco() {
    const servico = servicoAtual();
    const mudouDeServico = servico.id !== servicoDosPrecos;
    if (mudouDeServico) mexido.preco = false;
    if (!mudouDeServico && mexido.preco) return;
    const p = pessoaAtual();
    const proposta = precoProposto({ servico, clienteId: p.conhecida?.id ?? null, marcacoes: loja.doc.marcacoes, agora: ctx.agora() });
    const valor = valorDaProposta(servico, proposta);
    desenharPrecos(servico, valor);
    servicoDosPrecos = servico.id;
    fOutro.entrada.value = valor === PRECO_OUTRO ? textoDeCentimos(proposta.precoCent) : '';
    fOutro.mostrarErro(null);
  }

  function proporOnde(p = pessoaAtual()) {
    if (!fOnde || mexido.onde) return;
    const id = sitioProposto({ clienteId: p.conhecida?.id ?? null, marcacoes: loja.doc.marcacoes, espaco });
    if (id) marcar(fOnde, nomeOnde, id);
  }

  // Monta a marcação a partir da folha. Devolve também os erros.
  function rascunho() {
    const erros = {};
    const doc = loja.doc;
    const agoraR = ctx.agora();
    const servico = servicoAtual();
    const p = pessoaAtual();
    if (!p.nome) erros.nome = 'Escreva o nome.';
    if (p.erroTelefone) erros.telefone = p.erroTelefone;

    // A mãe ou o pai.
    let contacto = null;
    if (fQuem && p.relacao !== 'proprio') {
      const rotulos = rotulosDoContacto(p.relacao);
      const nomeContacto = fNomeContacto.entrada.value.trim();
      const guardado = p.conhecida?.contacto;
      let telefoneContacto = '';
      if (!mexido.telContacto && guardado?.telefone && guardado.relacao === p.relacao) {
        telefoneContacto = guardado.telefone;
      } else {
        const t = validarTelefoneCliente(fTelContacto.entrada.value);
        if (!t.ok) erros.telContacto = t.erro;
        telefoneContacto = t.telefone;
      }
      if (!nomeContacto) erros.nomeContacto = rotulos.erroNome;
      contacto = { nome: nomeContacto, telefone: telefoneContacto, relacao: p.relacao };
    }

    // O preço.
    const preco = precoDaEscolha(servico, valorEscolhido(fPreco, nomePreco), fOutro.entrada.value);
    if (preco.erro) erros.preco = preco.erro;
    const precoCent = preco.erro ? servico.precoCent : preco.precoCent;

    // Onde. Com um sítio só, fica esse.
    const sitioId = fOnde ? valorEscolhido(fOnde, nomeOnde) : sitiosAtivos(doc.espaco)[0]?.id ?? null;
    const emCasa = sitioId === SITIO_CASA;
    const morada = emCasa ? fMorada.entrada.value.trim() : null;

    // Dia e hora.
    const d = fDia.dia();
    const hora = fHora.entrada.value;
    let inicio = null;
    if (!DIA_VALIDO.test(d || '')) erros.dia = 'Escolha o dia.';
    if (!HORA_VALIDA.test(hora || '')) erros.hora = 'Escolha a hora.';
    if (!erros.dia && !erros.hora) {
      inicio = dataDeLisboa(d, hora);
      if (inicio.getTime() < agoraR.getTime()) erros.hora = 'Essa hora já passou. Escolha outra hora, ou use Registar falta para uma falta antiga.';
    }

    // As aulas que se repetem.
    const repetir = Boolean(fRepetir?.entrada.checked);
    const ate = fAte.entrada.value;
    let datasSerie = null;
    if (repetir && DIA_VALIDO.test(d || '')) {
      if (!DIA_VALIDO.test(ate || '') || ate <= d) erros.ate = 'Escolha um dia depois do primeiro.';
      else if (inicio) {
        datasSerie = datasDaSerie({ inicio, ate });
        if (datasSerie.length < 2) erros.ate = 'Escolha um dia pelo menos uma semana depois do primeiro.';
        else if (datasSerie.length >= MAXIMO_DA_SERIE && ate > somarDias(d, 7 * (MAXIMO_DA_SERIE - 1))) erros.ate = 'No máximo um ano de semanas. Escolha um dia mais perto.';
      }
    }

    // O pré-pagamento. Pela regra, ou só desta vez a quem já faltou e a regra não pede.
    const regra = doc.regra;
    const paraRegra = p.conhecida ?? { id: null, nome: p.nome, jaCliente: p.jaCliente, deConfianca: false };
    const proposta = p.conhecida
      ? propostaDestaVez({ cliente: p.conhecida, regra, precoCent, marcacoes: doc.marcacoes, perdas: doc.perdas, agora: agoraR })
      : { mostrar: false, sugerir: false };
    const perto = inicio && (inicio.getTime() - agoraR.getTime()) / 3600000 < HORAS_MINIMAS_PARA_SINAL;
    const mostrarDestaVez = proposta.mostrar && proposta.sugerir && !perto;
    const destaVezLigado = mostrarDestaVez && (mexido.destaVez ? fDestaVez.entrada.checked : !p.conhecida?.deConfianca);
    const decisao = decidirSinal({
      cliente: paraRegra, regra, precoCent, marcacoes: doc.marcacoes, perdas: doc.perdas, inicio, agora: agoraR, destaVez: destaVezLigado,
    });
    const dispensado = decisao.pedir && !decisao.destaVez && fDispensar.entrada.checked;
    const ref = inicio ? refDaMarcacao(p.conhecida?.nome ?? p.nome, inicio, refs) : null;
    const t = decisao.transitado?.sinal;
    const sinal = t
      // O pré-pagamento pago na marcação desmarcada passa para esta. Sem data de receção, para não contar duas vezes.
      ? { estado: 'recebido', valorCent: t.valorCent, pedidoEm: null, recebidoEm: null, ref: t.ref }
      : !decisao.pedir
        ? { estado: 'nao_pedido', valorCent: 0, pedidoEm: null, recebidoEm: null, ref: null }
        : dispensado
          ? { estado: 'dispensado', valorCent: decisao.valorCent, pedidoEm: null, recebidoEm: null, ref: null }
          : { estado: 'pedido', valorCent: decisao.valorCent, pedidoEm: isoLisboa(agoraR), recebidoEm: null, ref };

    // O número MB WAY, pedido aqui da primeira vez que se pede um pré-pagamento.
    const pedeMbway = sinal.estado === 'pedido' && !doc.espaco.mbway && !ctx.demo;
    let mbway = null;
    if (pedeMbway) {
      mbway = normalizarTelefone(fMbway.entrada.value);
      if (!mbway) erros.mbway = 'Escreva o número MB WAY, um telemóvel começado por 9.';
    }

    const marcacao = inicio
      ? { inicio: isoLisboa(inicio), duracaoMin: servico.duracaoMin, precoCent, precoNome: preco.erro ? null : preco.nome, sitioId, sinal, servicoId: servico.id }
      : null;
    const chave = sinal.estado === 'pedido' ? 'confirmacao_sinal' : 'confirmacao';

    // A pessoa como fica, para a mensagem e para o WhatsApp (a mãe ou o pai, quando há).
    const conhecida = p.conhecida;
    const clienteMensagem = {
      ...(conhecida ?? {}),
      ...(artigoEscolhido ? { artigo: artigoEscolhido } : {}),
      id: conhecida?.id ?? null,
      nome: conhecida?.nome ?? p.nome,
      telefone: conhecida?.telefone || p.telefone,
      contacto: fQuem ? (contacto?.nome ? contacto : null) : (conhecida?.contacto ?? null),
      morada: morada ?? conhecida?.morada ?? '',
    };
    const hist = conhecida ? historicoCliente(conhecida.id, doc.marcacoes, doc.perdas, { jaCliente: conhecida.jaCliente }) : null;
    return {
      erros, servico, preco, precoCent, sitioId, morada, p, conhecida, contacto, clienteMensagem, hist, decisao, dispensado,
      mostrarDestaVez, destaVezLigado, sinal, pedeMbway, mbway, marcacao, chave, inicio, dia: d, hora, repetir, ate, datasSerie,
    };
  }

  function atualizar() {
    const r = rascunho();
    const doc = loja.doc;
    const agoraA = ctx.agora();
    const { p } = r;

    // Quem marca. Já veio antes? só a quem é novo na app, depois de escolher o nome.
    fJaVeio.hidden = !p.nome || Boolean(p.conhecida) || sugestoesAbertas();
    porTexto(fJaVeio.querySelector('input[value="ja"] + span'), textoJaE(palavras.pessoa, { nome: p.nome, artigo: artigoEscolhido }));
    fTelefone.el.hidden = !p.pedeTelefone;
    notaTelefone.hidden = !p.peloTelefone;
    // O telemóvel é de alguém que já está na app. A frase de pessoa nova deixa de valer.
    const info = fPessoa.el.querySelector('.info-cliente');
    if (p.peloTelefone) porTexto(notaTelefone, `Este número já é de ${p.peloTelefone.nome}. A marcação fica com essa pessoa.`);
    if (info) info.hidden = Boolean(p.peloTelefone) || !info.textContent;
    if (fQuem) {
      const nomeDaPessoa = { nome: p.conhecida?.nome ?? p.nome, artigo: artigoEscolhido ?? p.conhecida?.artigo ?? null };
      porTexto(fQuem.querySelector('input[value="proprio"] + span'), opcoesDeQuemRecebe(palavras.pessoa, nomeDaPessoa)[0].texto);
      const comContacto = p.relacao !== 'proprio';
      fNomeContacto.el.hidden = !comContacto;
      fTelContacto.el.hidden = !comContacto;
      if (comContacto) {
        const rotulos = rotulosDoContacto(p.relacao);
        mudarRotulo(fNomeContacto, rotulos.nome);
        mudarRotulo(fTelContacto, rotulos.telefone);
      }
    }

    // Serviço e preço.
    const textoServico = ajudaDoServico(r.servico, motivoDoServico);
    ajudaServico.hidden = !textoServico;
    porTexto(ajudaServico, textoServico);
    const outro = valorEscolhido(fPreco, nomePreco) === PRECO_OUTRO;
    fOutro.el.hidden = !outro;
    let textoPreco = '';
    if (!mexido.preco) {
      const proposta = precoProposto({ servico: r.servico, clienteId: p.conhecida?.id ?? null, marcacoes: doc.marcacoes, agora: agoraA });
      textoPreco = textoDoPrecoProposto({ proposta, cliente: p.conhecida, servico: r.servico });
    }
    ajudaPreco.hidden = !textoPreco;
    porTexto(ajudaPreco, textoPreco);

    // Onde.
    if (fOnde) {
      const opcao = opcoesOnde.find((o) => o.valor === r.sitioId) ?? null;
      const textoOnde = ajudaDoOnde(opcao);
      ajudaOnde.hidden = !textoOnde;
      porTexto(ajudaOnde, textoOnde);
    }
    fMorada.el.hidden = r.sitioId !== SITIO_CASA;

    // A hora que já passou avisa-se logo, sem esperar pelo Gravar.
    if (r.erros.hora?.startsWith('Essa hora')) fHora.mostrarErro(r.erros.hora);
    else if (!r.erros.hora) fHora.mostrarErro(null);
    // O dia e as horas como ficam na agenda, "Quarta, 9 de dezembro, das 12h00 às 13h00".
    ajudaHora.textContent = textoDoHorario(r.dia, r.hora, r.servico.duracaoMin);
    // Outra marcação à mesma hora.
    const sobrepostas = r.inicio ? marcacoesSobrepostas(doc.marcacoes, r.inicio, r.servico.duracaoMin) : [];
    mostrarSobreposicao(avisoSobreposta, textoDaSobreposicao(sobrepostas, (id) => loja.cliente(id)));

    // Repetir.
    if (fRepetir) {
      const t = textoDoRepetir({ dia: r.dia, ate: r.ate, ligado: r.repetir, palavra: palavras.marcacao });
      porTexto(fRepetir.tituloEl, t.titulo);
      porTexto(fRepetir.detalheEl, t.detalhe);
      fAte.el.hidden = !r.repetir;
      if (DIA_VALIDO.test(r.dia || '')) {
        fAte.entrada.min = somarDias(r.dia, 7);
        fAte.entrada.max = somarDias(r.dia, 7 * (MAXIMO_DA_SERIE - 1));
      }
      const conflitos = r.datasSerie ? conflitosDaSerie(r.datasSerie.slice(1), r.servico.duracaoMin, doc.marcacoes) : [];
      mostrarSobreposicao(avisoSerie, textoDosConflitos(conflitos, palavras.marcacao));
    }

    // Decisão em letra grande.
    const { oQue, porque } = textoDaDecisao({
      decisao: r.decisao, cliente: r.conhecida, hist: r.hist, dispensado: r.dispensado, palavra: palavras.marcacao, agora: agoraA,
    });
    // Só se troca quando muda, para o leitor de ecrã não repetir a cada letra.
    if (decisaoEl.dataset.texto !== `${oQue}|${porque}`) {
      decisaoEl.dataset.texto = `${oQue}|${porque}`;
      limpar(decisaoEl).append(
        h('p', { class: 'decisao__o-que' }, oQue),
        h('p', { class: 'decisao__porque' }, porque),
      );
    }
    fDestaVez.el.hidden = !r.mostrarDestaVez;
    fDestaVez.entrada.checked = r.destaVezLigado;
    fDispensar.el.hidden = !(r.decisao.pedir && !r.decisao.destaVez);
    fMbway.el.hidden = !r.pedeMbway;

    // Prazo do pré-pagamento curto (marcação perto, ou o prazo puxado para a noite anterior), em letra grande.
    const curto = r.sinal.estado === 'pedido' && r.marcacao && prazoCurto(r.marcacao, doc.regra);
    const textoPrazo = curto ? `O pré-pagamento tem de chegar até ${formatarPrazo(prazoDoSinal(r.marcacao, doc.regra), agoraA)}.` : '';
    avisoPrazo.hidden = !curto;
    if (curto && avisoPrazo.dataset.texto !== textoPrazo) {
      avisoPrazo.dataset.texto = textoPrazo;
      limpar(avisoPrazo).append(icone('relogio', 'aviso__icone'), h('div', { class: 'aviso__texto' },
        h('p', { class: 'aviso__titulo' }, 'O prazo do pré-pagamento é curto'),
        h('p', {}, `${textoPrazo} Peça-lhe que o envie logo.`)));
    }

    // Mensagem que vai sair, só depois de haver nome, para não mostrar as chavetas.
    // Sem dia ou sem hora ainda não há prazo do pré-pagamento, por isso o pedido fica sem data.
    // Com a mãe ou o pai escolhidos e o nome ainda por escrever, a mensagem já é a deles, com o
    // {nome} em falta, e não a do próprio aluno.
    const semNome = Boolean(r.contacto && !r.contacto.nome);
    const clientePrevia = semNome ? { ...r.clienteMensagem, contacto: { ...r.contacto, nome: '-' } } : r.clienteMensagem;
    const contexto = {
      marcacao: r.marcacao ?? { inicio: null, precoCent: r.precoCent, sitioId: r.sitioId, sinal: { ...r.sinal, pedidoEm: null } },
      cliente: clientePrevia,
      servico: r.servico,
      espaco: r.mbway ? { ...doc.espaco, mbway: r.mbway } : doc.espaco,
      regra: doc.regra,
    };
    const valores = valoresDa(ctx, contexto);
    if (semNome) valores.nome = '';
    const modelo = modeloDa(ctx, r.chave, { marcacao: contexto.marcacao, cliente: clientePrevia, servico: r.servico });
    // Nas mensagens para a mãe ou o pai, o «do» ou «da» do aluno troca-se com um toque.
    const artigoAgora = artigoDoNome(clientePrevia);
    const trocarArtigo = () => {
      artigoEscolhido = artigoAgora === 'a' ? 'o' : 'a';
      atualizar();
      previaCaixa.querySelector('.mensagem-previa__trocar')?.focus();
      anunciar(`Fica «d${artigoEscolhido} ${valores.aluno}»`);
    };
    const previa = r.p.nome ? previaDaMensagem(modelo, valores, { aoTrocarArtigo: trocarArtigo }) : null;
    const troca = previa?.querySelector('.mensagem-previa__trocar');
    limpar(previaCaixa).append(h('p', { class: 'campo__rotulo' }, 'Mensagem que vai sair'), previa
      ?? h('p', { class: 'texto-legenda' }, 'Aparece quando escrever o nome.'));
    if (troca) {
      const idAjuda = 'nova-artigo-ajuda';
      troca.setAttribute('aria-describedby', idAjuda);
      previaCaixa.append(h('p', { class: 'campo__ajuda', id: idAjuda }, `Se «${troca.textContent} ${valores.aluno}» não soar bem, toque para trocar.`));
    }
    const texto = preencher(modelo, valores);
    enviar.href = linkWhatsApp(destinoWhatsApp(r.clienteMensagem, ctx.numeroExperimente), texto);
    return r;
  }

  function mostrarErros(erros) {
    fPessoa.mostrarErro(erros.nome ?? null);
    fTelefone.mostrarErro(erros.telefone ?? null);
    fNomeContacto.mostrarErro(erros.nomeContacto ?? null);
    fTelContacto.mostrarErro(erros.telContacto ?? null);
    fOutro.mostrarErro(erros.preco ?? null);
    fDia.outro.mostrarErro(erros.dia ?? null);
    fHora.mostrarErro(erros.dia ? null : erros.hora ?? null);
    fAte.mostrarErro(erros.ate ?? null);
    fMbway.mostrarErro(erros.mbway ?? null);
    const ordem = [
      ['nome', fPessoa.entrada], ['nomeContacto', fNomeContacto.entrada], ['telContacto', fTelContacto.entrada],
      ['telefone', fTelefone.entrada], ['preco', fOutro.entrada], ['dia', fDia.outro.entrada], ['hora', fHora.entrada],
      ['ate', fAte.entrada], ['mbway', fMbway.entrada],
    ];
    ordem.find(([k]) => erros[k])?.[1].focus();
  }

  // Grava a pessoa (se for nova, ou o que mudou nela) e a marcação, ou as da série.
  // Devolve falso se houver erros. aoVoltar guarda o visto para quando a dona voltar do WhatsApp.
  function gravar(r, aoVoltar = false) {
    if (Object.keys(r.erros).length) {
      mostrarErros(r.erros);
      return false;
    }
    const agoraG = ctx.agora();
    const nova = r.conhecida ? null : criarCliente({
      nome: r.p.nome, telefone: r.p.telefone, jaCliente: r.p.jaCliente, contacto: r.contacto, morada: r.morada ?? '', artigo: artigoEscolhido, agora: agoraG,
    });
    const clienteId = r.conhecida?.id ?? nova.id;
    const marcacoes = r.datasSerie
      ? criarSerie({ clienteId, servico: r.servico, preco: r.preco, sitioId: r.sitioId, inicio: r.inicio, ate: r.ate, sinal: r.sinal, agora: agoraG }).marcacoes
      : [criarMarcacao({ clienteId, servico: r.servico, inicio: r.inicio, sinal: r.sinal, preco: r.preco, sitioId: r.sitioId, agora: agoraG })];
    // O pré-pagamento pedido só desta vez, por cima da regra, fica marcado na primeira.
    marcacoes[0].destaVez = Boolean(r.decisao.destaVez) && r.sinal.estado === 'pedido';
    const texto = textoDaMarcacaoGravada({
      inicio: r.inicio, agora: agoraG, pedido: r.sinal.estado === 'pedido', quantas: marcacoes.length, ate: diaLisboa(marcacoes.at(-1).inicio), palavra: palavras.marcacao,
    });
    ctx.mudar((doc) => {
      if (nova) doc.clientes.push(nova);
      else {
        const c = doc.clientes.find((x) => x.id === clienteId);
        if (c) {
          if (!c.telefone && r.p.telefone) c.telefone = r.p.telefone;
          if (fQuem) c.contacto = r.contacto ? criarContacto(r.contacto) : null;
          if (r.morada !== null) c.morada = r.morada;
          if (artigoEscolhido) c.artigo = artigoEscolhido;
        }
      }
      doc.marcacoes.push(...marcacoes);
      if (r.mbway) doc.espaco.mbway = r.mbway;
    }, { texto, destaque: marcacoes[0].id, visto: true, aoVoltar });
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
    if (gravar(rascunho())) fechar();
  });

  proporPreco();
  atualizar();
}

/* ---------------------------------------------------------
   Registar falta (que não estava na app), com a pessoa primeiro
   --------------------------------------------------------- */

export function abrirRegistarFalta(ctx) {
  const { loja } = ctx;
  const agora = ctx.agora();
  const servicos = loja.servicosAtivos();
  if (!servicos.length) {
    abrirNovaMarcacao(ctx); // mostra o ecrã vazio a pedir os serviços
    return;
  }
  const inicial = loja.doc;
  const negocio = negocioDoEspaco(inicial.espaco);
  let valorMexido = false;
  let servicoMexido = false;
  const nomeServico = 'falta-servico';

  // Quem faltou, opcional. Com o nome, a regra vê a falta quando essa pessoa voltar a marcar.
  const fPessoa = escolherPessoa({
    rotulo: 'Quem faltou', opcional: true, clientes: inicial.clientes, marcacoes: inicial.marcacoes, perdas: inicial.perdas,
    espaco: inicial.espaco, agora, demo: ctx.demo,
    ajuda: 'Com o nome, a app lembra-se da falta quando essa pessoa voltar a marcar.',
    aoMudar: () => propor(),
  });
  // Sem pessoa, o primeiro serviço que não é o da primeira vez (uma falta raramente é na avaliação).
  const inicialServico = loja.servico(servicoProposto({ servicos, areas: inicial.espaco.areas, agora }).id) ?? servicos[0];
  const fServico = grupoDeServicos({
    rotulo: maiuscula(negocio.palavras.servico.singular), nome: nomeServico, servicos, areas: inicial.espaco.areas, valor: inicialServico.id,
    aoMudar: () => { servicoMexido = true; proporValor(); },
  });
  const fTipo = emGrelha(escolhas({
    rotulo: 'O que aconteceu', nome: 'falta-tipo', valor: 'faltou',
    opcoes: [{ valor: 'faltou', texto: 'Faltou' }, { valor: 'desmarcou_tarde', texto: 'Desmarcou em cima da hora' }],
  }));
  const fDia = campo({ rotulo: 'Dia', tipo: 'date', valor: hoje(agora), atributos: { max: hoje(agora) } });
  const fValor = campo({ rotulo: 'Valor perdido', valor: textoDeCentimos(inicialServico.precoCent), sufixo: '€', atributos: { inputmode: 'decimal' }, ajuda: 'Vem do preço do serviço. Se ficou com algum pré-pagamento, desconte-o aqui.' });
  fValor.entrada.addEventListener('input', () => { valorMexido = true; fValor.mostrarErro(null); });

  const servicoAtual = () => loja.servico(valorEscolhido(fServico, nomeServico)) ?? inicialServico;

  // O valor vem do preço que a pessoa pagou da última vez nesse serviço, ou do principal.
  function proporValor() {
    if (valorMexido) return;
    const { cliente } = fPessoa.ler();
    const proposta = precoProposto({ servico: servicoAtual(), clienteId: cliente?.id ?? null, marcacoes: loja.doc.marcacoes, agora: ctx.agora() });
    fValor.entrada.value = textoDeCentimos(proposta.precoCent);
  }

  // Uma pessoa da app traz o serviço da última marcação, até a dona escolher outro.
  function propor() {
    const { cliente } = fPessoa.ler();
    if (cliente && !servicoMexido) {
      const proposta = servicoProposto({ servicos, cliente, marcacoes: loja.doc.marcacoes, areas: inicial.espaco.areas, agora: ctx.agora() });
      if (proposta.motivo === 'ultima') marcar(fServico, nomeServico, proposta.id);
    }
    proporValor();
  }

  const gravarBotao = botao('Registar falta', { classe: 'botao--primario' });
  const { fechar } = criarFolha({
    titulo: 'Registar falta',
    foco: fPessoa.entrada,
    corpo: [h('p', { class: 'texto-secundario' }, 'Para uma falta que não estava na app. Conta nos Números como as outras.'), fPessoa.el, fServico, fTipo, fDia.el, fValor.el],
    rodape: [botao('Cancelar', { classe: 'botao--secundario', 'data-fechar-folha': true }), gravarBotao],
  });
  gravarBotao.addEventListener('click', () => {
    const servico = servicoAtual();
    const valorCent = centimosDeTexto(fValor.entrada.value);
    const dia = fDia.entrada.value;
    let ok = true;
    if (valorCent === null) { fValor.mostrarErro('Escreva o valor em euros, por exemplo 35.'); ok = false; }
    if (!DIA_VALIDO.test(dia) || dia > hoje(ctx.agora())) { fDia.mostrarErro('Escolha um dia até hoje.'); ok = false; } else fDia.mostrarErro(null);
    if (!ok) return;
    const tipo = valorEscolhido(fTipo, 'falta-tipo');
    const { cliente, nome } = fPessoa.ler();
    // Um nome novo fica na app, para a regra o reconhecer quando marcar.
    const nova = !cliente && nome ? criarCliente({ nome, agora: ctx.agora() }) : null;
    const quem = cliente ?? nova;
    const perda = perdaRapida({ servico, data: dia, tipo, origem: 'rapida', valorCent, clienteId: quem?.id ?? null });
    const texto = textoDaFaltaRegistada({ nome: quem?.nome ?? '', tipo, valorCent, regra: loja.doc.regra, cliente: quem });
    ctx.mudar((doc) => {
      if (nova) doc.clientes.push(nova);
      doc.perdas.push(perda);
    }, { texto });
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

/** "Só muda esta aula. As outras aulas ficam como estão.", para uma marcação de uma série. */
export function textoDaSerieAoMudar(palavra = { singular: 'marcação', plural: 'marcações', genero: 'f' }) {
  const f = palavra.genero === 'f';
  return `Só muda ${f ? 'esta' : 'este'} ${palavra.singular}. ${f ? 'As outras' : 'Os outros'} ${palavra.plural} ficam como estão.`;
}

export function abrirMudarDiaHora(ctx, marcacao) {
  const { loja } = ctx;
  const agora = ctx.agora();
  const palavra = negocioDoEspaco(loja.doc.espaco).palavras.marcacao;
  const diaAntes = diaLisboa(marcacao.inicio);
  const horaAntes = horaLisboa(marcacao.inicio);
  // Um lembrete já mandado, ou uma confirmação, deixam de valer quando a hora muda.
  const jaLembrada = Boolean(marcacao.lembrete?.enviadoEm || marcacao.lembrete?.confirmadoEm);

  const fDia = escolherDia({ nome: 'mudar-dia', agora, diaPedido: diaAntes, diaInicial: diaAntes });
  const fHora = campo({ rotulo: 'Hora', tipo: 'time', valor: horaAntes, ajuda: ' ', atributos: { step: 900 } });
  const ajudaHora = fHora.el.querySelector('.campo__ajuda');
  const avisoSobreposta = h('div', { class: 'aviso aviso--atencao aviso--vivo', role: 'status', hidden: true });
  const notaLembrete = h('p', { class: 'campo__ajuda nota-lembrete', role: 'status', hidden: true });
  // Uma aula de uma série muda sozinha. As outras ficam no dia e na hora de sempre.
  const notaSerie = marcacao.serieId ? h('p', { class: 'campo__ajuda' }, textoDaSerieAoMudar(palavra)) : null;
  const gravarBotao = botao('Gravar', { classe: 'botao--primario' });
  const { fechar } = criarFolha({
    titulo: 'Mudar dia e hora',
    corpo: [fDia.grupo, fDia.outro.el, fHora.el, avisoSobreposta, notaLembrete, notaSerie].filter(Boolean),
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
    }, { texto: `${maiuscula(concordar('mudado', palavra))} para ${formatarDia(r.inicio)} às ${formatarHora(r.inicio)}`, destaque: marcacao.id });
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
    rotulo: `E o pré-pagamento de ${formatarEuros(marcacao.sinal?.valorCent ?? 0)}`, nome: 'desmarcou-sinal', valor: 'fica',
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
      porque += sinalRetidoCent ? `, já descontados os ${formatarEuros(sinalRetidoCent)} do pré-pagamento, que ficam consigo.` : '.';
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
