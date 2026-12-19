# Documentação — Painéis BSSI

Documentação técnica do projeto **Painéis BSSI**: réplica em React dos painéis de
acompanhamento do sistema Delphi (`PRJPaineis.dpr` / `Udashboard.pas`) do frigorífico
BSSI, com backend Node.js (Express) consultando o Firebird.

## Índice

| Documento | Conteúdo |
|-----------|----------|
| [Arquitetura](arquitetura.md) | Visão geral, stack, fluxo de dados, modo mock/Firebird, estrutura de pastas |
| [API](api.md) | Referência completa dos endpoints: parâmetros, formato de resposta, exemplos |
| [Banco de dados](banco-dados.md) | Tabelas, views e procedures Firebird utilizadas |
| [Scripts SQL](scripts-sql.md) | Scripts de apoio para criar procedures e parâmetros de rendimento |
| [Desenvolvimento](desenvolvimento.md) | Setup, como rodar, como adicionar um novo gráfico, boas práticas |

## Resumo rápido

- **Backend** (`server/`): API Express na porta `3333` (`server/index.js`), conexão
  Firebird via `node-firebird` (`server/db.js`), dados de demonstração em `server/mock.js`.
- **Frontend** (`client/`): React 18 + Vite 6 + Chart.js 4. Roda na porta `5173`
  com proxy de `/api` para `http://localhost:3333`.
- **Banco**: Firebird. Sem servidor disponível, a API cai automaticamente para o
  modo demonstração (mock), mantendo todos os painéis funcionais.
- **Delphi**: o projeto Delphi original (`PRJPaineis.dpr`, `Udashboard.pas`) é a
  fonte das consultas replicadas no backend.

## Comandos principais

| Comando | O que faz |
|---------|-----------|
| `npm run install:all` | Instala dependências de `server/` e `client/` |
| `npm run dev` | Sobe API (`:3333`) + frontend (`:5173`) juntos |
| `npm run server` | Só a API |
| `npm run client` | Só o frontend Vite |
| `npm run build` | Build de produção do frontend (`client/dist`) |

Abra http://localhost:5173 após subir o ambiente.

## Convenções

- Toda resposta da API inclui `_source` (`"firebird"` ou `"mock"`) indicando a origem dos dados.
- Datas no formato ISO `YYYY-MM-DD` nos parâmetros de query.
- Valores monetários em `REAL`/`NUMERIC` no Firebird, convertidos para `Number` no JSON.
