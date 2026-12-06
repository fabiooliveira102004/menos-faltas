// Autor: Fábio Daniel Araújo Oliveira
// Identificadores novos. Usa crypto.randomUUID quando existe. Fora de um contexto seguro
// (a app aberta pelo endereço da rede de casa, http://192.168.1.x) o randomUUID não existe,
// e o identificador faz-se à mão com crypto.getRandomValues, no mesmo formato UUID v4.

/**
 * Identificador novo, UUID v4 em minúsculas.
 * @returns {string}
 */
export function novoId() {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === 'function') return c.randomUUID();
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40; // versão 4
  b[8] = (b[8] & 0x3f) | 0x80; // variante RFC 4122
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
