import {
  OAuthError,
  OAuthProvider,
  type TokenExchangeCallbackOptions,
} from '@cloudflare/workers-oauth-provider';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { clockAt } from './clock.js';
import type { Env, Props, WorkerContext } from './env.js';
import { githubTokens, RepoFiles } from './github.js';
import { signIn } from './oauth.js';
import { createServer } from './server.js';
import { Workspace } from './workspace.js';

const HOUR = 3600;
const DAY = 24 * HOUR;
/** Longer than an access token lives, so a tool call never meets an expired GitHub token. */
const REFRESH_AHEAD_MS = 2 * HOUR * 1000;

/** Stateless: each request gets its own server, so any isolate can answer any call. */
async function mcp(request: Request, props: Props): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  }
  const files = new RepoFiles(props.github.accessToken, props.repo, props.branch);
  const server = createServer(new Workspace(files, clockAt(new Date(), props.timeZone)));
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return transport.handleRequest(request);
}

/** GitHub App tokens live eight hours; they are renewed along with our own access token. */
async function renewGithub({ grantType, props, env }: TokenExchangeCallbackOptions<Env>) {
  const { github } = props as Props;
  if (grantType !== 'refresh_token' || !github.expiresAt || !github.refreshToken) return;
  if (github.expiresAt - Date.now() > REFRESH_AHEAD_MS) return;
  const result = await githubTokens(env, {
    grant_type: 'refresh_token',
    refresh_token: github.refreshToken,
  });
  if (result.kind === 'ok') return { newProps: { ...props, github: result.tokens } };
  if (result.kind === 'refused' && result.error === 'bad_refresh_token') {
    // Ends the connection, so the client asks the user to sign in again.
    throw new OAuthError('invalid_grant', { description: 'GitHub access has ended' });
  }
  throw new OAuthError('temporarily_unavailable', {
    description: 'GitHub is not reachable',
    statusCode: 503,
  });
}

const createProvider = (origin: string) =>
  new OAuthProvider<Env>({
    apiRoute: '/mcp',
    apiHandler: {
      fetch: (request: Request, _env: Env, ctx: WorkerContext) => mcp(request, ctx.props as Props),
    },
    defaultHandler: { fetch: (request: Request, env: Env) => signIn(request, env) },
    authorizeEndpoint: '/authorize',
    tokenEndpoint: '/token',
    // Claude identifies itself by a metadata URL; older clients still register themselves.
    clientIdMetadataDocumentEnabled: true,
    clientRegistrationEndpoint: '/register',
    resourceMetadata: {
      // Clients compare this with the address the user typed, path included.
      resource: `${origin}/mcp`,
      authorization_servers: [origin],
      resource_name: 'kaihuman',
    },
    accessTokenTTL: HOUR,
    refreshTokenTTL: 90 * DAY,
    refreshTokenIdleTTL: 90 * DAY,
    tokenExchangeCallback: renewGithub,
  });

let provider: OAuthProvider<Env> | undefined;

export default {
  fetch(request: Request, env: Env, ctx: WorkerContext): Promise<Response> {
    provider ??= createProvider(env.PUBLIC_ORIGIN);
    return provider.fetch(request, env, ctx);
  },
};
