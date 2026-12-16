import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// 网页版构建：独立入口 web.html、独立产物 dist/web。
// base 用相对路径 './'：本地 server.js 与 GitHub Pages 子路径（/sql-harbor/）都能直接打开，
// WASM 加载路径随之自适应（install.ts 用 import.meta.env.BASE_URL 拼接）。
const here = resolve(fileURLToPath(new URL('.', import.meta.url)));

export default defineConfig({
  root: resolve(here, 'src/renderer'),
  base: './',
  plugins: [react()],
  build: {
    outDir: resolve(here, 'dist/web'),
    emptyOutDir: true,
    rollupOptions: {
      input: resolve(here, 'src/renderer/web.html')
    }
  },
  server: {
    port: 5174,
    strictPort: true,
    // web:dev 时「连接真实数据库」走 5180 的 server.js（/api/conn/*），这里代理过去
    proxy: {
      '/api': 'http://127.0.0.1:5180'
    }
  }
});
