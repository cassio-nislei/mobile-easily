# C000000 - Sequenciador

> Tabela de controle de sequências numéricas do Easily ERP. Usada para gerar códigos únicos para todas as tabelas do sistema.

## Estrutura

| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | VARCHAR(6) | **PK** - Código identificador da tabela |
| TABELA | VARCHAR(30) | Nome da tabela associada |
| SEQUENCIA | INTEGER | Número da sequência atual |

## Procedimento Armazenado

### C000000_UPD — Incrementar sequência

Procedure que incrementa e retorna o próximo número da sequência para uma determinada tabela.

```sql
CREATE OR ALTER PROCEDURE C000000_UPD (
  TABELA_PARAM VARCHAR(30))
RETURNS (
  SEQUENCIA_RET INTEGER)
AS
BEGIN
  UPDATE C000000
    SET SEQUENCIA = SEQUENCIA + 1
    WHERE TABELA = :TABELA_PARAM
    RETURNING SEQUENCIA INTO :SEQUENCIA_RET;

  SUSPEND;
END
```

## Consultas Comuns

### Obter próximo valor de sequência

```sql
SELECT SEQUENCIA + 1 AS PROXIMO_VALOR
FROM C000000
WHERE TABELA = 'C000025';
```

### Incrementar e retornar próximo valor

```sql
UPDATE C000000
  SET SEQUENCIA = SEQUENCIA + 1
  WHERE TABELA = 'C000025'
  RETURNING SEQUENCIA;
```

### Listar todas as sequências registradas

```sql
SELECT CODIGO, TABELA, SEQUENCIA
FROM C000000
ORDER BY TABELA;
```

### Criar registro de sequência para nova tabela

```sql
INSERT INTO C000000 (CODIGO, TABELA, SEQUENCIA)
VALUES ('000001', 'NOVA_TABELA', 0);
```

### Reiniciar sequência de uma tabela

```sql
UPDATE C000000
  SET SEQUENCIA = 0
  WHERE TABELA = 'C000007';
```
