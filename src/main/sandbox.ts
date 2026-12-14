// 练习沙箱：内存 SQLite（sql.js / WASM），零安装、可重置、无网络。
// 学员写 T-SQL / Oracle 风格语句时，先经 transpile() 转译再执行，
// 判题（checks）也在同一数据库里跑——练习环境 100% 离线、秒级响应。

import initSqlJs, { Database } from 'sql.js';
import * as path from 'node:path';
import { existsSync } from 'node:fs';
import { resourcesDir, mainDir } from './paths';
import { transpile, splitStatements, isDdl } from './transpile';
import { DEMO_DB, DEMO_SEED } from './demoDb';
import type { Exercise, ExerciseReport, RunResult, TableMeta, Dialect } from '../shared/types';

type SqlJsStatic = import('sql.js').SqlJsStatic;

let sqlJsPromise: Promise<SqlJsStatic> | null = null;

function wasmPath(): string {
  // 按优先级找 WASM：
  //  1. 打包 extraResources（resources/sql-wasm.wasm，to 字段直落 resources 根）
  //  2. 开发/项目根 resources/
  //  3. asar 内自带 node_modules（双保险）
  //  4. 进程 cwd 的 node_modules（纯 Node 冒烟测试兜底）
  const candidates = [
    path.join(resourcesDir(), 'sql-wasm.wasm'),
    path.join(process.cwd(), 'resources', 'sql-wasm.wasm'),
    path.join(mainDir(), '..', '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm')
  ];
  for (const c of candidates) if (existsSync(c)) return c;
  return candidates[0];
}

export async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    sqlJsPromise = initSqlJs({ locateFile: () => wasmPath() });
  }
  return sqlJsPromise;
}

interface SandboxInfoLike {
  databases: string[];
  tables: string[];
}

/**
 * 建一个"演示库"沙箱：预置 shop 数据库的表和数据。
 * 用于"自由练习 / 查询编辑器"场景。
 */
export async function openDemoSandbox(): Promise<{ db: Database; info: SandboxInfoLike }> {
  const SQL = await getSqlJs();
  const db = new SQL.Database();
  await runAll(db, DEMO_SEED);
  return { db, info: sandboxInfo(db) };
}

async function runAll(db: Database, seedSql: string): Promise<void> {
  for (const stmt of splitStatements(seedSql)) {
    try {
      db.exec(stmt);
    } catch {
      // seed 里某条失败不影响整体（教学数据保持幂等：先 drop 再 create）
    }
  }
}

export function sandboxInfo(db: Database): SandboxInfoLike {
  const res = db.exec(
    "SELECT name FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name"
  );
  const tables = res[0]?.values.map((r) => String(r[0])) ?? [];
  return { databases: [DEMO_DB], tables };
}

export function listTables(db: Database): string[] {
  const res = db.exec(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  );
  return res[0]?.values.map((r) => String(r[0])) ?? [];
}

export function describeTable(db: Database, name: string): TableMeta | null {
  if (!IDENT_RE.test(name)) return null;
  const res = db.exec(
    `SELECT name, sql FROM sqlite_master WHERE type IN ('table','view') AND name = ?`,
    [name]
  );
  if (!res[0]?.values.length) return null;
  const pr = db.exec(`PRAGMA table_info('${name.replace(/'/g, "''")}')`);
  const cols =
    pr[0]?.values.map((r) => ({
      name: String(r[1]),
      type: String(r[2]),
      notnull: (r[3] as unknown) === 1 ? (1 as const) : (0 as const),
      dflt_value: r[4] == null ? null : String(r[4]),
      pk: Number(r[5])
    })) ?? [];
  return {
    name,
    columns: cols,
    sql: String(res[0].values[0][1])
  };
}

const IDENT_RE = /^[A-Za-z_][\w$]*$/;

/**
 * 在演示沙箱上执行一段 SQL（查询编辑器场景）。
 * 多条语句依次执行，取最后一个有结果集的语句作为展示结果。
 */
export async function runInSandbox(db: Database, sql: string, dialect: Dialect): Promise<RunResult> {
  const stmts = splitStatements(sql);
  let lastOut: RunResult = { ok: true, rows: null, columns: null, affected: 0 };
  let notes: string[] = [];
  for (const s of stmts) {
    const t = transpile(s, dialect);
    notes = [...notes, ...t.notes];
    let r: RunResult;
    try {
      const res = db.exec(t.sql);
      const seg = res[res.length - 1];
      r =
        seg && seg.columns.length
          ? { ok: true, rows: seg.values, columns: seg.columns, affected: 0 }
          : { ok: true, rows: null, columns: null, affected: res.length };
    } catch (e) {
      r = {
        ok: false,
        error: String(e instanceof Error ? e.message : e) + '\n（方言提示：' + (t.notes.join('；') || '无转译') + '）',
        rows: null,
        columns: null,
        affected: 0
      };
      return r; // 出错即停，交给学员看
    }
    lastOut = r;
    if (lastOut.rows) break; // 取到结果集就停
  }
  if (notes.length) lastOut.notes = notes;
  return lastOut;
}

/**
 * 执行一道练习：reset 数据 → 跑用户 SQL（事务内，可回滚）→ 跑 checks 判题。
 */
export async function runExercise(
  ex: Exercise,
  userSql: string
): Promise<ExerciseReport> {
  const SQL = await getSqlJs();
  const db: Database = new SQL.Database();

  // 1. seed（建库建表类练习的 seed 可能是空字符串）
  try {
    for (const s of splitStatements(ex.seedSql)) {
      db.exec(s);
    }
  } catch (e) {
    return { passed: false, results: [], userSqlError: '练习环境初始化失败: ' + String(e instanceof Error ? e.message : e) };
  }

  // 2. 用户 SQL（转译后执行；DDL 题允许 CREATE/DROP/ALTER；noExecute 题（如 PL/SQL）跳过）
  let userSqlError: string | undefined;
  let affected = 0;
  if (!ex.noExecute) {
    try {
      for (const s of splitStatements(userSql)) {
        const t = transpile(s, ex.dialect);
        // 方言提示随判题结果一起回传给 UI
        if (t.notes.length) userSqlError = (userSqlError ?? '') + '※ 转译提示: ' + t.notes.join('；') + '\n';
        if (!isDdl(s) && !/^\s*select\b/i.test(s)) {
          // 非 DDL 非查询走事务保护（练习允许试错）
          db.exec('BEGIN');
          try {
            const r = db.exec(t.sql);
            affected += r.length;
            db.exec('COMMIT');
          } catch (e2) {
            db.exec('ROLLBACK');
            throw e2;
          }
          continue;
        }
        db.exec(t.sql);
        affected++;
      }
    } catch (e) {
      userSqlError =
        (userSqlError ?? '') + 'SQL 执行出错: ' + String(e instanceof Error ? e.message : e);
    }
  }

  // 3. 判题
  const results: ExerciseReport['results'] = [];
  let allOk = !userSqlError?.includes('SQL 执行出错');
  for (const check of ex.checks) {
    const parsed = parseCheck(check, userSql, ex.dialect);
    if (!parsed) {
      results.push({ description: check, ok: false, detail: 'check 配置错误' });
      allOk = false;
      continue;
    }
    try {
      const r = db.exec(parsed.sql);
      const full = (r[0]?.values ?? []) as unknown[][];
      const val = full[0]?.[0];
      const ok = parsed.assert(val, full);
      results.push({
        description: parsed.description,
        ok,
        detail: ok
          ? undefined
          : `期望 ${parsed.expectedDesc}，实际：${full.length ? full.map((row) => row.map(String).join(' | ')).join(' / ') : '（空结果）'}`
      });
      if (!ok) allOk = false;
    } catch (e) {
      results.push({ description: parsed.description, ok: false, detail: String(e instanceof Error ? e.message : e) });
      allOk = false;
    }
  }

  db.close();
  return {
    passed: allOk && !userSqlError?.includes('SQL 执行出错'),
    results,
    userSqlError: userSqlError || undefined,
    affected
  };
}

interface ParsedCheck {
  description: string;
  sql: string;
  expectedDesc: string;
  // scalar：只取第一列第一值；matrix：对比完整结果集
  kind: 'scalar' | 'matrix';
  assert: (val: unknown, full: unknown[][]) => boolean;
}

/**
 * check 的 DSL（写在练习配置里，主进程执行）：
 *   rows("select count(*) from users where city='北京'", 2)
 *   outEquals("name|qty", "2,3|5,1")      断言学员提交那条 SELECT 的输出（行用|分、列用,分）
 *   created("table", "customers")
 *   column("table", "orders", "amount")
 */
function parseCheck(check: string, userSql: string, dialect: Dialect): ParsedCheck | null {
  // outEquals("期望值矩阵(行|列,分)")：断言学员提交那条 SELECT 的输出矩阵
  // rows("sql", n)：断言任意查询的行数
  // created("table", "x")：断言建表成功
  // column("table", "t", "c")：断言表有某列
  // match("正则")：结构判分（PL/SQL 等不能执行的语句用）
  const m = check.match(/^(\w+)\s*\((.*)\)\s*$/);
  if (!m) return { description: check, sql: 'select 1', expectedDesc: check, kind: 'scalar', assert: () => true };
  const fn = m[1];
  const args = parseArgs(m[2]);

  if (fn === 'match') {
    const raw = args[0] ?? '';
    // JS 正则不支持行内 (?i) 标志：剥离前缀 (?i)/(?ims)，转成正则构造的 flags
    const flagM = raw.match(/^\(\?([ims]+)\)/);
    const flags = flagM ? flagM[1] : '';
    const body = flagM ? raw.slice(flagM[0].length) : raw;
    let re: RegExp | null = null;
    try {
      re = new RegExp(body, flags);
    } catch {
      re = null;
    }
    return {
      description: `代码应包含结构：${body.replace(/\s+/g, ' ')}`,
      sql: 'select 1',
      expectedDesc: raw,
      kind: 'scalar',
      assert: () => (re ? re.test(userSql) : false)
    };
  }

  if (fn === 'outEquals') {
    const expected = args[0] ?? '';
    const expectedRows = expected
      .split('|')
      .filter((s) => s.trim() !== '')
      .map((s) => s.split(',').map((c) => c.trim()));
    // 取学员提交的第一条 SELECT（按练习方言转译后）
    const sel =
      splitStatements(userSql).find((s) => /^\s*select\b/i.test(s)) ??
      userSql.trim();
    const t = transpile(sel, dialect);
    return {
      description: `查询结果应等于：${expectedRows.map((r) => r.join(' | ')).join(' / ')}`,
      sql: t.sql,
      expectedDesc: expected,
      kind: 'matrix',
      assert: (_v, full) => {
        if (full.length !== expectedRows.length) return false;
        for (let i = 0; i < expectedRows.length; i++) {
          for (let j = 0; j < expectedRows[i].length; j++) {
            const got = full[i]?.[j];
            const want = expectedRows[i][j];
            if (String(got ?? '') !== want) return false;
          }
        }
        return true;
      }
    };
  }

  if (fn === 'rows') {
    const [sql, expected] = args;
    const expNum = Number(expected);
    return {
      description: `行数应为 ${expected}`,
      sql,
      expectedDesc: `行数=${expected}`,
      kind: 'scalar',
      assert: (v) => Number(v) === expNum
    };
  }

  if (fn === 'created') {
    const [kind, name] = args;
    return {
      description: `应已创建${kind === 'table' ? '表' : kind} ${name}`,
      sql: `select count(*) from sqlite_master where type='${kind === 'table' ? 'table' : kind}' and name='${name}'`,
      expectedDesc: `存在 ${name}`,
      kind: 'scalar',
      assert: (v) => Number(v) > 0
    };
  }

  if (fn === 'column') {
    const [, table, col] = args;
    return {
      description: `表 ${table} 应有列 ${col}`,
      sql: `select count(*) from pragma_table_info('${table}') where name='${col}'`,
      expectedDesc: `列 ${col}`,
      kind: 'scalar',
      assert: (v) => Number(v) > 0
    };
  }

  return null;
}

function parseArgs(raw: string): string[] {
  const args: string[] = [];
  let cur = '';
  let inStr = false;
  for (const ch of raw) {
    if (ch === '"' && (cur.endsWith('\\') || true)) {
      // 简单双引号字符串解析
      if (!inStr && !cur.endsWith('\\')) inStr = true;
      else if (inStr && cur.endsWith('\\')) {
        cur = cur.slice(0, -1) + '"';
      } else inStr = false;
      continue;
    }
    if (ch === ',' && !inStr) {
      args.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) args.push(cur.trim());
  return args;
}
