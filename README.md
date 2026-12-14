# SQL Harbor · 数据库学习工作台

> 开源桌面版数据库学习工具：**零门槛上手 SQL Server、Oracle 与 PL/SQL**，
> 从建库建表到增删改查，边学边练，一用就会。

不需要装 SQL Server，不需要 Oracle 实例——练习环境做进桌面里：
内置**离线沙箱**（预置演示库 + 即时判题 + 参考答案）＋ **真实数据库连接**（学完随时验证）。

## 特性

- **学习路径**：6 课递进——SELECT → WHERE/聚合 → 建表增删改 → JOIN/子查询 → 方言差异速查 → PL/SQL
- **练习沙箱**：内存 SQLite（WASM）+ 方言转译层。`TOP`→`LIMIT`、`ISNULL/NVL`→`COALESCE`、`SYSDATE`、`ROWNUM`、`VARCHAR2/NUMBER` 类型映射等常见写法自动转译并**明示差异**
- **即时判题**：每条练习有可自动判分的断言（结果矩阵 / 行数 / 建表结构 / PL/SQL 结构检查），错在哪里一目了然
- **真实连接**：SQL Server（tedious，纯 JS）与 Oracle（oracledb thin 模式，18c+ 零安装 Instant Client），浏览对象 + 查询执行
- **100% 纯 JS 依赖**：`npm install` 即用，无原生模块、无需重编译

## 快速开始

```bash
npm install          # 国内网络若 electron 下载失败，先设置镜像再装：
#   Windows(cmd):  set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
#   bash/zsh:      export ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
npm start            # 构建并启动桌面应用
npm test             # 引擎冒烟测试（14 道练习全部自动判分）
npm run dev          # 开发模式（Vite HMR + Electron）
npm run typecheck    # 类型检查
npm run dist         # 打包安装程序（electron-builder，NSIS）
```

> 需要 Node 18+。首次启动自动加载 SQLite WASM（离线、秒级）。
> 全部依赖为纯 JS（无原生模块），`npm install` 一次即可。

## 目录结构

```
src/
├─ main/            主进程
│  ├─ index.ts      Electron 入口 + IPC 注册
│  ├─ sandbox.ts    练习沙箱引擎（sql.js）+ 判题
│  ├─ transpile.ts  方言转译层（T-SQL / Oracle / PL-SQL）
│  ├─ demoDb.ts     演示库 shop（employees/orders/customers...）
│  └─ realdb.ts     真实数据库连接（tedious / oracledb）
├─ preload/index.ts 类型化的 contextBridge API
├─ shared/
│  ├─ types.ts      主/渲染共享类型
│  └─ exercises.ts  课程与练习数据（内容主体，加题就在这里）
└─ renderer/src/    React UI（学习 / 练习 / 沙箱 / 连接 / 关于）
```

## 加一道新练习

编辑 `src/shared/exercises.ts`，按现有条目写：

```ts
{
  id: 'ex-xxx',            // 唯一 id
  dialect: 'oracle',       // tsql | oracle | plsql
  title: '...',
  brief: '知识点（markdown）',
  task: '任务描述',
  seedSql: '建练习数据的 SQL（可空）',
  checks: [                // 主进程判题 DSL
    'outEquals("期望行|期望行")',        // 重新执行学员那条 SELECT 并逐格比对
    'rows("select count(*) from t", "5")',
    'created("table", "products")',
    'column("table", "products", "price")',
    'match("(?i)FOR\\\\s+\\\\w+\\\\s+IN")'  // 结构判分（PL/SQL 题）
  ],
  starterSql: '编辑器初始内容',
  level: 3,
  solution: '参考答案（学员点"显示参考"才看到）',
  noExecute: true          // PL/SQL 等不能执行的题：只跑 match 检查
}
```

然后在 `CURRICULUM` 的对应课程 `exerciseIds` 里挂上，完事。

## 连接真实数据库

| 数据库 | 驱动 | 说明 |
| --- | --- | --- |
| SQL Server | tedious（纯 JS） | Express / LocalDB / Docker 均可；sa 需启用混合模式 |
| Oracle 18c+ | oracledb thin | 零安装；11g/12c 需 Instant Client（路线图） |

## 路线图

- 更多课程：索引、事务、视图、触发器、函数与存储过程
- PL/SQL 在线执行（解释器或对接本地实例）
- 自定义数据集 / 自动出题 / 成绩导出
- Oracle thick 模式（Instant Client）

## License

MIT — 随意用、随意改、随意发行。
