#!/usr/bin/env node
// SQL Harbor 网页版本地服务（零第三方依赖，只用 Node 内置模块）。
//
//   1. 静态分发 dist/web（先跑 npm run build:web 生成）
//   2. /api/conn/*  代理「连接真实数据库」到本机 Node 侧的 tedious / oracledb
//      （浏览器无法直接开数据库 socket，这一小块必须留在 Node）
//
// 用法:  node server.js        → http://127.0.0.1:5180
// 纯沙箱/练习其实不需要后端（sql.js 直接在浏览器跑），后端只为「连接真实数据库」页签服务；
// 没装 tedious/oracledb 时沙箱照样能用，DB 代理会返回友好错误。

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT) || 5180;
const HOST = process.env.HOST || '127.0.0.1';

// ---- 静态文件：dist/web ----
const STATIC_DIR = path.join(__dirname, 'dist', 'web');
// 网页版入口 HTML（vite 按输入文件名产出 dist/web/web.html）
const SPA_ENTRY = 'web.html';
if (!fs.existsSync(STATIC_DIR)) {
  console.error(`[server] 未找到 ${STATIC_DIR}，请先执行:  npm run build:web`);
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
};

// ---- DB 代理（realdb 由 tsc 编译到 dist/main，懒加载，缺依赖时给友好报错） ----
let realdbMod = null;
function getRealdb() {
  if (!realdbMod) {
    realdbMod = require(path.join(__dirname, 'dist', 'main', 'realdb.js'));
  }
  return realdbMod;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 1e6) reject(new Error('请求体过大'));
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('请求体不是合法 JSON'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const p = url.pathname;

  // ---------- /api/conn/* ----------
  if (p.startsWith('/api/conn/')) {
    const action = p.replace('/api/conn/', '');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    try {
      const body = await readBody(req);
      const rd = getRealdb();
      let out;
      if (action === 'test' || action === 'schemas') {
        out =
          action === 'test'
            ? await rd.connTest(body)
            : await rd.connListSchemas(body);
      } else if (action === 'query') {
        out = await rd.connQuery(body.cfg, body.sql);
      } else {
        res.writeHead(404, {});
        res.end(JSON.stringify({ error: `未知接口 /api/conn/${action}` }));
        return;
      }
      res.writeHead(200, {});
      res.end(JSON.stringify(out));
    } catch (e) {
      const msg = String((e && e.message) || e);
      const friendly =
        /Cannot find module 'tedious'|Cannot find module 'oracledb'/i.test(msg)
          ? 'DB 驱动未安装：请执行 npm i tedious oracledb 后再试（沙箱/练习不受影响）'
          : msg;
      res.writeHead(500, {});
      res.end(JSON.stringify({ error: friendly }));
    }
    return;
  }

  // ---------- 静态文件 ----------
  let file = p === '/' ? SPA_ENTRY : p.replace(/^\/+/, '');
  // hash 路由在浏览器里处理，这里只需静态文件；未知路径一律回 web.html（兜底 SPA）
  let filePath = path.normalize(path.join(STATIC_DIR, file));
  if (!filePath.startsWith(STATIC_DIR)) {
    res.writeHead(403, {});
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(STATIC_DIR, SPA_ENTRY);
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`\n  🌊 SQL Harbor 网页版已启动`);
  console.log(`  →  http://${HOST}:${PORT}\n`);
  console.log(`  · 沙箱 / 练习：纯浏览器离线可用（sql.js WASM）`);
  console.log(`  · 连接真实数据库：由本服务 /api/conn/* 代理（tedious / oracledb）\n`);
});
