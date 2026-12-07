import { Logger, LogLevel } from '@kaihuman/core/src/logger.ts';

/**
 * The logger picks its default from Vite's `PROD` flag, which Metro never sets, so a release
 * build would otherwise send every debug line to the device log. Dev builds keep the default.
 */
export function applyLogLevel(dev: boolean): void {
  if (!dev) Logger.setLevel(LogLevel.ERROR);
}
