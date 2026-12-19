import React, { useEffect, useState } from 'react';
import { Screen } from '../types';
import { getAutoSyncStatus } from '../api/syncApi';
import { useSync } from '../hooks/useSync';
import { resetDatabase } from '../db/database';
import { flushQueue, getPendingCount, getQueueSummary } from '../utils/offlineQueue';

interface SincronizacaoScreenProps {
  mudarTela: (tela: Screen) => void;
}

const SincronizacaoScreen: React.FC<SincronizacaoScreenProps> = ({ mudarTela }) => {
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [statusAutoSync, setStatusAutoSync] = useState<string>('');
  const [limpando, setLimpando] = useState(false);
  const [resumoOutbox, setResumoOutbox] = useState<{
    pendentes: number;
    rejeitados: number;
    conflitos: number;
    aceitos: number;
  } | null>(null);
  const [enviandoOutbox, setEnviandoOutbox] = useState(false);
  const [resultadoOutbox, setResultadoOutbox] = useState<string | null>(null);

  const enviar = useSync({
    tipo: 'upload',
    aoErro: setErroGeral,
  });
  const baixar = useSync({
    tipo: 'download',
    aoErro: setErroGeral,
  });

  const atualizarResumoOutbox = async () => {
    try {
      setResumoOutbox(await getQueueSummary());
    } catch {
      setResumoOutbox(null);
    }
  };

  // Carrega status do auto-sync e o resumo da fila local ao montar
  useEffect(() => {
    getAutoSyncStatus()
      .then((s) => {
        setStatusAutoSync(
          s.enabled ? (s.running ? 'Rodando' : `Próximo em ${s.intervalMinutes} min`) : 'Desativado'
        );
      })
      .catch(() => setStatusAutoSync('—'));
    void atualizarResumoOutbox();
  }, []);

  /** Envia agora a fila de pesagens locais (outbox), sem esperar o gatilho automático. */
  const forcarEnvioOutbox = async () => {
    setEnviandoOutbox(true);
    setResultadoOutbox(null);
    try {
      const resultado = await flushQueue();
      setResultadoOutbox(
        resultado.success > 0
          ? `${resultado.success} pesagem(ns) enviadas e confirmadas pelo servidor.`
          : resultado.pendentes > 0
            ? `Nada confirmado agora — ${resultado.pendentes} evento(s) aguardam confirmação do servidor.`
            : 'Fila vazia — nada para enviar.',
      );
    } catch {
      setResultadoOutbox('Falha ao enviar a fila local. Verifique a conexão e tente novamente.');
    } finally {
      setEnviandoOutbox(false);
      void atualizarResumoOutbox();
    }
  };

  const limparDados = async () => {
    // Espelha o mobile: nunca deixa limpar com pesagens ainda não confirmadas,
    // pois o reset apaga também a fila de envio (sync_outbox).
    let pendentes = 0;
    try {
      pendentes = await getPendingCount();
    } catch {
      // Sem o resumo, segue com a confirmação padrão.
    }
    if (pendentes > 0) {
      window.alert(
        `Existem ${pendentes} pesagem(ns) ainda não confirmadas pelo servidor. ` +
          'Use "Forçar Envio Agora" e tente novamente depois da sincronização.',
      );
      return;
    }
    if (!window.confirm('Tem certeza? Isso apagará todos os dados locais.')) return;
    setLimpando(true);
    try {
      await resetDatabase();
      window.alert('Dados locais limpos com sucesso.');
      void atualizarResumoOutbox();
    } catch (erro) {
      console.error('Erro ao limpar dados locais:', erro);
      window.alert('Não foi possível limpar os dados locais. Tente novamente.');
    } finally {
      setLimpando(false);
    }
  };

  return (
    <div id="tela-sincronizacao" className="px-4">
      <div className="flex items-center mb-6">
        <button
          onClick={() => mudarTela('home')}
          className="text-gray-600 mr-4 text-xl"
        >
          <i className="fas fa-arrow-left"></i>
        </button>
        <h2 className="text-lg font-bold text-gray-800">SINCRONIZAÇÃO</h2>
      </div>

      {/* Status do auto-sync */}
      {statusAutoSync && (
        <div className="bg-white border border-gray-300 rounded-md p-3 mb-4 shadow-sm">
          <p className="text-xs text-gray-600">
            <i className="fas fa-cogs mr-1"></i> Auto-sync: {statusAutoSync}
          </p>
        </div>
      )}

      {/* Fila de envio local (outbox) — pesagens feitas neste navegador */}
      <div className="bg-white border border-gray-300 rounded-md p-4 mb-4 shadow-sm">
        <h3 className="font-bold text-sm text-gray-800 mb-1">
          <i className="fas fa-tasks mr-2 text-[#1F3B56]"></i> Fila de Envio (Pesagens Locais)
        </h3>
        {resumoOutbox ? (
          <ul className="text-xs text-gray-600 mb-3 space-y-1">
            <li>
              <i className="fas fa-clock mr-1 text-gray-400"></i> {resumoOutbox.pendentes} aguardando
              envio/confirmação
            </li>
            <li>
              <i className="fas fa-check mr-1 text-green-600"></i> {resumoOutbox.aceitos} confirmadas
              pelo servidor
            </li>
            {resumoOutbox.rejeitados > 0 && (
              <li className="text-red-600 font-bold">
                <i className="fas fa-ban mr-1"></i> {resumoOutbox.rejeitados} rejeitada(s) pelo ERP —
                não serão reenviadas; verifique o motivo antes de prosseguir
              </li>
            )}
            {resumoOutbox.conflitos > 0 && (
              <li className="text-amber-600 font-bold">
                <i className="fas fa-exclamation-triangle mr-1"></i> {resumoOutbox.conflitos} em
                conflito (chave já existente no ERP) — exigem verificação manual
              </li>
            )}
          </ul>
        ) : (
          <p className="text-xs text-gray-500 mb-3">Carregando fila local…</p>
        )}
        <button
          onClick={forcarEnvioOutbox}
          disabled={enviandoOutbox}
          className="w-full border border-[#1F3B56] text-[#1F3B56] hover:bg-[#1F3B56] hover:text-white py-2 rounded text-xs font-bold uppercase transition-colors disabled:opacity-50"
        >
          {enviandoOutbox ? 'Enviando…' : 'Forçar Envio Agora'}
        </button>
        {resultadoOutbox && (
          <p className="text-xs text-gray-600 mt-2">
            <i className="fas fa-info-circle mr-1"></i> {resultadoOutbox}
          </p>
        )}
      </div>

      {/* Erro geral */}
      {erroGeral && (
        <div className="bg-red-50 border border-red-300 rounded-md p-3 mb-4">
          <p className="text-xs text-red-700">
            <i className="fas fa-exclamation-triangle mr-1"></i>
            {erroGeral}
          </p>
        </div>
      )}

      {/* Enviar Dados */}
      <div className="bg-white border border-gray-300 rounded-md p-4 mb-4 shadow-sm relative overflow-hidden">
        <div
          className="absolute top-0 left-0 h-1 bg-blue-500 w-0 transition-all duration-[2000ms]"
          style={{ width: enviar.estado.progresso }}
        ></div>
        <h3 className="font-bold text-sm text-gray-800 mb-1">
          <i className="fas fa-cloud-upload-alt mr-2 text-blue-500"></i> Enviar para Servidor
        </h3>
        <p className="text-xs text-gray-500 mb-3">
          Reenvia ao ERP (Firebird) as pesagens pendentes registradas na base local do servidor.
          As pesagens feitas neste navegador saem pela Fila de Envio acima.
        </p>
        <button
          onClick={enviar.executar}
          disabled={enviar.isDisabled}
          className={enviar.classesBotao()}
        >
          {enviar.rotulo()}
        </button>
        {enviar.estado.resultado != null && (
          <p className="text-xs text-green-600 mt-2">
            <i className="fas fa-check-circle mr-1"></i>
            {(enviar.estado.resultado as { embarques: number }).embarques} embarques +
            {(enviar.estado.resultado as { caixas: number }).caixas} caixas sincronizados
          </p>
        )}
      </div>

      {/* Atualizar Local */}
      <div className="bg-white border border-gray-300 rounded-md p-4 mb-4 shadow-sm relative overflow-hidden">
        <div
          className="absolute top-0 left-0 h-1 bg-green-500 w-0 transition-all duration-[2000ms]"
          style={{ width: baixar.estado.progresso }}
        ></div>
        <h3 className="font-bold text-sm text-gray-800 mb-1">
          <i className="fas fa-cloud-download-alt mr-2 text-green-500"></i> Atualizar Base Local
        </h3>
        <p className="text-xs text-gray-500 mb-3">
          Baixa novos pedidos, itens, clientes e produtos do servidor (delta sync).
        </p>
        <button
          onClick={baixar.executar}
          disabled={baixar.isDisabled}
          className={baixar.classesBotao()}
        >
          {baixar.rotulo()}
        </button>
        {baixar.estado.resultado != null && (
          <p className="text-xs text-green-600 mt-2">
            <i className="fas fa-check-circle mr-1"></i>
            {(baixar.estado.resultado as { pedidos: number }).pedidos} pedidos +
            {(baixar.estado.resultado as { itens: number }).itens} itens +
            {(baixar.estado.resultado as { clientes: number }). clientes} clientes +
            {(baixar.estado.resultado as { produtos: number }).produtos} produtos
          </p>
        )}
      </div>

      {/* Limpar Dados */}
      <div className="bg-white border border-gray-300 rounded-md p-4 mb-4 shadow-sm relative overflow-hidden">
        <h3 className="font-bold text-sm text-red-600 mb-1">
          <i className="fas fa-trash-alt mr-2"></i> Limpar Dados do App
        </h3>
        <p className="text-xs text-gray-500 mb-3">
          Apaga todos os registros locais. Faça isso apenas após sincronizar com sucesso.
        </p>
        <button
          onClick={limparDados}
          disabled={limpando}
          className="w-full border border-red-600 text-red-600 hover:bg-red-50 py-2 rounded text-xs font-bold uppercase transition-colors disabled:opacity-50"
        >
          {limpando ? 'Limpando...' : 'Limpar Tudo'}
        </button>
      </div>
    </div>
  );
};

export default SincronizacaoScreen;