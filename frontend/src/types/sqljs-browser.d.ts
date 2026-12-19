declare module 'sql.js/dist/sql-wasm-browser.js' {
  const initSqlJs: (config?: unknown) => Promise<import('sql.js').SqlJsStatic>;
  export default initSqlJs;
}
