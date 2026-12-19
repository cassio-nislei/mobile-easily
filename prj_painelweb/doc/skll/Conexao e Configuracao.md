# 🔧 Conexão e Configuração

## String de Conexão

```
Driver:     Firebird (fbclient.dll)
Protocolo:  xnet
Servidor:   C:\Easily_ERP\Server\BD\BASE.FDB
Usuário:    SYSDBA
Senha:      masterkey
Dialeto:    3
Page Size:  4096
Charset:    NONE
Collation:  NONE
```

### DLL do Cliente
```
C:\Program Files (x86)\Firebird\Firebird_3_0\fbclient.dll
```

### Exemplo de Conexão (Python com firebirdsql)
```python
import firebirdsql

conn = firebirdsql.connect(
    host='localhost',
    database=r'C:\Easily_ERP\Server\BD\BASE.FDB',
    port=3050,
    user='SYSDBA',
    password='masterkey',
    charset='NONE'
)

cursor = conn.cursor()
cursor.execute("SELECT CODIGO, PRODUTO FROM C000025 WHERE ATIVA = '1'")
for row in cursor:
    print(row)

conn.close()
```

### Exemplo de Conexão (Node.js com node-firebird)
```javascript
const firebird = require('node-firebird');

const options = {
    host: 'localhost',
    port: 3050,
    database: 'C:\\Easily_ERP\\Server\\BD\\BASE.FDB',
    user: 'SYSDBA',
    password: 'masterkey',
    lowercase_keys: false,
    role: null,
    pageSize: 4096
};

firebird.attach(options, function(err, db) {
    if (err) throw err;
    
    db.query('SELECT CODIGO, PRODUTO FROM C000025 WHERE ATIVA = ?', ['1'], 
        function(err, result) {
            console.log(result);
            db.detach();
        }
    );
});
```

### Exemplo de Conexão (Delphi com FireDAC/ZConnection)
```delphi
// ZConnection (ZeosLib)
ZConnection1.Protocol := 'firebird';
ZConnection1.HostName := 'localhost';
ZConnection1.Database := 'C:\Easily_ERP\Server\BD\BASE.FDB';
ZConnection1.User := 'SYSDBA';
ZConnection1.Password := 'masterkey';
ZConnection1.Connected := True;

// FireDAC
FDConnection1.DriverName := 'FB';
FDConnection1.Params.Database := 'C:\Easily_ERP\Server\BD\BASE.FDB';
FDConnection1.Params.UserName := 'SYSDBA';
FDConnection1.Params.Password := 'masterkey';
FDConnection1.Connected := True;
```

### Exemplo de Conexão (C# com Firebird .NET)
```csharp
using FirebirdSql.Data.FirebirdClient;

string connectionString = 
    "User=SYSDBA;" +
    "Password=masterkey;" +
    "Database=C:\\Easily_ERP\\Server\\BD\\BASE.FDB;" +
    "DataSource=localhost;" +
    "Port=3050;" +
    "Dialect=3;" +
    "Charset=NONE;";

using (var conn = new FbConnection(connectionString))
{
    conn.Open();
    var cmd = new FbCommand("SELECT CODIGO, PRODUTO FROM C000025 WHERE ATIVA = '1'", conn);
    var reader = cmd.ExecuteReader();
    while (reader.Read())
    {
        Console.WriteLine($"{reader["CODIGO"]} - {reader["PRODUTO"]}");
    }
}
```

---

## Estrutura do Banco

### Contagem de Tabelas
- **Total de tabelas:** ~350+
- **Tabelas C000xxx:** 133 (core business)
- **Tabelas CONT_REG_xxx:** ~150 (SPED Fiscal)
- **Tabelas REG_xxx:** ~100 (SPED ICMS/IPI)
- **Tabelas auxiliares:** ~70+

### Tabelas Mais Importantes (TOP 10)

| # | Tabela | Descrição | Registros (estimativa) |
|---|--------|-----------|----------------------|
| 1 | [[C000025]] | Produtos | Alta |
| 2 | [[C000032]] | Itens Movimentação | Muito Alta |
| 3 | [[C000007]] | Clientes | Alta |
| 4 | [[C000048]] | Vendas | Alta |
| 5 | [[C000049]] | Contas Receber | Alta |
| 6 | [[C000046]] | Contas Pagar | Alta |
| 7 | [[C000100]] | Estoque | Alta |
| 8 | [[C000061]] | NF Saída | Alta |
| 9 | [[C000009]] | Fornecedores | Média |
| 10 | [[C000044]] | Caixa | Muito Alta |

---

## Stored Procedures Principais

### C000000_UPD - Incrementar Sequenciador
```sql
CREATE PROCEDURE C000000_UPD (CODIGO VARCHAR(6))
AS
BEGIN
  UPDATE C000000
  SET SEQUENCIA = (SELECT SEQUENCIA + 1 FROM C000000 WHERE CODIGO = :CODIGO)
  WHERE CODIGO = :CODIGO;
END
```

### PRC_POSICAO_ESTOQUE - Posição de Estoque
```sql
-- Retorna posição de estoque por produto
-- Usado nos relatórios de posição de estoque
SELECT * FROM PRC_POSICAO_ESTOQUE
WHERE CODIGO <> '000000'
ORDER BY PRODUTO;
```

---

## Configurações do Sistema (C000001)

A tabela C000001 contém todas as configurações do Easily ERP. Campos importantes:

| Campo | Descrição |
|-------|-----------|
| ESTOQUE_NEGATIVO | Permite estoque negativo |
| VENDA_TIPONOTA | Tipo de nota para vendas |
| BAIXAR_ESTOQUE_NOTA_SAIDA | Baixa estoque ao emitir NF |
| NF_GERAR_RECEBER | Gera contas a receber ao emitir NF |
| NF_GERAR_DUPLICATA | Gera duplicata ao emitir NF |
| USA_CAIXA_DIARIO | Usa caixa diário |
| USA_RENTABILIDADE | Usa módulo de rentabilidade |
| USA_PRODUTOR_RURAL | Usa módulo de produtor rural |
| LATICINIO | Módulo de laticínio |
| RAMO_ATIVIDADE | Ramo de atividade da empresa |

---

## Parâmetros de Loja (C000004)

A tabela C000004 contém os dados de cada filial/loja:

| Campo | Descrição |
|-------|-----------|
| FILIAL | Nome da filial |
| CNPJ | CNPJ da empresa |
| IE | Inscrição Estadual |
| ENDERECO | Endereço completo |
| CIDADE | Cidade |
| UF | Unidade Federativa |
| CFOP_VENDA_DENTRO | CFOP para vendas dentro do estado |
| CFOP_VENDA_FORA | CFOP para vendas fora do estado |
| CRT | Regime tributário (1=Simples, 2=Excesso, 3=Normal) |
