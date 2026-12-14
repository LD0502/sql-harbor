// sql.js 官方未随包发布 .d.ts（DefinitelyTyped 包可替代），这里给主进程用的最小声明。
declare module 'sql.js' {
  export interface QueryExecResult {
    columns: string[];
    values: unknown[][];
  }

  export interface Statement {
    bind(params?: unknown): boolean;
    step(): boolean;
    getAsObject(): Record<string, unknown>;
    get(): unknown[];
    reset(): void;
    free(): boolean;
  }

  export class Database {
    constructor(data?: ArrayLike<number> | Buffer | null);
    run(sql: string, params?: unknown): Database;
    exec(sql: string, params?: unknown): QueryExecResult[];
    prepare(sql: string, bindParams?: unknown): Statement;
    export(): Uint8Array;
    close(): void;
  }

  export interface SqlJsStatic {
    Database: typeof Database;
  }

  interface InitSqlJs extends SqlJsStatic {
    (config?: { locateFile?: (file: string) => string } & Record<string, unknown>): Promise<SqlJsStatic>;
  }

  const initSqlJs: InitSqlJs;
  export default initSqlJs;
}
