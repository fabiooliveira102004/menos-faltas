// Autor: Fábio Daniel Araújo Oliveira
// Telemóveis portugueses. Normaliza o que a dona escreve para 351XXXXXXXXX,
// recusa números fixos e lixo, formata e mascara para a demonstração.

/** Prefixo internacional de Portugal, sem o "+" nem os "00". */
export const PREFIXO_PT = '351';

// Móveis portugueses, 9 dígitos a começar por 91, 92, 93 ou 96.
const MOVEL_PT = /^9[1236]\d{7}$/;

/**
 * Converte o que a dona escreveu num telemóvel no formato guardado, só dígitos e com 351.
 * Aceita "912 345 678", "912345678", "+351 912 345 678", "00351912345678",
 * "351912345678", com espaços, pontos, hífenes ou parênteses pelo meio.
 * Devolve null se não for um telemóvel português (fixos, estrangeiros, lixo).
 * @param {unknown} entrada
 * @returns {string|null} por exemplo "351912345678"
 */
export function normalizarTelefone(entrada) {
  if (typeof entrada !== 'string' && typeof entrada !== 'number') return null;
  let texto = String(entrada).trim();
  if (texto === '') return null;

  // Tiram-se espaços, pontos, hífenes e parênteses. Sobra só um "+" opcional e algarismos.
  texto = texto.replace(/[\s.\-()]/g, '');
  if (!/^\+?\d+$/.test(texto)) return null;

  const temMais = texto.startsWith('+');
  let digitos = texto.replace(/\D/g, '');

  if (temMais) {
    // Com "+" tem de vir o indicativo de Portugal.
    if (!digitos.startsWith(PREFIXO_PT)) return null;
    digitos = digitos.slice(PREFIXO_PT.length);
  } else if (digitos.startsWith('00')) {
    if (!digitos.startsWith('00' + PREFIXO_PT)) return null;
    digitos = digitos.slice(2 + PREFIXO_PT.length);
  } else if (digitos.length === 12 && digitos.startsWith(PREFIXO_PT)) {
    digitos = digitos.slice(PREFIXO_PT.length);
  }

  if (!MOVEL_PT.test(digitos)) return null;
  return PREFIXO_PT + digitos;
}

/**
 * Diz se a entrada é um telemóvel português válido.
 * @param {unknown} entrada
 * @returns {boolean}
 */
export function telefoneValido(entrada) {
  return normalizarTelefone(entrada) !== null;
}

// Tira o 351 de um número só com dígitos, se o tiver.
function nacional(digitos) {
  const limpo = String(digitos ?? '').replace(/\D/g, '');
  if (limpo.length === 12 && limpo.startsWith(PREFIXO_PT)) return limpo.slice(3);
  if (limpo.startsWith('00' + PREFIXO_PT)) return limpo.slice(5);
  return limpo;
}

/**
 * Formata para mostrar, "912 345 678". Se não tiver 9 dígitos devolve os dígitos como vieram.
 * @param {string} telefone guardado (351912345678) ou escrito pela dona
 * @returns {string}
 */
export function formatarTelefone(telefone) {
  const n = nacional(telefone);
  if (n.length !== 9) return n;
  return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
}

/**
 * Esconde o meio do número, "912 ••• 678". Usado na demonstração, onde os números
 * são inventados e nunca podem aparecer inteiros nem ir parar a um link. Pontos e não
 * asteriscos, porque no WhatsApp os asteriscos viram negrito.
 * @param {string} telefone
 * @returns {string} "" se não houver número
 */
export function mascararTelefone(telefone) {
  const n = nacional(telefone);
  if (n.length === 0) return '';
  if (n.length < 6) return '•'.repeat(n.length);
  if (n.length !== 9) return `${n.slice(0, 2)}${'•'.repeat(n.length - 4)}${n.slice(-2)}`;
  return `${n.slice(0, 3)} ••• ${n.slice(6)}`;
}
