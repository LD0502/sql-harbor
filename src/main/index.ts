import { app, BrowserWindow, ipcMain } from 'electron';
import * as path from 'node:path';
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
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

// ---- 崩溃日志：写到 exe 旁边（最可靠的位置），同时写 userData ----
import { execPath } from 'node:process';
function findLogDir(): string {
  const candidates: string[] = [];
  try { candidates.push(path.join(path.dirname(execPath), 'logs')); } catch {}
  try { candidates.push(path.join(app.getPath('userData'), 'logs')); } catch {}
  for (const d of candidates) {
    try {
      if (!existsSync(d)) mkdirSync(d, { recursive: true });
      return d;
    } catch { /* 下一个 */ }
  }
  return path.join(process.cwd(), 'logs');
}
const LOG_DIR = findLogDir();
function log(msg: string): void {
  try {
    const line = `[${new Date().toISOString()}] ${msg}\n`;
    writeFileSync(path.join(LOG_DIR, 'main.log'), line, { flag: 'a' });
    process.stderr.write(line);
  } catch { /* 日志自己不能再抛 */ }
}
log('--- process boot ---');

process.on('uncaughtException', (err) => {
  log(`uncaughtException: ${err?.stack ?? err}`);
});
process.on('unhandledRejection', (reason) => {
  log(`unhandledRejection: ${(reason as Error)?.stack ?? reason}`);
});
app.on('render-process-gone', (_e, win, details) => {
  log(`render-process-gone reason=${details.reason} exitCode=${details.exitCode}`);
});
app.on('child-process-gone', (_e, details) => {
  log(`child-process-gone ${details.type} reason=${details.reason}`);
});

const isDev = !!process.env.VITE_DEV_SERVER_URL;
log(`=== SQL Harbor starting (dev=${isDev}) ===`);
log(`resourcesPath=${process.resourcesPath}`);
log(`appPath=${app.getAppPath()}`);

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
  log('createWindow: building BrowserWindow...');
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 940,
    minHeight: 620,
    title: 'SQL Harbor · 数据库学习工作台',
    show: process.env.SQLHARBOR_SCREENSHOT ? false : true,
    backgroundColor: '#1a1a2e',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  // 关键：窗口 ready 后强制显示（防止 loadFile 失败时窗口不出现）
  win.once('ready-to-show', () => {
    log('ready-to-show -> show + focus');
    win.show();
    win.focus();
  });

  win.webContents.on('did-fail-load', (_e, code, desc) => {
    log(`did-fail-load: code=${code} desc=${desc}`);
  });

  win.webContents.on('did-finish-load', () => {
    log('did-finish-load OK');
    // 预热沙箱（让 sql.js 在主进程加载 wasm）
    openDemoSandbox()
      .then(() => log('sandbox 预热 ✅'))
      .catch((e) => log('sandbox 预热 ❌: ' + (e?.stack ?? e)));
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

// 单实例锁：避免反复双击产生"无窗口的僵尸实例"互相占锁、用户以为打不开。
// 第二个实例启动时聚焦已有窗口；无头截图/测试模式（SQLHARBOR_SCREENSHOT）允许多实例。
const wantsLock = !process.env.SQLHARBOR_SCREENSHOT;
if (wantsLock && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  if (wantsLock) {
    app.on('second-instance', () => {
      const wins = BrowserWindow.getAllWindows();
      if (wins.length) {
        if (wins[0].isMinimized()) wins[0].restore();
        wins[0].focus();
      } else {
        createWindow();
      }
    });
  }

  app.whenReady().then(() => {
    log('whenReady: registering IPC...');
    registerIpc();
    log('whenReady: creating window...');
    createWindow();
    log('whenReady: window created OK');
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  log('window-all-closed -> app.quit()' + (process.platform !== 'darwin' ? ' (non-darwin)' : ''));
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', (e) => {
  log('before-quit fired');
});

app.on('will-quit', () => {
  log('will-quit');
});
