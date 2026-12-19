import React from 'react';

/** Card de painel com título e conteúdo. */
export function Panel({ title, className = '', children, right }) {
  return (
    <div className={`panel ${className}`}>
      {(title || right != null) && (
        <div className="panel-head">
          {title ? <h3>{title}</h3> : <span />}
          {right != null && <span className="panel-actions">{right}</span>}
        </div>
      )}
      {children}
    </div>
  );
}

/** Cabeçalho padrão de página (título + subtítulo). */
export function PageTitle({ title, subtitle }) {
  return (
    <div className="page-title">
      <h1>{title}</h1>
      {subtitle ? <p>{subtitle}</p> : null}
    </div>
  );
}

/** Card de KPI (réplica das "boxes" do Dashboard 5 Delphi). */
export function KpiCard({ title, value, sub, tone = '', icon }) {
  return (
    <div className={`box ${tone}`}>
      <span className="count_top">
        {icon ? <span className="kpi-icon">{icon}</span> : null}
        {title}
      </span>
      <div className="count">{value}</div>
      {sub != null && <span className="count_bottom">{sub}</span>}
    </div>
  );
}

/**
 * Tabela de dados genérica.
 * columns: [{ title, field, render?, align? }]
 * rows: array de objetos.
 */
export function DataTable({ columns, rows, rowKey, onRowClick, empty = 'Nenhum registro.' }) {
  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={i} className={c.align === 'right' ? 'num' : ''}>{c.title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {!rows || !rows.length ? (
            <tr>
              <td colSpan={columns.length} className="empty">{empty}</td>
            </tr>
          ) : (
            rows.map((r, i) => (
              <tr
                key={rowKey ? r[rowKey] : i}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                style={onRowClick ? { cursor: 'pointer' } : undefined}
              >
                {columns.map((c, j) => (
                  <td key={j} className={c.align === 'right' ? 'num' : ''}>
                    {c.render ? c.render(r) : r[c.field]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Loading({ label = 'Carregando…' }) {
  return (
    <div className="loading">
      <span className="spinner" /> {label}
    </div>
  );
}

export function EmptyState({ children = 'Sem dados para o período.' }) {
  return <div className="empty">{children}</div>;
}

/** Estado de erro com opção de tentar novamente. */
export function ErrorState({ children = 'Não foi possível carregar os dados.', onRetry }) {
  return (
    <div className="error-box">
      <div className="error-title">⚠️ Falha ao carregar</div>
      <p>{children}</p>
      {onRetry ? (
        <button className="btn small" onClick={onRetry}>Tentar novamente</button>
      ) : null}
    </div>
  );
}

/** Etiqueta da fonte dos dados (mock/firebird). */
export function SourceTag({ source }) {
  if (!source) return null;
  return (
    <span className={`source-tag${source === 'mock' ? ' mock' : ''}`}>
      {source === 'mock' ? 'Demonstração' : 'Firebird'}
    </span>
  );
}

/** Pill de status. */
export function Pill({ tone = 'ok', children }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}
