// 真实数据库连接：SQL Server (tedious) 与 Oracle (oracledb thin)。
// 设计原则：
//  - 每个页面打开一个短连接，用完即断；不做长连接池（学习工具不需要）
//  - oracledb v6 默认 thin 模式，零安装；若环境只有 thick 模式依赖会给出明确报错
//  - 所有查询超时 30s，防止教学场景卡死 UI

import type { ConnConfig, ConnTestResult, QueryResult, SchemaObject } from '../shared/types';

const TIMEOUT_MS = 30_000;

async function withTimeout<T>(p: Promise<T>, ms = TIMEOUT_MS): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`操作超时（${ms / 1000}s）。目标数据库可能不可达或密码错误。`)), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    clearTimeout(timer!);
  }
}

// ---------- SQL Server (tedious) ----------
// tedious v18 API：new T.Request(sql, cb) + conn.execSqlBatch(req)
// 结果通过 req 事件收集：'columnMetadata' -> 列名，'row' -> 数据行，'done' -> 结束（rowCount）

interface TediousModule {
  Connection: new (cfg: unknown) => {
    connect(cb?: (err: Error | undefined) => void): void;
    close(cb?: () => void): void;
    execSqlBatch(req: TediousRequest): void;
  };
  Request: new (sql: string, cb: (err: Error | undefined, rowCount?: number) => void) => TediousRequest;
}
interface TediousRequest {
  on(event: 'columnMetadata', cb: (cols: { name: string }[]) => void): void;
  on(event: 'row', cb: (cols: Array<{ value: unknown }>) => void): void;
  on(event: 'error', cb: (err: Error) => void): void;
}

let tediousCjs: TediousModule | null = null;
function getTedious(): TediousModule {
  if (tediousCjs) return tediousCjs;
  const mod = require('tedious') as { default?: TediousModule } & TediousModule;
  tediousCjs = (mod as { default?: TediousModule }).default ?? (mod as TediousModule);
  return tediousCjs;
}

async function mssqlQuery(cfg: ConnConfig, sql: string): Promise<QueryResult> {
  const T = getTedious();
  const isPipe = cfg.instanceName && !cfg.port; // 命名实例走 Named Pipes，不需要 TCP 端口
  const connOpts: Record<string, unknown> = {
    database: cfg.database || 'master',
    encrypt: false,
    trustServerCertificate: true,
    appName: 'SQL-Harbor',
    connectTimeout: 15000,
    requestTimeout: 30000
  };
  if (isPipe) {
    connOpts.instanceName = cfg.instanceName; // 让 tedious 自动查 SPN/管道
  }
  const base: Record<string, unknown> = {
    server: cfg.server,
    options: connOpts
  };
  if (!isPipe && cfg.port) base.port = cfg.port;
  else if (!isPipe) base.port = 1433;

  // 认证：ntlm=Windows 身份验证，default=SQL 身份验证
  const authType = cfg.authType === 'ntlm' ? 'ntlm' : 'default';
  const authOpts: Record<string, unknown> = cfg.authType === 'ntlm'
    ? { domain: cfg.domain || '', userName: cfg.user || '', password: cfg.password || '' }
    : { userName: cfg.user || '', password: cfg.password || '' };

  const conn = new T.Connection({
    ...base,
    authentication: { type: authType, options: authOpts }
  } as unknown);

  try {
    await withTimeout(
      new Promise<void>((resolve, reject) =>
        conn.connect((err) => (err ? reject(err) : resolve()))
      )
    );
    const t0 = Date.now();
    const result = await withTimeout(
      new Promise<{ columns: string[]; rows: unknown[][]; rowCount: number }>((resolve, reject) => {
        const req = new T.Request(sql, (err, rowCount) => {
          if (err) reject(err);
          else resolve({ columns, rows, rowCount: rowCount ?? 0 });
        });
        let columns: string[] = [];
        let rows: unknown[][] = [];
        req.on('columnMetadata', (cols) => {
          columns = cols.map((c) => c.name);
        });
        req.on('row', (cols) => {
          rows.push(cols.map((c) => c.value));
        });
        conn.execSqlBatch(req);
      })
    );
    conn.close();
    const looksSelect = /^\s*(select|with)\b/i.test(sql);
    return {
      ok: true,
      rows: looksSelect ? result.rows : null,
      columns: looksSelect ? result.columns : null,
      affected: looksSelect ? 0 : result.rowCount,
      ms: Date.now() - t0
    };
  } catch (e) {
    try { conn.close(); } catch { /* noop */ }
    const msg = String(e instanceof Error ? e.message : e);
    const friendly =
      /ECONNREFUSED/i.test(msg)
        ? '连接被拒绝：请确认 SQL Server 在 ' + cfg.server + ':' + (cfg.port || 1433) + ' 且已启动'
        : /Login failed/i.test(msg)
          ? '登录失败：用户名或密码错误（注意：Windows 认证在 TCP 下需启用混合模式）'
          : msg;
    return { ok: false, error: friendly, rows: null, columns: null, affected: 0, ms: 0 };
  }
}

// ---------- Oracle (oracledb) ----------
// oracledb v6 thin 模式零安装；API 用 getConnection()（非 connect()）。

interface OraModule {
  getConnection(opts: unknown): Promise<OraConn> | OraConn;
}
type OraConn = {
  execute(sql: string): Promise<{ rows: unknown[][]; metaData: { name: string }[]; rowsAffected: number }>;
  close(): Promise<void> | void;
};

let oraCjs: OraModule | null = null;
function getOra(): OraModule {
  if (oraCjs) return oraCjs;
  const mod = require('oracledb') as OraModule;
  oraCjs = mod;
  return oraCjs;
}

async function oracleQuery(cfg: ConnConfig, sql: string): Promise<QueryResult> {
  const ora = getOra();
  let conn: OraConn | null = null;
  const t0 = Date.now();
  try {
    conn = await withTimeout(
      Promise.resolve(
        ora.getConnection({
          user: cfg.user,
          password: cfg.password,
          connectString:
            cfg.connectString ||
            `${cfg.server}:${cfg.port || 1521}/${cfg.database || 'ORCLCDB'}`
        })
      )
    );
    const r = await withTimeout(
      (conn as OraConn).execute(sql).then((res) => ({
        rows: (res.rows as unknown[][]) || [],
        columns: (res.metaData as { name: string }[]).map((m) => m.name),
        rowsAffected: res.rowsAffected
      }))
    );
    const looksSelect = /^\s*(select|with)\b/i.test(sql);
    await conn.close();
    return {
      ok: true,
      rows: looksSelect ? r.rows : null,
      columns: looksSelect ? r.columns : null,
      affected: looksSelect ? 0 : r.rowsAffected,
      ms: Date.now() - t0
    };
  } catch (e) {
    try {
      if (conn) await conn.close();
    } catch {
      /* noop */
    }
    const msg = String(e instanceof Error ? e.message : e);
    const friendly =
      /ORA-12170|NJS-011|timeout|timed out/i.test(msg)
        ? '连接超时：无法在 ' +
          (cfg.connectString || cfg.server + ':' + (cfg.port || 1521)) +
          ' 建立连接，请确认实例已启动且网络可达'
        : /ORA-01017/i.test(msg)
          ? '用户名或密码错误（ORA-01017）'
          : /NJS-999|NJS-026|thin/i.test(msg)
            ? 'oracledb thin 模式无法连接：请确认目标为 Oracle 18c 及以上；更老版本需安装 Instant Client 改走 thick 模式'
            : msg;
    return { ok: false, error: friendly, rows: null, columns: null, affected: 0, ms: Date.now() - t0 };
  }
}

// ---------- 对外 API（preload 调用） ----------

export async function connTest(cfg: ConnConfig): Promise<ConnTestResult> {
  if (cfg.kind === 'mssql') {
    const r = await mssqlQuery(cfg, 'select @@version as v');
    if (!r.ok) return { ok: false, message: r.error! };
    return { ok: true, message: '已连接 SQL Server', banner: String(r.rows?.[0]?.[0] ?? '') };
  }
  const r = await oracleQuery(cfg, 'select banner_full from v$version');
  if (!r.ok) return { ok: false, message: r.error! };
  return { ok: true, message: '已连接 Oracle', banner: String(r.rows?.[0]?.[0] ?? '') };
}

export async function connQuery(cfg: ConnConfig, sql: string): Promise<QueryResult> {
  return cfg.kind === 'mssql' ? mssqlQuery(cfg, sql) : oracleQuery(cfg, sql);
}

export async function connListSchemas(cfg: ConnConfig): Promise<SchemaObject[]> {
  if (cfg.kind === 'mssql') {
    const r = await mssqlQuery(
      cfg,
      "select type, name from sys.objects where type in ('U','V','P','FN','IF','TF') and schema_id = schema_id('dbo') order by type, name"
    );
    if (!r.ok) throw new Error(r.error);
    const kindOf = (t: string): SchemaObject['kind'] =>
      t === 'U' ? 'table' : t === 'V' ? 'view' : t === 'P' ? 'proc' : 'function';
    return (r.rows as string[][]).map((row) => ({
      kind: kindOf(row[0]),
      name: row[1],
      owner: 'dbo'
    }));
  }
  const r = await oracleQuery(
    cfg,
    "select object_type, object_name from user_objects where object_type in ('TABLE','VIEW','INDEX','PROCEDURE','FUNCTION') order by object_type, object_name"
  );
  if (!r.ok) throw new Error(r.error);
  const kindOf = (t: string): SchemaObject['kind'] =>
    t === 'TABLE'
      ? 'table'
      : t === 'VIEW'
        ? 'view'
        : t === 'INDEX'
          ? 'index'
          : t === 'PROCEDURE'
            ? 'proc'
            : 'function';
  return (r.rows as string[][]).map((row) => ({
    kind: kindOf(row[0]),
    name: row[1],
    owner: cfg.user.toUpperCase()
  }));
}
