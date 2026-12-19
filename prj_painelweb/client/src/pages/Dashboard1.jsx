import React, { useState, useEffect } from 'react';
import { api, fmtBRL } from '../api';
import { BarChart, DoughnutChart, LineChart } from '../components/charts';

export default function Dashboard1({ dataIni, dataFim }) {
  const [dados, setDados] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      api.vendas12Meses(),
      api.movimento(dataIni, dataFim),
      api.vendasMesAtual(dataIni, dataFim),
      api.vendasMesAnterior(dataIni, dataFim),
      api.contasPagar(),
      api.contasReceber(),
      api.atividades(),
    ])
      .then(([v12, mov, ma, mp, cp, cr, atv]) => alive && setDados({ v12, mov, ma, mp, cp, cr, atv }))
      .catch(() => {});
    return () => { alive = false; };
  }, [dataIni, dataFim]);

  if (!dados) return <div className="loading"><div className="spinner" /></div>;

  const v12 = dados.v12.dados || [];
  const mov = dados.mov.dados || [];

  // Séries para a linha "Análise de Compras Mensal"
  const labels = Array.from({ length: Math.max((dados.ma.dados || []).length, (dados.mp.dados || []).length) }, (_, i) => i + 1);

  const linha = {
    labels,
    datasets: [
      {
        label: 'Análise de Compras Mensal',
        data: (dados.ma.dados || []).map((d) => d.valor),
        borderColor: 'rgba(30,182,203,1)',
        backgroundColor: 'rgba(30,182,203,0.05)',
        fill: false,
        tension: 0.3,
        pointRadius: 2,
      },
      {
        label: 'Mês Anterior',
        data: (dados.mp.dados || []).map((d) => d.valor),
        borderColor: 'rgba(227,233,235,1)',
        backgroundColor: 'rgba(227,233,235,0.05)',
        fill: false,
        tension: 0.3,
        pointRadius: 2,
        borderDash: [5, 5],
      },
    ],
  };

  // Doughnuts de movimento: 3 variações (Entradas, Saídas, Financeiro geral)
  const doughnutA = { labels: mov.map((d) => d.label), values: mov.map((d) => d.valores), rgbs: mov.map((d) => (d.rgb || '').trim()) };
  const doughnutB = {
    labels: ['Pagas hoje', 'Pendentes', 'Atrasadas'],
    values: [dados.cp.pagas_hoje, dados.cp.pendentes, dados.cp.atrasadas],
    rgbs: ['26,187,156', '255,209,102', '242,112,91'],
  };
  const doughnutC = {
    labels: ['Recebidas hoje', 'Pendentes', 'Atrasadas'],
    values: [dados.cr.recebidas_hoje, dados.cr.pendentes, dados.cr.atrasadas],
    rgbs: ['30,144,255', '255,209,102', '242,112,91'],
  };

  return (
    <div>
      <div className="page-title">
        <h1>Análises Mensais</h1>
        <p>Gráficos reaproveitados do Dashboard 1 (Delphi) — agora com dados do Firebird</p>
      </div>

      <div className="grid">
        <div className="panel col-12">
          <h3>Análise Mensal de Vendas</h3>
          <BarChart
            labels={(v12 || []).map((d) => `${d.mes}/${d.ano}`)}
            values={(v12 || []).map((d) => d.valores)}
            rgb={(v12 || []).map((d) => (d.rgb || '82,115,233').trim())}
            height={300}
            label="Vendas"
          />
        </div>
      </div>

      <div className="grid">
        <div className="panel col-4">
          <h3>Movimento 1 — Entradas/Saídas</h3>
          <DoughnutChart labels={doughnutA.labels} values={doughnutA.values} rgbs={doughnutA.rgbs} height={260} />
        </div>
        <div className="panel col-4">
          <h3>Movimento 2 — Contas a Pagar</h3>
          <DoughnutChart labels={doughnutB.labels} values={doughnutB.values} rgbs={doughnutB.rgbs} height={260} />
        </div>
        <div className="panel col-4">
          <h3>Movimento 3 — Contas a Receber</h3>
          <DoughnutChart labels={doughnutC.labels} values={doughnutC.values} rgbs={doughnutC.rgbs} height={260} />
        </div>
      </div>

      <div className="grid">
        <div className="panel col-12">
          <h3>Análise de Compras Mensal (mês atual × anterior)</h3>
          <LineChart labels={labels} datasets={linha.datasets} height={280} />
        </div>
      </div>

      <div className="grid">
        <div className="panel col-12">
          <h3>Registros de Atividades</h3>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Data</th><th>Hora</th><th>Cliente</th><th>Vendedor</th><th className="num">Total</th><th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {(dados.atv.dados || []).map((a, i) => (
                  <tr key={i}>
                    <td>{a.data}</td>
                    <td>{a.horario}</td>
                    <td>{a.codcliente}</td>
                    <td>{a.codvendedor}</td>
                    <td className="num">{fmtBRL(a.total)}</td>
                    <td>
                      <span className={`pill ${a.situacao === 2 ? 'ok' : a.situacao === 1 ? 'warn' : 'info'}`}>
                        {a.situacao === 2 ? 'Concluída' : a.situacao === 1 ? 'Pendente' : 'Em aberto'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
