// 桌面端平台层：负责 sql.js 的 WASM 加载（Node 侧路径解析）与
// 演示沙箱单例；执行/判题逻辑全部来自 shared/engine（与网页端同一份）。

import initSqlJs, { Database } from 'sql.js';
import * as path from 'node:path';
import { existsSync } from 'node:fs';
import { resourcesDir, mainDir } from './paths';
import {
  openDemoDatabase,
  runInSandbox as sharedRunInSandbox,
  listTables as sharedListTables,
  describeTable as sharedDescribeTable,
  runExercise as sharedRunExercise
} from '../shared/engine';
import type { Exercise, ExerciseReport, RunResult, TableMeta, Dialect } from '../shared/types';

type SqlJsStatic = import('sql.js').SqlJsStatic;

let sqlJsPromise: Promise<SqlJsStatic> | null = null;

// 引用 index.ts 的 log（通过 exports 避免循环依赖）
function sandboxLog(msg: string): void {
  try {
    const { writeFileSync, existsSync, mkdirSync } = require('node:fs');
    const dir = path.join(path.dirname(require('node:process').execPath), 'logs');
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'main.log'), `[sandbox] ${msg}\n`, { flag: 'a' });
  } catch {}
}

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
  sandboxLog('wasm 候选路径:');
  for (const c of candidates) {
    const ok = existsSync(c);
    sandboxLog(`  ${ok ? '✅' : '❌'} ${c}`);
    if (ok) return c;
  }
  return candidates[0];
}

export async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    const wp = wasmPath();
    sandboxLog(`initSqlJs 调用，wasm=${wp}`);
    sqlJsPromise = initSqlJs({ locateFile: () => wp });
    sqlJsPromise.then(() => sandboxLog('initSqlJs ✅ 成功')).catch((e) => sandboxLog(`initSqlJs ❌ 失败: ${e?.stack ?? e}`));
  }
  return sqlJsPromise;
}

/** 演示沙箱（主进程内单例，内存 SQLite；网页版没有这一层，各标签页独立） */
export async function openDemoSandbox(): Promise<{ db: Database; info: { databases: string[]; tables: string[] } }> {
  const SQL = await getSqlJs();
  return openDemoDatabase(SQL);
}

export async function runInSandbox(db: Database, sql: string, dialect: Dialect): Promise<RunResult> {
  return sharedRunInSandbox(db, sql, dialect);
}

export async function listTables(db: Database): Promise<string[]> {
  return sharedListTables(db);
}

export async function describeTable(db: Database, name: string): Promise<TableMeta | null> {
  return sharedDescribeTable(db, name);
}

export async function runExercise(ex: Exercise, userSql: string): Promise<ExerciseReport> {
  const SQL = await getSqlJs();
  return sharedRunExercise(SQL, ex, userSql);
}
