// 主进程 <-> 渲染进程 之间传输的数据结构（渲染端也引用，放 shared 避免依赖 electron）。

export type Dialect = 'tsql' | 'oracle' | 'plsql';

export interface RunResult {
  ok: boolean;
  error?: string;
  // 方言转译提示（成功时也可能有，如 "TOP 已转译成 LIMIT"）
  notes?: string[];
  // DML/查询的结果行；DDL 时为 null。
  rows: unknown[][] | null;
  columns: string[] | null;
  // 本次可回滚语句数（练习场景用于提示）。
  affected: number;
}

export interface Exercise {
  id: string;
  dialect: Dialect;
  // 练习标题
  title: string;
  // 知识点说明（markdown，展示在练习页）
  brief: string;
  // 给学员看的任务描述
  task: string;
  // 预置在练习沙箱里的 seed SQL（在用户提交前先执行）
  seedSql: string;
  // 判题脚本（主进程内、在用户 SQL 执行完之后运行，针对当前数据库断言）
  checks: string[];
  // 展示在编辑器里的初始代码（通常是空或提示）
  starterSql: string;
  // 难度 1-5
  level: 1 | 2 | 3 | 4 | 5;
  // 期望答案（点"显示参考"时才给，渲染端本地持有，不经过 IPC）
  solution?: string;
  // 为 true 时不执行学员代码（PL/SQL 等结构判分题），只跑 match 检查
  noExecute?: boolean;
}

export interface ExerciseReport {
  passed: boolean;
  // 每条 check 的描述 + 是否通过，展示给学员
  results: { description: string; ok: boolean; detail?: string }[];
  // 用户 SQL 本身执行时的报错（有的话直接展示）
  userSqlError?: string;
  // 执行用户 SQL 后的影响行数
  affected?: number;
}

export interface TableMeta {
  name: string;
  columns: { name: string; type: string; notnull: 0 | 1; dflt_value: string | null; pk: number }[];
  sql: string;
}

export interface SandboxInfo {
  // 当前沙箱里能看到的库/表
  databases: string[];
  tables: string[];
}

export interface ConnConfig {
  kind: 'mssql' | 'oracle';
  server: string;
  port?: number;             // 命名实例走 Named Pipes 时不需要端口
  user: string;
  password: string;
  database?: string;
  // mssql 专用
  instanceName?: string;     // 命名实例（如 'SQLEXPRESS'），走 Named Pipes
  authType?: 'default' | 'ntlm'; // default=SQL 身份验证，ntlm=Windows 身份验证
  domain?: string;           // Windows 认证的域（本机登录可留空）
  // oracle 专用
  connectString?: string;
}

export interface ConnTestResult {
  ok: boolean;
  message: string;
  banner?: string;
}

export interface QueryResult {
  ok: boolean;
  error?: string;
  rows: unknown[][] | null;
  columns: string[] | null;
  affected: number;
  ms: number;
}

export interface SchemaObject {
  kind: 'table' | 'view' | 'index' | 'proc' | 'function';
  name: string;
  owner?: string;
}

export type ConnEvent =
  | { type: 'status'; connected: boolean; message?: string }
  | { type: 'close' };
