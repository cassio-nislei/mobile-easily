/**
 * Stub de '@react-native-async-storage/async-storage' para a validação de
 * runtime. O app faz `import AsyncStorage from ...` (default) — o module.exports
 * É o storage. Mapa em memória com a mesma assinatura async.
 */

'use strict';

const memoria = new Map();

module.exports = {
  async getItem(chave) {
    return memoria.has(chave) ? memoria.get(chave) : null;
  },
  async setItem(chave, valor) {
    memoria.set(chave, String(valor));
  },
  async removeItem(chave) {
    memoria.delete(chave);
  },
  async getAllKeys() {
    return Array.from(memoria.keys());
  },
  async clear() {
    memoria.clear();
  },
};
