import { contextBridge, ipcRenderer } from 'electron';
import type { SqlHarborApi } from '../shared/api';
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
} from '../shared/types';

// 预加载层：只暴露最小、类型化的 API，渲染端拿不到 node / ipcRenderer 原物。
const api: SqlHarborApi = {
  sandbox: {
    openDemo(): Promise<{ ok: boolean }> {
      return ipcRenderer.invoke('sandbox:openDemo');
    },
    run(sql: string, dialect: Dialect): Promise<RunResult> {
      return ipcRenderer.invoke('sandbox:run', { sql, dialect });
    },
    tables(): Promise<string[]> {
      return ipcRenderer.invoke('sandbox:tables');
    },
    describe(name: string): Promise<TableMeta | null> {
      return ipcRenderer.invoke('sandbox:describe', name);
    },
    reset(): Promise<{ ok: boolean; tables: string[] }> {
      return ipcRenderer.invoke('sandbox:reset');
    }
  },
  exercise: {
    run(ex: Exercise, userSql: string): Promise<ExerciseReport> {
      return ipcRenderer.invoke('exercise:run', ex, userSql);
    }
  },
  conn: {
    test(cfg: ConnConfig): Promise<ConnTestResult> {
      return ipcRenderer.invoke('conn:test', cfg);
    },
    query(cfg: ConnConfig, sql: string): Promise<QueryResult> {
      return ipcRenderer.invoke('conn:query', cfg, sql);
    },
    schemas(cfg: ConnConfig): Promise<SchemaObject[]> {
      return ipcRenderer.invoke('conn:schemas', cfg);
    }
  }
};

contextBridge.exposeInMainWorld('sqlHarbor', api);

export type { SqlHarborApi } from '../shared/api';
