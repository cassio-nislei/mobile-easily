import React, { useEffect, useRef, useState } from 'react';
import { CameraView, useCameraPermissions, type BarcodeScanningResult, type BarcodeType } from 'expo-camera';
import { Pressable, Text, View } from 'react-native';

interface PesagemCameraScannerProps {
  ativo: boolean;
  onCodigoLido: (codigo: string) => void;
  onErro: (mensagem: string) => void;
  onFallbackManual: () => void;
}

const TIPOS_CODIGO: BarcodeType[] = [
  'code128',
  'code39',
  'code93',
  'codabar',
  'itf14',
  'ean13',
  'ean8',
  'upc_a',
  'upc_e',
];

const MENSAGEM_PERMISSAO_NEGADA =
  'Permita o acesso à câmera para ler a etiqueta ou use o lançamento manual.';

const PesagemCameraScanner: React.FC<PesagemCameraScannerProps> = ({
  ativo,
  onCodigoLido,
  onErro,
  onFallbackManual,
}) => {
  const [permissao, solicitarPermissao] = useCameraPermissions();
  const [solicitandoPermissao, setSolicitandoPermissao] = useState(false);
  const [erroCamera, setErroCamera] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const solicitacaoIniciada = useRef(false);
  const montadoRef = useRef(true);
  const onCodigoLidoRef = useRef(onCodigoLido);
  const onErroRef = useRef(onErro);

  // true no corpo (e não só na inicialização) para sobreviver ao
  // double-invoke de efeitos do StrictMode: cleanup roda, efeito roda de novo.
  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  useEffect(() => {
    onCodigoLidoRef.current = onCodigoLido;
  }, [onCodigoLido]);

  useEffect(() => {
    onErroRef.current = onErro;
  }, [onErro]);

  useEffect(() => {
    if (!ativo) {
      solicitacaoIniciada.current = false;
      setErroCamera(null);
    }
  }, [ativo]);

  useEffect(() => {
    if (!ativo || permissao === null || permissao.granted || solicitacaoIniciada.current) return;

    solicitacaoIniciada.current = true;
    setSolicitandoPermissao(true);
    solicitarPermissao()
      .then((resposta) => {
        if (!montadoRef.current) return;
        if (!resposta.granted) {
          setErroCamera(MENSAGEM_PERMISSAO_NEGADA);
          onErroRef.current(MENSAGEM_PERMISSAO_NEGADA);
        }
      })
      .catch(() => {
        if (!montadoRef.current) return;
        setErroCamera(MENSAGEM_PERMISSAO_NEGADA);
        onErroRef.current(MENSAGEM_PERMISSAO_NEGADA);
      })
      .finally(() => {
        if (montadoRef.current) setSolicitandoPermissao(false);
      });
  }, [ativo, permissao, solicitarPermissao, tentativa]);

  const tentarPermissaoNovamente = () => {
    solicitacaoIniciada.current = false;
    setErroCamera(null);
    setTentativa((valor) => valor + 1);
  };

  const tentarMontagemNovamente = () => {
    setErroCamera(null);
    setTentativa((valor) => valor + 1);
  };

  const lidarComCodigo = (resultado: BarcodeScanningResult) => {
    const codigo = resultado.data.trim();
    if (codigo) onCodigoLidoRef.current(codigo);
  };

  const lidarComErroDeMontagem = (evento: { message: string }) => {
    const mensagem = evento.message || 'Não foi possível iniciar a câmera.';
    setErroCamera(mensagem);
    onErroRef.current(mensagem);
  };

  if (!ativo) return null;

  if (permissao === null || solicitandoPermissao) {
    return (
      <View className="mt-2 rounded bg-black p-4">
        <Text className="text-center text-xs text-white">Verificando permissão da câmera...</Text>
        <Pressable onPress={onFallbackManual} className="mt-3 rounded bg-white px-3 py-2">
          <Text className="text-center text-xs font-bold text-[#1F3B56]">LANÇAR MANUALMENTE</Text>
        </Pressable>
      </View>
    );
  }

  if (!permissao.granted || erroCamera) {
    return (
      <View className="mt-2 rounded bg-black p-4">
        <Text className="text-center text-xs text-red-200">
          {erroCamera ?? MENSAGEM_PERMISSAO_NEGADA}
        </Text>
        <View className="mt-3 flex-row justify-center gap-2">
          {permissao.canAskAgain && (
            <Pressable onPress={tentarPermissaoNovamente} className="rounded bg-white px-3 py-2">
              <Text className="text-center text-xs font-bold text-[#1F3B56]">PERMITIR CÂMERA</Text>
            </Pressable>
          )}
          {permissao.granted && (
            <Pressable onPress={tentarMontagemNovamente} className="rounded bg-white px-3 py-2">
              <Text className="text-center text-xs font-bold text-[#1F3B56]">TENTAR NOVAMENTE</Text>
            </Pressable>
          )}
          <Pressable onPress={onFallbackManual} className="rounded bg-white px-3 py-2">
            <Text className="text-center text-xs font-bold text-[#1F3B56]">LANÇAR MANUALMENTE</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View className="mt-2 overflow-hidden rounded bg-black">
      <View className="h-48">
        <CameraView
          key={tentativa}
          style={{ flex: 1 }}
          facing="back"
          mode="picture"
          barcodeScannerSettings={{ barcodeTypes: TIPOS_CODIGO }}
          onBarcodeScanned={lidarComCodigo}
          onMountError={lidarComErroDeMontagem}
        />
        <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
          <View className="h-16 w-4/5 border-2 border-yellow-300" />
        </View>
      </View>
      <Text className="px-3 py-2 text-center text-[10px] text-white">
        Aponte a câmera para a etiqueta da balança. A leitura continuará ativa.
      </Text>
    </View>
  );
};

export default PesagemCameraScanner;
