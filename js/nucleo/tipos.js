// Autor: Fábio Daniel Araújo Oliveira
// Os tipos de negócio que vivem de marcações, e o negócio de cada dona, que pode juntar várias
// áreas (um salão com cabeleireiro, unhas e estética). Cada tipo traz as palavras (quem marca, a
// marcação, o sítio, o serviço, com o género para as frases), os serviços sugeridos com a duração e
// os preços com nome, as ideias de preços, a regra por omissão, o que aparece e o que se esconde
// nos ecrãs e os textos próprios ("Teve aula?"). Tudo é ponto de partida, a dona muda o que quiser.
// Os valores vêm da secção 3 da proposta de 7 de dezembro de 2026 (estudo/desenhos-2026-12-07).

const semAcentos = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Uma palavra no singular e no plural, com o género para as frases ("outro paciente", "a sessão"). */
const palavra = (singular, plural, genero) => Object.freeze({ singular, plural, genero });

const CLIENTE = palavra('cliente', 'clientes', 'm');
const PACIENTE = palavra('paciente', 'pacientes', 'm');
const ALUNO = palavra('aluno', 'alunos', 'm');
const MARCACAO = palavra('marcação', 'marcações', 'f');
const SESSAO = palavra('sessão', 'sessões', 'f');
const CONSULTA = palavra('consulta', 'consultas', 'f');
const AULA = palavra('aula', 'aulas', 'f');
const ESPACO = palavra('espaço', 'espaços', 'm');
const ESTUDIO = palavra('estúdio', 'estúdios', 'm');
const BARBEARIA = palavra('barbearia', 'barbearias', 'f');
const SALAO = palavra('salão', 'salões', 'm');
const CONSULTORIO = palavra('consultório', 'consultórios', 'm');
const SALA = palavra('sala', 'salas', 'f');
const SERVICO = palavra('serviço', 'serviços', 'm');
const DISCIPLINA = palavra('disciplina', 'disciplinas', 'f');

const palavras = (pessoa, marcacao, sitio, servico = SERVICO) => Object.freeze({ pessoa, marcacao, sitio, servico });

/** As palavras de quando as áreas não batem certo, ou ainda não há área. */
export const PALAVRAS_GENERICAS = palavras(CLIENTE, MARCACAO, ESPACO);

/** Os textos curtos que mudam com o tipo. Os outros (Nova aula, Já é paciente) tiram-se das palavras. */
export const TEXTOS_GENERICOS = Object.freeze({
  fecho: 'Veio ou faltou?',
  agendaDeHoje: 'Agenda de hoje',
  outroValor: 'Outro valor',
  // Nas mensagens, o nome da marcação antes de um serviço que é uma disciplina ("a explicação de
  // Matemática"). null diz "a hora de" ou "a sua hora de", como sempre.
  marcacaoDoServico: null,
  // Nas mensagens, para que serve avisar a tempo. null diz "para eu poder dar a hora a outra pessoa".
  seNaoVier: null,
});

// Um preço com nome, em cêntimos.
const preco = (nome, euros) => Object.freeze({ nome, precoCent: Math.round(euros * 100) });

/**
 * Um serviço sugerido. Com precos, o primeiro é o preço principal (o que aparece primeiro na
 * marcação). primeiraVez marca o serviço que a Nova marcação propõe a quem vem pela primeira vez.
 */
function servico(nome, euros, duracaoMin, { precos = null, primeiraVez = false } = {}) {
  const s = { nome, precoCent: Math.round(euros * 100), duracaoMin };
  if (precos) {
    if (precos[0].precoCent !== s.precoCent) throw new Error(`O primeiro preço de ${nome} tem de ser o preço do serviço.`);
    s.precos = Object.freeze(precos);
  }
  if (primeiraVez) s.primeiraVez = true;
  return Object.freeze(s);
}

/**
 * Regra sugerida por tipo. sinalValor em cêntimos (fixo) ou percentagem. lembrarDiasAntes conta com
 * as horas para desmarcar, para o primeiro lembrete chegar antes do prazo (lembreteChegaATempo).
 */
const regraDoTipo = (r = {}) => Object.freeze({
  sinalTipo: 'fixo', sinalValor: 1000, pedirA: 'novas_e_faltosas', horasAviso: 24, lembrarDiasAntes: 2, segundoLembrete: true, ...r,
});

/** A regra de quem ainda não escolheu a área. */
export const REGRA_GENERICA = regraDoTipo();

function tipo({
  id, nome, nomeCurto, exemplo, paraQuem, palavras: p, servicos, ideiasDePrecos = [], regra = {}, mostra = {}, textos = {},
  servicosComMaiuscula = false,
}) {
  const r = regraDoTipo(regra);
  return Object.freeze({
    id,
    nome,
    nomeCurto,
    exemplo,
    paraQuem,
    palavras: p,
    servicos: Object.freeze(servicos),
    ideiasDePrecos: Object.freeze(ideiasDePrecos),
    regra: r,
    // O bloco do pré-pagamento aparece quando a regra o pede. Com Ninguém esconde-se o valor, o prazo,
    // o MB WAY e a fatura, e fica só a opção de o ligar.
    mostra: Object.freeze({ prePagamento: r.pedirA !== 'ninguem', contacto: false, repetir: false, domicilio: true, ...mostra }),
    textos: Object.freeze({ ...TEXTOS_GENERICOS, ...textos }),
    // As disciplinas das explicações escrevem-se com maiúscula também a meio da frase ("de Matemática").
    servicosComMaiuscula,
  });
}

export const TIPOS_DE_NEGOCIO = Object.freeze([
  tipo({
    id: 'unhas', nome: 'Unhas', nomeCurto: 'Unhas', exemplo: 'Gel, gelinho, manicure', paraQuem: 'estúdios de unhas',
    palavras: palavras(CLIENTE, MARCACAO, ESTUDIO),
    servicos: [
      servico('Verniz gel', 18, 60),
      servico('Manutenção de gel', 25, 90, { precos: [preco('Até 2 semanas', 25), preco('De 3 a 4 semanas', 28)] }),
      servico('Alongamento em gel', 35, 120),
      servico('Pedicure com verniz gel', 22, 60),
    ],
    ideiasDePrecos: ['Até 2 semanas', 'De 3 a 4 semanas'],
  }),
  tipo({
    id: 'pestanas', nome: 'Pestanas e sobrancelhas', nomeCurto: 'Pestanas', exemplo: 'Extensões, lifting, design', paraQuem: 'estúdios de pestanas',
    palavras: palavras(CLIENTE, SESSAO, ESTUDIO),
    servicos: [
      servico('Extensão de pestanas', 50, 120),
      servico('Manutenção de pestanas', 30, 75, { precos: [preco('Até 2 semanas', 30), preco('Até 3 semanas', 35)] }),
      servico('Lifting de pestanas', 30, 60),
      servico('Design de sobrancelhas', 12, 30),
    ],
    ideiasDePrecos: ['Até 2 semanas', 'Até 3 semanas'],
  }),
  tipo({
    id: 'estetica', nome: 'Estética', nomeCurto: 'Estética', exemplo: 'Limpeza de pele, depilação, tratamentos', paraQuem: 'centros de estética',
    palavras: palavras(CLIENTE, SESSAO, ESTUDIO),
    servicos: [
      servico('Limpeza de pele', 40, 75, { precos: [preco('Normal', 40), preco('Primeira vez', 35)] }),
      servico('Depilação a cera, pernas inteiras', 18, 45),
      servico('Tratamento de rosto', 50, 60, { precos: [preco('Normal', 50), preco('Pack de 5', 45)] }),
      servico('Depilação a laser, zona pequena', 30, 30),
    ],
    ideiasDePrecos: ['Primeira vez', 'Pack de 5'],
  }),
  tipo({
    id: 'barbearia', nome: 'Barbearia', nomeCurto: 'Barbearia', exemplo: 'Corte, barba', paraQuem: 'barbearias',
    palavras: palavras(CLIENTE, MARCACAO, BARBEARIA),
    servicos: [
      servico('Corte', 13, 30, { precos: [preco('Normal', 13), preco('Habitual', 11)] }),
      servico('Corte e barba', 18, 45),
      servico('Barba', 8, 20),
      servico('Corte de criança', 10, 30),
    ],
    ideiasDePrecos: ['Habitual', 'Estudante', 'Criança', 'Ao domicílio'],
    // Serviços curtos, marcados poucos dias antes e mais fáceis de voltar a encher. Lembra-se na véspera
    // e, por omissão, sem pré-pagamento (pode ligar-se, e depois de uma falta propõe-se só desta vez).
    regra: { sinalValor: 500, pedirA: 'ninguem', horasAviso: 12, lembrarDiasAntes: 1 },
  }),
  tipo({
    id: 'cabeleireiro', nome: 'Cabeleireiro', nomeCurto: 'Cabeleireiro', exemplo: 'Corte, cor, madeixas', paraQuem: 'cabeleireiros',
    palavras: palavras(CLIENTE, MARCACAO, SALAO),
    servicos: [
      servico('Corte e brushing', 25, 60, { precos: [preco('Cabelo curto', 25), preco('Cabelo médio', 30), preco('Cabelo comprido', 35)] }),
      servico('Brushing', 15, 45),
      servico('Coloração de raiz', 35, 90),
      servico('Madeixas', 65, 150),
    ],
    ideiasDePrecos: ['Cabelo curto', 'Cabelo médio', 'Cabelo comprido'],
    regra: { pedirA: 'so_faltosas' },
  }),
  tipo({
    id: 'massagens', nome: 'Massagens', nomeCurto: 'Massagens', exemplo: 'Relaxamento, desportiva, drenagem', paraQuem: 'espaços de massagens',
    palavras: palavras(CLIENTE, SESSAO, ESPACO),
    servicos: [
      servico('Massagem de relaxamento', 35, 60, { precos: [preco('Normal', 35), preco('Pack de 5', 30)] }),
      servico('Massagem desportiva', 40, 60),
      servico('Drenagem linfática', 40, 60),
    ],
    ideiasDePrecos: ['Pack de 5'],
  }),
  tipo({
    id: 'tatuagem', nome: 'Tatuagem e piercing', nomeCurto: 'Tatuagem e piercing', exemplo: 'Sessões longas, com desenho', paraQuem: 'estúdios de tatuagem',
    palavras: palavras(CLIENTE, SESSAO, ESTUDIO),
    servicos: [servico('Tatuagem pequena', 80, 60), servico('Sessão de tatuagem', 250, 240), servico('Piercing', 25, 30)],
    // O preço de cada sessão é o orçamento, escrito na marcação.
    textos: { outroValor: 'Orçamento' },
    // Sessões longas, com desenho feito antes. Pré-pagamento a todos, aviso de 48 horas, lembrete 3 dias antes.
    regra: { sinalValor: 5000, pedirA: 'todas', horasAviso: 48, lembrarDiasAntes: 3 },
    mostra: { domicilio: false },
  }),
  tipo({
    id: 'fisioterapia', nome: 'Fisioterapia', nomeCurto: 'Fisioterapia', exemplo: 'Sessões, avaliações, domicílio', paraQuem: 'fisioterapeutas',
    palavras: palavras(PACIENTE, SESSAO, CONSULTORIO),
    servicos: [
      servico('Avaliação', 40, 60, { primeiraVez: true }),
      servico('Sessão de fisioterapia', 35, 45, { precos: [preco('Normal', 35), preco('Plano de 10 sessões', 30), preco('Ao domicílio', 45)] }),
    ],
    ideiasDePrecos: ['Plano de 10 sessões', 'Ao domicílio'],
    regra: { pedirA: 'ninguem' },
  }),
  tipo({
    id: 'osteopatia', nome: 'Osteopatia', nomeCurto: 'Osteopatia', exemplo: 'Consultas e tratamentos', paraQuem: 'osteopatas',
    palavras: palavras(PACIENTE, SESSAO, CONSULTORIO),
    servicos: [
      servico('Primeira consulta de osteopatia', 50, 60, { primeiraVez: true }),
      servico('Consulta de osteopatia', 45, 60, { precos: [preco('Normal', 45), preco('Ao domicílio', 55)] }),
    ],
    ideiasDePrecos: ['Ao domicílio', 'Criança'],
    regra: { pedirA: 'ninguem' },
  }),
  tipo({
    id: 'consultas', nome: 'Psicologia, nutrição e terapias', nomeCurto: 'Psicologia e nutrição', exemplo: 'Consultas marcadas', paraQuem: 'consultórios',
    palavras: palavras(PACIENTE, CONSULTA, CONSULTORIO),
    servicos: [
      servico('Primeira consulta', 50, 60, { primeiraVez: true }),
      servico('Consulta de acompanhamento', 40, 45, { precos: [preco('Quinzenal', 40), preco('Semanal', 35)] }),
    ],
    ideiasDePrecos: ['Semanal', 'Quinzenal'],
    // Metade da consulta, e só a quem já faltou, como fazem os consultórios da pesquisa.
    regra: { sinalTipo: 'percentagem', sinalValor: 50, pedirA: 'so_faltosas' },
    mostra: { repetir: true },
  }),
  tipo({
    id: 'explicacoes', nome: 'Explicações', nomeCurto: 'Explicações', exemplo: 'Aulas individuais ou de grupo', paraQuem: 'centros de explicações',
    palavras: palavras(ALUNO, AULA, SALA, DISCIPLINA),
    servicos: [
      servico('Matemática', 15, 60, { precos: [preco('Normal', 15), preco('Mensalidade', 12.5)] }),
      servico('Português', 15, 60),
      servico('Inglês', 15, 60),
      servico('Explicação de grupo', 10, 90),
    ],
    ideiasDePrecos: ['Mensalidade', 'Grupo'],
    // 24 horas para desmarcar. O lembrete sai 2 dias antes, para chegar antes desse prazo.
    regra: { pedirA: 'ninguem', horasAviso: 24, lembrarDiasAntes: 2 },
    mostra: { contacto: true, repetir: true },
    textos: { fecho: 'Teve aula?', agendaDeHoje: 'Aulas de hoje', marcacaoDoServico: 'explicação', seNaoVier: 'para a aula passar para outro dia' },
    servicosComMaiuscula: true,
  }),
  tipo({
    id: 'treino', nome: 'Treino e pilates', nomeCurto: 'Treino e pilates', exemplo: 'Personal trainers, pilates, ioga', paraQuem: 'personal trainers',
    palavras: palavras(ALUNO, SESSAO, ESTUDIO),
    servicos: [
      servico('Treino personalizado', 30, 60, { precos: [preco('Normal', 30), preco('Pack de 10', 25), preco('A pares', 20)] }),
      servico('Avaliação física', 25, 45, { primeiraVez: true }),
      servico('Aula de pilates', 15, 50),
    ],
    ideiasDePrecos: ['Pack de 10', 'A pares'],
    regra: { pedirA: 'ninguem', horasAviso: 24, lembrarDiasAntes: 2 },
    mostra: { repetir: true },
  }),
  tipo({
    id: 'outro', nome: 'Outro negócio com marcações', nomeCurto: 'Outro', exemplo: 'Escreva os seus serviços', paraQuem: 'negócios com marcações',
    palavras: PALAVRAS_GENERICAS,
    servicos: [servico('Serviço', 30, 60)],
  }),
]);

/** Os identificadores, para validar os dados. */
export const TIPOS = Object.freeze(TIPOS_DE_NEGOCIO.map((t) => t.id));

/**
 * O tipo por identificador. Sem identificador conhecido devolve o primeiro (unhas), como nos
 * dados antigos, que eram todos de estúdios de unhas. Para o negócio da dona usar negocioDasAreas.
 */
export function tipoDeNegocio(id) {
  return TIPOS_DE_NEGOCIO.find((t) => t.id === id) ?? TIPOS_DE_NEGOCIO[0];
}

/** "a", "a e b", "a, b e c". */
export function juntarComE(lista) {
  const l = lista.filter(Boolean);
  if (l.length <= 1) return l[0] ?? '';
  return `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`;
}

const chaveDaPalavra = (p) => `${p.singular}|${p.plural}|${p.genero}`;
const minuscula = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Só as áreas conhecidas, sem repetir, pela ordem em que a dona as escolheu. */
export function areasValidas(areas) {
  return [...new Set((Array.isArray(areas) ? areas : []).filter((a) => TIPOS.includes(a)))];
}

/**
 * O negócio da dona a partir das áreas que escolheu (espaco.areas). Uma área dá o próprio tipo.
 * Várias juntam-se assim.
 * - Os serviços sugeridos de todas, agrupados por área (cada um com area), sem repetir nomes.
 * - As palavras de cada parte (quem marca, a marcação, o sítio, o serviço) quando todas as áreas
 *   usam a mesma, e a genérica (cliente, marcação, espaço, serviço) quando não usam.
 * - A regra vem da primeira área escolhida. Tudo se muda depois.
 * - Aparece o que alguma das áreas mostra (quem recebe as mensagens, aulas que se repetem, ir a casa).
 *   O bloco do pré-pagamento segue a regra, e por isso também a primeira área.
 * - Os textos próprios ("Teve aula?") só quando todas as áreas os têm iguais.
 * Sem áreas, devolve o negócio genérico, sem serviços sugeridos.
 * @param {string[]} [areas]
 */
export function negocioDasAreas(areas = []) {
  const ids = areasValidas(areas);
  const tipos = ids.map((id) => tipoDeNegocio(id));
  const igual = (lista, chave, generico) => (lista.length && lista.every((x) => chave(x) === chave(lista[0])) ? lista[0] : generico);

  const p = {};
  for (const parte of ['pessoa', 'marcacao', 'sitio', 'servico']) {
    p[parte] = igual(tipos.map((t) => t.palavras[parte]), chaveDaPalavra, PALAVRAS_GENERICAS[parte]);
  }

  const vistos = new Set();
  const servicos = [];
  for (const t of tipos) {
    for (const s of t.servicos) {
      const chave = semAcentos(s.nome);
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      servicos.push({ ...s, area: t.id });
    }
  }

  const textos = {};
  for (const k of Object.keys(TEXTOS_GENERICOS)) {
    textos[k] = igual(tipos.map((t) => t.textos[k]), (x) => x, TEXTOS_GENERICOS[k]);
  }
  // Os textos que se tiram das palavras, iguais em todos os tipos.
  textos.nova = comNovo(p.marcacao);
  textos.jaVeioAntes = 'Já veio antes?';
  textos.primeiraVez = 'Primeira vez';
  textos.jaE = `Já é ${p.pessoa.singular}`;

  const algum = (f, semAreas) => (tipos.length ? tipos.some(f) : semAreas);
  const regra = tipos[0]?.regra ?? REGRA_GENERICA;
  const nomes = tipos.map((t, i) => (i === 0 ? t.nomeCurto : minuscula(t.nomeCurto)));

  return {
    areas: ids,
    misto: ids.length > 1,
    nome: juntarComE(nomes),
    paraQuem: juntarComE(tipos.map((t) => t.paraQuem)),
    palavras: Object.freeze(p),
    servicos,
    gruposDeServicos: tipos.map((t) => ({ area: t.id, nome: t.nomeCurto, servicos: servicos.filter((s) => s.area === t.id) })),
    ideiasDePrecos: [...new Set(tipos.flatMap((t) => t.ideiasDePrecos))],
    regra,
    mostra: {
      prePagamento: regra.pedirA !== 'ninguem',
      contacto: algum((t) => t.mostra.contacto, false),
      repetir: algum((t) => t.mostra.repetir, false),
      domicilio: algum((t) => t.mostra.domicilio, true),
    },
    textos,
    servicosComMaiuscula: tipos.length > 0 && tipos.every((t) => t.servicosComMaiuscula),
  };
}

/** O negócio de um espaço guardado (doc.espaco), pelas áreas que tem. */
export function negocioDoEspaco(espaco) {
  return negocioDasAreas(espaco?.areas ?? []);
}

/**
 * O tipo de onde vem um serviço (servico.area), ou null para os serviços escritos pela dona.
 * @param {{area?:string|null}} servico
 */
export function areaDoServico(servico) {
  return servico?.area && TIPOS.includes(servico.area) ? tipoDeNegocio(servico.area) : null;
}

/**
 * O serviço que a Nova marcação propõe a quem vem pela primeira vez (a Avaliação na fisioterapia,
 * a Primeira consulta na psicologia), entre os serviços ativos da dona com o mesmo nome que a
 * sugestão de uma das áreas. null se não houver.
 * @param {object[]} servicos doc.servicos
 * @param {string[]} areas espaco.areas
 */
export function servicoDaPrimeiraVez(servicos, areas) {
  const nomes = new Set(areasValidas(areas).flatMap((id) => tipoDeNegocio(id).servicos.filter((s) => s.primeiraVez).map((s) => semAcentos(s.nome))));
  return (servicos ?? []).find((s) => s.ativo !== false && nomes.has(semAcentos(s.nome))) ?? null;
}

/** "1 aula", "3 aulas", "0 pacientes". */
export function quantos(n, p) {
  return `${n} ${n === 1 ? p.singular : p.plural}`;
}

/**
 * Concorda um adjetivo terminado em o com uma palavra. concordar('lembrado', pacientes no plural)
 * dá "lembrados", com sessões dá "lembradas".
 * @param {string} base no masculino singular, "lembrado", "novo"
 * @param {{genero:'m'|'f'}} p
 * @param {boolean} [plural]
 */
export function concordar(base, p, plural = false) {
  const raiz = base.endsWith('o') ? base.slice(0, -1) : base;
  return `${raiz}${p.genero === 'f' ? 'a' : 'o'}${plural ? 's' : ''}`;
}

/** "Nova aula", "Novo paciente" (com maiúscula), a partir das palavras. */
export function comNovo(p) {
  return maiuscula(`${concordar('novo', p)} ${p.singular}`);
}
