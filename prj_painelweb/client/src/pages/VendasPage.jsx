import React from 'react';
import { api, fmtBRL, fmtNum, fmtDate } from '../api';
import { useAsync } from '../hooks';
import { LineCompare, BarChart, DoughnutChart, ListGroup } from '../components/charts';
import { Panel, KpiCard, DataTable, Loading, EmptyState, SourceTag, PageTitle } from '../components/ui';

export default function VendasPage({ dataIni, dataFim }) {
  const { data, error } = useAsync(() => api.dashboardVendas(dataIni, dataFim), [dataIni, dataFim]);

  if (!data) return <Loading label="Carregando painel de vendas…" />;
  if (error) return <EmptyState>Erro ao carregar: {String(error)}</EmptyState>;

  const source = data._source;
  const r = data.resumo || {};
  const mesAtual = (data.vendas_mes_atual || {}).dados || [];
  const mesAnterior = (data.vendas_mes_anterior || {}).dados || [];
  const v12 = (data.vendas_12_meses || {}).dados || [];
  const vendedores = (data.vendedores || {}).dados || [];
  const clientes = (data.clientes || {}).dados || [];
  const atividades = (data.atividades || {}).dados || [];

  const mesAtualLbl = mesAtual.map((d) => ({ ...d, dia: fmtDate(d.data) }));
  const mesAntLbl = mesAnterior.map((d) => ({ ...d, dia: fmtDate(d.data) }));

  const kpis = [
    {
      titulo: 'Vendas no período',
      valor: fmtBRL(r.total),
      sub: 'Faturamento total',
      tone: 'primary',
      icon: '📈',
    },
    {
      titulo: 'Nº de vendas',
      valor: fmtNum(r.qtde),
      sub: 'Notas/PDV no período',
      tone: 'secondary',
      icon: '🧾',
    },
    {
      titulo: 'Ticket médio',
      valor: fmtBRL(r.ticket_medio),
      sub: 'Total ÷ nº de vendas',
      tone: 'warning',
      icon: '🎟️',
    },
    {
      titulo: 'Média por dia',
      valor: fmtBRL((r.total || 0) / Math.max(1, r.dias || 1)),
      sub: `${fmtNum(r.dias)} dias com venda`,
      tone: 'primary',
      icon: '📅',
    },
  ];

  return (
    <div>
      <PageTitle
        title="Painel de Vendas"
        subtitle={`Faturamento, comparativos e desempenho comercial de ${fmtDate(dataIni)} a ${fmtDate(dataFim)}.`}
      />

      <div className="kpi-row">
        {kpis.map((k, i) => (
          <KpiCard key={i} {...k} />
        ))}
      </div>

      <div className="grid">
        <div className="col-8">
          <Panel title="Venda Mês Atual × Mês Anterior" right={<SourceTag source={source} />}>
            <div className="chart-wrap" style={{ height: 280 }}>
              <LineCompare atual={mesAtualLbl} anterior={mesAntLbl} format={fmtBRL} />
            </div>
          </Panel>
        </div>

        <div className="col-4">
          <Panel title="Vendas 12 últimos meses" right={<SourceTag source={source} />}>
            <BarChart
              labels={v12.map((d) => `${d.mes}/${d.ano}`)}
              values={v12.map((d) => d.valores)}
              rgb={v12.map((d) => d.rgb)}
              height={280}
              label="Vendas"
              format={fmtBRL}
            />
          </Panel>
        </div>
      </div>

      <div className="grid">
        <div className="col-6">
          <Panel title="Vendas por vendedor" right={<SourceTag source={source} />}>
            <DoughnutChart
              labels={vendedores.map((v) => v.nome)}
              values={vendedores.map((v) => v.total)}
              rgbs={vendedores.map((v) => v.rgb)}
              height={280}
              format={fmtBRL}
            />
          </Panel>
        </div>

        <div className="col-6">
          <Panel title="Top clientes do período" right={<SourceTag source={source} />}>
            <ListGroup
              items={clientes.map((c) => ({ label: c.nome, valores: c.total }))}
              format={fmtBRL}
            />
          </Panel>
        </div>
      </div>

      <div className="grid">
        <div className="col-12">
          <Panel title="Vendas por vendedor — detalhe">
            <DataTable
              columns={[
                { title: 'Vendedor', field: 'nome' },
                { title: 'Código', field: 'codigo' },
                { title: 'Nº de vendas', field: 'qtde', align: 'right', render: (row) => fmtNum(row.qtde) },
                { title: 'Total vendido', field: 'total', align: 'right', render: (row) => fmtBRL(row.total) },
                {
                  title: 'Ticket médio',
                  field: 'ticket',
                  align: 'right',
                  render: (row) => fmtBRL((row.total || 0) / Math.max(1, row.qtde || 1)),
                },
              ]}
              rows={vendedores}
              empty="Sem vendas no período."
            />
          </Panel>
        </div>
      </div>

      <div className="grid">
        <div className="col-12">
          <Panel title="Registros de atividades (notas recentes)">
            <DataTable
              columns={[
                { title: 'Data', field: 'data', render: (row) => fmtDate(row.data) },
                { title: 'Horário', field: 'horario' },
                { title: 'Cliente', field: 'codcliente' },
                { title: 'Vendedor', field: 'codvendedor' },
                { title: 'Total', field: 'total', align: 'right', render: (row) => fmtBRL(row.total) },
                { title: 'Situação', field: 'situacao' },
              ]}
              rows={atividades}
              empty="Sem atividades no período."
            />
          </Panel>
        </div>
      </div>
    </div>
  );
}
