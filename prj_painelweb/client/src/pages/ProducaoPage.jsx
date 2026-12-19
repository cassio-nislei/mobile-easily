import React from 'react';
import { Line } from 'react-chartjs-2';
import { api, fmtNum, fmtDate } from '../api';
import { useAsync } from '../hooks';
import { BarChart, GroupedBar } from '../components/charts';
import { Panel, KpiCard, DataTable, Loading, EmptyState, SourceTag, PageTitle } from '../components/ui';

export default function ProducaoPage({ data }) {
  const { data: dados, error } = useAsync(() => api.dashboardProducao(data), [data]);

  if (!dados) return <Loading label="Carregando produção e rendimento…" />;
  if (error) return <EmptyState>Erro ao carregar: {String(error)}</EmptyState>;

  const source = dados._source;
  const rom = dados.romaneio || {};
  const resumo = rom.resumo || {};
  const porHora = rom.por_hora || [];
  const lotes = rom.lotes || [];
  const carcacas = (dados.carcacas && dados.carcacas.dados) || [];
  const desossa = (dados.desossa && dados.desossa.dados) || [];
  const rendRows = (dados.rendimento && dados.rendimento.dados) || [];
  const grupos = (dados.estoque_grupos && dados.estoque_grupos.dados) || [];

  // Rendimento médio ponderado pelo peso esperado (linha "meias-carcaças")
  const meia = rendRows.find((r) => /meias-car/i.test(r.descricao)) || {};
  const percMedio = rendRows.length
    ? rendRows.reduce((s, r) => s + (Number(r.perc_alcancado) || 0), 0) / rendRows.length
    : 0;

  // Carcaças: kg por lote + total em estoque
  const porLote = {};
  carcacas.forEach((c) => {
    const kg = (Number(c.peso1) || 0) + (Number(c.peso2) || 0);
    porLote[c.lote] = (porLote[c.lote] || 0) + kg;
  });
  const loteLabels = Object.keys(porLote).sort();
  const carcaLote = loteLabels.map((l) => porLote[l]);
  const kgCarcacas = carcacas.reduce((s, c) => s + (Number(c.peso1) || 0) + (Number(c.peso2) || 0), 0);

  const kpis = [
    {
      titulo: 'Animais abatidos',
      valor: fmtNum(resumo.animais),
      sub: `${fmtNum(resumo.lotes)} lotes recebidos`,
      tone: 'primary',
      icon: '🐂',
    },
    {
      titulo: 'Peso carcaça',
      valor: fmtNum(resumo.peso_carcaca),
      sub: 'Estimado (bandas)',
      tone: 'secondary',
      icon: '⚖️',
    },
    {
      titulo: 'Peso real',
      valor: fmtNum(resumo.peso_real),
      sub: 'Banda 01 + Banda 02',
      tone: 'warning',
      icon: '🥩',
    },
    {
      titulo: 'Rendimento médio',
      valor: `${fmtNum(percMedio, 1)}%`,
      sub: meia.descricao ? 'Média das etapas do abate' : 'Etapas do abate',
      tone: percMedio >= 100 ? 'primary' : percMedio >= 95 ? 'warning' : 'danger',
      icon: '🎯',
    },
    {
      titulo: 'Carcaças em estoque',
      valor: fmtNum(kgCarcacas),
      sub: 'PR_MAPAS_ESTOQUE (kg)',
      tone: 'secondary',
      icon: '📦',
    },
  ];

  const porHoraChart = {
    labels: porHora.map((p) => p.hora),
    datasets: [
      {
        label: 'Animais',
        data: porHora.map((p) => p.animais),
        borderColor: 'rgba(30,144,255,1)',
        backgroundColor: 'rgba(30,144,255,0.10)',
        fill: true,
        tension: 0.3,
        pointRadius: 2,
        yAxisID: 'y',
      },
      {
        label: 'Banda 01 + Banda 02 (kg)',
        data: porHora.map((p) => (p.banda1 || 0) + (p.banda2 || 0)),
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
      <PageTitle
        title="Produção e Rendimento"
        subtitle={`Abate do dia (${fmtDate(data || new Date())}), carcaças, desossa e rendimento por etapa.`}
      />

      <div className="kpi-row">
        {kpis.map((k, i) => (
          <KpiCard key={i} {...k} />
        ))}
      </div>

      <div className="grid">
        <div className="col-8">
          <Panel title={`Romaneio — animais e peso por hora (${data || fmtDate()})`} right={<SourceTag source={source} />}>
            <div className="chart-wrap" style={{ height: 320 }}>
              <Line
                data={{ labels: porHoraChart.labels, datasets: porHoraChart.datasets }}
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
          </Panel>
        </div>

        <div className="col-4">
          <Panel title="Lotes recebidos" right={<SourceTag source={source} />}>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Lote</th>
                    <th className="num">Animais</th>
                    <th className="num">Peso (kg)</th>
                  </tr>
                </thead>
                <tbody>
                  {lotes.map((l, i) => (
                    <tr key={i}>
                      <td>{l.lote}</td>
                      <td className="num">{fmtNum(l.animais)}</td>
                      <td className="num">{fmtNum(l.peso)}</td>
                    </tr>
                  ))}
                  {lotes.length === 0 && (
                    <tr><td colSpan="3" className="empty">Nenhum lote registrado.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      </div>

      <div className="grid">
        <div className="col-6">
          <Panel title="Rendimento — esperado × alcançado" right={<SourceTag source={source} />}>
            <GroupedBar
              labels={rendRows.map((r) => r.descricao)}
              series={[
                { label: 'Esperado', data: rendRows.map((r) => r.peso_esperado), rgb: '30,144,255' },
                { label: 'Alcançado', data: rendRows.map((r) => r.peso_alcancado), rgb: '26,187,156' },
              ]}
              height={280}
              format={fmtNum}
            />
          </Panel>
        </div>

        <div className="col-6">
          <Panel title="Carcaças — kg por lote" right={<SourceTag source={source} />}>
            {loteLabels.length ? (
              <BarChart
                labels={loteLabels.map((l) => `Lote ${l}`)}
                values={carcaLote}
                rgb="255,159,64"
                height={280}
                label="kg"
                format={fmtNum}
              />
            ) : (
              <div className="empty">Sem carcaças registradas.</div>
            )}
          </Panel>
        </div>
      </div>

      <div className="grid">
        <div className="col-12">
          <Panel title="Detalhe do rendimento do dia">
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Produto / Etapa</th>
                    <th className="num">Proporção usada (%)</th>
                    <th className="num">Esperado (kg)</th>
                    <th className="num">Alcançado (kg)</th>
                    <th className="num">Diferença (kg)</th>
                    <th style={{ width: 160 }}>Meta alcançada</th>
                    <th className="num">% alcançado</th>
                  </tr>
                </thead>
                <tbody>
                  {rendRows.map((r, i) => (
                    <tr key={i}>
                      <td>{r.descricao}</td>
                      <td className="num">{fmtNum(r.proporcao_usada, 2)}</td>
                      <td className="num">{fmtNum(r.peso_esperado)}</td>
                      <td className="num">{fmtNum(r.peso_alcancado)}</td>
                      <td className="num" style={{ color: (r.diferenca || 0) < 0 ? '#e74c3c' : '#27ae60' }}>
                        {fmtNum(r.diferenca)}
                      </td>
                      <td>
                        <div className={`progress ${r.perc_alcancado >= 100 ? '' : r.perc_alcancado >= 95 ? 'warn' : 'bad'}`}>
                          <div style={{ width: `${Math.min(100, Number(r.perc_alcancado) || 0)}%` }} />
                        </div>
                      </td>
                      <td className="num">{fmtNum(r.perc_alcancado, 1)}%</td>
                    </tr>
                  ))}
                  {rendRows.length === 0 && (
                    <tr><td colSpan="7" className="empty">Sem dados de rendimento para o dia.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      </div>

      <div className="grid">
        <div className="col-12">
          <Panel title="Produção de desossa (PR_MAPAS_ESTOQUE)">
            <DataTable
              columns={[
                { title: 'Data', field: 'data', render: (row) => fmtDate(row.data) },
                { title: 'Lote', field: 'lote' },
                { title: 'Seq', field: 'seq' },
                { title: 'Produtor', field: 'produtor' },
                { title: 'Gado', field: 'gado' },
                { title: 'Banda 01', field: 'banda01' },
                { title: 'Peso 1 (kg)', field: 'peso1', align: 'right', render: (row) => fmtNum(row.peso1) },
                { title: 'Banda 02', field: 'banda02' },
                { title: 'Peso 2 (kg)', field: 'peso2', align: 'right', render: (row) => fmtNum(row.peso2) },
              ]}
              rows={desossa}
              empty="Sem registros de desossa."
            />
          </Panel>
        </div>
      </div>
    </div>
  );
}
