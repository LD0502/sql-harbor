// 把 sql.js 的 WASM 文件复制到 resources/，供打包与开发环境使用。
// 运行: node scripts/copy-wasm.mjs
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
const destDir = join(root, 'resources');
const dest = join(destDir, 'sql-wasm.wasm');

if (!existsSync(src)) {
  console.error('[copy-wasm] 未找到 ' + src + '，请先执行 npm install');
  process.exit(1);
}
mkdirSync(destDir, { recursive: true });
copyFileSync(src, dest);
console.log('[copy-wasm] ' + src + ' -> ' + dest);
