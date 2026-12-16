// 部署网页版到 GitHub Pages（gh-pages 分支）：
//   1. npm run build:web 生成 dist/web
//   2. web.html 改名 index.html（Pages 根路径直接打开）
//   3. 整支 gh-pages 只保留这组静态文件，强制推送
// 用法: node scripts/deploy-pages.mjs
import { execSync } from 'node:child_process';
import { cpSync, rmSync, mkdirSync, renameSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const distWeb = join(root, 'dist', 'web');

const sh = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' });

console.log('[deploy-pages] 1/4 构建 dist/web ...');
sh('npm run build:web');

if (!existsSync(join(distWeb, 'web.html'))) {
  console.error('[deploy-pages] 未生成 dist/web/web.html，构建失败？');
  process.exit(1);
}
renameSync(join(distWeb, 'web.html'), join(distWeb, 'index.html'));

console.log('[deploy-pages] 2/4 切换 gh-pages 分支并清空 ...');
const onGhPages = sh('git rev-parse --abbrev-ref HEAD').toString().trim() === 'gh-pages';
if (!onGhPages) sh('git checkout -B gh-pages');
// 清掉旧内容（保留 .git）
for (const entry of execSync('ls -A').toString().split('\n').map((s) => s.trim())) {
  if (!entry || entry === '.git') continue;
  rmSync(join(root, entry), { recursive: true, force: true });
}

console.log('[deploy-pages] 3/4 拷入静态文件 ...');
cpSync(distWeb, root, { recursive: true });
const readme = [
  '# SQL Harbor · 网页版（GitHub Pages）',
  '',
  '本分支为纯静态部署产物（`npm run build:web` 生成）。',
  '- 沙箱 / 练习：纯浏览器离线运行（sql.js WASM）',
  '- 连接真实数据库：需在本机 `node server.js` 启动轻量后端',
  '',
  '源码见 main 分支：[LD0502/sql-harbor](https://github.com/LD0502/sql-harbor)',
  ''
].join('\n');
execSync('echo "x"', { stdio: 'ignore' }); // noop 保持 shell 可用
const fs = await import('node:fs');
fs.writeFileSync(join(root, 'README.md'), readme);

sh('git add -A');
sh(
  `git commit -m "chore(pages): 静态部署产物 ${new Date().toISOString().slice(0, 10)}\n\nCo-Authored-By: Claude Opus 5 <noreply@anthropic.com>"`
);

console.log('[deploy-pages] 4/4 推送 gh-pages ...');
sh('git push --force origin gh-pages');

if (!onGhPages) sh('git checkout main');
console.log('\n[deploy-pages] ✅ 完成。在 GitHub 仓库 Settings → Pages 选择分支 gh-pages (/ root)，站点即生效：');
console.log('   https://ld0502.github.io/sql-harbor/');
