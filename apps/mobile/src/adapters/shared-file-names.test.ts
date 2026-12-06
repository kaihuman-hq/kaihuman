import { describe, expect, it, vi } from 'vitest';
import { createNativeContainer } from '../runtime/native-container.js';
import { assertSharedFileName, WIDGET_TODOS_FILE } from './widget-bridge.js';

const native = () => ({
  readSharedFile: vi.fn(() => null),
  writeSharedFile: vi.fn(),
  reloadWidgets: vi.fn(),
  setSharedToken: vi.fn(),
  consumePendingUrl: vi.fn(() => null),
});

describe('shared file names', () => {
  it('rejects a path and the token key before the native call', async () => {
    const n = native();
    const container = createNativeContainer(n);
    await expect(container.write('../x', 'y')).rejects.toThrow();
    await expect(container.write('github-token', 'y')).rejects.toThrow();
    await expect(container.read('../x')).rejects.toThrow();
    expect(n.writeSharedFile).not.toHaveBeenCalled();
    expect(n.readSharedFile).not.toHaveBeenCalled();
  });

  it('passes the known names through', async () => {
    const n = native();
    await createNativeContainer(n).write(WIDGET_TODOS_FILE, '[]');
    expect(n.writeSharedFile).toHaveBeenCalledWith(WIDGET_TODOS_FILE, '[]');
    expect(() => assertSharedFileName('github-token')).toThrow();
  });
});
