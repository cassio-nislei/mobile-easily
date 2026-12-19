# Pesagem Expedição Backend

Backend Node.js para sistema de pesagem de expedição de frigorífico com sincronismo bidirecional entre Firebird (ERP) e SQLite (Mobile/React Native).

## 🏗️ Arquitetura

```
┌─────────────────┐       ┌──────────────────┐       ┌─────────────┐
│  React Native   │◄─────►│  Node.js Backend │◄─────►│  Firebird   │
│  App (SQLite)   │       │  (Fastify API)   │       │  (ERP)      │
└─────────────────┘       └──────────────────┘       └─────────────┘
```

## 📋 Funcionalidades

### 📥 Download (Firebird → SQLite)
- **c000056** (Pedidos) → **c000057** (Itens) → **c000007** (Clientes) → **c000025** (Produtos)
- Regras de não duplicidade via `DT_SINC_ENV` (server) vs `DT_SINC_REC` (local)
- Itens só baixados se pedido pai foi baixado
- Clientes/produtos só baixados se referenciados nos dados

### 📤 Upload (SQLite → Firebird)
- **embarque** → **embarquecx** (Caixas)
- Transação atômica no Firebird
- Status local `N` (Novo) → `S` (Sincronizado) apenas após commit bem-sucedido
- `DT_SINC_REC` preenchido no Firebird ao receber

### ⚙️ Auto-Sync
- Agendamento via `node-cron` (configurável)
- Execução manual via API
- Locks para evitar concorrência

## 🚀 Início Rápido

### Pré-requisitos
- Node.js 20+
- Firebird 3.0+ acessível
- npm ou yarn

### Instalação

```bash
cd backend
npm install
```

### Configuração

Copie `.env.example` para `.env` e ajuste:

```env
# Firebird (ERP)
FB_HOST=localhost
FB_PORT=3050
FB_DATABASE=C:/dados/frigorifico.fdb
FB_USER=SYSDBA
FB_PASSWORD=masterkey

# SQLite (Local)
SQLITE_PATH=./data/local.db

# Auto-sync (minutos, 0 = desabilitado)
AUTO_SYNC_INTERVAL_MINUTES=30
```

### Execução

```bash
# Desenvolvimento (com watch)
npm run dev

# Produção
npm start

# Migrations manuais
npm run migrate
```

## 📡 API Endpoints

### Sincronismo
| Método | Endpoint | Descrição |
|--------|----------|-----------|
| POST | `/api/sync/download` | Baixa pedidos, itens, clientes, produtos |
| POST | `/api/sync/upload` | Envia embarques e caixas |
| POST | `/api/sync/full` | Download + Upload completo |

### Auto-Sync
| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | `/api/sync/auto/status` | Status do auto-sync |
| POST | `/api/sync/auto/start` | Inicia auto-sync |
| POST | `/api/sync/auto/stop` | Para auto-sync |
| POST | `/api/sync/auto/run` | Executa sync manual |

### Auditoria
| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | `/api/sync/audit` | Histórico (query: limit, offset) |
| GET | `/api/sync/audit/stats` | Estatísticas |

### Embarque (Mobile)
| Método | Endpoint | Descrição |
|--------|----------|-----------|
| POST | `/api/embarque` | Cria embarque |
| POST | `/api/embarque/caixa` | Adiciona caixa |
| GET | `/api/embarque/:id` | Obtém embarque com caixas |
| GET | `/api/embarque` | Lista embarques (paginado) |
| GET | `/api/embarque/pendentes/sync` | Pendentes de envio |

### Health
| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | `/health` | Básico |
| GET | `/health/full` | Com dependências |
| GET | `/info` | Info do sistema |

## 📊 Exemplos de Uso

### Criar Embarque
```bash
curl -X POST http://localhost:3000/api/embarque \
  -H "Content-Type: application/json" \
  -d '{
    "dtembarque": "2026-09-28",
    "codcliente": 123,
    "placa_veiculo": "ABC-1234",
    "motorista": "João Silva",
    "observacao": "Entrega urgente"
  }'
```

### Adicionar Caixa
```bash
curl -X POST http://localhost:3000/api/embarque/caixa \
  -H "Content-Type: application/json" \
  -d '{
    "numembarque": 1,
    "item": 1,
    "codproduto": 456,
    "quantidade": 10,
    "peso_liquido": 100.5,
    "peso_bruto": 105.0,
    "lote": "L20260928",
    "validade": "2026-12-31"
  }'
```

### Download de Dados
```bash
curl -X POST http://localhost:3000/api/sync/download
```

### Upload de Embarques
```bash
curl -X POST http://localhost:3000/api/sync/upload
```

## 🔧 Configurações Avançadas

### Variáveis de Ambiente (.env)

| Variável | Padrão | Descrição |
|----------|--------|-----------|
| `PORT` | 3000 | Porta do servidor |
| `FB_MAX_POOL` | 10 | Max conexões Firebird |
| `SYNC_BATCH_SIZE` | 500 | Batch size para inserts |
| `SYNC_TIMEOUT_MS` | 120000 | Timeout de operações |
| `LOG_LEVEL` | info | Nível de log (debug, info, warn, error) |
| `API_KEY` | - | Chave de API (opcional) |

### Estrutura de Pastas
```
backend/
├── src/
│   ├── config/         # Configurações
│   ├── database/       # Conexões e migrations
│   ├── repositories/   # Camada de dados
│   ├── services/       # Lógica de negócio
│   ├── routes/         # Endpoints API
│   ├── middleware/     # Middlewares
│   ├── app.js          # App Fastify
│   └── server.js       # Entry point
├── .env                # Configurações (não versionar)
├── .env.example        # Template
└── package.json
```

## 🛡️ Regras de Negócio Críticas

### Não Duplicidade - Download
```sql
-- Firebird: DT_SINC_ENV preenchido ao preparar envio
-- SQLite: DT_SINC_REC preenchido ao receber
SELECT * FROM c000056 
WHERE DT_SINC_ENV IS NOT NULL 
  AND (DT_SINC_REC IS NULL OR DT_SINC_REC < DT_SINC_ENV)
```

### Não Duplicidade - Upload
```sql
-- SQLite: status 'N' = pendente, 'S' = enviado
SELECT * FROM embarque WHERE status = 'N'
```

### Transação Distribuída (Saga Pattern)
1. Inicia transação Firebird
2. Insere embarque + caixas
3. Commit Firebird
4. **SOMENTE se sucesso**: Atualiza status local para 'S'
5. Se falha: Rollback Firebird + NÃO altera SQLite

## 🧪 Testes

```bash
# Executar testes
npm test

# Watch mode
npm run test:watch
```

## 📝 Logs

Logs em formato JSON (Pino):
- Console: desenvolvimento
- Arquivo: `./logs/app.log` (configurável)

## 🔐 Segurança

- API Key opcional via header `X-API-Key` ou `Authorization: Bearer`
- CORS configurável
- Validação de entrada com Zod
- Helmet recomendado para produção

## 📦 Deploy

### Docker (exemplo)
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3000
CMD ["npm", "start"]
```

### PM2 (produção)
```bash
pm2 start src/server.js --name pesagem-backend
pm2 save
pm2 startup
```

## 🐛 Troubleshooting

### Firebird Connection Failed
- Verifique `FB_HOST`, `FB_PORT`, `FB_DATABASE`
- Confirme firewall/porta 3050
- Teste: `isql -u SYSDBA -p masterkey localhost:C:/dados/frigorifico.fdb`

### SQLite Locked
- Verifique se outro processo não está usando o arquivo
- WAL mode habilitado por padrão

### Auto-sync não roda
- Verifique `AUTO_SYNC_INTERVAL_MINUTES > 0`
- Logs mostram "Auto-sync agendado" na inicialização

## 📄 Licença

MIT