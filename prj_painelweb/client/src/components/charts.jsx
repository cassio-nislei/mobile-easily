/* charts.jsx — Componentes de gráfico reutilizáveis (Chart.js via react-chartjs-2). */
import React from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  RadialLinearScale,
  Filler,
  Tooltip,
  Legend,
  Title,
} from 'chart.js';
import { Line, Bar, Doughnut, Pie, PolarArea, Radar } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement,
  RadialLinearScale, Filler, Tooltip, Legend, Title
);

ChartJS.defaults.font.family = "'Segoe UI', 'Open Sans', Arial, sans-serif";
ChartJS.defaults.color = '#7f8c8d';

/** Converte 'R,G,B' ou 'R,G,B,A' em string rgba */
export function rgba(rgb, alpha = 1) {
  if (!rgb) return `rgba(26,187,156,${alpha})`;
  const parts = String(rgb).split(',');
  if (parts.length >= 3) {
    const [r, g, b] = parts.map((x) => x.trim());
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return rgb;
}

const DEFAULT_RGBS = [
  '30,144,255', '26,187,156', '242,112,91', '255,209,102',
  '90,142,244', '255,99,71', '75,192,192', '153,102,255',
  '255,159,64', '54,162,235', '201,203,207', '255,205,86',
];

export function rgbList(n, base = DEFAULT_RGBS) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(base[i % base.length]);
  return out;
}

/** Formatação padrão de números nos tooltips (pt-BR). */
export function defaultFormat(v) {
  return Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

/** Callback de tooltip que formata o valor e mantém o rótulo. */
function tooltipLabel(format) {
  const fmt = format || defaultFormat;
  return (ctx) => {
    let v = ctx.parsed;
    if (v && typeof v === 'object') v = v.y ?? v.r ?? v.x ?? v._custom?.value;
    const label = ctx.label || ctx.dataset?.label || '';
    const val = fmt(Number(v) || 0);
    return label ? `${label}: ${val}` : String(val);
  };
}

function tooltipOpts(format) {
  return {
    callbacks: { label: tooltipLabel(format) },
    padding: 8,
    cornerRadius: 6,
    displayColors: true,
    boxPadding: 4,
  };
}

/* ---------------- Linha (mês atual x anterior) ---------------- */
export function LineCompare({ atual, anterior, height = 260, format }) {
  const maxLen = Math.max((atual || []).length, (anterior || []).length);
  const lbls = Array.from({ length: maxLen }, (_, i) => {
    const a = atual && atual[i];
    const b = anterior && anterior[i];
    return a ? a.dia : (b ? b.dia : i + 1);
  });

  const data = {
    labels: lbls,
    datasets: [
      {
        label: 'Venda Mês Atual',
        data: (atual || []).map((d) => d.valor),
        borderColor: 'rgba(30,144,255,1)',
        backgroundColor: 'rgba(30,144,255,0.08)',
        fill: false,
        tension: 0.3,
        pointRadius: 2,
      },
      {
        label: 'Venda Mês Anterior',
        data: (anterior || []).map((d) => d.valor),
        borderColor: 'rgba(255,223,0,1)',
        backgroundColor: 'rgba(255,223,0,0.08)',
        fill: false,
        tension: 0.3,
        pointRadius: 2,
        borderDash: [6, 4],
      },
    ],
  };

  return (
    <Line
      data={data}
      height={height}
      options={{
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top' }, tooltip: tooltipOpts(format) },
        scales: { y: { beginAtZero: false } },
      }}
    />
  );
}

/* ---------------- Linha genérica ---------------- */
export function LineChart({ labels, datasets, height = 260, format }) {
  return (
    <div style={{ height }}>
      <Line
        data={{ labels, datasets }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'top' }, tooltip: tooltipOpts(format) },
        }}
      />
    </div>
  );
}

/* ---------------- Barras ---------------- */
export function BarChart({ labels, values, rgb = '26,187,156', height = 260, horizontal = false, label = 'Valores', format }) {
  const data = {
    labels,
    datasets: [
      {
        label,
        data: values,
        backgroundColor: Array.isArray(rgb) ? rgb : rgba(rgb, 0.75),
        borderColor: Array.isArray(rgb) ? rgb : rgba(rgb, 1),
        borderWidth: 1,
        borderRadius: 4,
        maxBarThickness: 44,
      },
    ],
  };
  return (
    <div style={{ height }}>
      <Bar
        data={data}
        options={{
          indexAxis: horizontal ? 'y' : 'x',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false }, tooltip: tooltipOpts(format) },
          scales: { y: horizontal ? { beginAtZero: true } : { beginAtZero: true } },
        }}
      />
    </div>
  );
}

/* ---------------- Doughnut ---------------- */
export function DoughnutChart({ labels, values, rgbs = [], height = 260, cutout = '68%', rotation = 0, circumference = 360, format }) {
  const data = {
    labels,
    datasets: [
      {
        data: values,
        backgroundColor: rgbs.length ? rgbs.map((c) => rgba(c, 0.85)) : rgbList(values.length),
        borderColor: '#fff',
        borderWidth: 2,
        rotation,
        circumference,
      },
    ],
  };
  return (
    <div style={{ height }}>
      <Doughnut
        data={data}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          cutout,
          plugins: { legend: { position: 'bottom' }, tooltip: tooltipOpts(format) },
        }}
      />
    </div>
  );
}

/* ---------------- Barras agrupadas ---------------- */
export function GroupedBar({ labels, series = [], height = 260, horizontal = false, format }) {
  const datasets = series.map((s, i) => ({
    label: s.label,
    data: s.data,
    backgroundColor: rgba(s.rgb || DEFAULT_RGBS[i % DEFAULT_RGBS.length], 0.75),
    borderColor: rgba(s.rgb || DEFAULT_RGBS[i % DEFAULT_RGBS.length], 1),
    borderWidth: 1,
    borderRadius: 4,
    maxBarThickness: 40,
  }));
  return (
    <div style={{ height }}>
      <Bar
        data={{ labels, datasets }}
        options={{
          indexAxis: horizontal ? 'y' : 'x',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'top' }, tooltip: tooltipOpts(format) },
        }}
      />
    </div>
  );
}

/* ---------------- Pie ---------------- */
export function PieChart({ labels, values, rgbs = [], height = 260, format }) {
  const data = {
    labels,
    datasets: [
      {
        data: values,
        backgroundColor: rgbs.length ? rgbs.map((c) => rgba(c, 0.85)) : rgbList(values.length),
        borderColor: '#fff',
        borderWidth: 2,
      },
    ],
  };
  return (
    <div style={{ height }}>
      <Pie
        data={data}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' }, tooltip: tooltipOpts(format) },
        }}
      />
    </div>
  );
}

/* ---------------- Polar / Radar ---------------- */
export function PolarAreaChart({ labels, values, rgbs = [], height = 260, format }) {
  const data = {
    labels,
    datasets: [
      {
        data: values,
        backgroundColor: rgbs.length ? rgbs.map((c) => rgba(c, 0.65)) : rgbList(values.length).map((c) => rgba(c, 0.65)),
        borderColor: rgbs.length ? rgbs.map((c) => rgba(c, 1)) : rgbList(values.length),
        borderWidth: 1,
      },
    ],
  };
  return (
    <div style={{ height }}>
      <PolarArea
        data={data}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' }, tooltip: tooltipOpts(format) },
        }}
      />
    </div>
  );
}

export function RadarChart({ labels, datasets, height = 260, format }) {
  return (
    <div style={{ height }}>
      <Radar
        data={{ labels, datasets }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' }, tooltip: tooltipOpts(format) },
        }}
      />
    </div>
  );
}

/* ---------------- ListGroup (estoque por grupo, etc.) ---------------- */
export function ListGroup({ items, onClick, format = (v) => v }) {
  const max = Math.max(1, ...(items || []).map((i) => Number(i.valores) || 0));
  return (
    <ul className="listgroup">
      {(items || []).map((item, idx) => (
        <li key={idx} onClick={onClick ? () => onClick(item.label) : undefined} title={onClick ? 'Clique para ver o detalhe' : ''}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="lg-label" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</div>
            <div className="progress" style={{ marginTop: 6, maxWidth: 220 }}>
              <div style={{ width: `${(Number(item.valores) / max) * 100}%` }} />
            </div>
          </div>
          <div className="lg-value">{format(item.valores)}</div>
        </li>
      ))}
    </ul>
  );
}

/* ---------------- Alertas (Dashboard 4) ---------------- */
export function Alerts({ items }) {
  return (
    <div className="alerts">
      {(items || []).map((a, idx) => (
        <div key={idx} className={`alert ${a.level || 'info'}`}>{a.text}</div>
      ))}
    </div>
  );
}
