/**
 * Hook de sincronização reutilizável para React.
 * Gerencia estado de download/upload/full com callbacks de progresso e erro.
 * Compartilhado entre telas web e React Native.
 */

import { useEffect, useRef, useState } from 'react';
import { syncApi } from '../api/syncApi';
import { baixarCadastrosParaMobile } from '../services/downloadMobileService';

type SyncType = 'download' | 'upload' | 'full';

interface SyncState {
  status: 'idle' | 'syncing' | 'done' | 'error';
  progresso: string;
  erro?: string;
  resultado?: unknown;
}

const ESTADO_INICIAL: SyncState = { status: 'idle', progresso: '0%' };

interface UseSyncOptions {
  tipo: SyncType;
  aoSucesso?: (resultado: unknown) => void;
  aoErro?: (erro: string) => void;
}

/**
 * Hook para executar sincronismo e exibir progresso na UI.
 * Substitui a animação fake do protótipo por chamadas reais à API.
 */
export function useSync({ tipo, aoSucesso, aoErro }: UseSyncOptions) {
  const [estado, setEstado] = useState<SyncState>(ESTADO_INICIAL);
  const estadoRef = useRef<SyncState['status']>('idle');
  const montadoRef = useRef(true);
  const geracaoRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sucessoRef = useRef(aoSucesso);
  const erroRef = useRef(aoErro);
  sucessoRef.current = aoSucesso;
  erroRef.current = aoErro;

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
      geracaoRef.current += 1;
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = null;
    };
  }, []);

  const limparTimer = () => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = null;
  };

  const executar = async () => {
    if (!montadoRef.current || estadoRef.current === 'syncing') return;

    limparTimer();
    const geracao = ++geracaoRef.current;
    estadoRef.current = 'syncing';
    setEstado({ status: 'syncing', progresso: '10%' });

    try {
      let resultado: unknown;
      if (tipo === 'download') {
        await syncApi.download();
        resultado = { success: true, ...(await baixarCadastrosParaMobile()) };
      } else if (tipo === 'upload') {
        resultado = await syncApi.upload();
      } else {
        resultado = await syncApi.fullSync();
      }

      if (!montadoRef.current || geracaoRef.current !== geracao) return;
      estadoRef.current = 'done';
      setEstado({ status: 'done', progresso: '100%', resultado });
      sucessoRef.current?.(resultado);

      if (!montadoRef.current || geracaoRef.current !== geracao) return;
      timerRef.current = setTimeout(() => {
        if (!montadoRef.current || geracaoRef.current !== geracao) return;
        timerRef.current = null;
        estadoRef.current = 'idle';
        setEstado(ESTADO_INICIAL);
      }, 3000);
    } catch (erro) {
      if (!montadoRef.current || geracaoRef.current !== geracao) return;
      const mensagem = erro instanceof Error ? erro.message : 'Erro desconhecido';
      estadoRef.current = 'error';
      setEstado({ status: 'error', progresso: '0%', erro: mensagem });
      erroRef.current?.(mensagem);
    }
  };

  const classesBotao = () =>
    estado.status === 'done'
      ? 'w-full bg-green-600 opacity-100 text-white py-2 rounded text-xs font-bold uppercase transition-colors'
      : estado.status === 'syncing'
        ? 'w-full bg-[#1F3B56] opacity-70 text-white py-2 rounded text-xs font-bold uppercase transition-colors'
        : estado.status === 'error'
          ? 'w-full bg-red-600 opacity-100 text-white py-2 rounded text-xs font-bold uppercase transition-colors'
          : 'w-full bg-[#1F3B56] text-white py-2 rounded text-xs font-bold uppercase transition-colors';

  const rotulo = () => {
    if (estado.status === 'syncing') return 'Sincronizando...';
    if (estado.status === 'done') return 'Concluído!';
    if (estado.status === 'error') return 'Erro - Tentar novamente';
    if (tipo === 'upload') return 'Iniciar Envio';
    if (tipo === 'download') return 'Baixar Dados';
    return 'Sincronizar';
  };

  return {
    estado,
    executar,
    classesBotao,
    rotulo,
    isDisabled: estado.status === 'syncing',
  };
}
