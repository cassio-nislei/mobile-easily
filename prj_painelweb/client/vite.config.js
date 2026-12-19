import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// O frontend roda na porta 5173 e a API na 3333 (proxy em /api)
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3333',
        changeOrigin: true,
      },
    },
  },
});
