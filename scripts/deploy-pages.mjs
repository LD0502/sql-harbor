// 部署网页版到 GitHub Pages（gh-pages 分支）：
//   1. npm run build:web 生成 dist/web
//   2. web.html 改名 index.html（Pages 根路径直接打开）
//   3. gh-pages 分支只保留这组静态文件，强制推送
// 注意：清空工作区时保留 .git / node_modules（gitignored，切分支不会自动恢复）。
// 用法: node scripts/deploy-pages.mjs
import { execSync } from 'node:child_process';
import { cpSync, rmSync, renameSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const distWeb = join(root, 'dist', 'web');

// 显示输出
const sh = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' });
// 读取输出
const shOut = (cmd) => execSync(cmd, { cwd: root, stdio: 'pipe' }).toString().trim();

console.log('[deploy-pages] 1/4 构建 dist/web ...');
sh('npm run build:web');

if (!existsSync(join(distWeb, 'web.html'))) {
  console.error('[deploy-pages] 未生成 dist/web/web.html，构建失败？');
  process.exit(1);
}
renameSync(join(distWeb, 'web.html'), join(distWeb, 'index.html'));

// 先拷到**仓库外**暂存（下面要清空工作区，不能从 dist/ 里拷——它会被删；
// 暂存目录也不能建在仓库根目录内，否则"清空工作区"会把暂存目录自己删掉）
const staging = join(tmpdir(), 'sql-harbor-pages-stage');
if (existsSync(staging)) rmSync(staging, { recursive: true, force: true });
cpSync(distWeb, staging, { recursive: true });

console.log('[deploy-pages] 2/4 切换 gh-pages 分支并清空工作区 ...');
const onGhPages = shOut('git rev-parse --abbrev-ref HEAD') === 'gh-pages';
if (!onGhPages) sh('git checkout -B gh-pages');
// 保留 .git（分支数据）与 node_modules（gitignored，删了要重装很久）
const keep = new Set(['.git', 'node_modules']);
for (const entry of shOut('ls -A1').split('\n').map((s) => s.trim()).filter(Boolean)) {
  if (keep.has(entry)) continue;
  rmSync(join(root, entry), { recursive: true, force: true });
}

console.log('[deploy-pages] 3/4 拷入静态文件并提交 ...');
cpSync(staging, root, { recursive: true });
rmSync(staging, { recursive: true, force: true });
writeFileSync(
  join(root, 'README.md'),
  [
    '# SQL Harbor · 网页版（GitHub Pages）',
    '',
    '本分支为纯静态部署产物（`npm run build:web` 生成）。',
    '- 沙箱 / 练习：纯浏览器离线运行（sql.js WASM）',
    '- 连接真实数据库：需在本机 `node server.js` 启动轻量后端',
    '',
    '源码见 main 分支：[LD0502/sql-harbor](https://github.com/LD0502/sql-harbor)',
    ''
  ].join('\n')
);
sh('git add -A');
sh(
  'git commit -m "chore(pages): 静态部署产物 ' +
    new Date().toISOString().slice(0, 10) +
    '" -m "Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"'
);

console.log('[deploy-pages] 4/4 推送 gh-pages ...');
sh('git push --force origin gh-pages');

if (!onGhPages) sh('git checkout main');
console.log('\n[deploy-pages] ✅ 完成：https://ld0502.github.io/sql-harbor/');
