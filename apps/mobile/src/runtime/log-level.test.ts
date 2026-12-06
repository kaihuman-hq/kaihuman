import { Logger, LogLevel } from '@kaihuman/core/src/logger.ts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyLogLevel } from './log-level.js';

// The level is process state on Logger; read it back so each test restores what it found.
const levelOf = () => (Logger as unknown as { level: LogLevel }).level;

let savedLevel: LogLevel;

beforeEach(() => {
  savedLevel = levelOf();
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  Logger.setLevel(savedLevel);
  vi.restoreAllMocks();
});

describe('applyLogLevel', () => {
  it('keeps debug lines out of console in a release build', () => {
    Logger.setLevel(LogLevel.DEBUG);
    applyLogLevel(false);

    new Logger('test').debug('noisy');

    expect(console.log).not.toHaveBeenCalled();
  });

  it('keeps debug lines in console in a dev build', () => {
    Logger.setLevel(LogLevel.DEBUG);
    applyLogLevel(true);

    new Logger('test').debug('visible');

    expect(console.log).toHaveBeenCalledWith('[test] visible');
  });

  it('leaves the level alone in a dev build', () => {
    Logger.setLevel(LogLevel.WARN);
    applyLogLevel(true);

    expect(levelOf()).toBe(LogLevel.WARN);
  });
});
