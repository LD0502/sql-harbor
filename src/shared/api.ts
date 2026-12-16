// SQL Harbor 的平台无关 API 契约：桌面端由 preload（IPC）实现，
// 网页端由 web/install.ts（浏览器 sql.js + 本地后端 fetch）实现。
// 视图层（renderer）只依赖这个接口，不感知底层。

import type {
  Exercise,
  ExerciseReport,
  ConnConfig,
  ConnTestResult,
  QueryResult,
  SchemaObject,
  RunResult,
  TableMeta,
  Dialect
} from './types';

export interface SqlHarborApi {
  sandbox: {
    openDemo(): Promise<{ ok: boolean }>;
    run(sql: string, dialect: Dialect): Promise<RunResult>;
    tables(): Promise<string[]>;
    describe(name: string): Promise<TableMeta | null>;
    reset(): Promise<{ ok: boolean; tables: string[] }>;
  };
  exercise: {
    run(ex: Exercise, userSql: string): Promise<ExerciseReport>;
  };
  conn: {
    test(cfg: ConnConfig): Promise<ConnTestResult>;
    query(cfg: ConnConfig, sql: string): Promise<QueryResult>;
    schemas(cfg: ConnConfig): Promise<SchemaObject[]>;
  };
}
