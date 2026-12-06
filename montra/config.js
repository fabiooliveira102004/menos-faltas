// Autor: Fábio Daniel Araújo Oliveira
// Configuração da montra. O número de WhatsApp do Fábio vive num só sítio,
// js/app/config.js, e a montra lê-o de lá, para nunca ficar preenchido num
// ficheiro e esquecido no outro. Aqui ficam só os contactos extra da montra.

/**
 * Telemóvel do Fábio, o mesmo da app (botão Falar com o Fábio, Quero experimentar
 * 30 dias). Preenche-se em js/app/config.js. Enquanto estiver vazio, o botão aparece
 * desligado, nunca um link partido.
 */
export { FABIO_WHATSAPP } from '../js/app/config.js';

/**
 * Instagram do Fábio, só o nome de utilizador, sem @ (por exemplo "fabio.oliveira").
 * Vazio, não aparece. Preenchido, aparece em Quem faz isto e no contacto, para quem
 * prefere confirmar quem é antes de abrir o WhatsApp a um desconhecido.
 */
export const FABIO_INSTAGRAM = '';

/** Endereço do perfil do LinkedIn do Fábio, completo, com https. Vazio, não aparece. */
export const FABIO_LINKEDIN = '';

/** Email do Fábio. Vazio, não aparece. */
export const FABIO_EMAIL = '';
