# Dados locais do Firebird

Coloque aqui uma cópia do banco de dados com o nome **`base.fdb`**.

```text
server/data/base.fdb
```

## Como ativar os dados reais

1. Copie o `BASE.FDB` do ERP (em `C:\Easily_ERP\Server\BD\BASE.FDB`) para este diretório.
2. Garanta que um servidor Firebird esteja rodando e acessível (host/porta em `server/.env`: `FB_HOST`, `FB_PORT`).
3. Confira que `server/.env` aponta `FB_DATABASE` para este arquivo (já configurado).
4. Inicie o backend com `npm run dev` (a partir de `prj_painelweb/`).

Se o Firebird não estiver disponível, a API cai automaticamente para o modo mock
(`_source: "mock"` nas respostas) — os painéis continuam funcionando com dados de demonstração.

> O servidor Firebird resolve o caminho do `.fdb` do lado do servidor, por isso
> `FB_DATABASE` usa caminho absoluto. Um `.fdb` não pode ser lido diretamente pelo Node;
> ele precisa ser aberto por uma instância do Firebird.
