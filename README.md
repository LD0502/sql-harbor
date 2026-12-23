# SQL Harbor · 数据库学习工作台

> 开源数据库学习工具（**桌面版 + 网页版**）：**零门槛上手 SQL Server 与 Oracle**，
> 从建库建表到增删改查，边学边练，一用就会。

不需要装 SQL Server，不需要 Oracle 实例——练习环境内置**离线沙箱**
（预置演示库 + 即时判题 + 参考答案）＋ **真实数据库连接**（学完随时验证）。

## 特性

- **学习路径**：5 课递进——SELECT → WHERE/聚合 → 建表增删改 → JOIN/子查询 → 方言差异速查 → 连真库 → 教务系统 27 题
- **练习沙箱**：内存 SQLite（sql.js / WASM）+ 方言转译层。`TOP`→`LIMIT`、`ISNULL/NVL`→`COALESCE`、`SYSDATE`、`ROWNUM`、`VARCHAR2/NUMBER` 类型映射等常见写法自动转译并**明示差异**
- **即时判题**：每条练习有可自动判分的断言（结果矩阵 / 行数 / 建表结构 / 正则结构检查），错在哪里一目了然
- **真实连接**：SQL Server（tedious，纯 JS）与 Oracle（oracledb thin 模式，19c 零安装 Instant Client），浏览对象 + 查询执行
- **网页版**：纯浏览器跑沙箱与练习（零 CPU 常驻、零安装）；「连接真实数据库」由一个轻量本地后端代理
- **响应式界面**：同一套代码跑桌面（Electron）/ 网页，自动适配 Web 端、平板端、手机端（手机侧栏收进顶栏抽屉）
- **100% 纯 JS 依赖**：`npm install` 即用，无原生模块、无需重编译

## 快速开始

```bash
npm install          # 国内网络若 electron 下载失败，先设置镜像再装：
#   Windows(cmd):  set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
#   bash/zsh:      export ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/

# —— 桌面版 ——
npm start            # 构建并启动桌面应用（Electron）
npm test             # 引擎冒烟测试（练习全部自动判分）
npm run dev          # 开发模式（Vite HMR + Electron）
npm run dist         # 打包安装程序（electron-builder，NSIS）

# —— 网页版 ——
npm run build:web    # 构建 dist/web（静态文件）+ 编译后端用的 dist/main/realdb.js
npm run web          # 本地服务：http://127.0.0.1:5180（PORT=xxxx 可改端口）

npm run typecheck    # 类型检查（main / preload / renderer 三份）
```

> 需要 Node 18+。首次启动自动加载 SQLite WASM（离线、秒级）。
> 全部依赖为纯 JS（无原生模块），`npm install` 一次即可。

### 网页版怎么用

```bash
npm run build:web && npm run web
# → 浏览器打开 http://127.0.0.1:5180
```

- **沙箱 / 练习**：sql.js 直接在浏览器内存里跑，**完全离线**，不依赖任何后端。
  每个标签页一个独立演示库，刷新即重置（学习场景天然合适）。
- **连接真实数据库**：浏览器不能直接开数据库 socket，由 `server.js` 的
  `/api/conn/*` 转发给本机的 `tedious` / `oracledb`。没启动 `server.js` 时该页签
  会给出「请先启动本地后端」的提示，其余功能不受影响。
- **部署**：`dist/web` 是纯静态文件，扔到任意静态托管即可；
  需要真库连接时另起一个 `node server.js`（把 `dist/main` 和 `dist/shared` 的
  `realdb.js` 一并带上，或直接用完整目录）。

## 目录结构

```
src/
├─ main/            桌面主进程
│  ├─ index.ts      Electron 入口 + IPC 注册
│  ├─ sandbox.ts    sql.js 的 Node 侧平台层（WASM 加载 + 演示沙箱单例）
│  ├─ realdb.ts     真实数据库连接（tedious / oracledb）
│  └─ paths.ts      开发/打包路径
├─ preload/index.ts 类型化的 contextBridge API（实现 shared/api.ts 契约）
├─ shared/          桌面 / 网页共用的平台无关层
│  ├─ api.ts        window.sqlHarbor 的 API 契约（preload 与 web 各自实现）
│  ├─ engine.ts     沙箱执行 + 判题引擎（sql.js 无关，纯函数）
│  ├─ transpile.ts  方言转译层（T-SQL / Oracle）
│  ├─ demoDb.ts     演示库 shop（employees/orders/customers...）
│  ├─ types.ts      主/渲染共享类型
│  └─ exercises.ts  课程与练习数据（内容主体，加题就在这里）
├─ web/install.ts   网页版平台层：浏览器内构造 window.sqlHarbor（sql.js + 后端 fetch）
└─ renderer/src/    React UI（学习 / 练习 / 沙箱 / 连接 / 关于）
server.js            网页版本地服务：静态分发 + /api/conn/* 真库代理（零依赖）
```

> 判题/转译逻辑只有一份（`shared/engine.ts`），桌面主进程与网页浏览器跑的是同一份代码，
> 行为一致；平台差异（WASM 加载、真库连接）留在各自平台层。

## 加一道新练习

编辑 `src/shared/exercises.ts`，按现有条目写：

```ts
{
  id: 'ex-xxx',            // 唯一 id
  dialect: 'oracle',       // tsql | oracle
  title: '...',
  brief: '知识点（markdown）',
  task: '任务描述',
  seedSql: '建练习数据的 SQL（可空）',
  checks: [                // 主进程判题 DSL
    'outEquals("期望行|期望行")',        // 重新执行学员那条 SELECT 并逐格比对
    'rows("select count(*) from t", "5")',
    'created("table", "products")',
    'column("table", "products", "price")',
    'match("(?i)FOR\\\\s+\\\\w+\\\\s+IN")'  // 结构判分（不能直接执行的语句）
  ],
  starterSql: '编辑器初始内容',
  level: 3,
  solution: '参考答案（学员点"显示参考"才看到）',
  noExecute: true          // 不能执行学员代码的题：只跑 match 检查
}
```

然后在 `CURRICULUM` 的对应课程 `exerciseIds` 里挂上，完事。

## 连接真实数据库

| 数据库 | 驱动 | 说明 |
| --- | --- | --- |
| SQL Server | tedious（纯 JS） | Express / LocalDB / Docker 均可；sa 需启用混合模式 |
| Oracle 19c | oracledb thin | 零安装；11g/12c 需 Instant Client（路线图） |

## 路线图

- 更多课程：索引、事务、视图、触发器、函数与存储过程
- 自定义数据集 / 自动出题 / 成绩导出
- Oracle thick 模式（Instant Client）

## License

MIT — 随意用、随意改、随意发行。
