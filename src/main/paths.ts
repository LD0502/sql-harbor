// 开发/打包环境路径统一处理。
// 不 import electron（保持主进程引擎可脱离 Electron 做纯 Node 冒烟测试）。
import * as path from 'node:path';

// 是否打包后的运行时（Electron 会注入 resourcesPath；纯 Node 冒烟测试没有它）
export function isAppMode(): boolean {
  return typeof (process as unknown as { resourcesPath?: string }).resourcesPath === 'string';
}

/** resources/ 目录：
 *  - 打包：Electron 注入的 process.resourcesPath（win-unpacked/resources，extraResources 落地处）
 *  - 开发：项目根 resources/（scripts/copy-wasm.mjs 复制） */
export function resourcesDir(): string {
  const rp = (process as unknown as { resourcesPath?: string }).resourcesPath;
  if (typeof rp === 'string' && rp.length > 0) return rp;
  return path.join(process.cwd(), 'resources');
}

/** 主进程 dist/main 目录（__dirname 由 tsc 编译而来）——用于 asar 内 node_modules 兜底。 */
export function mainDir(): string {
  return __dirname;
}
