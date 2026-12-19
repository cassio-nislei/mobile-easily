/**
 * Conteúdo 1:1 de frontend/src/db/sql/seed_c000056.sql (protótipo web).
 * Convertido mecanicamente para módulo TS — o SQL não foi alterado.
 */
export default `-- Seed do primeiro pedido C000056 — montado (2026-09-27) a partir do exemplo
-- real de pedido "gerado automatico pela balança de abate" fornecido pelo
-- usuário, usando o cliente real da C000007 local. Aplicado pela migration v12.
--
-- Notas da adaptação:
-- - O "COMMIT WORK;" do final (sintaxe Firebird) foi removido: a migration
--   já envolve os comandos numa transação (BEGIN/COMMIT) no banco local.
-- - CODIGO '000029' e os demais campos sem fonte local vieram do exemplo.
-- - CODCLIENTE '000001' é o Frisago semeado na C000007 (migration v9).
-- - DATA usa strftime('now'): o pedido fica datado no dia em que o banco
--   local é criado/migrado (mesmo recurso que a migration v1 usa em app_meta).
-- - SUBTOTAL/TOTAL 163.53 = soma dos 14 itens do seed_c000057.sql
--   (1 KG de cada miúdo ao PRECOVENDA da C000025).
-- - ASSINA e CLIENTE_FOTO não constam no INSERT do exemplo e recebem NULL.
INSERT INTO C000056 (CODIGO, DATA, CODCLIENTE, CODVENDEDOR, SUBTOTAL, DESCONTO, ACRESCIMO, TOTAL, OBS1, OBS2, OBS3, OBS4, CODNF, CODVENDA, GERA_NF, QTDE_MESES, CONDPAGTOCLIENTE, PEND_ENTRADA, PEND_CHEQUE, PEND_CARTAO, STATUS, AUTORIZADO, RESP, ANDAMENTO, DT_PREVISTA, PLATAFORMA, NOME_VENDEDOR, ENTRADA, DT_SINC_ENV, DT_SIN_REC, UNIDNEG, CODCLIENTEABATE)
             VALUES ('000029', strftime('%Y-%m-%d 00:00:00', 'now'), '000001', '000001', 163.53, NULL, NULL, 163.53, '000106192', 'Gerado automatico pela balança de abate !!!', NULL, NULL, NULL, 0, NULL, NULL, '5  DIAS', NULL, NULL, 1, '0', '1', NULL, 'Aguardando', NULL, NULL, 'Vendedor', NULL, NULL, NULL, '000001', NULL);
`;
