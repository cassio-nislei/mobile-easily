import React from 'react';
import { api, fmtBRL, fmtDate } from '../api';
import { useAsync } from '../hooks';
import { LineCompare, PieChart, BarChart, ListGroup, rgba } from '../components/charts';
import { Panel, KpiCard, Loading, EmptyState, SourceTag, PageTitle } from '../components/ui';

export default function DashboardPrincipal({ dataIni, dataFim, onSelectGrupo, onNavigate }) {
  const { data, error } = useAsync(
    () =>
      Promise.all([
        api.resumo(dataIni, dataFim),
        api.movimento(dataIni, dataFim),
        api.vendasMesAtual(dataIni, dataFim),
        api.vendasMesAnterior(dataIni, dataFim),
        api.vendas12Meses(),
        api.comprasVendasAno(),
        api.estoqueGrupos(),
      ]),
    [dataIni, dataFim]
  );

  if (!data) return <Loading label="Carregando dashboard…" />;
  if (error) return <EmptyState>Erro ao carregar: {String(error)}</EmptyState>;

  const [resumo, movimento, mesAtual, mesAnterior, v12, cvAno, estGrupos] = data;
  const source = (resumo || {})._source;
  const caixaAberto = (resumo.caixa_status || '').toLowerCase().includes('aberto');

  const kpis = [
    {
      titulo: 'Entradas',
      valor: fmtBRL((resumo.entrada_banco || 0) + (resumo.caixa || 0)),
      sub: <><div>Banco: {fmtBRL(resumo.entrada_banco)}</div><i className="green">Total de Entradas</i></>,
      tone: 'primary',
      icon: '💰',
    },
    {
      titulo: 'Saídas',
      valor: fmtBRL(resumo.total_saida),
      sub: <><div>Caixa: {fmtBRL(resumo.saida_caixa)}</div><i className="red">Total de Saídas</i></>,
      tone: 'secondary',
      icon: '💸',
    },
    { titulo: 'Caixa', valor: fmtBRL(resumo.caixa), sub: 'Dinheiro', icon: '🏦' },
    { titulo: 'Vendas', valor: fmtBRL(resumo.vendas), sub: 'Movimento Vendas', icon: '📈' },
    { titulo: 'Contas a Pagar', valor: fmtBRL(-resumo.contas_pagar), sub: 'Pago', tone: 'danger', icon: '🧾' },
    { titulo: 'Contas a Receber', valor: fmtBRL(resumo.contas_receber), sub: 'Recebido', tone: 'warning', icon: '🪙' },
  ];

  const mesAtualLbl = (mesAtual.dados || []).map((d) => ({ ...d, dia: fmtDate(d.data) }));
  const mesAntLbl = (mesAnterior.dados || []).map((d) => ({ ...d, dia: fmtDate(d.data) }));

  return (
    <div>
      <PageTitle
        title="Visão Geral"
        subtitle={`Movimento financeiro, vendas e estoque entre ${fmtDate(dataIni)} e ${fmtDate(dataFim)}.`}
      />

      <div className={`banner-caixa ${caixaAberto ? 'aberto' : 'fechado'}`}>
        {resumo.caixa_status || 'CAIXA FECHADO'} · {fmtDate(resumo.caixa_data)}
        <SourceTag source={source} />
      </div>

      <div className="kpi-row">
        {kpis.map((k, i) => (
          <KpiCard key={i} {...k} />
        ))}
      </div>

      <div className="grid">
        <div className="col-4">
          <Panel title="Estoque por grupo" right={<SourceTag source={source} />}>
            <ListGroup
              items={(estGrupos.dados || []).map((d) => ({ label: d.label, valores: d.valores }))}
              format={fmtBRL}
              onClick={onSelectGrupo}
            />
            {onSelectGrupo && (
              <p style={{ marginTop: 10, fontSize: 12, color: '#95a5a6' }}>
                Clique em um grupo para ver o detalhe (tela de Estoque).
              </p>
            )}
          </Panel>
        </div>

        <div className="col-8">
          <Panel title="Venda Mês Atual × Mês Anterior" right={<SourceTag source={source} />}>
            <div className="chart-wrap" style={{ height: 280 }}>
              <LineCompare atual={mesAtualLbl} anterior={mesAntLbl} format={fmtBRL} />
            </div>
          </Panel>
        </div>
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

        <div className="col-4">
          <Panel title="Vendas 12 últimos meses" right={<SourceTag source={source} />}>
            <BarChart
              labels={(v12.dados || []).map((d) => `${d.mes}/${d.ano}`)}
              values={(v12.dados || []).map((d) => d.valores)}
              rgb={(v12.dados || []).map((d) => rgba(d.rgb, 0.75))}
              height={280}
              label="Vendas"
              format={fmtBRL}
            />
          </Panel>
        </div>

        <div className="col-4">
          <Panel title="Compras e Vendas do Ano" right={<SourceTag source={source} />}>
            <BarChart
              labels={(cvAno.dados || []).map((d) => d.label)}
              values={(cvAno.dados || []).map((d) => d.valores)}
              rgb={(cvAno.dados || []).map((d) => rgba(d.rgb, 0.75))}
              height={280}
              horizontal
              label="Valores"
              format={fmtBRL}
            />
          </Panel>
        </div>
      </div>

      <div className="grid">
        <div className="col-12" style={{ display: 'flex', justifyContent: 'flex-end' }}>
          {onNavigate && (
            <button className="btn outline" onClick={() => onNavigate('dre')}>
              Ver Espelho (DRE)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
