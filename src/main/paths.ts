// 开发/打包环境路径统一处理。
// 不 import electron（保持主进程引擎可脱离 Electron 做纯 Node 冒烟测试）。
import * as path from 'node:path';

export function isAppMode(): boolean {
  return process.type === 'browser' ? false : (process as unknown as { appIsPackaged?: boolean }).appIsPackaged ?? false;
}

/** resources/ 目录：开发环境为项目根 resources/；打包后为 extraResources 解压位置。 */
export function resourcesDir(): string {
  return isAppMode()
    ? path.join((process as unknown as { resourcesPath?: string }).resourcesPath ?? '', 'resources')
    : path.join(process.cwd(), 'resources');
}
