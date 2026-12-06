// Autor: Fábio Daniel Araújo Oliveira
// Configuração da app da dona que o Fábio preenche à mão antes de publicar.

/**
 * Número de WhatsApp do Fábio, só com dígitos e com o 351 à frente (por exemplo "351912345678").
 * Recebe o "Quero isto no meu salão" da demonstração e, quando a dona não escreveu outro
 * nas Definições, o resumo do dia 30. Vazio, os botões abrem o WhatsApp sem destinatário
 * e a app mostra uma nota discreta.
 */
export const FABIO_WHATSAPP = '351966448678';

/**
 * Endereço público onde a montra e a app estão publicadas (GitHub Pages), com a barra no fim.
 * O painel usa-o para os links curtos das demonstrações e npm run site para as imagens de partilha.
 * A variável de ambiente MENOS_FALTAS_ENDERECO, se existir, ganha a este valor.
 */
export const ENDERECO_PUBLICO = 'https://fabiooliveira102004.github.io/menos-faltas/';

/** Versão da app, mostrada nas Definições. Mudar também VERSAO em app/sw.js quando se publica. */
export const VERSAO_APP = '2';
