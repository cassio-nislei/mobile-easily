/**
 * Tipos ambiente exclusivos dos scripts de validação de runtime (incluídos só
 * pelo tsconfig.validacao.json — nunca pelo compile do app).
 *
 * react-test-renderer@19 não empacota tipos próprios e o @types/react-test-renderer
 * do DefinitelyTyped morreu no 18 (o pacote foi deprecado junto do renderer).
 * Os scripts o usam apenas via `import * + cast consciente` (create/unmount/
 * toJSON), então um módulo declarado como any é fiel ao uso real.
 */
declare module 'react-test-renderer';
