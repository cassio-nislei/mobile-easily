/// <reference types="vite/client" />

// Import do binário WASM do sql.js via sufixo ?url do Vite
declare module 'sql.js/dist/sql-wasm.wasm?url' {
  const url: string;
  export default url;
}

// Import de arquivos SQL como texto via sufixo ?raw do Vite
declare module '*.sql?raw' {
  const sql: string;
  export default sql;
}
