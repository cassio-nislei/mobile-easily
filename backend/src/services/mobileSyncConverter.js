const EMBARQUE_FIELD_DEFINITIONS = Object.freeze({
  CODPEDIDO: { type: 'string', maxLength: 6 },
  ROMANEIO: { type: 'string', maxLength: 20 },
  PLACA: { type: 'string', maxLength: 8 },
  DATAEMISSAO: { type: 'date' },
  // Grafia REAL da coluna no ERP: "DATAVENCIMETO" (typo do ERP), posição 5
  // de EMBARQUE e EMBARQUECX. Emitir "DATAVENCIMENTO" faz o Firebird
  // responder -206 Column unknown e a operação fica indeterminate/rejeitada.
  DATAVENCIMETO: { type: 'date' },
  CODIGOPRODUTO: { type: 'string', maxLength: 6 },
  CODIGOCLIENTE: { type: 'string', maxLength: 6 },
  QTDEPC: { type: 'integer' },
  QTDECX: { type: 'integer' },
  QTDEKG: { type: 'number' },
  TIPOLANCAMENTO: { type: 'string', maxLength: 1 },
  GTINFRIGO: { type: 'string', maxLength: 40, naturalKey: true },
  CONSILIA: { type: 'string', maxLength: 1 },
  ALPHA: { type: 'string', maxLength: 1 },
  USUARIO: { type: 'string', maxLength: 20 },
  STATUS: { type: 'string', maxLength: 1 },
  HORA: { type: 'time' },
  CODEMPRESA: { type: 'integer' },
  SETOR: { type: 'integer' },
  TIPO: { type: 'string', maxLength: 1 },
  COD_PRODUTO: { type: 'integer' },
  VALOR: { type: 'number' },
  RASTREIA: { type: 'string', maxLength: 200 },
  FLAG: { type: 'integer' },
  MARCA: { type: 'string', maxLength: 1 },
});

const DESOSSA_FIELD_DEFINITIONS = Object.freeze({
  CODIGO: { type: 'integer' },
  DATAATUAL: { type: 'date' },
  DATAEMISSAO: { type: 'date' },
  CODIGOPRODUTO: { type: 'string', maxLength: 6 },
  TURNO: { type: 'integer' },
  QTDEPC: { type: 'integer' },
  QTDEKG: { type: 'number' },
  QTDECX: { type: 'integer' },
  LANCAMENTO: { type: 'string', maxLength: 1 },
  HORA: { type: 'time' },
  GTINFRIGO: { type: 'string', maxLength: 40, naturalKey: true },
  USUARIO: { type: 'string', maxLength: 20 },
  STATUS: { type: 'string', maxLength: 1 },
  TIPO: { type: 'integer' },
  COD_PRODUTO: { type: 'integer' },
  MARCA: { type: 'string', maxLength: 1 },
  LOTE: { type: 'string', maxLength: 20 },
  ESTOQUE: { type: 'integer' },
  DATAALTEROU: { type: 'date' },
  HORAALTEROU: { type: 'time' },
  QTDEKG_ANT: { type: 'number' },
  CONCILIADO: { type: 'integer' },
  UNITARIO: { type: 'number' },
  VALOR: { type: 'number' },
  UNIDNEG: { type: 'string', maxLength: 10 },
});

const MIUDOS_FIELD_DEFINITIONS = Object.freeze({
  ...DESOSSA_FIELD_DEFINITIONS,
  CODCONTRATO: { type: 'integer' },
});

const FIREBIRD_TABLES = Object.freeze({
  embarque: 'EMBARQUE',
  embarquecx: 'EMBARQUECX',
  desossa: 'DESOSSA',
  miudos: 'MIUDOS',
});

const FIELD_DEFINITIONS_BY_ENTITY = Object.freeze({
  embarque: EMBARQUE_FIELD_DEFINITIONS,
  embarquecx: EMBARQUE_FIELD_DEFINITIONS,
  desossa: DESOSSA_FIELD_DEFINITIONS,
  miudos: MIUDOS_FIELD_DEFINITIONS,
});

const SERVER_GENERATED_FIELDS = Object.freeze({
  desossa: new Set(['DATAATUAL', 'DATAEMISSAO']),
  miudos: new Set(['DATAATUAL', 'DATAEMISSAO']),
});

export class MobileSyncValidationError extends Error {
  constructor(message, code = 'INVALID_MOBILE_SNAPSHOT') {
    super(message);
    this.name = 'MobileSyncValidationError';
    this.code = code;
  }
}

function keyMap(record) {
  return new Map(Object.entries(record).map(([key, value]) => [key.toUpperCase(), value]));
}

function readValue(values, field) {
  // Tolerância de entrada: o app envia "DATAVENCIMETO" (grafia do ERP), mas
  // aceitamos também a grafia "corrigida" sem nunca mudar a coluna emitida:
  // o INSERT sempre usa DATAVENCIMETO, que é o que existe no Firebird.
  if (field === 'DATAVENCIMETO') {
    return values.get('DATAVENCIMETO') ?? values.get('DATAVENCIMENTO');
  }
  return values.get(field);
}

function fail(field, message) {
  throw new MobileSyncValidationError(`${field}: ${message}`);
}

function normalizeString(value, field, definition) {
  if (value === undefined || value === null) return null;
  const normalized = String(value).trim();
  if (!normalized) return null;
  if (definition.maxLength && normalized.length > definition.maxLength) {
    fail(field, `valor excede ${definition.maxLength} caracteres`);
  }
  return normalized;
}

function normalizeNumber(value, field, integer) {
  if (value === undefined || value === null || value === '') return null;
  const normalized = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(normalized)) fail(field, 'valor numérico inválido');
  if (integer && !Number.isInteger(normalized)) fail(field, 'valor deve ser inteiro');
  return normalized;
}

function normalizeDate(value, field) {
  if (value === undefined || value === null || value === '') return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) fail(field, 'data inválida');
    return [value.getFullYear(), value.getMonth() + 1, value.getDate()]
      .map((part, index) => index === 0 ? String(part).padStart(4, '0') : String(part).padStart(2, '0'))
      .join('-');
  }
  const text = String(value).trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (dateOnly) {
    const date = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
    if (date.getFullYear() !== Number(dateOnly[1]) || date.getMonth() !== Number(dateOnly[2]) - 1 || date.getDate() !== Number(dateOnly[3])) {
      fail(field, 'data inválida');
    }
    return text;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) fail(field, 'data inválida');
  return [parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate()]
    .map((part, index) => index === 0 ? String(part).padStart(4, '0') : String(part).padStart(2, '0'))
    .join('-');
}

function normalizeTime(value, field) {
  if (value === undefined || value === null || value === '') return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) fail(field, 'hora inválida');
    return [value.getHours(), value.getMinutes(), value.getSeconds()]
      .map((part) => String(part).padStart(2, '0'))
      .join(':');
  }
  const text = String(value).trim();
  const match = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/.exec(text);
  if (!match) fail(field, 'hora inválida');
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] ?? 0);
  if (hours > 23 || minutes > 59 || seconds > 59) fail(field, 'hora inválida');
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
}

function normalizeField(value, field, definition) {
  switch (definition.type) {
    case 'string':
      return normalizeString(value, field, definition);
    case 'integer':
      return normalizeNumber(value, field, true);
    case 'number':
      return normalizeNumber(value, field, false);
    case 'date':
      return normalizeDate(value, field);
    case 'time':
      return normalizeTime(value, field);
    default:
      fail(field, 'tipo de campo não suportado');
  }
}

function normalizeRecordValues(payload, fieldDefinitions, { requireNaturalKey = true } = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new MobileSyncValidationError('Snapshot mobile deve ser um objeto JSON');
  }
  const values = keyMap(payload);
  const normalized = {};
  for (const field of Object.keys(fieldDefinitions)) {
    normalized[field] = normalizeField(readValue(values, field), field, fieldDefinitions[field]);
  }
  if (requireNaturalKey && !normalized.GTINFRIGO) {
    throw new MobileSyncValidationError(
      'GTINFRIGO é obrigatório para confirmar a operação no Firebird',
      'MISSING_NATURAL_KEY',
    );
  }
  return normalized;
}

export function normalizeEntity(entity) {
  const normalized = String(entity ?? '').trim().toLowerCase();
  if (normalized === 'pesagem') return 'embarque';
  if (normalized in FIREBIRD_TABLES) return normalized;
  throw new MobileSyncValidationError(`Entidade mobile não suportada: ${entity}`, 'UNSUPPORTED_ENTITY');
}

export function convertMobileSnapshot(entity, payload) {
  const normalizedEntity = normalizeEntity(entity);
  const fieldDefinitions = FIELD_DEFINITIONS_BY_ENTITY[normalizedEntity];
  const columns = Object.keys(fieldDefinitions).filter((field) => field !== 'CODIGO');
  const values = normalizeRecordValues(payload, fieldDefinitions);
  return {
    entity: normalizedEntity,
    table: FIREBIRD_TABLES[normalizedEntity],
    columns,
    values,
    parameters: columns.map((field) => values[field]),
    naturalKey: { field: 'GTINFRIGO', value: values.GTINFRIGO },
  };
}

export function normalizeFirebirdRecord(entity, record) {
  const normalizedEntity = normalizeEntity(entity);
  const fieldDefinitions = FIELD_DEFINITIONS_BY_ENTITY[normalizedEntity];
  return {
    entity: normalizedEntity,
    values: normalizeRecordValues(record, fieldDefinitions, { requireNaturalKey: false }),
  };
}

export function areEquivalentSnapshots(entity, record, convertedSnapshot) {
  const existing = normalizeFirebirdRecord(entity, record).values;
  return convertedSnapshot.columns.every((field) => {
    if (SERVER_GENERATED_FIELDS[convertedSnapshot.entity]?.has(field)) return true;
    const left = existing[field];
    const right = convertedSnapshot.values[field];
    if (left === right) return true;
    if (FIELD_DEFINITIONS_BY_ENTITY[convertedSnapshot.entity][field].type === 'number' && typeof left === 'number' && typeof right === 'number') {
      // FLOAT do Firebird pode retornar a representação IEEE-754 de 32 bits.
      return Math.abs(left - right) <= 1e-6 * Math.max(1, Math.abs(left), Math.abs(right));
    }
    return false;
  });
}

export function getFirebirdTable(entity) {
  return FIREBIRD_TABLES[normalizeEntity(entity)];
}

export { FIELD_DEFINITIONS_BY_ENTITY, FIREBIRD_TABLES };
