import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';

interface PesagemCameraScannerProps {
  ativo: boolean;
  onCodigoLido: (codigo: string) => void;
  onErro: (mensagem: string) => void;
  onFallbackManual: () => void;
}

const mensagemErroCamera = (erro: unknown): string => {
  const nome = erro && typeof erro === 'object' && 'name' in erro ? String(erro.name) : '';
  switch (nome) {
    case 'NotAllowedError':
      return 'Permissão da câmera negada. Habilite a câmera no navegador ou use Lançar.';
    case 'NotFoundError':
      return 'Nenhuma câmera foi encontrada neste dispositivo.';
    case 'NotReadableError':
      return 'A câmera está sendo usada por outro aplicativo.';
    case 'OverconstrainedError':
      return 'A câmera disponível não atende aos requisitos do dispositivo.';
    case 'SecurityError':
      return 'A leitura por câmera requer HTTPS ou localhost.';
    default:
      return 'Não foi possível iniciar a câmera. Verifique a permissão ou use Lançar.';
  }
};

const PesagemCameraScanner: React.FC<PesagemCameraScannerProps> = ({
  ativo,
  onCodigoLido,
  onErro,
  onFallbackManual,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlesRef = useRef<{ stop: () => void } | null>(null);
  const onCodigoLidoRef = useRef(onCodigoLido);
  const onErroRef = useRef(onErro);
  const [erroCamera, setErroCamera] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    onCodigoLidoRef.current = onCodigoLido;
  }, [onCodigoLido]);

  useEffect(() => {
    onErroRef.current = onErro;
  }, [onErro]);

  useEffect(() => {
    if (!ativo) return undefined;

    let cancelado = false;
    const video = videoRef.current;
    if (!video) return undefined;

    const pararCamera = () => {
      controlesRef.current?.stop();
      controlesRef.current = null;

      const stream = video.srcObject;
      if (stream && 'getTracks' in stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      video.pause();
      video.srcObject = null;
    };

    if (!navigator.mediaDevices?.getUserMedia) {
      const mensagem = 'A leitura por câmera requer HTTPS ou localhost neste navegador.';
      setErroCamera(mensagem);
      onErroRef.current(mensagem);
      return pararCamera;
    }

    setErroCamera(null);
    const leitor = new BrowserMultiFormatReader();

    void leitor
      .decodeFromConstraints(
        {
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        },
        video,
        (resultado) => {
          if (resultado) onCodigoLidoRef.current(resultado.getText().trim());
        },
      )
      .then((controles) => {
        if (cancelado) {
          controles.stop();
          return;
        }
        controlesRef.current = controles;
      })
      .catch((erro: unknown) => {
        if (cancelado) return;
        const mensagem = mensagemErroCamera(erro);
        setErroCamera(mensagem);
        onErroRef.current(mensagem);
        pararCamera();
      });

    return () => {
      cancelado = true;
      pararCamera();
    };
  }, [ativo, tentativa]);

  if (!ativo) return null;

  return (
    <div className="mt-2 overflow-hidden rounded bg-black">
      {erroCamera ? (
        <div className="p-4 text-center">
          <p className="text-xs text-red-200">{erroCamera}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setErroCamera(null);
                setTentativa((valor) => valor + 1);
              }}
              className="rounded bg-white px-3 py-2 text-[10px] font-bold text-[#1F3B56]"
            >
              TENTAR NOVAMENTE
            </button>
            <button
              type="button"
              onClick={onFallbackManual}
              className="rounded bg-white px-3 py-2 text-[10px] font-bold text-[#1F3B56]"
            >
              LANÇAR MANUALMENTE
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="relative h-48">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-16 w-4/5 border-2 border-yellow-300" />
            </div>
          </div>
          <p className="px-3 py-2 text-center text-[10px] text-white">
            Aponte a câmera para a etiqueta da balança. A leitura continuará ativa.
          </p>
        </>
      )}
    </div>
  );
};

export default PesagemCameraScanner;
