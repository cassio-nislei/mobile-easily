# Painéis BSSI — React + Node (Firebird)

Replicação em web dos painéis de acompanhamento do sistema Delphi
(`PRJPaineis.dpr` / `Udashboard.pas`) do frigorífico BSSI.

- **Backend** (`server/`): API Express que executa as mesmas consultas Firebird do
  Delphi e adiciona os novos acompanhamentos (romaneio em tempo real, contas a
  pagar/receber, rendimento de abate). Sem Firebird disponível, cai em modo
  demonstração (mock) com dados fictícios.
- **Frontend** (`client/`): React (Vite) para monitorar tudo no navegador.
  A mesma API pode ser consumida futuramente em **React Native** (ver `client/README.md`).

## Pré-requisitos

- Node.js ≥ 18 (testado com v24)
- Firebird (opcional — sem ele o app roda em modo demonstração)

## Configuração do Firebird

Copie `.env.example` para `.env` e ajuste:

```env
FB_HOST=localhost
FB_PORT=3050
FB_DATABASE=C:\Easily_ERP\Server\BD\BASE.FDB
FB_USER=sysdba
FB_PASSWORD=masterkey
MOCK_MODE=0
PORT=3333
```

`MOCK_MODE=1` força dados de demonstração.

## Como rodar

```bash
npm run install:all     # instala server/ e client/
npm run dev             # sobe API (:3333) + frontend (:5173) juntos
```

Abra http://localhost:5173.

| Comando | O que faz |
|---------|-----------|
| `npm run server` | Só a API (`server/`, porta 3333) |
| `npm run client` | Só o frontend Vite (`client/`, porta 5173) |
| `npm run build` | Build de produção do frontend |

## Estrutura

```
server/
  index.js    # rotas da API (réplicas das queries do Delphi)
  db.js       # conexão Firebird (node-firebird)
  mock.js     # dados de demonstração
client/
  README.md   # guia do frontend + consumo em React Native
  src/        # app React (Vite)
scripts/      # SQLs de apoio (procedures/tabelas de rendimento)
```

## Documentação técnica

- `doc/` — documentação adicional (a preencher).
- `scripts/` — scripts SQL usados para criar procedures de rendimento de abate.

## Endpoints da API

Todos os endpoints em `GET /api/*` retornam JSON com `_source` (`firebird` ou `mock`).
A lista completa está em `client/README.md`.
