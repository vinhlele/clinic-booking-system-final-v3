import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  envDir: '.',
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  optimizeDeps: {
    include: ['sockjs-client', 'stompjs'],
    esbuildOptions: {
      define: {
        global: 'globalThis',
      },
    },
  },
  define: {
    global: 'globalThis',
    'process.env': '{}',
  },
  build: {
    commonjsOptions: {
      transformMixedEsModules: true,
      include: [/sockjs-client/, /stompjs/],
    },
  },
  resolve: {
    dedupe: ['sockjs-client'],
  },
});
