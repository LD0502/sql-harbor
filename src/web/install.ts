// 网页版平台层：在浏览器里构造与桌面端 preload 完全同形的 window.sqlHarbor。
//  - 沙箱 / 练习：sql.js（WASM SQLite）直接在页面内存里跑，离线、无需任何后端。
//  - 真实连接：转发到本地轻量后端 /api/conn/*（浏览器不能直接开数据库 socket）。
//
// 该模块只在"没有桌面 preload"的网页环境生效：桌面 Electron 里 preload 已在
// 主脚本之前注入了 window.sqlHarbor，此处的 guard 会直接跳过，互不干扰。

import initSqlJs from 'sql.js';
import type { SqlJsStatic, Database } from 'sql.js';
import {
  openDemoDatabase,
  runInSandbox,
  listTables,
  describeTable,
  runExercise
} from '../shared/engine';
import type {
  Dialect,
  Exercise,
  ExerciseReport,
  ConnConfig,
  ConnTestResult,
  QueryResult,
  SchemaObject,
  TableMeta,
  RunResult
} from '../shared/types';
import type { SqlHarborApi } from '../shared/api';

// ---- sql.js（浏览器版）懒加载 ----
let sql: Promise<SqlJsStatic> | null = null;
function getSqlJs(): Promise<SqlJsStatic> {
  if (!sql) {
    // 浏览器版 WASM 由 Vite 从 public/ 复制到站点根，随页面静态分发。
    const wasmUrl = `${import.meta.env.BASE_URL}sql-wasm-browser.wasm`;
    sql = initSqlJs({ locateFile: () => wasmUrl });
  }
  return sql;
}

// 每个标签页一个演示沙箱（内存 SQLite，刷新即重置——学习场景天然合适）。
let demoDb: Database | null = null;
async function withDemoDb<T>(fn: (db: Database) => T): Promise<T> {
  if (!demoDb) {
    const S = await getSqlJs();
    demoDb = openDemoDatabase(S).db;
  }
  return fn(demoDb);
}

// ---- 真实数据库：转发到本地后端 ----
async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error('无法连接本地后端：请先启动 node server.js（纯沙箱/练习可照常使用）。');
  }
  if (!res.ok) {
    let msg = `后端请求失败（HTTP ${res.status}）`;
    try {
      const j = (await res.json()) as { error?: string; message?: string };
      msg = j.error || j.message || msg;
    } catch {
      /* 保持默认 */
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

const api: SqlHarborApi = {
  sandbox: {
    openDemo() {
      return withDemoDb(() => ({ ok: true }));
    },
    run(sqlText: string, dialect: Dialect): Promise<RunResult> {
      return withDemoDb((db) => runInSandbox(db, sqlText, dialect));
    },
    tables(): Promise<string[]> {
      return withDemoDb((db) => listTables(db));
    },
    describe(name: string): Promise<TableMeta | null> {
      return withDemoDb((db) => describeTable(db, name));
    },
    reset(): Promise<{ ok: boolean; tables: string[] }> {
      // 关闭旧库、重开（重新 seed 演示数据）
      return getSqlJs().then((S) => {
        if (demoDb) demoDb.close();
        demoDb = openDemoDatabase(S).db;
        return { ok: true, tables: listTables(demoDb) };
      });
    }
  },
  exercise: {
    run(ex: Exercise, userSql: string): Promise<ExerciseReport> {
      return getSqlJs().then((S) => runExercise(S, ex, userSql));
    }
  },
  conn: {
    test(cfg: ConnConfig): Promise<ConnTestResult> {
      return post<ConnTestResult>('/api/conn/test', cfg);
    },
    query(cfg: ConnConfig, sqlText: string): Promise<QueryResult> {
      return post<QueryResult>('/api/conn/query', { cfg, sql: sqlText });
    },
    schemas(cfg: ConnConfig): Promise<SchemaObject[]> {
      return post<SchemaObject[]>('/api/conn/schemas', cfg);
    }
  }
};

/** 仅当桌面 preload 尚未注入 window.sqlHarbor 时（即纯网页环境）安装。 */
export function installWebApi(): void {
  if (!(window as { sqlHarbor?: unknown }).sqlHarbor) {
    (window as { sqlHarbor?: SqlHarborApi }).sqlHarbor = api;
  }
}
