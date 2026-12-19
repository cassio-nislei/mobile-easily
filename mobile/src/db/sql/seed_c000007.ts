/**
 * Conteúdo 1:1 de frontend/src/db/sql/seed_c000007.sql (protótipo web).
 * Convertido mecanicamente para módulo TS — o SQL não foi alterado.
 */
export default `-- Seed de clientes C000007 â€” export real do ERP fornecido pelo usuÃ¡rio
-- (2026-09-26). Aplicado pela migration v9.
--
-- Notas da adaptaÃ§Ã£o:
-- - O "COMMIT WORK;" do final (sintaxe Firebird) foi removido: a migration
--   jÃ¡ envolve os comandos numa transaÃ§Ã£o (BEGIN/COMMIT) no banco local.
-- - O INSERT do ERP lista 105 das 107 colunas da tabela; HISTORICO e FOTO2
--   ficam de fora e recebem NULL (ambas aceitam nulo).
-- - O texto colado tinha 104 valores para as 105 colunas (NULLs perdidos na
--   colagem). A sequÃªncia foi restaurada a partir das Ã¢ncoras semÃ¢nticas,
--   todas confirmadas pelos defaults da DDL: '243' = NUMERO (nÂº do endereÃ§o
--   Rua Jose Pratinha), '0' = TAMANHO_SAPATO, 0/0/0/0 = PFCPUFDEST a
--   PICMSINTERPART, -1 = TIPO_PRECO (default -1), 0 = CREDITO (default 0),
--   '000001' = UNIDNEG (default '000001').
INSERT INTO C000007 (CODIGO, NOME, APELIDO, ENDERECO, BAIRRO, CIDADE, UF, CEP, COMPLEMENTO, MORADIA, TIPO, SITUACAO, TELEFONE1, TELEFONE2, TELEFONE3, CELULAR, EMAIL, RG, CPF, FILIACAO, ESTADOCIVIL, CONJUGE, PROFISSAO, EMPRESA, RENDA, LIMITE, REF1, REF2, CODVENDEDOR, DATA_CADASTRO, DATA_ULTIMACOMPRA, OBS1, OBS2, OBS3, OBS4, OBS5, OBS6, NASCIMENTO, CODREGIAO, CODCONVENIO, CODUSUARIO, NUMERO, RG_ORGAO, RG_ESTADO, RG_EMISSAO, SEXO, PREVISAO, CNAE, COD_MUNICIPIO_IBGE, IBGE, TAMANHO_CALCA, TAMANHO_BLUSA, TAMANHO_SAPATO, CORRESP_ENDERECO, CORRESP_BAIRRO, CORRESP_CIDADE, CORRESP_UF, CORRESP_CEP, CORRESP_COMPLEMENTO, RG_PRODUTOR, RESP1_NOME, RESP1_CPF, RESP1_RG, RESP1_PROFISSAO, RESP1_ESTADO_CIVIL, RESP1_ENDERECO, RESP1_BAIRRO, RESP1_CIDADE, RESP1_UF, RESP1_CEP, RESP2_NOME, RESP2_CPF, RESP2_RG, RESP2_PROFISSAO, RESP2_ESTADO_CIVIL, RESP2_ENDERECO, RESP2_BAIRRO, RESP2_CIDADE, RESP2_UF, RESP2_CEP, FOTO, CONDPGTO, PFCPUFDEST, PICMSUFDEST, PICMSINTER, PICMSINTERPART, CODFIDELIDADE, TOTALGERAL, CODFILIAL, CODLOCAL, LIMITE_ANT, NOME_CONTATO, SITUACAO2, FILIACAO2, CPAIS, DPAIS, TIPO_IE, CONSUMIDOR_FINAL, TIPO_PRECO, CREDITO, CODGRUPOPGTO, TIPO_TABELA, UNIDNEG, CODABATECLI, CODORIGEM)
             VALUES ('000001', 'Frisago - Frigorifico Sao Gotardo Eireli', 'Frisago - Frigorifico Sao Gotardo Eireli', 'Rua Jose Pratinha', 'Distrito Ind. Wilson Pedroso', 'Sao Gotardo', 'MG', '38800-000',
                     NULL, NULL, NULL, NULL, '', NULL, NULL, NULL, '', NULL, '08484096000112',
                     NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
                     '243',
                     NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
                     '0',
                     NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
                     0, 0, 0, 0,
                     NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
                     -1, 0,
                     NULL, NULL, '000001', NULL, NULL);
`;
