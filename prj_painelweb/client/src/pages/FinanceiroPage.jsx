import React from 'react';
import { api, fmtBRL, fmtNum, fmtDate } from '../api';
import { useAsync } from '../hooks';
import { LineChart, PieChart, BarChart, GroupedBar } from '../components/charts';
import { Panel, KpiCard, DataTable, Loading, EmptyState, SourceTag, PageTitle } from '../components/ui';

export default function FinanceiroPage({ dataIni, dataFim }) {
  const { data, error } = useAsync(() => api.dashboardFinanceiro(dataIni, dataFim), [dataIni, dataFim]);

  if (!data) return <Loading label="Carregando painel financeiro…" />;
  if (error) return <EmptyState>Erro ao carregar: {String(error)}</EmptyState>;

  const source = data._source;
  const r = data.resumo || {};
  const cp = (data.contas && data.contas.pagar) || {};
  const cr = (data.contas && data.contas.receber) || {};
  const movimento = data.movimento || {};
  const pagarSerie = data.pagar_serie || {};
  const receberSerie = data.receber_serie || {};
  const dreDados = (data.dre && data.dre.dados) || [];
  const cvDados = (data.compras_vendas_ano && data.compras_vendas_ano.dados) || [];

  const resultado = (r.total_entrada || 0) - (r.total_saida || 0);

  const kpis = [
    {
      titulo: 'Entradas',
      valor: fmtBRL(r.total_entrada),
      sub: <><div>Banco: {fmtBRL(r.entrada_banco)}</div><i className="green">Total do período</i></>,
      tone: 'primary',
      icon: '💰',
    },
    {
      titulo: 'Saídas',
      valor: fmtBRL(r.total_saida),
      sub: <><div>Caixa: {fmtBRL(r.saida_caixa)}</div><i className="red">Total do período</i></>,
      tone: 'secondary',
      icon: '💸',
    },
    { titulo: 'Caixa', valor: fmtBRL(r.caixa), sub: 'Dinheiro em caixa', icon: '🏦' },
    {
      titulo: 'Resultado',
      valor: fmtBRL(resultado),
      sub: <i className={resultado >= 0 ? 'green' : 'red'}>{resultado >= 0 ? 'Entradas − Saídas' : 'Saídas superam entradas'}</i>,
      tone: resultado >= 0 ? 'primary' : 'danger',
      icon: '⚖️',
    },
    {
      titulo: 'A Receber',
      valor: fmtBRL(cr.pendentes),
      sub: `${fmtNum(cr.qtde_pendentes)} pendentes · ${fmtBRL(cr.atrasadas)} atrasadas`,
      tone: 'warning',
      icon: '🪙',
    },
    {
      titulo: 'A Pagar',
      valor: fmtBRL(cp.pendentes),
      sub: `${fmtNum(cp.qtde_pendentes)} pendentes · ${fmtBRL(cp.atrasadas)} atrasadas`,
      tone: 'danger',
      icon: '🧾',
    },
  ];

  const caixaAberto = (r.caixa_status || '').toLowerCase().includes('aberto');
  const seriePagar = (pagarSerie.dados || []).map((s) => ({ ...s, dia: fmtDate(s.dia) }));
  const serieReceber = (receberSerie.dados || []).map((s) => ({ ...s, dia: fmtDate(s.dia) }));

  // Agrupa DRE por classificação
  const classes = {};
  dreDados.forEach((row) => {
    if (!classes[row.classificacao]) classes[row.classificacao] = { total: 0, contas: [] };
    classes[row.classificacao].total += Number(row.total) || 0;
    classes[row.classificacao].contas.push(row);
  });
  const classLabels = Object.keys(classes);
  const resultadoDre = classLabels.reduce((s, c) => s + classes[c].total, 0);

  return (
    <div>
      <PageTitle
        title="Painel Financeiro"
        subtitle={`Fluxo de caixa, contas a pagar/receber e resultado no período de ${fmtDate(dataIni)} a ${fmtDate(dataFim)}.`}
      />

      <div className={`banner-caixa ${caixaAberto ? 'aberto' : 'fechado'}`}>
        {r.caixa_status || 'CAIXA FECHADO'} · {fmtDate(r.caixa_data)}
        <SourceTag source={source} />
      </div>

      <div className="kpi-row">
        {kpis.map((k, i) => (
          <KpiCard key={i} {...k} />
        ))}
      </div>

      <div className="grid">
        <div className="col-4">
          <Panel title="Movimento Financeiro" right={<SourceTag source={source} />}>
            <PieChart
              labels={(movimento.dados || []).map((d) => d.label)}
              values={(movimento.dados || []).map((d) => d.valores)}
              rgbs={(movimento.dados || []).map((d) => d.rgb)}
              height={280}
              format={fmtBRL}
            />
          </Panel>
        </div>

        <div className="col-8">
          <Panel title="Pagamentos × Recebimentos — últimos 30 dias" right={<SourceTag source={source} />}>
            <LineChart
              labels={seriePagar.map((s) => s.dia)}
              datasets={[
                {
                  label: 'Pago (R$)',
                  data: seriePagar.map((s) => s.valor),
                  borderColor: 'rgba(242,112,91,1)',
                  backgroundColor: 'rgba(242,112,91,0.10)',
                  fill: true,
                  tension: 0.3,
                  pointRadius: 2,
                },
                {
                  label: 'Recebido (R$)',
                  data: serieReceber.map((s) => s.valor),
                  borderColor: 'rgba(26,187,156,1)',
                  backgroundColor: 'rgba(26,187,156,0.10)',
                  fill: true,
                  tension: 0.3,
                  pointRadius: 2,
                },
              ]}
              height={280}
              format={fmtBRL}
            />
          </Panel>
        </div>
      </div>

      <div className="grid">
        <div className="col-6">
          <Panel title="Resultado por classificação (DRE)" right={<SourceTag source={source} />}>
            <GroupedBar
              labels={classLabels.map((c) => `Classe ${c}`)}
              series={[{ label: 'Total (R$)', data: classLabels.map((c) => classes[c].total), rgb: '82,115,233' }]}
              height={260}
              format={fmtBRL}
            />
          </Panel>
        </div>

        <div className="col-6">
          <Panel title="Compras e Vendas do Ano" right={<SourceTag source={source} />}>
            <BarChart
              labels={cvDados.map((d) => d.label)}
              values={cvDados.map((d) => d.valores)}
              rgb={cvDados.map((d) => d.rgb)}
              height={260}
              horizontal
              label="Valores"
              format={fmtBRL}
            />
          </Panel>
        </div>
      </div>

      <div className="grid">
        <div className="col-12">
          <Panel title="DRE — contas do período">
            <DataTable
              columns={[
                { title: 'Classificação', field: 'classificacao' },
                { title: 'Conta', field: 'nome_conta' },
                {
                  title: 'Total',
                  field: 'total',
                  align: 'right',
                  render: (row) => (
                    <span style={{ color: (row.total || 0) < 0 ? '#e74c3c' : '#27ae60' }}>{fmtBRL(row.total)}</span>
                  ),
                },
              ]}
              rows={dreDados}
              empty="Nenhuma conta no período."
            />
            <div style={{ marginTop: 10, textAlign: 'right', fontWeight: 700, color: resultadoDre < 0 ? '#e74c3c' : '#27ae60' }}>
              Resultado (Receitas − Despesas): {fmtBRL(resultadoDre)}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
