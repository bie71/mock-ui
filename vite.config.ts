import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  base: '/_ui/',
  plugins: [vue()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/_ui/api': {
        target: 'http://127.0.0.1:3002',
        changeOrigin: false,
      },
      '/_mock': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: false,
        rewrite: (p) => p.replace(/^\/_mock/, ''),
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
