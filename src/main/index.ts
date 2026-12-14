import { app, BrowserWindow, ipcMain } from 'electron';
import * as path from 'node:path';
import { openDemoSandbox, runInSandbox, runExercise, describeTable, listTables } from './sandbox';
import { connTest, connQuery, connListSchemas } from './realdb';
import type {
  Exercise,
  ConnConfig,
  ConnTestResult,
  QueryResult,
  SchemaObject,
  RunResult,
  ExerciseReport,
  TableMeta,
  Dialect
} from '../shared/types';
import type { Database } from 'sql.js';

const isDev = !!process.env.VITE_DEV_SERVER_URL;

// 演示沙箱是进程内单例（内存 SQLite，应用重启即重置——学习场景天然合适）
let demoDb: Database | null = null;

async function withDemoDb<T>(fn: (db: Database) => Promise<T> | T): Promise<T> {
  if (!demoDb) {
    const s = await openDemoSandbox();
    demoDb = s.db;
  }
  return fn(demoDb);
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 940,
    minHeight: 620,
    title: 'SQL Harbor · 数据库学习工作台',
    show: process.env.SQLHARBOR_SCREENSHOT ? false : undefined,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  // hash 深链（无头截图 / 直接定位到某课某题）
  const startHash = process.env.SQLHARBOR_HASH;
  if (isDev) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL!);
    if (!process.env.SQLHARBOR_SCREENSHOT) win.webContents.openDevTools({ mode: 'detach' });
  } else {
    win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  }

  if (startHash) {
    win.webContents
      .executeJavaScript(`location.hash = '${startHash.replace(/^#/, '')}'; true`)
      .catch(() => {});
  }

  // 无头截图：SQLHARBOR_SCREENSHOT=/path/out.png 时，窗口就绪即截图并退出
  if (process.env.SQLHARBOR_SCREENSHOT) {
    win.webContents.once('did-finish-load', () => {
      // 留一拍让 React 渲染 + CodeMirror 初始化完成
      setTimeout(async () => {
        try {
          const shot = await win.webContents.capturePage();
          const { writeFileSync } = await import('node:fs');
          writeFileSync(process.env.SQLHARBOR_SCREENSHOT!, shot.toPNG());
          console.log('[screenshot] wrote ' + process.env.SQLHARBOR_SCREENSHOT);
          app.quit();
        } catch (e) {
          console.error('[screenshot] failed:', e);
          app.quit();
        }
      }, 1500);
    });
  }
  return win;
}

function registerIpc(): void {
  // ---- 沙箱 ----
  ipcMain.handle('sandbox:openDemo', async () => {
    await withDemoDb(() => {});
    return { ok: true };
  });

  ipcMain.handle(
    'sandbox:run',
    async (_e, payload: { sql: string; dialect: Dialect }): Promise<RunResult> => {
      return withDemoDb((db) => runInSandbox(db, payload.sql, payload.dialect));
    }
  );

  ipcMain.handle('sandbox:tables', async (): Promise<string[]> => {
    return withDemoDb((db) => listTables(db));
  });

  ipcMain.handle('sandbox:describe', async (_e, name: string): Promise<TableMeta | null> => {
    return withDemoDb((db) => describeTable(db, name));
  });

  ipcMain.handle('sandbox:reset', async () => {
    if (demoDb) demoDb.close();
    demoDb = null;
    const s = await openDemoSandbox();
    demoDb = s.db;
    return { ok: true, tables: listTables(demoDb) };
  });

  // ---- 练习 ----
  ipcMain.handle('exercise:run', async (_e, ex: Exercise, userSql: string): Promise<ExerciseReport> => {
    return runExercise(ex, userSql);
  });

  // ---- 真实数据库 ----
  ipcMain.handle('conn:test', async (_e, cfg: ConnConfig): Promise<ConnTestResult> => {
    return connTest(cfg);
  });

  ipcMain.handle('conn:query', async (_e, cfg: ConnConfig, sql: string): Promise<QueryResult> => {
    return connQuery(cfg, sql);
  });

  ipcMain.handle('conn:schemas', async (_e, cfg: ConnConfig): Promise<SchemaObject[]> => {
    return connListSchemas(cfg);
  });
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
