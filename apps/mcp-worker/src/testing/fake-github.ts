/** GitHub's sign-in and the parts of its REST API the worker uses, in memory. */
import { createHash } from 'node:crypto';

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const shaOf = (text: string): string => createHash('sha1').update(text).digest('hex');

export class FakeGithub {
  readonly files = new Map<string, string>();
  readonly commits: string[] = [];
  readonly repo = 'ada/life';
  /** Runs before a write is applied: lets a test save something in between. */
  beforeWrite: (() => void) | undefined;
  /** Files above this size come without content, as above 1 MB on GitHub. */
  inlineLimit = 1_000_000;
  repos = [{ full_name: this.repo, default_branch: 'main', permissions: { push: true } }];
  /** Every token request the worker sent. */
  readonly tokenRequests: Record<string, string>[] = [];
  tokenAnswer: () => Record<string, unknown> = () => ({
    access_token: 'ghu_first',
    refresh_token: 'ghr_first',
    expires_in: 28_800,
  });

  constructor(files: Record<string, string> = {}) {
    for (const [path, text] of Object.entries(files)) this.files.set(path, text);
  }

  readonly fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.href === 'https://github.com/login/oauth/access_token') {
      this.tokenRequests.push((await request.json()) as Record<string, string>);
      return json(this.tokenAnswer());
    }
    if (url.host !== 'api.github.com') throw new Error(`unexpected request to ${url.host}`);
    if (!/^Bearer gh[uo]_/.test(request.headers.get('Authorization') ?? '')) return json({}, 401);
    if (url.pathname === '/user') return json({ id: 42 });
    if (url.pathname === '/user/installations') return json({ installations: [{ id: 7 }] });
    if (url.pathname === '/user/installations/7/repositories') {
      return json({ repositories: this.repos });
    }
    const path = decodeURIComponent(url.pathname);
    const base = `/repos/${this.repo}`;
    if (path === `${base}/git/trees/main`) {
      const tree = [...this.files].map(([p, t]) => ({ path: p, type: 'blob', sha: shaOf(t) }));
      return json({ tree, truncated: false });
    }
    if (path.startsWith(`${base}/git/blobs/`)) {
      const text = [...this.files.values()].find((t) => path.endsWith(shaOf(t)));
      return text === undefined
        ? json({}, 404)
        : json({ content: Buffer.from(text).toString('base64'), encoding: 'base64' });
    }
    if (path.startsWith(`${base}/contents/`)) {
      const file = path.slice(`${base}/contents/`.length);
      return request.method === 'PUT' ? this.write(file, await request.json()) : this.show(file);
    }
    return json({}, 404);
  };

  private show(file: string): Response {
    const text = this.files.get(file);
    if (text === undefined) return json({}, 404);
    return json(
      text.length > this.inlineLimit
        ? { sha: shaOf(text), content: '', encoding: 'none' }
        : { sha: shaOf(text), content: Buffer.from(text).toString('base64'), encoding: 'base64' },
    );
  }

  private write(file: string, body: { message: string; content: string; sha?: string }): Response {
    this.beforeWrite?.();
    const current = this.files.get(file);
    if (current !== undefined && !body.sha) return json({}, 422);
    if (body.sha && (current === undefined || shaOf(current) !== body.sha)) return json({}, 409);
    this.files.set(file, Buffer.from(body.content, 'base64').toString());
    this.commits.push(body.message);
    return json({ commit: { sha: shaOf(`${this.commits.length}`) } });
  }
}
