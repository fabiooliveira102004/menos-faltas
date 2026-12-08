// Autor: Fábio Daniel Araújo Oliveira
// A demonstração. Gera um salão com clientes e marcações inventadas, com as datas
// relativas a hoje, a partir dos serviços do Estúdio Malva (inventado, em Braga) ou dos
// serviços públicos de um salão (JSON da demonstração personalizada).
//
// O que a demonstração mostra (ecrã Demonstração da especificação)
// - Amanhã, 6 marcações e 4 por lembrar. Duas clientes novas (uma com sinal recebido, outra
//   com sinal pedido), uma cliente que já faltou com o sinal por receber e três fixas sem sinal.
// - Hoje, a Joana, cliente fixa, com uma manutenção de 35 € por fechar. E mais três fixas
//   às 12h00, 14h30 e 17h00 (as que já acabaram aparecem como Veio, as outras ainda vêm),
//   para o ecrã Hoje nunca ficar vazio, nem à noite nem ao domingo, depois de fechar a Joana.
//   O salão não abre ao domingo no histórico, mas hoje tem sempre marcações, seja que dia for.
//   Se a Joana ficar para o dia anterior e esse dia for domingo, passa para sábado.
// - Depois de amanhã, 3 marcações que já entram na fila de hoje (o primeiro lembrete sai uns
//   dias antes), e mais duas por dia até ao fim da semana, sem domingos, ainda sem lembrete.
// - Números, regra iniciada há 27 dias. Antes, 4 faltas e 128 €. Depois, 1 falta num gelinho
//   com 10 € de sinal retido (14 € perdidos) e 3 sinais recebidos.
//   Quando a Joana é marcada como Faltou, ficam 2 faltas e 49 €, menos 79 € do que antes.
// - Os telefones são inventados fora do plano de numeração (970...), por isso nunca vão
//   parar a um link wa.me e aparecem mascarados. O MB WAY também é inventado, só para o
//   espaço ter um número (a app troca-o nas mensagens da demonstração).
// - A descrição do MB WAY é o nome e o dia ("Carla 7 dez"), como numa marcação feita na app.
// - O Malva faz unhas e pestanas (espaco.areas), atende num sítio só, em Braga, e a manutenção tem
//   dois preços com nome, Normal (35 €) e Até 3 semanas (30 €). A Rosa, que vem de 3 em 3 semanas,
//   está marcada amanhã com o segundo. A Joana paga o Normal, para os Números ficarem iguais.

import { diaLisboa, somarDias, dataDeLisboa, somarHoras, isoLisboa, paraData } from './datas.js';
import { documentoVazio, criarServico, criarCliente, criarMarcacao } from './armazenamento.js';
import { REGRA_PADRAO, valorDoSinal, refDaMarcacao } from './regra.js';
import { ARTIGOS } from './mensagens.js';
import { areasValidas } from './tipos.js';
import { completarEspaco } from './sitios.js';
import { validarPrecos } from './precos.js';
import { registarResultado, perdaRapida } from './contas.js';
import { novoId } from './ids.js';

/** Serviços propostos na configuração e usados no Estúdio Malva. */
export const SERVICOS_SUGERIDOS = Object.freeze([
  Object.freeze({ nome: 'Gelinho', precoCent: 2400, duracaoMin: 60 }),
  Object.freeze({ nome: 'Manutenção de gel', precoCent: 3500, duracaoMin: 90 }),
  Object.freeze({ nome: 'Gel sobre unha natural', precoCent: 4500, duracaoMin: 90 }),
  Object.freeze({ nome: 'Lifting de pestanas', precoCent: 3000, duracaoMin: 60 }),
]);

/** O estúdio inventado da demonstração genérica. */
export const ESTUDIO_DEMO = Object.freeze({ nome: 'Estúdio Malva', cidade: 'Braga' });
/** As áreas do Estúdio Malva. */
export const AREAS_DEMO = Object.freeze(['unhas', 'pestanas']);
/** Os preços com nome da manutenção do Malva. O primeiro é o preço de sempre. */
export const PRECOS_DA_MANUTENCAO_DEMO = Object.freeze([
  Object.freeze({ nome: 'Normal', precoCent: 3500 }),
  Object.freeze({ nome: 'Até 3 semanas', precoCent: 3000 }),
]);

/** A regra começou há tantos dias. */
export const DIAS_DESDE_A_REGRA = 27;
/** Marcações das quatro semanas antes, para a taxa de faltas. */
export const MARCACOES_ANTES_DEMO = 48;
/** Total perdido nas quatro semanas antes (alvo, conseguido exatamente com os serviços do Malva). */
export const PERDIDO_ANTES_DEMO_CENT = 12800;


// Números inventados fora do plano português (970 não existe como móvel).
const telefoneInventado = (n) => `351970${String(n).padStart(6, '0')}`;

/**
 * Verifica o JSON de uma demonstração personalizada (publico/d/<codigo>.json).
 * @param {unknown} json { nome, cidade, artigo?, areas?, servicos: [{ nome, precoCent, duracaoMin, precos? }] }
 *   artigo é opcional ("o", "a", "os", "as" ou "" sem artigo), para "no" ou "nas" antes do nome.
 *   areas é opcional (os tipos de negócio, ["cabeleireiro", "unhas"]). precos é opcional em cada
 *   serviço ([{ nome, precoCent }], o primeiro igual a precoCent). Sem eles o resultado fica igual.
 * @returns {{nome:string, cidade:string, artigo?:string, areas?:string[], servicos:{nome:string, precoCent:number, duracaoMin:number, precos?:object[]}[]}|null}
 */
export function validarDemoPersonalizada(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
  const nome = typeof json.nome === 'string' ? json.nome.trim() : '';
  const cidade = typeof json.cidade === 'string' ? json.cidade.trim() : '';
  if (nome === '' || nome.length > 80 || cidade.length > 60) return null;
  if (!Array.isArray(json.servicos) || json.servicos.length === 0 || json.servicos.length > 30) return null;
  const servicos = [];
  for (const s of json.servicos) {
    if (!s || typeof s !== 'object') return null;
    const n = typeof s.nome === 'string' ? s.nome.trim() : '';
    if (n === '' || n.length > 60) return null;
    if (!Number.isInteger(s.precoCent) || s.precoCent < 100 || s.precoCent > 100000) return null;
    if (!Number.isInteger(s.duracaoMin) || s.duracaoMin < 5 || s.duracaoMin > 600) return null;
    const servico = { nome: n, precoCent: s.precoCent, duracaoMin: s.duracaoMin };
    if (s.precos !== undefined) {
      const v = validarPrecos(s.precos);
      if (!v.ok || v.precos[0].precoCent !== s.precoCent) return null;
      servico.precos = v.precos;
    }
    servicos.push(servico);
  }
  if (json.artigo !== undefined && json.artigo !== null && !ARTIGOS.includes(json.artigo)) return null;
  const resultado = ARTIGOS.includes(json.artigo) ? { nome, cidade, artigo: json.artigo, servicos } : { nome, cidade, servicos };
  if (json.areas !== undefined) {
    if (!Array.isArray(json.areas) || areasValidas(json.areas).length !== json.areas.length) return null;
    resultado.areas = [...json.areas];
  }
  return resultado;
}

/**
 * Quatro serviços (podem repetir) cuja soma fica o mais perto possível do alvo.
 * Com os serviços do Malva dá 24 + 24 + 35 + 45 = 128 €.
 * @param {{precoCent:number}[]} servicos
 * @param {number} alvo
 * @returns {number[]} índices dos serviços
 */
export function escolherFaltasAntes(servicos, alvo = PERDIDO_ANTES_DEMO_CENT) {
  const n = servicos.length;
  let melhor = null;
  for (let a = 0; a < n; a += 1) {
    for (let b = a; b < n; b += 1) {
      for (let c = b; c < n; c += 1) {
        for (let d = c; d < n; d += 1) {
          const soma = servicos[a].precoCent + servicos[b].precoCent + servicos[c].precoCent + servicos[d].precoCent;
          const distintos = new Set([a, b, c, d]).size;
          const nota = [Math.abs(soma - alvo), -distintos];
          if (!melhor || nota[0] < melhor.nota[0] || (nota[0] === melhor.nota[0] && nota[1] < melhor.nota[1])) {
            melhor = { nota, indices: [a, b, c, d] };
          }
        }
      }
    }
  }
  return melhor.indices;
}

// Índice do serviço com o preço mais perto de um valor.
function maisPerto(servicos, cent) {
  let melhor = 0;
  servicos.forEach((s, i) => {
    if (Math.abs(s.precoCent - cent) < Math.abs(servicos[melhor].precoCent - cent)) melhor = i;
  });
  return melhor;
}

// Arredonda um momento para cima, para a meia hora seguinte.
function meiaHoraSeguinte(data) {
  const passo = 30 * 60 * 1000;
  return new Date(Math.ceil(paraData(data).getTime() / passo) * passo);
}

/**
 * Gera o documento completo da demonstração, no mesmo esquema dos dados reais,
 * com meta.demo = true. Grava-se na chave menos-faltas.demo.
 * @param {object} [opcoes]
 * @param {Date|string} [opcoes.agora]
 * @param {object|null} [opcoes.personalizada] JSON de d/<codigo>.json (já validado ou não)
 * @param {() => string} [opcoes.gerarId]
 * @returns {object}
 */
export function gerarDemo({ agora = new Date(), personalizada = null, gerarId = novoId } = {}) {
  const agoraData = paraData(agora);
  const hoje = diaLisboa(agoraData);
  const inicioRegra = somarDias(hoje, -DIAS_DESDE_A_REGRA);
  const dados = personalizada ? validarDemoPersonalizada(personalizada) : null;
  // O Malva faz unhas e pestanas, e a manutenção tem dois preços com nome.
  const base = dados ?? {
    ...ESTUDIO_DEMO,
    areas: AREAS_DEMO,
    servicos: SERVICOS_SUGERIDOS.map((s) => (s.nome === 'Manutenção de gel' ? { ...s, precos: PRECOS_DA_MANUTENCAO_DEMO } : s)),
  };

  const doc = documentoVazio(somarDias(inicioRegra, -40));
  doc.meta.demo = true;
  doc.espaco = {
    nome: base.nome,
    cidade: base.cidade,
    whatsapp: '',
    mbway: telefoneInventado(123210),
    assinatura: 'obrigada',
    whatsappDoFabio: '',
    areas: [...(base.areas ?? [])],
    sitios: [],
    domicilio: false,
  };
  if (typeof base.artigo === 'string') doc.espaco.artigo = base.artigo;
  doc.regra = { ...REGRA_PADRAO, inicio: inicioRegra, marcacoesAntes: MARCACOES_ANTES_DEMO, nivel: 3 };
  doc.servicos = base.servicos.map((s) => criarServico({ ...s, gerarId }));

  const servs = doc.servicos;
  const porPreco = [...servs].sort((a, b) => a.precoCent - b.precoCent);
  const barato = porPreco[0]; // o "gelinho"
  const caro = porPreco[porPreco.length - 1];
  const manutencao = servs[maisPerto(servs, 3500)]; // a manutenção de 35 € da Joana
  const outro = servs.find((s) => s !== barato && s !== manutencao && s !== caro) ?? manutencao;

  const refs = [];
  const novaRef = (cli, inicio) => {
    const ref = refDaMarcacao(cli.nome, inicio, refs);
    refs.push(ref);
    return ref;
  };
  const dia = (offset) => somarDias(inicioRegra, offset);
  const quando = (d, hora) => dataDeLisboa(d, hora);

  // Clientes inventadas.
  const criadaFixas = dataDeLisboa(somarDias(inicioRegra, -40), '12:00');
  const cliente = (nome, n, extra = {}) => criarCliente({
    nome, telefone: telefoneInventado(n), agora: extra.agora ?? criadaFixas, deConfianca: extra.deConfianca ?? false, gerarId,
  });
  const fixas = [
    cliente('Joana Martins', 101),
    cliente('Beatriz Costa', 102),
    cliente('Marta Ribeiro', 103),
    cliente('Rosa Fernandes', 104, { deConfianca: true }),
    cliente('Catarina Lopes', 105),
    cliente('Helena Sousa', 106),
    cliente('Patrícia Gomes', 107),
    cliente('Daniela Martins', 108),
  ];
  const [joana, beatriz, marta, rosa, catarina, helena, patricia] = fixas;
  const sofia = cliente('Sofia Pinto', 109, { agora: quando(dia(4), '17:30') });
  const carla = cliente('Carla Moreira', 110, { agora: quando(dia(10), '17:30') });
  const ines = cliente('Inês Carvalho', 111, { agora: somarHoras(agoraData, -27) });
  const ana = cliente('Ana Rodrigues', 112, { agora: somarHoras(agoraData, -2) });
  doc.clientes = [...fixas, sofia, carla, ines, ana];

  const marcacoes = [];
  const perdas = [];
  const sinalRecebido = (cli, inicio, servico, pedidoEm, recebidoEm) => ({
    estado: 'recebido', valorCent: valorDoSinal(doc.regra, servico.precoCent),
    pedidoEm: isoLisboa(pedidoEm), recebidoEm: isoLisboa(recebidoEm), ref: novaRef(cli, inicio),
  });
  const sinalPedido = (cli, inicio, servico, pedidoEm) => ({
    estado: 'pedido', valorCent: valorDoSinal(doc.regra, servico.precoCent),
    pedidoEm: isoLisboa(pedidoEm), recebidoEm: null, ref: novaRef(cli, inicio),
  });
  const domingo = (d) => dataDeLisboa(d, '12:00').getUTCDay() === 0;
  const marcar = ({ cli, servico, inicio, sinal, criadaEm, lembrete, preco }) => {
    const m = criarMarcacao({ clienteId: cli.id, servico, inicio, sinal, preco, agora: criadaEm, gerarId });
    if (lembrete?.enviadoEm) m.lembrete.enviadoEm = isoLisboa(lembrete.enviadoEm);
    if (lembrete?.confirmadoEm) m.lembrete.confirmadoEm = isoLisboa(lembrete.confirmadoEm);
    return m;
  };
  // Lembrete enviado na véspera às 20h00, confirmado às 20h20.
  const lembradaNaVespera = (inicio) => {
    const vespera = somarDias(diaLisboa(inicio), -1);
    return { enviadoEm: quando(vespera, '20:00'), confirmadoEm: quando(vespera, '20:20') };
  };
  const fechar = (m, resultado) => {
    const fim = somarHoras(m.inicio, m.duracaoMin / 60);
    const { marcacao, perda } = registarResultado(m, resultado, fim, gerarId);
    marcacoes.push(marcacao);
    if (perda) perdas.push(perda);
  };

  // Antes da regra, 4 faltas tiradas da agenda (sem cliente, como na entrada rápida).
  escolherFaltasAntes(servs).forEach((indice, i) => {
    perdas.push(perdaRapida({ servico: servs[indice], data: dia(-25 + i * 7), origem: 'historico', gerarId }));
  });

  // Desde a regra, uma marcação por dia das fixas (sem domingos), todas vieram.
  const rotacao = [manutencao, outro, barato, caro];
  let k = 0;
  for (let offset = 0; offset < DIAS_DESDE_A_REGRA; offset += 1) {
    const d = dia(offset);
    if (domingo(d)) continue;
    const inicio = quando(d, k % 2 === 0 ? '10:00' : '15:30');
    const m = marcar({
      cli: fixas[k % fixas.length],
      servico: rotacao[k % rotacao.length],
      inicio,
      criadaEm: somarHoras(inicio, -24 * 6),
      lembrete: lembradaNaVespera(inicio),
    });
    fechar(m, 'veio');
    k += 1;
  }

  // A Sofia era nova, deixou sinal e veio.
  {
    const inicio = quando(dia(5), '12:00');
    const m = marcar({
      cli: sofia, servico: manutencao, inicio, criadaEm: quando(dia(4), '18:00'),
      sinal: sinalRecebido(sofia, inicio, manutencao, quando(dia(4), '18:00'), quando(dia(4), '18:30')),
      lembrete: lembradaNaVespera(inicio),
    });
    fechar(m, 'veio');
  }

  // A Carla era nova, deixou sinal e faltou. O sinal ficou retido (24 € menos 10 €, 14 € perdidos).
  {
    const inicio = quando(dia(11), '12:30');
    const m = marcar({
      cli: carla, servico: barato, inicio, criadaEm: quando(dia(10), '18:00'),
      sinal: sinalRecebido(carla, inicio, barato, quando(dia(10), '18:00'), quando(dia(10), '19:00')),
      lembrete: { enviadoEm: quando(dia(10), '20:00') },
    });
    fechar(m, 'faltou');
  }

  // Hoje, a Joana por fechar. Se ainda for cedo, fica a do dia anterior ao fim da tarde,
  // que também aparece em Por fechar. Nunca num domingo, em que o salão não abre.
  {
    let inicio = quando(hoje, '10:00');
    if (somarHoras(inicio, manutencao.duracaoMin / 60).getTime() > agoraData.getTime()) {
      let antes = somarDias(hoje, -1);
      if (domingo(antes)) antes = somarDias(antes, -1);
      inicio = quando(antes, '17:30');
    }
    marcacoes.push(marcar({
      cli: joana, servico: manutencao, inicio, criadaEm: somarHoras(inicio, -24 * 7),
      lembrete: lembradaNaVespera(inicio),
    }));
  }

  // Hoje, mais três fixas depois da Joana. As que já acabaram ficam como Veio, as outras
  // ainda estão para vir (lembradas e confirmadas na véspera).
  {
    const plano = [
      { cli: catarina, servico: barato, hora: '12:00' },
      { cli: helena, servico: caro, hora: '14:30' },
      { cli: patricia, servico: outro, hora: '17:00' },
    ];
    for (const p of plano) {
      const inicio = quando(hoje, p.hora);
      const m = marcar({
        cli: p.cli, servico: p.servico, inicio, criadaEm: somarHoras(inicio, -24 * 6),
        lembrete: lembradaNaVespera(inicio),
      });
      if (somarHoras(inicio, p.servico.duracaoMin / 60).getTime() <= agoraData.getTime()) fechar(m, 'veio');
      else marcacoes.push(m);
    }
  }

  // Amanhã, 6 marcações seguidas a partir das 9h30, 4 por lembrar.
  {
    const amanha = somarDias(hoje, 1);
    const plano = [
      { cli: beatriz, servico: manutencao },
      { cli: ines, servico: caro, sinal: (s, i) => sinalRecebido(ines, i, s, somarHoras(agoraData, -26), somarHoras(agoraData, -24)) },
      { cli: carla, servico: barato, sinal: (s, i) => sinalPedido(carla, i, s, somarHoras(agoraData, -3)) },
      { cli: marta, servico: outro, lembrete: 'lembrada' },
      // A Rosa vem de 3 em 3 semanas e paga o segundo preço da manutenção, quando o há.
      { cli: rosa, servico: manutencao, lembrete: 'confirmou', preco: manutencao.precos?.[1] ?? null },
      { cli: ana, servico: outro === barato ? caro : barato, sinal: (s, i) => sinalPedido(ana, i, s, somarHoras(agoraData, -2)) },
    ];
    let inicio = quando(amanha, '09:30');
    for (const p of plano) {
      const criadaEm = p.sinal ? somarHoras(agoraData, p.cli === ines ? -26 : -3) : somarHoras(agoraData, -24 * 5);
      const lembrete = {};
      if (p.lembrete) lembrete.enviadoEm = somarHoras(agoraData, -1);
      if (p.lembrete === 'confirmou') lembrete.confirmadoEm = somarHoras(agoraData, -0.5);
      const m = marcar({
        cli: p.cli, servico: p.servico, inicio, criadaEm, lembrete, preco: p.preco ?? undefined,
        sinal: p.sinal ? p.sinal(p.servico, inicio) : undefined,
      });
      // Datas de criação nunca no futuro nem depois do pedido do sinal.
      if (m.sinal.pedidoEm && paraData(m.criadaEm) > paraData(m.sinal.pedidoEm)) m.criadaEm = m.sinal.pedidoEm;
      marcacoes.push(m);
      inicio = meiaHoraSeguinte(somarHoras(inicio, p.servico.duracaoMin / 60));
    }
  }

  // Nos dias seguintes, a semana cheia como numa agenda a sério, ainda sem lembretes. As de
  // depois de amanhã já entram na fila de hoje, porque o primeiro lembrete sai uns dias antes,
  // e as outras aparecem na Agenda com o dia em que vão ser lembradas.
  {
    const daniela = fixas[7];
    const plano = [
      [2, [{ cli: daniela, servico: caro, hora: '10:00' }, { cli: helena, servico: barato, hora: '14:00' }, { cli: sofia, servico: manutencao, hora: '16:30' }]],
      [3, [{ cli: catarina, servico: outro, hora: '11:00' }, { cli: joana, servico: manutencao, hora: '15:30' }]],
      [4, [{ cli: patricia, servico: caro, hora: '10:30' }, { cli: rosa, servico: barato, hora: '17:00' }]],
      [5, [{ cli: beatriz, servico: outro, hora: '09:30' }, { cli: marta, servico: manutencao, hora: '12:00' }]],
    ];
    for (const [offset, marcadas] of plano) {
      const d = somarDias(hoje, offset);
      if (domingo(d)) continue;
      for (const p of marcadas) {
        marcacoes.push(marcar({
          cli: p.cli, servico: p.servico, inicio: quando(d, p.hora), criadaEm: somarHoras(agoraData, -24 * (3 + offset)),
        }));
      }
    }
  }

  // O sítio de sempre, criado no fim para os identificadores de antes ficarem iguais. Todas as
  // marcações ficam nele.
  doc.espaco = completarEspaco(doc.espaco, { gerarId });
  const sitioId = doc.espaco.sitios[0].id;
  for (const m of marcacoes) m.sitioId = sitioId;

  marcacoes.sort((a, b) => paraData(a.inicio) - paraData(b.inicio));
  doc.marcacoes = marcacoes;
  doc.perdas = perdas;
  return doc;
}
