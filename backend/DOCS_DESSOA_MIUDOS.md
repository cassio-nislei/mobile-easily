# 📄 Documentação: Endpoints de Desossa e Miudos

Documentação para consumo do frontend (React Native / Mobile) dos lançamentos de **Desossa** e **Miudos** do frigorífico.

Base URL: `http://<host>:3002`

---

## 🔐 Autenticação

Todas as rotas de desossa/miudos exigem **API Key** via header:

```http
X-API-Key: <sua_chave>
```

Ou `Authorization: Bearer <chave>` (quando `API_KEY` estiver configurada no `.env`).

---

## 📋 Endpoints

### 1. Listar lançamentos de Desossa

```http
GET /api/data/desossa
```

**Query params:**

| Parâmetro | Tipo | Obrigatório | Padrão | Descrição |
|-----------|------|-------------|--------|-----------|
| `page` | integer | Não | `1` | Página (mínimo 1) |
| `limit` | integer | Não | `100` | Itens por página (máx 500) |
| `codigoproduto` | string | Não | - | Filtrar por código do produto |
| `status` | string | Não | - | Filtrar por status do lançamento |
| `marca` | string | Não | - | Filtrar por marca |
| `dtinicio` | string (date) | Não | - | Data inicial de emissão (YYYY-MM-DD) |
| `dtfim` | string (date) | Não | - | Data final de emissão (YYYY-MM-DD) |
| `order_by` | string | Não | `CODIGO` | Campo de ordenação: `CODIGO`, `DATAEMISSAO`, `DATAATUAL`, `CODIGOPRODUTO` |
| `order_dir` | string | Não | `DESC` | Direção: `ASC`, `DESC` |

**Exemplo de request:**

```http
GET /api/data/desossa?page=1&limit=50&status=D&order_by=DATAEMISSAO&order_dir=DESC
```

**Exemplo de response (200):**

```json
{
  "success": true,
  "data": [
    {
      "CODIGO": 1,
      "DATAATUAL": "2026-10-29",
      "DATAEMISSAO": "2026-10-29",
      "CODIGOPRODUTO": "ABC123",
      "TURNO": 1,
      "QTDEPC": 10,
      "QTDEKG": 100.5,
      "QTDECX": 5,
      "LANCAMENTO": "A",
      "HORA": "08:00:00",
      "GTINFRIGO": "7890123456789",
      "USUARIO": "OPERADOR1",
      "STATUS": "A",
      "TIPO": 1,
      "COD_PRODUTO": 1001,
      "MARCA": "X",
      "LOTE": "L20261029001",
      "ESTOQUE": 50,
      "DATAALTEROU": "2026-10-29",
      "HORAALTEROU": "08:00:00",
      "QTDEKG_ANT": 95,
      "CONCILIADO": 0,
      "UNITARIO": 10.5,
      "VALOR": 1055.25,
      "UNIDNEG": "000001"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 50,
    "total": 1,
    "pages": 1
  }
}
```

---

### 2. Listar lançamentos de Miudos

```http
GET /api/data/miudos
```

**Query params:** idênticos ao de desossa, com o adicional de `codcontrato`:

| Parâmetro | Tipo | Obrigatório | Padrão | Descrição |
|-----------|------|-------------|--------|-----------|
| `codcontrato` | integer | Não | - | Filtrar por código do contrato |

**Exemplo de request:**

```http
GET /api/data/miudos?page=1&limit=100&codcontrato=999
```

**Exemplo de response (200):**

```json
{
  "success": true,
  "data": [
    {
      "CODIGO": 1,
      "DATAATUAL": "2026-10-29",
      "DATAEMISSAO": "2026-10-29",
      "CODIGOPRODUTO": "DEF456",
      "TURNO": 1,
      "QTDEPC": 5,
      "QTDEKG": 50.25,
      "QTDECX": 3,
      "LANCAMENTO": "B",
      "HORA": "09:00:00",
      "GTINFRIGO": "7890123456790",
      "USUARIO": "OPERADOR2",
      "STATUS": "A",
      "TIPO": 2,
      "COD_PRODUTO": 1002,
      "MARCA": "Y",
      "LOTE": "L20261029002",
      "ESTOQUE": 25,
      "DATAALTEROU": "2026-10-29",
      "HORAALTEROU": "09:00:00",
      "QTDEKG_ANT": 48,
      "CODCONTRATO": 999,
      "UNITARIO": 10.05,
      "VALOR": 505.01,
      "CONCILIADO": 0,
      "UNIDNEG": "000001"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 100,
    "total": 1,
    "pages": 1
  }
}
```

---

### 3. Obter Desossa por Código

```http
GET /api/data/desossa/:codigo
```

**Path params:**

| Parâmetro | Tipo | Descrição |
|-----------|------|-----------|
| `codigo` | integer | Código (PK) do lançamento de desossa |

**Response 404:** quando não encontrado.

---

### 4. Obter Miudos por Código

```http
GET /api/data/miudos/:codigo
```

**Path params:**

| Parâmetro | Tipo | Descrição |
|-----------|------|-----------|
| `codigo` | integer | Código (PK) do lançamento de miudos |

**Response 404:** quando não encontrado.

---

### 5. Contagem de Desossa por Status

```http
GET /api/data/desossa/meta/status-count
```

**Response (200):**

```json
{
  "success": true,
  "data": [
    { "STATUS": "A", "total": 10 },
    { "STATUS": "D", "total": 5 }
  ]
}
```

Útil para montar filtros de status no frontend.

---

### 6. Contagem de Miudos por Status

```http
GET /api/data/miudos/meta/status-count
```

**Response (200):** idêntico ao de desossa, mas para a tabela `miudos`.

---

### 7. Sync Info (inclui totais de desossa/miudos)

```http
GET /api/data/sync-info
```

Retorna datas de última sincronização e totais de todas as tabelas, incluindo desossa e miudos:

```json
{
  "success": true,
  "data": {
    "last_pedido_sync": null,
    "last_item_sync": null,
    "last_cliente_sync": null,
    "last_produto_sync": null,
    "last_desossa_sync": "2026-10-29",
    "last_miudos_sync": "2026-10-29",
    "total_pedidos": 0,
    "total_itens": 0,
    "total_clientes": 0,
    "total_produtos": 0,
    "total_desossa": 1,
    "total_miudos": 1,
    "server_time": "2026-10-29T17:01:55.802Z"
  }
}
```

---

## 🎯 Valores Fixos Aplicados (Desossa e Miudos)

Ao gravar/baixar lançamentos de desossa e miudos no SQLite local, os seguintes campos recebem **valores fixos**, independentemente do que vier do Firebird:

| Campo | Valor fixo |
|-------|-----------|
| `TURNO` | `1` |
| `QTDECX` | `1` |
| `LANCAMENTO` | `'M'` |
| `STATUS` | `'D'` |
| `TIPO` | `1` |
| `MARCA` | `'1'` |
| `UNITARIO` | `0` |
| `VALOR` | `0` |
| `UNIDNEG` | `'000001'` |

**Implicação para o frontend:** ao exibir ou editar lançamentos de desossa/miudos, esses campos devem ser tratados como fixos/pré-preenchidos.

---

## 🔄 Sincronização (Download)

O download de desossa/miudos é feito via:

```http
POST /api/sync/download
```

- Baixa lançamentos de desossa e miudos do Firebird para o SQLite local.
- Aplica idempotência: só insere registros que ainda não estão espelhados localmente (por `CODIGO`).
- Quando `configBal.ini` → `[movimento] estoquemove=1`, gera um movimento de **entrada** na tabela `c000032` do Firebird (disparado por trigger), creditando o estoque.

---

## 📦 Exemplo de uso cURL (com API Key)

```bash
API_KEY="8cf84b6c4cb41334d74638558a2b2f05e17edb5630504d960163b58c359d311a"

# Listar desossa
curl -s -H "X-API-Key: $API_KEY" "http://localhost:3002/api/data/desossa?limit=10"

# Listar miudos
curl -s -H "X-API-Key: $API_KEY" "http://localhost:3002/api/data/miudos?limit=10"

# Detalhe de desossa
curl -s -H "X-API-Key: $API_KEY" "http://localhost:3002/api/data/desossa/1"

# Contagem por status (desossa)
curl -s -H "X-API-Key: $API_KEY" "http://localhost:3002/api/data/desossa/meta/status-count"

# Sync info (totais e últimas sincronizações)
curl -s -H "X-API-Key: $API_KEY" "http://localhost:3002/api/data/sync-info"
```

---

## 🧩 Diferença entre Desossa e Miudos

| Aspecto | Desossa | Miudos |
|---------|---------|--------|
| Tabela local | `desossa` | `miudos` |
| Coluna extra | — | `CODCONTRATO` |
| Endpoint listagem | `GET /api/data/desossa` | `GET /api/data/miudos` |
| Endpoint detalhe | `GET /api/data/desossa/:codigo` | `GET /api/data/miudos/:codigo` |
| Endpoint status-count | `GET /api/data/desossa/meta/status-count` | `GET /api/data/miudos/meta/status-count` |

Ambas compartilham a mesma estrutura de colunas base (exceto `CODCONTRATO` apenas em miudos).

---

## ⚠️ Notas

- Todas as rotas de listagem suportam **paginação** e **filtros**.
- Os endpoints são **somente leitura** (GET) — não existem rotas POST/PUT/DELETE para desossa/miudos no momento.
- O download automático via `/api/sync/download` espelha os dados do Firebird para o SQLite local.
- A API Key é obrigatória em todas as rotas acima (exceto `/health` e `/docs`).
