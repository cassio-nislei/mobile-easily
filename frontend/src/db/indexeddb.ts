/**
 * Camada de persistência binária do SQLite em IndexedDB.
 *
 * O sql.js mantém o banco em memória; aqui exportamos os bytes do banco
 * e guardamos no IndexedDB para que os dados sobrevivam a recarregamentos
 * da página (funciona offline, sem servidor).
 */

const NOME_BASE = 'app-balanca-easily';
const NOME_STORE = 'sqlite';
const CHAVE_PRINCIPAL = 'principal';
const VERSAO_STORE = 1;

function abrirBase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível neste ambiente'));
      return;
    }
    const requisicao = indexedDB.open(NOME_BASE, VERSAO_STORE);
    requisicao.onupgradeneeded = () => {
      requisicao.result.createObjectStore(NOME_STORE);
    };
    requisicao.onsuccess = () => resolve(requisicao.result);
    requisicao.onerror = () => reject(requisicao.error ?? new Error('Falha ao abrir IndexedDB'));
  });
}

/** Salva os bytes do banco SQLite no IndexedDB (sobrescreve o anterior). */
export async function salvarBytes(dados: Uint8Array): Promise<void> {
  const conexao = await abrirBase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transacao = conexao.transaction(NOME_STORE, 'readwrite');
      transacao.objectStore(NOME_STORE).put(dados, CHAVE_PRINCIPAL);
      transacao.oncomplete = () => resolve();
      transacao.onerror = () => reject(transacao.error);
      transacao.onabort = () => reject(transacao.error);
    });
  } finally {
    conexao.close();
  }
}

/** Carrega os bytes persistidos, ou null se ainda não existe banco salvo. */
export async function carregarBytes(): Promise<Uint8Array | null> {
  const conexao = await abrirBase();
  try {
    return await new Promise<Uint8Array | null>((resolve, reject) => {
      const transacao = conexao.transaction(NOME_STORE, 'readonly');
      const requisicao = transacao.objectStore(NOME_STORE).get(CHAVE_PRINCIPAL);
      requisicao.onsuccess = () => resolve((requisicao.result as Uint8Array | undefined) ?? null);
      requisicao.onerror = () => reject(requisicao.error);
    });
  } finally {
    conexao.close();
  }
}

/** Apaga o banco persistido (usado pelo reset do banco). */
export async function apagarBytes(): Promise<void> {
  const conexao = await abrirBase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transacao = conexao.transaction(NOME_STORE, 'readwrite');
      transacao.objectStore(NOME_STORE).delete(CHAVE_PRINCIPAL);
      transacao.oncomplete = () => resolve();
      transacao.onerror = () => reject(transacao.error);
    });
  } finally {
    conexao.close();
  }
}
