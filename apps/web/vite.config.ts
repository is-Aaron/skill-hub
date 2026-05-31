import { resolve } from 'node:path';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const apiProxyTarget = process.env.API_PROXY_TARGET || 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    exclude: ['monaco-editor'],
  },
  build: {
    // Monaco is lazy-loaded from the Workspace editor; keep the warning threshold aligned to the audited editor core.
    chunkSizeWarningLimit: 3000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('monaco-editor/esm/vs/basic-languages')) return 'monaco-languages';
          if (id.includes('monaco-editor/esm/vs/editor')) return 'monaco-editor';
          if (id.includes('monaco-editor')) return 'monaco-core';
          return undefined;
        },
      },
    },
  },
  resolve: {
    alias: {
      '@skill-hub/shared': resolve(__dirname, '../../packages/shared/src/index.ts'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': apiProxyTarget,
    },
  },
});
