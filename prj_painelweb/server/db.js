/* db.js — Conexão Firebird e helper de consulta.
 * Quando o servidor Firebird não está disponível, o app roda em modo demonstração
 * (mock), permitindo que os painéis funcionem e exibam todos os gráficos.
 * Configure o acesso em .env (FB_HOST, FB_PORT, FB_DATABASE, FB_USER, FB_PASSWORD).
 */
const fb = require('node-firebird');
const dotenv = require('dotenv');
const path = require('path');

// Carrega o .env que fica junto ao servidor (server/.env), independente do cwd.
dotenv.config({ path: path.join(__dirname, '.env') });

const config = {
  host: process.env.FB_HOST || 'localhost',
  port: Number(process.env.FB_PORT || 3050),
  database: process.env.FB_DATABASE || 'C:/Easily_ERP/Server/BD/BASE.FDB',
  user: process.env.FB_USER || 'sysdba',
  password: process.env.FB_PASSWORD || 'masterkey',
  lowercase_keys: false,
  // Reescreve placeholders nomeados (:nome) para posicionais e permite passar
  // params como objeto { nome: valor } — necessário para as queries do index.js.
  namedPlaceholders: true,
};

// MOCK_MODE=1 força o modo demonstração (útil para desenvolvimento sem Firebird)
const MOCK_MODE = process.env.MOCK_MODE === '1';

let db = null;
let lastError = null;
let connected = false;
let connecting = false;
let connectTime = 0;

function attach(cb) {
  if (connecting) {
    // já está tentando conectar; aguarda e tenta de novo
    setTimeout(() => attach(cb), 100);
    return;
  }
  connecting = true;
  fb.attach(config, (err, connection) => {
    connecting = false;
    if (err) {
      lastError = err;
      connected = false;
      db = null;
      cb(err);
      return;
    }
    lastError = null;
    connected = true;
    db = connection;
    connectTime = Date.now();
    cb(null, connection);
  });
}

/** Executa uma consulta no Firebird. Lança erro se o banco estiver offline. */
function query(sql, params = []) {
  return new Promise((resolve, reject) => {
    // Se a conexão caiu há mais de 30s, tenta reconectar na próxima chamada
    if ((!db || !connected) && Date.now() - connectTime > 30000) {
      attach((err) => {
        if (err) return reject(err);
        runQuery(db, sql, params, resolve, reject);
      });
    } else if (db && connected) {
      runQuery(db, sql, params, resolve, reject);
    } else {
      attach((err) => {
        if (err) return reject(err);
        runQuery(db, sql, params, resolve, reject);
      });
    }
  });
}

function runQuery(connection, sql, params, resolve, reject) {
  connection.query(sql, params, (err, rows) => {
    if (err) {
      // se a conexão morreu, tenta reconectar uma vez
      if (String(err.message || '').toLowerCase().includes('connection')) {
        try { connection.detach(); } catch (e) { /* noop */ }
        db = null;
        connected = false;
      }
      return reject(err);
    }
    resolve(rows);
  });
}

/** Executa e retorna a primeira linha (ou null). */
async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows && rows.length ? rows[0] : null;
}

/** Formata parâmetros de data para o Firebird (ISO → Date usado pelo driver). */
function toFBDate(iso) {
  if (!iso) return null;
  const d = new Date(iso.length <= 10 ? iso + 'T00:00:00' : iso);
  return d;
}

function isAvailable() {
  return !MOCK_MODE && connected;
}

function getLastError() {
  return lastError;
}

function close() {
  if (db) {
    try { db.detach(); } catch (e) { /* noop */ }
    db = null;
    connected = false;
  }
}

module.exports = { query, queryOne, toFBDate, isAvailable, getLastError, MOCK_MODE, attach, close };
