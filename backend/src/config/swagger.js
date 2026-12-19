/**
 * Configuração Swagger/OpenAPI
 * Documentação automática da API
 */

export const swaggerOptions = {
  openapi: {
    openapi: '3.0.3',
    info: {
      title: 'Pesagem Expedição API',
      description: 'API para sincronismo de dados de expedição de frigorífico\n\n' +
        '## Fluxo de Sincronismo\n\n' +
        '### Download (Firebird → SQLite) - Apenas Dados Cadastrais\n' +
        '1. `POST /api/sync/download` - Baixa pedidos (c000056), itens (c000057), clientes (c000007), produtos (c000025)\n' +
        '2. Regras: c000057 só baixa se c000056 baixou; clientes/produtos só se referenciados\n' +
        '3. DT_SINC_REC preenchido localmente ao receber\n' +
        '4. **NÃO baixa**: embarque, embarquecx, desossa, miudos (essas são UPLOAD ONLY)\n\n' +
        '### Upload (SQLite → Firebird) - Movimentação de Expedição\n' +
        '1. `POST /api/sync/upload` - Envia embarques, caixas, desossa, miudos\n' +
        '2. Transação atômica no Firebird por grupo (embarque+caixas, desossa+miudos)\n' +
        '3. Status local N→S só após commit\n' +
        '4. DT_SINC_REC preenchido no Firebird\n' +
        '5. Movimenta estoque via C000032_INS (saída para embarque, entrada para desossa/miudos)\n\n' +
        '### Full Sync\n' +
        '`POST /api/sync/full` - Download (cadastrais) + Upload (movimentação) com compensação (Saga)\n\n' +
        '### Auto-sync\n' +
        'Agendamento automático via cron (configurável em AUTO_SYNC_INTERVAL_MINUTES)',
      version: '1.0.0',
      contact: {
        name: 'Equipe de Desenvolvimento',
      },
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Desenvolvimento',
      },
    ],
    tags: [
      { name: 'Sync', description: 'Operações de sincronismo bidirecional' },
      { name: 'Mobile Sync', description: 'Staging idempotente de operações recebidas do mobile' },
      { name: 'Auto-Sync', description: 'Gerenciamento do sincronismo automático' },
      { name: 'Audit', description: 'Histórico e estatísticas de auditoria' },
      { name: 'Embarque', description: 'CRUD de embarques e caixas (Mobile)' },
      { name: 'Data - Mobile', description: 'Consulta de dados sincronizados para o App Mobile' },
      { name: 'Health', description: 'Verificações de saúde do sistema' },
      { name: 'Admin', description: 'Operações administrativas' },
    ],
    components: {
      securitySchemes: {
        apiKey: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
          description: 'API Key para autenticação (opcional, configurável via API_KEY)',
        },
      },
      schemas: {
        // ===== SYNC RESPONSES =====
        SyncResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            syncId: { type: 'string', format: 'uuid' },
            message: { type: 'string' },
          },
        },
        DownloadResponse: {
          allOf: [
            { $ref: 'SyncResponse#' },
            {
              type: 'object',
              properties: {
                pedidos: { type: 'integer' },
                itens: { type: 'integer' },
                clientes: { type: 'integer' },
                produtos: { type: 'integer' },
                estoque: { type: 'integer' },
                totalRegistros: { type: 'integer' },
                // Detalhes para compensação (Saga pattern)
                pedidosDetalhes: {
                  type: 'object',
                  properties: {
                    numpedidos: { type: 'array', items: { type: 'integer' } },
                  },
                },
              },
            },
          ],
        },
        UploadResponse: {
          allOf: [
            { $ref: 'SyncResponse#' },
            {
              type: 'object',
              properties: {
                embarques: { type: 'integer' },
                caixas: { type: 'integer' },
                desossa: { type: 'integer' },
                miudos: { type: 'integer' },
                totalRegistros: { type: 'integer' },
              },
            },
          ],
        },
        CompensationResult: {
          type: 'object',
          properties: {
            pedidosRevertidos: { type: 'integer' },
            errors: { type: 'array', items: { type: 'string' } },
          },
        },
        FullSyncResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            download: { $ref: 'DownloadResponse#' },
            upload: { $ref: 'UploadResponse#' },
            compensation: { $ref: 'CompensationResult#' },
            message: { type: 'string' },
          },
        },
        MobileSyncOperation: {
          type: 'object',
          required: ['operationId', 'entity', 'sourceCodigo', 'createdAt', 'payload'],
          additionalProperties: false,
          properties: {
            operationId: { type: 'string', minLength: 1, maxLength: 200 },
            entity: { type: 'string', minLength: 1, maxLength: 100 },
            sourceCodigo: { oneOf: [{ type: 'string' }, { type: 'integer' }, { type: 'null' }] },
            createdAt: { type: 'string', format: 'date-time' },
            payload: { type: 'object', additionalProperties: true },
          },
        },
        MobileSyncBatch: {
          type: 'object',
          required: ['schemaVersion', 'deviceId', 'operations'],
          additionalProperties: false,
          properties: {
            schemaVersion: { type: 'integer', enum: [1] },
            deviceId: { type: 'string', minLength: 1, maxLength: 128 },
            operations: {
              type: 'array',
              minItems: 1,
              maxItems: 500,
              items: { $ref: 'MobileSyncOperation#' },
            },
          },
        },
        MobileSyncResult: {
          type: 'object',
          required: ['operationId', 'status'],
          properties: {
            operationId: { type: 'string' },
            status: { type: 'string', enum: ['accepted', 'already_processed', 'conflict'] },
            result: { type: 'string', nullable: true },
            code: { type: 'string', nullable: true },
            message: { type: 'string', nullable: true },
            payloadHash: { type: 'string' },
            existingPayloadHash: { type: 'string', nullable: true },
            eventId: { type: 'integer', nullable: true },
            stagedAt: { type: 'string', nullable: true },
          },
        },
        MobileSyncResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            schemaVersion: { type: 'integer' },
            deviceId: { type: 'string' },
            staged: { type: 'boolean' },
            accepted: { type: 'integer' },
            alreadyProcessed: { type: 'integer' },
            conflicts: { type: 'integer' },
            results: { type: 'array', items: { $ref: 'MobileSyncResult#' } },
            message: { type: 'string' },
          },
        },

        // ===== AUTO-SYNC =====
        AutoSyncStatus: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            enabled: { type: 'boolean' },
            running: { type: 'boolean' },
            intervalMinutes: { type: 'integer' },
            lastRun: { type: 'string', format: 'date-time', nullable: true },
            nextRun: { type: 'string', format: 'date-time', nullable: true },
          },
        },
        AutoSyncRunResponse: {
          allOf: [
            { $ref: 'FullSyncResponse#' },
            {
              type: 'object',
              properties: {
                message: { type: 'string' },
              },
            },
          ],
        },

        // ===== AUDIT =====
        AuditEntry: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            sync_id: { type: 'string', format: 'uuid' },
            tipo: { type: 'string', enum: ['DOWNLOAD', 'UPLOAD'] },
            inicio: { type: 'string', format: 'date-time' },
            fim: { type: 'string', format: 'date-time', nullable: true },
            qtd_registros: { type: 'integer' },
            erro: { type: 'string', nullable: true },
            usuario: { type: 'string' },
          },
        },
        AuditHistoryResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: { type: 'array', items: { $ref: 'AuditEntry#' } },
          },
        },
        AuditStats: {
          type: 'object',
          properties: {
            total: { type: 'integer' },
            downloads: { type: 'integer' },
            uploads: { type: 'integer' },
            erros: { type: 'integer' },
            ultimos: { type: 'array', items: { $ref: 'AuditEntry#' } },
          },
        },
        AuditStatsResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: { $ref: 'AuditStats#' },
          },
        },

        // ===== EMBARQUE =====
        EmbarqueInput: {
          type: 'object',
          required: ['dtembarque', 'codcliente'],
          properties: {
            dtembarque: { type: 'string', format: 'date', example: '2026-09-28' },
            codcliente: { type: 'integer', minimum: 1, example: 123 },
            placa_veiculo: { type: 'string', maxLength: 10, example: 'ABC-1234' },
            motorista: { type: 'string', maxLength: 100, example: 'João Silva' },
            observacao: { type: 'string', example: 'Entrega urgente' },
          },
        },
        CaixaInput: {
          type: 'object',
          required: ['numembarque', 'item', 'codproduto'],
          properties: {
            numembarque: { type: 'integer', minimum: 1, example: 1 },
            item: { type: 'integer', minimum: 1, example: 1 },
            codproduto: { type: 'integer', minimum: 1, example: 456 },
            quantidade: { type: 'integer', minimum: 1, example: 10 },
            peso_liquido: { type: 'number', example: 100.5 },
            peso_bruto: { type: 'number', example: 105.0 },
            lote: { type: 'string', maxLength: 20, example: 'L20260928' },
            validade: { type: 'string', format: 'date', example: '2026-12-31' },
          },
        },
        EmbarqueResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                numembarque: { type: 'integer' },
                dtembarque: { type: 'string', format: 'date' },
                codcliente: { type: 'integer' },
                placa_veiculo: { type: 'string' },
                motorista: { type: 'string' },
                observacao: { type: 'string' },
                status: { type: 'string', enum: ['N', 'S'] },
                created_at: { type: 'string', format: 'date-time' },
                caixas: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      numembarque: { type: 'integer' },
                      item: { type: 'integer' },
                      codproduto: { type: 'integer' },
                      quantidade: { type: 'integer' },
                      peso_liquido: { type: 'number' },
                      peso_bruto: { type: 'number' },
                      lote: { type: 'string' },
                      validade: { type: 'string', format: 'date' },
                      status: { type: 'string', enum: ['N', 'S'] },
                    },
                  },
                },
              },
            },
            message: { type: 'string' },
          },
        },
        EmbarqueListResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  numembarque: { type: 'integer' },
                  dtembarque: { type: 'string', format: 'date' },
                  codcliente: { type: 'integer' },
                  placa_veiculo: { type: 'string' },
                  motorista: { type: 'string' },
                  observacao: { type: 'string' },
                  status: { type: 'string', enum: ['N', 'S'] },
                  created_at: { type: 'string', format: 'date-time' },
                  updated_at: { type: 'string', format: 'date-time' },
                },
              },
            },
            pagination: {
              type: 'object',
              properties: {
                page: { type: 'integer' },
                limit: { type: 'integer' },
                total: { type: 'integer' },
                pages: { type: 'integer' },
              },
            },
          },
        },

        // ===== HEALTH =====
        HealthResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            status: { type: 'string', enum: ['healthy', 'degraded'] },
            checks: {
              type: 'object',
              properties: {
                firebird: { type: 'string', enum: ['up', 'down'] },
                sqlite: { type: 'string', enum: ['up', 'down'] },
              },
            },
            timestamp: { type: 'string', format: 'date-time' },
            uptime: { type: 'number' },
            memory: { type: 'object' },
            version: { type: 'string' },
          },
        },
        InfoResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            database: { type: 'string' },
            tables: { type: 'object' },
            config: {
              type: 'object',
              properties: {
                autoSyncEnabled: { type: 'boolean' },
                autoSyncIntervalMinutes: { type: 'integer' },
                batchSize: { type: 'integer' },
              },
            },
            timestamp: { type: 'string', format: 'date-time' },
          },
        },

        // ===== ERROR =====
        ErrorResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            error: {
              type: 'object',
              properties: {
                message: { type: 'string' },
                code: { type: 'string' },
                details: { type: 'object' },
                stack: { type: 'string' },
              },
            },
            timestamp: { type: 'string', format: 'date-time' },
          },
        },
        ValidationErrorResponse: {
          allOf: [
            { $ref: 'ErrorResponse#' },
            {
              type: 'object',
              properties: {
                error: {
                  type: 'object',
                  properties: {
                    message: { type: 'string', example: 'Dados de entrada inválidos' },
                    code: { type: 'string', example: 'VALIDATION_ERROR' },
                    details: {
                      type: 'object',
                      example: {
                        dtembarque: ['Data deve ser YYYY-MM-DD'],
                        codcliente: ['Código do cliente deve ser positivo'],
                      },
                    },
                  },
                },
              },
            },
          ],
        },

        // ===== DATA - MOBILE =====
        PedidoData: {
          type: 'object',
          properties: {
            numpedido: { type: 'integer' },
            codcliente: { type: 'integer' },
            dtpedido: { type: 'string', format: 'date' },
            dtentrega: { type: 'string', format: 'date' },
            status: { type: 'string' },
            valor_total: { type: 'number' },
            observacao: { type: 'string' },
            DT_SINC_REC: { type: 'string', format: 'date-time' },
            DT_SINC_ENV: { type: 'string', format: 'date-time' },
            created_at: { type: 'string', format: 'date-time' },
            updated_at: { type: 'string', format: 'date-time' },
          },
        },
        ItemData: {
          type: 'object',
          properties: {
            numpedido: { type: 'integer' },
            item: { type: 'integer' },
            codproduto: { type: 'integer' },
            quantidade: { type: 'number' },
            peso_liquido: { type: 'number' },
            peso_bruto: { type: 'number' },
            valor_unitario: { type: 'number' },
            valor_total: { type: 'number' },
          },
        },
        ClienteData: {
          type: 'object',
          properties: {
            codcliente: { type: 'integer' },
            razao_social: { type: 'string' },
            nome_fantasia: { type: 'string' },
            cnpj_cpf: { type: 'string' },
            endereco: { type: 'string' },
            cidade: { type: 'string' },
            uf: { type: 'string' },
            telefone: { type: 'string' },
            email: { type: 'string' },
            ativo: { type: 'string' },
          },
        },
        ProdutoData: {
          type: 'object',
          properties: {
            codproduto: { type: 'integer' },
            descricao: { type: 'string' },
            unidade: { type: 'string' },
            ncm: { type: 'string' },
            cest: { type: 'string' },
            peso_liquido: { type: 'number' },
            peso_bruto: { type: 'number' },
            ativo: { type: 'string' },
          },
        },
        PaginatedResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: { type: 'array', items: {} },
            pagination: {
              type: 'object',
              properties: {
                page: { type: 'integer' },
                limit: { type: 'integer' },
                total: { type: 'integer' },
                pages: { type: 'integer' },
              },
            },
          },
        },
        PedidoCompletoData: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                pedido: { $ref: 'PedidoData#' },
                itens: { type: 'array', items: { $ref: 'ItemData#' } },
                cliente: { $ref: 'ClienteData#' },
              },
            },
          },
        },
        SyncInfoData: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                last_pedido_sync: { type: 'string', format: 'date-time', nullable: true },
                last_item_sync: { type: 'string', format: 'date-time', nullable: true },
                last_cliente_sync: { type: 'string', format: 'date-time', nullable: true },
                last_produto_sync: { type: 'string', format: 'date-time', nullable: true },
                total_pedidos: { type: 'integer' },
                total_itens: { type: 'integer' },
                total_clientes: { type: 'integer' },
                total_produtos: { type: 'integer' },
                server_time: { type: 'string', format: 'date-time' },
              },
            },
          },
        },

        // ===== DESOSSA =====
        DesossaInput: {
          type: 'object',
          required: ['DATAATUAL', 'DATAEMISSAO', 'CODIGOPRODUTO'],
          properties: {
            CODIGO: { type: 'integer', description: 'Opcional - se não enviado, SQLite gera autoincrement' },
            DATAATUAL: { type: 'string', format: 'date', example: '2026-09-28' },
            DATAEMISSAO: { type: 'string', format: 'date', example: '2026-09-28' },
            CODIGOPRODUTO: { type: 'string', maxLength: 6, example: '000068' },
            QTDEPC: { type: 'integer', minimum: 0, example: 10 },
            QTDEKG: { type: 'number', example: 100.5 },
            QTDECX: { type: 'integer', minimum: 0, example: 5 },
            LANCAMENTO: { type: 'string', maxLength: 1, example: 'M' },
            HORA: { type: 'string', format: 'time', example: '08:00:00' },
            GTINFRIGO: { type: 'string', maxLength: 40, example: '7890123456789' },
            USUARIO: { type: 'string', maxLength: 30, example: 'OPERADOR1' },
            COD_PRODUTO: { type: 'integer', example: 68 },
            MARCA: { type: 'string', maxLength: 1, example: '1' },
            LOTE: { type: 'string', maxLength: 20, example: 'L20260928001' },
            ESTOQUE: { type: 'integer', example: 50 },
            DATAALTEROU: { type: 'string', format: 'date', example: '2026-09-28' },
            HORAALTEROU: { type: 'string', format: 'time', example: '08:00:00' },
            QTDEKG_ANT: { type: 'number', example: 95.0 },
            CONCILIADO: { type: 'integer', minimum: 0, example: 0 },
            UNITARIO: { type: 'number', example: 10.5 },
            VALOR: { type: 'number', example: 1055.25 },
            UNIDNEG: { type: 'string', maxLength: 10, example: '000001' },
          },
        },
        MiudosInput: {
          type: 'object',
          required: ['DATAATUAL', 'DATAEMISSAO', 'CODIGOPRODUTO'],
          properties: {
            CODIGO: { type: 'integer', description: 'Opcional - se não enviado, SQLite gera autoincrement' },
            DATAATUAL: { type: 'string', format: 'date', example: '2026-09-28' },
            DATAEMISSAO: { type: 'string', format: 'date', example: '2026-09-28' },
            CODIGOPRODUTO: { type: 'string', maxLength: 6, example: '000089' },
            QTDEPC: { type: 'integer', minimum: 0, example: 5 },
            QTDEKG: { type: 'number', example: 50.25 },
            QTDECX: { type: 'integer', minimum: 0, example: 3 },
            LANCAMENTO: { type: 'string', maxLength: 1, example: 'M' },
            HORA: { type: 'string', format: 'time', example: '09:00:00' },
            GTINFRIGO: { type: 'string', maxLength: 40, example: '7890123456790' },
            USUARIO: { type: 'string', maxLength: 30, example: 'OPERADOR2' },
            COD_PRODUTO: { type: 'integer', example: 89 },
            MARCA: { type: 'string', maxLength: 1, example: '1' },
            LOTE: { type: 'string', maxLength: 20, example: 'L20260928002' },
            ESTOQUE: { type: 'integer', example: 25 },
            DATAALTEROU: { type: 'string', format: 'date', example: '2026-09-28' },
            HORAALTEROU: { type: 'string', format: 'time', example: '09:00:00' },
            QTDEKG_ANT: { type: 'number', example: 48.0 },
            CODCONTRATO: { type: 'integer', example: 999 },
            UNITARIO: { type: 'number', example: 10.05 },
            VALOR: { type: 'number', example: 505.01 },
            CONCILIADO: { type: 'integer', minimum: 0, example: 0 },
            UNIDNEG: { type: 'string', maxLength: 10, example: '000001' },
          },
        },
        DesossaResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                CODIGO: { type: 'integer' },
                DATAATUAL: { type: 'string', format: 'date' },
                DATAEMISSAO: { type: 'string', format: 'date' },
                CODIGOPRODUTO: { type: 'string' },
                TURNO: { type: 'integer' },
                QTDEPC: { type: 'integer' },
                QTDEKG: { type: 'number' },
                QTDECX: { type: 'integer' },
                LANCAMENTO: { type: 'string' },
                HORA: { type: 'string' },
                GTINFRIGO: { type: 'string' },
                USUARIO: { type: 'string' },
                STATUS: { type: 'string', enum: ['N', 'S'] },
                TIPO: { type: 'integer' },
                COD_PRODUTO: { type: 'integer' },
                MARCA: { type: 'string' },
                LOTE: { type: 'string' },
                ESTOQUE: { type: 'integer' },
                DATAALTEROU: { type: 'string', format: 'date' },
                HORAALTEROU: { type: 'string' },
                QTDEKG_ANT: { type: 'number' },
                CONCILIADO: { type: 'integer' },
                UNITARIO: { type: 'number' },
                VALOR: { type: 'number' },
                UNIDNEG: { type: 'string' },
                created_at: { type: 'string', format: 'date-time' },
              },
            },
            message: { type: 'string' },
          },
        },
        MiudosResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                CODIGO: { type: 'integer' },
                DATAATUAL: { type: 'string', format: 'date' },
                DATAEMISSAO: { type: 'string', format: 'date' },
                CODIGOPRODUTO: { type: 'string' },
                TURNO: { type: 'integer' },
                QTDEPC: { type: 'integer' },
                QTDEKG: { type: 'number' },
                QTDECX: { type: 'integer' },
                LANCAMENTO: { type: 'string' },
                HORA: { type: 'string' },
                GTINFRIGO: { type: 'string' },
                USUARIO: { type: 'string' },
                STATUS: { type: 'string', enum: ['N', 'S'] },
                TIPO: { type: 'integer' },
                COD_PRODUTO: { type: 'integer' },
                MARCA: { type: 'string' },
                LOTE: { type: 'string' },
                ESTOQUE: { type: 'integer' },
                DATAALTEROU: { type: 'string', format: 'date' },
                HORAALTEROU: { type: 'string' },
                QTDEKG_ANT: { type: 'number' },
                CODCONTRATO: { type: 'integer' },
                UNITARIO: { type: 'number' },
                VALOR: { type: 'number' },
                CONCILIADO: { type: 'integer' },
                UNIDNEG: { type: 'string' },
                created_at: { type: 'string', format: 'date-time' },
              },
            },
            message: { type: 'string' },
          },
        },
        DesossaData: {
          type: 'object',
          properties: {
            CODIGO: { type: 'integer' },
            DATAATUAL: { type: 'string', format: 'date' },
            DATAEMISSAO: { type: 'string', format: 'date' },
            CODIGOPRODUTO: { type: 'string' },
            TURNO: { type: 'integer' },
            QTDEPC: { type: 'integer' },
            QTDEKG: { type: 'number' },
            QTDECX: { type: 'integer' },
            LANCAMENTO: { type: 'string' },
            HORA: { type: 'string' },
            GTINFRIGO: { type: 'string' },
            USUARIO: { type: 'string' },
            STATUS: { type: 'string' },
            TIPO: { type: 'integer' },
            COD_PRODUTO: { type: 'integer' },
            MARCA: { type: 'string' },
            LOTE: { type: 'string' },
            ESTOQUE: { type: 'integer' },
            DATAALTEROU: { type: 'string', format: 'date' },
            HORAALTEROU: { type: 'string' },
            QTDEKG_ANT: { type: 'number' },
            CONCILIADO: { type: 'integer' },
            UNITARIO: { type: 'number' },
            VALOR: { type: 'number' },
            UNIDNEG: { type: 'string' },
          },
        },
        MiudosData: {
          type: 'object',
          properties: {
            CODIGO: { type: 'integer' },
            DATAATUAL: { type: 'string', format: 'date' },
            DATAEMISSAO: { type: 'string', format: 'date' },
            CODIGOPRODUTO: { type: 'string' },
            TURNO: { type: 'integer' },
            QTDEPC: { type: 'integer' },
            QTDEKG: { type: 'number' },
            QTDECX: { type: 'integer' },
            LANCAMENTO: { type: 'string' },
            HORA: { type: 'string' },
            GTINFRIGO: { type: 'string' },
            USUARIO: { type: 'string' },
            STATUS: { type: 'string' },
            TIPO: { type: 'integer' },
            COD_PRODUTO: { type: 'integer' },
            MARCA: { type: 'string' },
            LOTE: { type: 'string' },
            ESTOQUE: { type: 'integer' },
            DATAALTEROU: { type: 'string', format: 'date' },
            HORAALTEROU: { type: 'string' },
            QTDEKG_ANT: { type: 'number' },
            CODCONTRATO: { type: 'integer' },
            UNITARIO: { type: 'number' },
            VALOR: { type: 'number' },
            CONCILIADO: { type: 'integer' },
            UNIDNEG: { type: 'string' },
          },
        },
        DesossaListResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'array',
              items: { $ref: 'DesossaData#' },
            },
            pagination: {
              type: 'object',
              properties: {
                page: { type: 'integer' },
                limit: { type: 'integer' },
                total: { type: 'integer' },
                pages: { type: 'integer' },
              },
            },
          },
        },
        MiudosListResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'array',
              items: { $ref: 'MiudosData#' },
            },
            pagination: {
              type: 'object',
              properties: {
                page: { type: 'integer' },
                limit: { type: 'integer' },
                total: { type: 'integer' },
                pages: { type: 'integer' },
              },
            },
          },
        },
      },
    },
    security: [{ apiKey: [] }],
  },
  uiConfig: {
    docExpansion: 'list',
    deepLinking: true,
  },
};

export default swaggerOptions;