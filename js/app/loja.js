// Autor: Fábio Daniel Araújo Oliveira
// A loja dos dados da app. Guarda o documento da dona (ou o da demonstração) num storage
// recebido por parâmetro (localStorage no browser, um objeto falso nos testes), grava cada
// mudança logo a seguir e guarda o estado anterior para o Desfazer dos 5 segundos.
// Não mexe na página.

import { gravar, CHAVE, CHAVE_DEMO } from '../nucleo/index.js';

const copia = (v) => JSON.parse(JSON.stringify(v));

export class Loja {
  /**
   * @param {object} p
   * @param {{getItem:Function, setItem:Function, removeItem:Function}} p.storage
   * @param {object} p.doc documento já lido ou criado
   * @param {boolean} [p.demo] usa a chave da demonstração
   */
  constructor({ storage, doc, demo = false }) {
    this.storage = storage;
    this.demo = demo;
    this.chave = demo ? CHAVE_DEMO : CHAVE;
    this.doc = doc;
    /** Funções chamadas depois de cada mudança, com o documento novo. */
    this.ouvintes = new Set();
  }

  /** Ouve as mudanças. Devolve a função para deixar de ouvir. */
  ouvir(fn) {
    this.ouvintes.add(fn);
    return () => this.ouvintes.delete(fn);
  }

  avisar() {
    for (const fn of this.ouvintes) fn(this.doc);
  }

  /**
   * Muda o documento e grava-o logo. transformar recebe uma cópia que pode alterar
   * à vontade e devolve o documento novo (ou nada, e fica a cópia alterada).
   * Se a gravação falhar (dados inválidos ou memória cheia), nada muda e o erro sobe.
   * @param {(doc:object) => object|void} transformar
   * @returns {{desfazer: () => void, doc: object}} desfazer repõe o estado de antes
   */
  mudar(transformar) {
    const antes = this.doc;
    const rascunho = copia(antes);
    const novo = transformar(rascunho) ?? rascunho;
    gravar(this.storage, novo, this.chave);
    this.doc = novo;
    this.avisar();
    let desfeito = false;
    return {
      doc: novo,
      desfazer: () => {
        if (desfeito) return;
        desfeito = true;
        gravar(this.storage, antes, this.chave);
        this.doc = antes;
        this.avisar();
      },
    };
  }

  /** Troca o documento inteiro (importar cópia, configuração). */
  substituir(doc) {
    gravar(this.storage, doc, this.chave);
    this.doc = doc;
    this.avisar();
  }

  /** Apaga os dados guardados nesta chave. */
  apagarTudo() {
    this.storage.removeItem(this.chave);
  }

  // Atalhos de leitura.

  cliente(id) {
    return this.doc.clientes.find((c) => c.id === id) ?? null;
  }

  servico(id) {
    return this.doc.servicos.find((s) => s.id === id) ?? null;
  }

  marcacao(id) {
    return this.doc.marcacoes.find((m) => m.id === id) ?? null;
  }

  servicosAtivos() {
    return this.doc.servicos.filter((s) => s.ativo);
  }
}

/**
 * Troca uma marcação dentro de um documento (rascunho de mudar), pelo id.
 * @returns {object} o documento
 */
export function trocarMarcacao(doc, marcacao) {
  doc.marcacoes = doc.marcacoes.map((m) => (m.id === marcacao.id ? marcacao : m));
  return doc;
}
