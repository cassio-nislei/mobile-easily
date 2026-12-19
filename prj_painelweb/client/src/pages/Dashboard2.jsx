import React, { useState, useEffect } from 'react';
import { Line } from 'react-chartjs-2';
import { api, fmtBRL, fmtNum } from '../api';
import { BarChart, DoughnutChart } from '../components/charts';

export default function Dashboard2({ dataIni, dataFim }) {
  const [dados, setDados] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      api.resumo(dataIni, dataFim),
      api.romaneioRealtime(),
      api.comprasVendasAno(),
      api.contasPagar(),
      api.contasReceber(),
      api.vendasMesAtual(dataIni, dataFim),
    ])
      .then(([res, rt, cv, cp, cr, ma]) => alive && setDados({ res, rt, cv, cp, cr, ma }))
      .catch(() => {});
    return () => { alive = false; };
  }, [dataIni, dataFim]);

  if (!dados) return <div className="loading"><div className="spinner" /></div>;

  const res = dados.res;
  const pontos = dados.rt.pontos || [];

  const kpis = [
    { titulo: 'Vendas', valor: fmtBRL(res.vendas), sub: 'Movimento de vendas', cor: 'primary', icono: '🛒' },
    { titulo: 'Entradas', valor: fmtBRL((res.entrada_banco || 0) + (res.caixa || 0)), sub: `Banco: ${fmtBRL(res.entrada_banco)}`, cor: 'secondary', icono: '⬆' },
    { titulo: 'Saídas', valor: fmtBRL(res.total_saida), sub: `Caixa: ${fmtBRL(res.saida_caixa)}`, cor: 'danger', icono: '⬇' },
    { titulo: 'Caixa', valor: fmtBRL(res.caixa), sub: res.caixa_status, cor: 'warning', icono: '💰' },
  ];

  const romaneio = {
    labels: pontos.map((p) => `${String(p.hora).padStart(2, '0')}h`),
    datasets: [
      {
        label: 'Animais',
        data: pontos.map((p) => p.animais),
        borderColor: 'rgba(30,144,255,1)',
        backgroundColor: 'rgba(30,144,255,0.10)',
        fill: true,
        tension: 0.3,
        pointRadius: 2,
        yAxisID: 'y',
      },
      {
        label: 'Banda 01 + Banda 02 (kg)',
        data: pontos.map((p) => (p.banda1 || 0) + (p.banda2 || 0)),
        borderColor: 'rgba(26,187,156,1)',
        backgroundColor: 'rgba(26,187,156,0.10)',
        fill: true,
        tension: 0.3,
        pointRadius: 2,
        yAxisID: 'y1',
      },
    ],
  };

  return (
    <div>
      <div className="page-title">
        <h1>Desempenho</h1>
        <p>Indicadores de vendas, romaneio em tempo real e posição financeira</p>
      </div>

      <div className="kpi-row">
        {kpis.map((k, i) => (
          <div className={`box ${k.cor}`} key={i}>
            <span className="count_top">{k.icono} {k.titulo}</span>
            <div className="count">{k.valor}</div>
            <div className="count_bottom">{k.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid">
        <div className="panel col-8">
          <h3>Romaneio em tempo real — animais e peso por hora</h3>
          <div style={{ height: 300 }}>
            <Line
              data={romaneio}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: { legend: { position: 'top' } },
                scales: {
                  y: { position: 'left', beginAtZero: true, title: { display: true, text: 'Animais' } },
                  y1: { position: 'right', beginAtZero: true, grid: { drawOnChartArea: false }, title: { display: true, text: 'Banda 01 + Banda 02 (kg)' } },
                },
              }}
            />
          </div>
        </div>

        <div className="panel col-4">
          <h3>Venda Mês Atual</h3>
          <DoughnutChart
            labels={['Vendas no período', 'Restante do mês (estim.)']}
            values={[res.vendas, Math.max(0, res.vendas * 0.22)]}
            rgbs={['30,144,255', '227,233,235']}
            height={300}
            cutout="72%"
          />
        </div>
      </div>

      <div className="grid">
        <div className="panel col-4">
          <h3>Compras e Vendas do Ano</h3>
          <BarChart
            labels={(dados.cv.dados || []).map((d) => d.label)}
            values={(dados.cv.dados || []).map((d) => d.valores)}
            rgb={(dados.cv.dados || []).map((d) => (d.rgb || '26,187,156').trim())}
            height={280}
            horizontal
            label="Valores"
          />
        </div>

        <div className="panel col-4">
          <h3>Contas a Pagar</h3>
          <DoughnutChart
            labels={['Pagas hoje', 'Pendentes', 'Atrasadas']}
            values={[dados.cp.pagas_hoje, dados.cp.pendentes, dados.cp.atrasadas]}
            rgbs={['26,187,156', '255,209,102', '242,112,91']}
            height={280}
          />
        </div>

        <div className="panel col-4">
          <h3>Contas a Receber</h3>
          <DoughnutChart
            labels={['Recebidas hoje', 'Pendentes', 'Atrasadas']}
            values={[dados.cr.recebidas_hoje, dados.cr.pendentes, dados.cr.atrasadas]}
            rgbs={['30,144,255', '255,209,102', '242,112,91']}
            height={280}
          />
        </div>
      </div>
    </div>
  );
}
