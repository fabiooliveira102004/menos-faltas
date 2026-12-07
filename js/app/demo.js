// Autor: Fábio Daniel Araújo Oliveira
// As partes da app que só existem na demonstração. A faixa fixa no topo, Experimente com o
// seu número (o telemóvel de quem experimenta no lugar de todas as pessoas, só nesta visita),
// o cartão com Quero isto no meu negócio (WhatsApp do Fábio com uma frase pronta) e a ligação
// para configurar a app a sério, para depois de falar com o Fábio.

import { linkWhatsApp, textoQueroIsto, normalizarTelefone, formatarTelefone } from '../nucleo/index.js';
import { h, icone, botao, botaoWhatsApp, campo, limpar } from './dom.js';
import { criarFolha } from './folhas.js';
import { FABIO_WHATSAPP } from './config.js';
import { semPartir } from './logica.js';

/** Link do Quero isto no meu negócio. Sem número do Fábio, abre o WhatsApp sem destinatário. */
export function linkQueroIsto(nomePersonalizado) {
  return linkWhatsApp(FABIO_WHATSAPP, textoQueroIsto(nomePersonalizado || null));
}

/** Endereço da configuração a sério, com os serviços da demonstração preenchidos. */
export function enderecoComecar(codigo) {
  return codigo ? `./?comecar=${encodeURIComponent(codigo)}` : './?comecar';
}

/** Faixa presa no topo da demonstração. Atualiza-se quando a pessoa põe o número. */
export function criarFaixa(ctx) {
  const faixa = h('div', { class: 'faixa-demo', role: 'note' });
  function desenhar() {
    limpar(faixa);
    const n = ctx.numeroExperimente;
    faixa.append(
      h('p', {}, n ? `Demonstração, mensagens para o ${semPartir(formatarTelefone(n))}` : 'Demonstração, pessoas e marcações inventadas'),
      h('a', { class: 'faixa-demo__acao', href: '#experimente', onclick: (e) => { e.preventDefault(); abrirExperimente(ctx); } }, n ? 'Trocar' : 'Experimente'),
    );
  }
  desenhar();
  return { el: faixa, desenhar };
}

/** Folha Experimente com o seu número. */
export function abrirExperimente(ctx) {
  const f = campo({
    rotulo: 'O seu telemóvel', tipo: 'tel', valor: ctx.numeroExperimente ? formatarTelefone(ctx.numeroExperimente) : '',
    ajuda: 'Só nesta visita. Ao tocar em Lembrar no WhatsApp, a mensagem abre no seu WhatsApp, como chegaria a quem marca. Nada é enviado sem o seu toque.',
    atributos: { inputmode: 'tel', autocomplete: 'tel', placeholder: '912 345 678' },
  });
  const usar = botao('Usar este número', { classe: 'botao--primario' });
  const rodape = [];
  if (ctx.numeroExperimente) {
    rodape.push(botao('Tirar o número', {
      classe: 'botao--secundario', 'data-fechar-folha': true,
      onclick: () => { ctx.definirNumeroExperimente(''); ctx.toast('Os links voltam a abrir sem destinatário'); },
    }));
  }
  rodape.push(usar);
  const { fechar } = criarFolha({ titulo: 'Experimente com o seu número', corpo: [f.el], rodape });
  usar.addEventListener('click', () => {
    const n = normalizarTelefone(f.entrada.value);
    if (!n) {
      f.mostrarErro('Escreva o seu telemóvel, começado por 9.');
      f.entrada.focus();
      return;
    }
    ctx.definirNumeroExperimente(n);
    ctx.toast('As mensagens vão para o seu WhatsApp. Toque em Lembrar no WhatsApp, no Hoje.');
    fechar();
  });
  requestAnimationFrame(() => f.entrada.focus({ preventScroll: true }));
}

/** Cartão com as ações da demonstração, no fim de Hoje e de Números. */
export function cartaoDemo(ctx) {
  const nome = ctx.demoPersonalizada ? ctx.loja.doc.espaco.nome : null;
  return h('section', { class: 'cartao cartao-demo pilha pilha--apertada', 'aria-label': 'Demonstração' },
    h('p', { class: 'cartao-demo__titulo' }, 'Gostava de ter isto no seu negócio?'),
    h('p', { class: 'texto-secundario' }, '30 dias. 49 € só no fim, e só se as suas faltas em euros descerem.'),
    h('div', { class: 'botoes' },
      botao(ctx.numeroExperimente ? 'Trocar o número' : 'Experimente com o seu número', { classe: 'botao--secundario', iconeNome: 'telemovel', onclick: () => abrirExperimente(ctx) }),
      botaoWhatsApp('Quero isto no meu negócio', linkQueroIsto(nome), { classe: 'botao--primario' })),
    FABIO_WHATSAPP ? null : h('p', { class: 'texto-legenda' }, 'O WhatsApp abre para escolher o contacto do Fábio.'),
    h('a', { class: 'botao botao--fantasma botao--largo', href: enderecoComecar(ctx.codigoDemo), target: '_top' }, 'Já falei com o Fábio, configurar agora', icone('seta')));
}
