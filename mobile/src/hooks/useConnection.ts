/**
 * Hook para teste de conexão com o backend.
 * Substitui a animação fake do protótipo por chamada real à API.
 */

import { useEffect, useRef, useState } from 'react';
import { testConnection } from '../api/client';
import type { ConfigServidorDados } from '../db/repositorios/configuracoes';

type StatusTeste = 'idle' | 'testando' | 'sucesso' | 'erro';

interface ConnectionResult {
  status: StatusTeste;
  latencyMs: number;
  erro?: string;
}

export function useConnection() {
  const [estado, setEstado] = useState<ConnectionResult>({
    status: 'idle',
    latencyMs: 0,
  });
  const estadoRef = useRef<StatusTeste>('idle');
  const montadoRef = useRef(true);
  const geracaoRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const testar = async (configAtual?: ConfigServidorDados) => {
    if (!montadoRef.current || estadoRef.current === 'testando') return;

    limparTimer();
    const geracao = ++geracaoRef.current;
    estadoRef.current = 'testando';
    setEstado({ status: 'testando', latencyMs: 0 });

    try {
      const resultado = await testConnection(configAtual);
      if (!montadoRef.current || geracaoRef.current !== geracao) return;

      const proximoEstado: ConnectionResult = resultado.success
        ? { status: 'sucesso', latencyMs: resultado.latencyMs }
        : {
            status: 'erro',
            latencyMs: resultado.latencyMs,
            erro: resultado.error
              ? `Falha de conexão: ${resultado.error}`
              : 'Falha de conexão com o servidor. Verifique URL e credenciais.',
          };
      estadoRef.current = proximoEstado.status;
      setEstado(proximoEstado);

      timerRef.current = setTimeout(() => {
        if (!montadoRef.current || geracaoRef.current !== geracao) return;
        timerRef.current = null;
        estadoRef.current = 'idle';
        setEstado({ status: 'idle', latencyMs: 0 });
      }, 3000);
    } catch (erro) {
      if (!montadoRef.current || geracaoRef.current !== geracao) return;
      estadoRef.current = 'erro';
      setEstado({
        status: 'erro',
        latencyMs: 0,
        erro: erro instanceof Error ? erro.message : 'Falha de conexão',
      });
    }
  };

  return { estado, testar };
}
