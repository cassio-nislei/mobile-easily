import React, { useEffect, useRef, useState } from 'react';
import { Screen } from '../types';
import {
  ConfigServidorDados,
  carregarConfigServidor,
  salvarConfigServidor,
} from '../db/repositorios/configuracoes';
import { useConnection } from '../hooks/useConnection';

interface ConfigServidorScreenProps {
  mudarTela: (tela: Screen) => void;
}

const ConfigServidorScreen: React.FC<ConfigServidorScreenProps> = ({ mudarTela }) => {
  const [dados, setDados] = useState<ConfigServidorDados>(() => carregarConfigServidor());
  const [mostrarToken, setMostrarToken] = useState(false);
  const { estado: testeEstado, testar: testarConexao } = useConnection();
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    return () => {
      timers.current.forEach(clearTimeout);
    };
  }, []);

  const atualizar = <K extends keyof ConfigServidorDados>(
    campo: K,
    valor: ConfigServidorDados[K],
  ) => {
    setDados((anterior) => ({ ...anterior, [campo]: valor }));
  };

  const salvar = () => {
    salvarConfigServidor(dados);
    mudarTela('home');
  };

  const classesBotaoTeste =
    testeEstado.status === 'sucesso'
      ? 'w-full border border-green-600 text-green-600 hover:bg-[#F0F2F5] transition font-bold py-2 rounded-md text-xs mt-1'
      : testeEstado.status === 'erro'
        ? 'w-full border border-red-600 text-red-600 hover:bg-[#FDF0F0] transition font-bold py-2 rounded-md text-xs mt-1'
        : testeEstado.status === 'testando'
          ? 'w-full border border-[#1F3B56] text-gray-600 transition font-bold py-2 rounded-md text-xs mt-1'
          : 'w-full border border-[#1F3B56] text-[#1F3B56] hover:bg-[#F0F2F5] transition font-bold py-2 rounded-md text-xs mt-1';

  return (
    <div id="tela-config-servidor" className="px-4 pb-6">
      <div className="flex items-center mb-4">
        <button
          onClick={() => mudarTela('home')}
          className="text-gray-600 mr-4 text-xl"
        >
          <i className="fas fa-arrow-left"></i>
        </button>
        <h2 className="text-lg font-bold text-gray-800 uppercase">Config. Servidor</h2>
      </div>

      <div className="bg-white p-4 rounded-md border border-gray-300 shadow-sm mb-4">
        <h3 className="font-bold text-sm text-gray-800 mb-3 border-b pb-2">
          <i className="fas fa-cloud text-blue-500 mr-2"></i>Credenciais da API
        </h3>
        <div className="mb-3">
          <label className="block text-xs font-bold text-gray-700 mb-1">URL Base (Endereço do Servidor)</label>
          <input
            type="text"
            placeholder="https://api.meusistema.com.br"
            value={dados.url}
            onChange={(e) => atualizar('url', e.target.value)}
            className="w-full border border-gray-300 rounded p-2 text-xs focus:outline-none focus:border-[#1F3B56]"
          />
        </div>
        <div className="mb-3">
          <label className="block text-xs font-bold text-gray-700 mb-1">Token de Autenticação (X-API-Key)</label>
          <div className="relative">
            <input
              type={mostrarToken ? 'text' : 'password'}
              value={dados.token}
              onChange={(e) => atualizar('token', e.target.value)}
              placeholder="Insira o Bearer Token"
              className="w-full border border-gray-300 rounded p-2 pr-8 text-xs focus:outline-none focus:border-[#1F3B56]"
            />
            <button
              onClick={() => setMostrarToken(!mostrarToken)}
              className="absolute right-3 top-2.5 text-gray-400 text-xs cursor-pointer"
              aria-label="Mostrar/ocultar token"
            >
              <i className={`fas ${mostrarToken ? 'fa-eye-slash' : 'fa-eye'}`}></i>
            </button>
          </div>
        </div>
        <button
          onClick={testarConexao}
          disabled={testeEstado.status === 'testando'}
          className={classesBotaoTeste}
        >
          {testeEstado.status === 'testando' && (
            <>
              <i className="fas fa-spinner fa-spin mr-1"></i> Conectando...
            </>
          )}
          {testeEstado.status === 'sucesso' && (
            <>
              <i className="fas fa-check text-green-600 mr-1"></i>
              Sucesso! Conectado ({testeEstado.latencyMs}ms)
            </>
          )}
          {testeEstado.status === 'erro' && (
            <>
              <i className="fas fa-times text-red-600 mr-1"></i>
              Falha: {testeEstado.erro ?? 'Verifique URL e token'}
            </>
          )}
          {testeEstado.status === 'idle' && (
            <>
              <i className="fas fa-wifi mr-1"></i> Testar Conexão
            </>
          )}
        </button>
      </div>

      <div className="bg-white p-4 rounded-md border border-gray-300 shadow-sm mb-4">
        <h3 className="font-bold text-sm text-gray-800 mb-3 border-b pb-2">
          <i className="fas fa-sync-alt text-green-600 mr-2"></i>Sincronismo em Background
        </h3>
        <div className="flex justify-between items-center mb-3">
          <span className="text-sm text-gray-700">Sincronização Automática</span>
          <div className="relative inline-block w-10 align-middle select-none transition duration-200 ease-in">
            <input
              type="checkbox"
              className="toggle-checkbox absolute block w-5 h-5 rounded-full bg-white border-4 appearance-none cursor-pointer"
              checked={dados.sincronizacaoAuto}
              onChange={() => atualizar('sincronizacaoAuto', !dados.sincronizacaoAuto)}
            />
            <label className="toggle-label block overflow-hidden h-5 rounded-full bg-gray-300 cursor-pointer"></label>
          </div>
        </div>
        <div className="mb-3">
          <label className="block text-xs font-bold text-gray-700 mb-1">Intervalo de Envio/Recebimento</label>
          <select
            value={dados.sincronizacaoIntervalo}
            onChange={(e) => atualizar('sincronizacaoIntervalo', e.target.value)}
            className="w-full border border-gray-300 rounded p-2 text-xs bg-white focus:outline-none"
          >
            <option>A cada 5 minutos</option>
            <option>A cada 15 minutos</option>
            <option>A cada 1 hora</option>
          </select>
        </div>
      </div>

      <button
        onClick={salvar}
        className="w-full bg-[#1F3B56] hover:bg-gray-800 transition text-white font-bold py-3 rounded-md uppercase text-sm mt-2 shadow-md"
      >
        Salvar Parâmetros
      </button>
    </div>
  );
};

export default ConfigServidorScreen;