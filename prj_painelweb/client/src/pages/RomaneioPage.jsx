import React, { useState, useEffect, useRef } from 'react';
import { Line } from 'react-chartjs-2';
import { api, fmtBRL, fmtNum } from '../api';
import { POLL_INTERVAL } from '../config';

export default function RomaneioPage() {
  const [dados, setDados] = useState(null);
  const [agora, setAgora] = useState('');
  const aliveRef = useRef(true);
  const dadosRef = useRef(null);

  useEffect(() => {
    aliveRef.current = true;
    let t = null;

    api.romaneio()
      .then((d) => {
        if (!aliveRef.current) return;
        dadosRef.current = d;
        setDados(d);
        setAgora(new Date().toLocaleTimeString('pt-BR'));
      })
      .catch(() => {});

    t = setInterval(async () => {
      try {
        const rt = await api.romaneioRealtime();
        if (!aliveRef.current || !dadosRef.current) return;
        const porHora = (rt.pontos || []).map((p) => ({
          hora: `${String(p.hora).padStart(2, '0')}:00`,
          animais: p.animais,
          banda1: p.banda1,
          banda2: p.banda2,
          peso: p.peso,
        }));
        const next = { ...dadosRef.current, por_hora: porHora };
        dadosRef.current = next;
        setDados(next);
        setAgora(new Date().toLocaleTimeString('pt-BR'));
      } catch (e) {
        /* API offline — mantém o último estado */
      }
    }, POLL_INTERVAL);

    return () => { aliveRef.current = false; if (t) clearInterval(t); };
  }, []);

  if (!dados) return <div className="loading"><div className="spinner" /></div>;

  const resumo = dados.resumo || {};
  const porHora = dados.por_hora || [];
  const lotes = dados.lotes || [];

  const kpis = [
    { titulo: 'Animais', valor: fmtNum(resumo.animais), sub: 'Abatidos no dia', cor: 'primary' },
    { titulo: 'Lotes', valor: fmtNum(resumo.lotes), sub: 'Lotes recebidos', cor: 'secondary' },
    { titulo: 'Peso carcaça', valor: fmtBRL(resumo.peso_carcaca), sub: 'Estimado (bandas)', cor: 'warning' },
    { titulo: 'Peso real', valor: fmtBRL(resumo.peso_real), sub: 'Banda 01 + Banda 02', cor: 'danger' },
  ];

  const realtime = {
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
      <div className="page-title">
        <h1>Romaneio em Tempo Real</h1>
        <p>Recebimento de gado e produção de carcaças ao longo do dia</p>
      </div>

      <div className="kpi-row">
        {kpis.map((k, i) => (
          <div className={`box ${k.cor}`} key={i}>
            <span className="count_top">{k.titulo}</span>
            <div className="count">{k.valor}</div>
            <div className="count_bottom">{k.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid">
        <div className="panel col-12">
          <h3>Romaneio — animais e peso por hora (atualiza a cada {POLL_INTERVAL / 1000}s)</h3>
          <div style={{ height: 320 }}>
            <Line
              data={realtime}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                animation: { duration: 400 },
                plugins: {
                  legend: { position: 'top' },
                  tooltip: {
                    callbacks: {
                      afterBody: (items) => {
                        const idx = items[0] && items[0].dataIndex;
                        const p = porHora[idx];
                        if (!p || p.banda1 == null) return;
                        return [
                          `Banda 01: ${fmtNum(p.banda1)} kg`,
                          `Banda 02: ${fmtNum(p.banda2)} kg`,
                          `Total: ${fmtNum((p.banda1 || 0) + (p.banda2 || 0))} kg`,
                        ];
                      },
                    },
                  },
                },
                scales: {
                  y: { position: 'left', beginAtZero: true, title: { display: true, text: 'Animais' } },
                  y1: { position: 'right', beginAtZero: true, grid: { drawOnChartArea: false }, title: { display: true, text: 'Banda 01 + Banda 02 (kg)' } },
                },
              }}
            />
          </div>
          <p style={{ marginTop: 8, fontSize: 12, color: '#95a5a6' }}>
            Última atualização: {agora} · Data de referência: {dados.data || '—'}
          </p>
        </div>
      </div>

      <div className="grid">
        <div className="panel col-12">
          <h3>Lotes recebidos hoje</h3>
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
        </div>
      </div>
    </div>
  );
}
