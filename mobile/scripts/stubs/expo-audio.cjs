'use strict';

/**
 * Stub do expo-audio para as validações de runtime (Node).
 *
 * A tela de Desossa/Miúdos usa `useAudioPlayer` (bipe do scanner) e
 * `setAudioModeAsync`. No dispositivo é o módulo nativo; aqui basta uma
 * implementação inerte com a mesma superfície, para o App inteiro poder ser
 * importado no validador.
 */

function criarPlayer() {
  return {
    seekTo: () => {},
    play: () => {},
    pause: () => {},
    remove: () => {},
    isPlaying: false,
    volume: 1,
  };
}

function useAudioPlayer(_source) {
  return criarPlayer();
}

async function setAudioModeAsync(_modo) {
  // no-op: sem áudio no ambiente de validação
}

module.exports = { useAudioPlayer, setAudioModeAsync };
