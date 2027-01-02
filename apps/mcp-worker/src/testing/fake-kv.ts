/** The calls the OAuth library makes to Workers KV, in memory; expiry is ignored. */
export class FakeKv {
  readonly data = new Map<string, string>();

  async get(key: string, options?: string | { type?: string }): Promise<unknown> {
    const value = this.data.get(key);
    if (value === undefined) return null;
    const type = typeof options === 'string' ? options : options?.type;
    return type === 'json' ? JSON.parse(value) : value;
  }

  async put(key: string, value: string): Promise<void> {
    this.data.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.data.delete(key);
  }

  async list({ prefix = '' }: { prefix?: string } = {}) {
    const keys = [...this.data.keys()]
      .filter((k) => k.startsWith(prefix))
      .map((name) => ({ name }));
    return { keys, list_complete: true };
  }
}
