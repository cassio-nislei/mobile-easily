# Arquitetura — Painéis BSSI

## Visão geral

O projeto replica em web os painéis de acompanhamento do sistema Delphi do
frigorífico BSSI. O Delphi (`PRJPaineis.dpr` / `Udashboard.pas`) continua sendo a
fonte das consultas; o backend Node as reproduz sobre o mesmo banco Firebird e o
frontend React as exibe no navegador.

```
┌──────────────┐   HTTP/JSON    ┌─────────────────┐   node-firebird   ┌─────────────┐
│  React (Vite)│ ─────────────► │ Express (server)│ ─────────────────► │  Firebird   │
│  :5173       │   (proxy /api) │ :3333           │                    │  BASE.FDB   │
└──────────────┘                │  index.js       │   ┌───────────┐   └─────────────┘
                                │  db.js          │   │  mock.js  │
                                │  mock.js        │   │ (fallback)│
                                └─────────────────┘   └───────────┘
```

Quando o Firebird não está disponível, o backend responde com dados de
demonstração (mock), mantendo todos os gráficos e painéis funcionais.

## Stack

| Camada | Tecnologia | Observações |
|--------|-----------|-------------|
| Frontend | React 18, Vite 6, Chart.js 4 | `client/` |
| Backend | Node.js (Express 5), `node-firebird` | `server/` |
| Banco | Firebird | Tabelas C000035/42/44/45/46/48/49/51, ROMANEIO, MIUDOS, etc. |
| Orquestração | `concurrently` | monorepo npm na raiz |

## Fluxo de dados (dual-mode mock/Firebird)

1. O frontend chama a API em `GET /api/...`.
2. Cada rota em `server/index.js` monta um SQL Firebird e tenta executá-lo.
3. Se a query **funciona**, responde com `{ ...dados, _source: "firebird" }`.
4. Se lança **erro** (banco offline, tabela ausente, etc.), responde com
   `{ ...mock.<nome>(), _source: "mock" }` — mesma forma de dados.

O padrão é centralizado no helper `serve()` e replicado em cada rota com
`try/catch`. `MOCK_MODE=1` em `server/.env` força o mock mesmo com Firebird ativo
(`db.isAvailable()` retorna `false`).

> **Detalhe importante:** o `.env` do servidor fica em `server/.env` e é carregado
> com `dotenv.config({ path: path.join(__dirname, '.env') })`. Sem esse `path`, o
> dotenv leria `.env` do diretório atual e o `PORT` exportado pelo ambiente poderia
> sobrescrever a porta configurada.

## Portas

| Serviço | Porta | Config |
|---------|-------|--------|
| API Express | `3333` | `API_PORT` em `server/.env` (usado antes de `PORT`) |
| Frontend Vite | `5173` | `server.port` em `client/vite.config.js` |
| Firebird | `3050` | `FB_PORT` em `server/.env` |

O Vite faz proxy de `/api` para `http://localhost:3333`, então o navegador não
precisa de configuração adicional.

## Estrutura de pastas

```
Paineis BSSI/
├── PRJPaineis.dpr / Udashboard.pas   # sistema Delphi original (fonte das consultas)
├── Win32/, __history/, __recovery/   # artefatos do Delphi
├── base_firebird.sql                 # dump/script do banco (referência)
└── prj_painelweb/                    # projeto web (este repositório React + Node)
    ├── package.json                  # monorepo: scripts dev, server, client, build
    ├── server/
    │   ├── index.js                  # rotas da API (réplicas das queries do Delphi)
    │   ├── db.js                     # conexão Firebird + fallback mock
    │   ├── mock.js                   # dados de demonstração determinísticos
    │   └── .env                      # configuração local (Firebird + porta)
    ├── client/
    │   ├── vite.config.js            # porta 5173 + proxy /api → :3333
    │   ├── README.md                 # guia do frontend + consumo em React Native
    │   └── src/
    │       ├── config.js             # API_BASE_URL, polling, timeout
    │       ├── api.js                # cliente HTTP (fetch) — reutilizável em RN
    │       ├── hooks.js              # useAsync
    │       ├── App.jsx               # shell (sidebar + filtro de datas + navegação)
    │       ├── components/           # ui.jsx (Panel, KpiCard…), charts.jsx (Chart.js)
    │       └── pages/                # páginas dos painéis
    ├── scripts/                      # SQLs de apoio (procedures de rendimento)
    └── doc/                          # esta documentação
```

## Frontend

- **Navegação**: `App.jsx` mantém o estado de navegação (sem router). O
  `DashboardPrincipal` recebe `onSelectGrupo` / `onNavigate`; a página de Estoque
  recebe `grupo` / `onBack` para a visão focada por grupo.
- **Páginas**: Visão Geral (DashboardPrincipal), Contas, Romaneio, Rendimento,
  Estoque, DRE. As páginas `Dashboard1–4` replicam os dashboards Delphi, mas foram
  removidas do menu e ficam como arquivos órfãos reutilizáveis.
- **Dados**: a camada `api.js` usa apenas `fetch` e uma base URL configurável, de
  modo que o mesmo módulo pode ser reaproveitado em um futuro app **React Native**
  apontando para o IP do servidor na rede.

## Configuração (variáveis de ambiente)

### Backend (`server/.env`)

| Variável | Padrão | Descrição |
|----------|--------|-----------|
| `FB_HOST` | `localhost` | Host do servidor Firebird |
| `FB_PORT` | `3050` | Porta do Firebird |
| `FB_DATABASE` | `server/data/base.fdb` (cópia local; original do ERP: `C:/Easily_ERP/Server/BD/BASE.FDB`) | Caminho do `.FDB` |
| `FB_USER` | `sysdba` | Usuário Firebird |
| `FB_PASSWORD` | `masterkey` | Senha Firebird |
| `FB_CHARSET` | `UTF8` | Charset usado pelo `node-firebird` |
| `MOCK_MODE` | `0` | `1` força dados de demonstração |
| `API_PORT` | `3333` | Porta da API (alinhada ao proxy do Vite) |

### Frontend (`client/.env`)

| Variável | Padrão | Descrição |
|----------|--------|-----------|
| `VITE_API_BASE_URL` | `/api` | URL base da API. No navegador use `/api` (proxy); em RN use `http://IP:3333/api` |
| `VITE_POLL_INTERVAL` | `5000` | Intervalo de polling do romaneio em tempo real (ms) |
| `VITE_FETCH_TIMEOUT` | `15000` | Timeout das chamadas HTTP (ms) |

## Padrões de código

- Cada endpoint tenta uma query Firebird real e cai para `mock.<nome>()` no `catch`.
- Mocks são **determinísticos por dia** (geram a mesma "forma" de dados que o real).
- O campo `_source` indica a origem — útil para depuração e para o frontend sinalizar
  "dados de demonstração".
- Datas são passadas como `db.toFBDate(iso)` (ISO → `Date` do driver).
