import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
const buildOutDir = process.env.STORY_BRIDGE_BUILD_DIR || 'dist';

export default defineConfig({
  plugins: [react()],
  // iris5.html: the IRIS 5 trial site's own page, without Story Bridge's screens (server/iris5/demo.js serves it).
  build: { outDir: buildOutDir, rollupOptions: { input: { index: fileURLToPath(new URL('index.html', import.meta.url)), iris5: fileURLToPath(new URL('iris5.html', import.meta.url)) } } },
  server: {
    host: process.env.HOST || '127.0.0.1',
    proxy: { '/api': process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:3000' },
  },
});
