// Autor: Fábio Daniel Araújo Oliveira
// Os tipos de negócio que vivem de marcações. Cada um traz os serviços que a configuração propõe,
// a palavra para quem marca (cliente, aluno, paciente) e a regra que faz sentido por omissão
// (sinal, horas para desmarcar e dias do primeiro lembrete). Tudo se muda depois, na configuração.
// Os preços são pontos de partida, a dona põe os seus.

const servico = (nome, euros, duracaoMin) => Object.freeze({ nome, precoCent: Math.round(euros * 100), duracaoMin });

/**
 * Regra sugerida por tipo. sinalValor em cêntimos (fixo) ou percentagem.
 * lembrarDiasAntes conta com as horas para desmarcar, para o lembrete chegar antes do prazo.
 */
const regra = (r) => Object.freeze({
  sinalTipo: 'fixo', sinalValor: 1000, pedirA: 'novas_e_faltosas', horasAviso: 24, lembrarDiasAntes: 2, segundoLembrete: true, ...r,
});

export const TIPOS_DE_NEGOCIO = Object.freeze([
  Object.freeze({
    id: 'unhas', nome: 'Unhas', exemplo: 'Gel, gelinho, manicure', espaco: 'estúdio',
    pessoa: { singular: 'cliente', plural: 'clientes' },
    servicos: Object.freeze([servico('Verniz gel', 18, 60), servico('Manutenção de gel', 25, 90), servico('Alongamento em gel', 35, 120), servico('Pedicure com verniz gel', 22, 60)]),
    regra: regra({}),
  }),
  Object.freeze({
    id: 'pestanas', nome: 'Pestanas e sobrancelhas', exemplo: 'Extensões, lifting, design', espaco: 'estúdio',
    pessoa: { singular: 'cliente', plural: 'clientes' },
    servicos: Object.freeze([servico('Extensão de pestanas', 50, 120), servico('Manutenção de pestanas', 35, 75), servico('Lifting de pestanas', 30, 60), servico('Design de sobrancelhas', 12, 30)]),
    regra: regra({}),
  }),
  Object.freeze({
    id: 'estetica', nome: 'Estética', exemplo: 'Limpeza de pele, depilação, tratamentos', espaco: 'estúdio',
    pessoa: { singular: 'cliente', plural: 'clientes' },
    servicos: Object.freeze([servico('Limpeza de pele', 40, 75), servico('Depilação a cera, pernas inteiras', 18, 45), servico('Tratamento de rosto', 50, 60), servico('Depilação a laser, zona pequena', 30, 30)]),
    regra: regra({}),
  }),
  Object.freeze({
    id: 'barbearia', nome: 'Barbearia', exemplo: 'Corte, barba', espaco: 'barbearia',
    pessoa: { singular: 'cliente', plural: 'clientes' },
    servicos: Object.freeze([servico('Corte', 13, 30), servico('Corte e barba', 18, 45), servico('Barba', 8, 20), servico('Corte de criança', 10, 30)]),
    // Serviços curtos, marcados poucos dias antes e mais fáceis de voltar a encher. Lembra-se na véspera
    // e, por omissão, sem sinal (pode ligar-se a quem já faltou).
    regra: regra({ sinalValor: 500, pedirA: 'ninguem', horasAviso: 12, lembrarDiasAntes: 1 }),
  }),
  Object.freeze({
    id: 'cabeleireiro', nome: 'Cabeleireiro', exemplo: 'Corte, cor, madeixas', espaco: 'salão',
    pessoa: { singular: 'cliente', plural: 'clientes' },
    servicos: Object.freeze([servico('Corte e brushing', 25, 60), servico('Brushing', 15, 45), servico('Coloração de raiz', 35, 90), servico('Madeixas', 65, 150)]),
    regra: regra({}),
  }),
  Object.freeze({
    id: 'massagens', nome: 'Massagens', exemplo: 'Relaxamento, desportiva, drenagem', espaco: 'espaço',
    pessoa: { singular: 'cliente', plural: 'clientes' },
    servicos: Object.freeze([servico('Massagem de relaxamento', 35, 60), servico('Massagem desportiva', 40, 60), servico('Drenagem linfática', 40, 60)]),
    regra: regra({}),
  }),
  Object.freeze({
    id: 'tatuagem', nome: 'Tatuagem e piercing', exemplo: 'Sessões longas, com desenho', espaco: 'estúdio',
    pessoa: { singular: 'cliente', plural: 'clientes' },
    servicos: Object.freeze([servico('Tatuagem pequena', 80, 60), servico('Sessão de tatuagem', 250, 240), servico('Piercing', 25, 30)]),
    // Sessões longas, com desenho feito antes. Sinal a todos, aviso de 48 horas, lembrete 3 dias antes.
    regra: regra({ sinalValor: 5000, pedirA: 'todas', horasAviso: 48, lembrarDiasAntes: 3 }),
  }),
  Object.freeze({
    id: 'fisioterapia', nome: 'Fisioterapia e osteopatia', exemplo: 'Sessões e consultas', espaco: 'consultório',
    pessoa: { singular: 'paciente', plural: 'pacientes' },
    servicos: Object.freeze([servico('Sessão de fisioterapia', 35, 45), servico('Consulta de osteopatia', 45, 60), servico('Avaliação', 40, 60)]),
    regra: regra({ pedirA: 'ninguem' }),
  }),
  Object.freeze({
    id: 'consultas', nome: 'Nutrição, psicologia e terapias', exemplo: 'Consultas marcadas', espaco: 'consultório',
    pessoa: { singular: 'paciente', plural: 'pacientes' },
    servicos: Object.freeze([servico('Primeira consulta', 50, 60), servico('Consulta de acompanhamento', 40, 45)]),
    regra: regra({ pedirA: 'ninguem' }),
  }),
  Object.freeze({
    id: 'explicacoes', nome: 'Explicações', exemplo: 'Aulas individuais ou de grupo', espaco: 'centro',
    pessoa: { singular: 'aluno', plural: 'alunos' },
    servicos: Object.freeze([servico('Explicação individual', 15, 60), servico('Explicação de grupo', 10, 90)]),
    regra: regra({ pedirA: 'ninguem', lembrarDiasAntes: 1, horasAviso: 12 }),
  }),
  Object.freeze({
    id: 'treino', nome: 'Treino personalizado', exemplo: 'Personal trainers, pilates, ioga', espaco: 'estúdio',
    pessoa: { singular: 'cliente', plural: 'clientes' },
    servicos: Object.freeze([servico('Treino personalizado', 30, 60), servico('Avaliação física', 25, 45), servico('Aula de pilates', 15, 50)]),
    regra: regra({ pedirA: 'ninguem', lembrarDiasAntes: 1, horasAviso: 12 }),
  }),
  Object.freeze({
    id: 'outro', nome: 'Outro negócio com marcações', exemplo: 'Escreva os seus serviços', espaco: 'espaço',
    pessoa: { singular: 'cliente', plural: 'clientes' },
    servicos: Object.freeze([servico('Serviço', 30, 60)]),
    regra: regra({}),
  }),
]);

/** Os identificadores, para validar os dados. */
export const TIPOS = Object.freeze(TIPOS_DE_NEGOCIO.map((t) => t.id));

/** O tipo por identificador, ou o de unhas quando não há (os dados antigos eram todos de estúdios de unhas). */
export function tipoDeNegocio(id) {
  return TIPOS_DE_NEGOCIO.find((t) => t.id === id) ?? TIPOS_DE_NEGOCIO[0];
}
