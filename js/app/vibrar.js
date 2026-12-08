// Autor: Fábio Daniel Araújo Oliveira
// Vibração curta quando a dona confirma (Confirmou, Recebi o pré-pagamento, Veio). Só nos
// telemóveis que a têm (Android), só logo a seguir a um toque dela e só se não a desligou
// nas Definições. A preferência fica numa chave própria do localStorage, fora dos dados,
// e está ligada por omissão. No iPhone não há vibração e não se tenta nenhum truque.

/** Chave do localStorage. '0' é desligado, outra coisa (ou nada) é ligado. */
export const CHAVE_VIBRAR = 'menos-faltas.vibrar';

/** 12 ms, um toque seco e não um zumbido. */
export const DURACAO_VIBRAR = 12;

function armazenamento() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

/** A dona quer vibração ao confirmar. Por omissão sim. */
export function vibrarLigado(storage = armazenamento()) {
  try { return storage?.getItem(CHAVE_VIBRAR) !== '0'; } catch { return true; }
}

/** Liga ou desliga a vibração (o interruptor das Definições). */
export function mudarVibrar(ligado, storage = armazenamento()) {
  try { storage?.setItem(CHAVE_VIBRAR, ligado ? '1' : '0'); } catch { /* sem espaço ou proibido */ }
}

/**
 * Decide se vibra. temVibracao é haver navigator.vibrate, toqueRecente é o toque da dona
 * ainda valer (navigator.userActivation.isActive), ligado é a preferência.
 */
export function deveVibrar({ temVibracao, toqueRecente, ligado }) {
  return Boolean(temVibracao && toqueRecente && ligado);
}

/**
 * Vibra uma vez, se deve. Devolve verdadeiro se pediu a vibração ao telemóvel.
 * navegador e storage vêm por parâmetro para os testes.
 */
export function vibrar({ navegador = globalThis.navigator, storage = armazenamento() } = {}) {
  const pode = deveVibrar({
    temVibracao: typeof navegador?.vibrate === 'function',
    // Sem userActivation não há maneira de saber se houve toque, e não se vibra.
    toqueRecente: navegador?.userActivation?.isActive === true,
    ligado: vibrarLigado(storage),
  });
  if (!pode) return false;
  try { return navegador.vibrate(DURACAO_VIBRAR) !== false; } catch { return false; }
}
