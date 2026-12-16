// 把 sql.js 的浏览器版 WASM 复制到 Vite 的 public 目录（src/renderer/public），
// 构建时随站点根一起分发，供网页版在浏览器里加载 SQLite。
// 运行: node scripts/copy-web-wasm.mjs
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'sql.js', 'dist', 'sql-wasm-browser.wasm');
const destDir = join(root, 'src', 'renderer', 'public');
const dest = join(destDir, 'sql-wasm-browser.wasm');

if (!existsSync(src)) {
  console.error('[copy-web-wasm] 未找到 ' + src + '，请先执行 npm install');
  process.exit(1);
}
mkdirSync(destDir, { recursive: true });
copyFileSync(src, dest);
console.log('[copy-web-wasm] ' + src + ' -> ' + dest);
