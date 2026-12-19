/**
 * Stub de '@react-native-community/netinfo' para a validação de runtime.
 * O app faz `import NetInfo from ...` (default) e usa apenas
 * addEventListener (offlineQueue.startOfflineQueueListener). Sempre
 * "conectado" — sem flush automático disparado no meio do teste.
 */

'use strict';

function addEventListener(_callback) {
  return function unsubscribe() {};
}

function fetch() {
  return Promise.resolve({ isConnected: true, isInternetReachable: true });
}

function useNetInfo() {
  return { isConnected: true, isInternetReachable: true };
}

module.exports = { addEventListener, fetch, useNetInfo };
