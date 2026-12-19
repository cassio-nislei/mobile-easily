# Desenvolvimento — Painéis BSSI

Guia de setup, execução e manutenção do projeto.

## Pré-requisitos

- Node.js ≥ 18 (testado com v24)
- Firebird (opcional — sem ele o app roda em modo demonstração)
- Delphi/`PRJPaineis.dpr` (opcional — apenas como referência das consultas originais)

## Setup

```bash
# Na raiz do projeto
npm run install:all     # instala dependências de server/ e client/
```

Copie e ajuste os arquivos de ambiente (ambos já existem com valores de dev):

```bash
# Backend — conexão Firebird + porta da API
# server/.env   (FB_DATABASE, FB_USER, FB_PASSWORD, API_PORT, MOCK_MODE)

# Frontend — base URL, polling, timeout
# client/.env   (VITE_API_BASE_URL, VITE_POLL_INTERVAL, VITE_FETCH_TIMEOUT)
```

## Como rodar

```bash
npm run dev             # API (:3333) + frontend (:5173) juntos
```

Ou separadamente:

```bash
npm run server          # só a API — http://localhost:3333
npm run client          # só o frontend — http://localhost:5173
```

Abra http://localhost:5173.

### Verificando o modo de dados

```bash
# A API responde com a origem dos dados
curl http://localhost:3333/api/health
# → { "online": false, "mock": true, ... }  quando o Firebird está offline
```

Cada resposta também traz `_source`: `"firebird"` (banco real) ou `"mock"`
(demonstração).

## Produção

```bash
npm run build           # build do frontend em client/dist
npm run preview         # serve o build localmente (no client/)
```

A API Express serve o JSON; o deploy do frontend é estático (Vite) e deve apontar
`VITE_API_BASE_URL` para a URL da API em produção.

## Conectando ao Firebird real

1. Garanta que o servidor Firebird está ativo (porta `3050`).
2. Em `server/.env`, aponte `FB_DATABASE` para o `.FDB` correto e confira usuário/senha.
3. Reinicie a API. No boot, deve aparecer `[firebird] conectado com sucesso.`
4. Para voltar ao modo demonstração, defina `MOCK_MODE=1`.

> **Banco de referência**: `C:\Easily_ERP\Server\BD\BASE.FDB`
> (`sysdba` / `masterkey`). A máquina de desenvolvimento atual não tem servidor
> Firebird ativo na porta `3050`.

## Como adicionar um novo gráfico/painel

Fluxo de ponta a ponta (4 camadas):

1. **Mock** — adicione `mock.<nome>()` em `server/mock.js` com a MESMA forma de
   dados do retorno real (determinístico por dia, sem depender de banco).
2. **Endpoint** — adicione a rota em `server/index.js`:
   - monte o SQL Firebird;
   - `try { rows = await db.query(sql, params); ok(res, shape(rows), 'firebird'); }`
   - `catch { ok(res, mock.<nome>(...), 'mock'); }`
3. **Cliente HTTP** — adicione o método em `client/src/api.js` (apenas `fetch`).
4. **Componente** — use o método na página desejada com o hook `useAsync`
   (`client/src/hooks.js`).

Sempre que a API cair para mock, mantenha o campo `_source` para o frontend poder
sinalizar "dados de demonstração".

## Depuração

- **API offline / dados parados**: verifique `GET /api/health` — `online: false`
  significa Firebird offline. O backend reconecta sozinho (tenta de novo após 30s
  se a conexão caiu).
- **Porta errada**: a API usa `API_PORT` (padrão `3333`) antes de `PORT`, porque o
  ambiente pode exportar `PORT` para outras ferramentas. Confira `server/.env`.
- **Mock "inventando" dados**: `MOCK_MODE=1` força o mock mesmo com Firebird ativo.
- **`.env` não carregado**: o servidor carrega `server/.env` explicitamente com
  `path.join(__dirname, '.env')` — se copiar o arquivo para outro lugar, o caminho
  muda.

## Boas práticas

- Endpoints réplicam as consultas do Delphi — mantenha um comentário apontando a
  query original (ex.: `// Replica a query "query" + "qrcx" do Delphi`).
- Mocks determinísticos: evite `Math.random` quando o gráfico precisa de estabilidade
  entre reloads; use formas senoidais + tendência como nos mocks atuais.
- Valores monetários: converta com `brl()` (numérico) antes de responder.
- Datas: passe sempre por `db.toFBDate(iso)` nos parâmetros do SQL.
- O `client/README.md` já documenta o consumo em React Native — ao evoluir a API,
  atualize a lista de endpoints nos dois lugares.

## Verificação antes de finalizar

- [ ] `npm run build` compila o frontend sem erros.
- [ ] `npm run dev` sobe API e frontend.
- [ ] `http://localhost:3333/api/health` responde (mock ou firebird).
- [ ] Cada endpoint consultado no navegador retorna `_source` e os dados aparecem.
