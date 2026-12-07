// Run with: node --test .github/scripts/lint-workflows.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { lintWorkflow, lintWorkflows } from './lint-workflows.mjs';

const SHA = '0123456789abcdef0123456789abcdef01234567';
const rules = (text) => lintWorkflow('fixture.yml', text).map((v) => v.rule);

test('a pinned, environment-scoped deploy job passes', () => {
  assert.deepEqual(
    rules(`
name: deploy
on:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@${SHA} # v4
        with:
          persist-credentials: false
      - run: pnpm exec wrangler pages deploy dist
        env:
          CLOUDFLARE_API_TOKEN: \${{ secrets.CF_API_TOKEN }}
`),
    [],
  );
});

test('a tag-pinned action in a job that reads a secret is flagged', () => {
  assert.deepEqual(
    rules(`
on: push
permissions:
  contents: read
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v4
      - run: echo \${{ secrets.CF_ACCOUNT_ID }}
`),
    ['pinned-action'],
  );
});

test('a block-scalar run that reads a secret counts as a reference', () => {
  assert.deepEqual(
    rules(`
on: push
permissions:
  contents: read
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v4
      - run: |
          echo "token is \${{ secrets.OTHER }}"
`),
    ['pinned-action'],
  );
});

test('an unpinned action in a job that reads no secret is allowed', () => {
  assert.deepEqual(
    rules(`
on: push
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
`),
    [],
  );
});

test('a local reusable workflow call with secrets is not a pinning violation', () => {
  assert.deepEqual(
    rules(`
on: push
permissions:
  contents: read
jobs:
  publish:
    uses: ./.github/workflows/template.yaml
    secrets:
      cf_api_token: \${{ secrets.CF_API_TOKEN }}
`),
    [],
  );
});

test('global npm installs are flagged in any spelling', () => {
  for (const cmd of [
    'npm i -g wrangler@4',
    'npm install -g wrangler',
    'npm install wrangler --global',
  ]) {
    assert.deepEqual(
      rules(`
on: push
permissions:
  contents: read
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - run: ${cmd}
`),
      ['global-npm'],
      cmd,
    );
  }
});

test('a global npm install inside a block scalar is flagged', () => {
  assert.deepEqual(
    rules(`
on: push
permissions:
  contents: read
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - run: |
          npm i -g wrangler
`),
    ['global-npm'],
  );
});

test('workflow-level contents: write is flagged, job-level is allowed', () => {
  assert.deepEqual(
    rules(`
on: push
permissions:
  contents: write
jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - run: echo hi
`),
    ['workflow-write'],
  );
  assert.deepEqual(
    rules(`
on: push
permissions:
  contents: read
jobs:
  release:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - run: echo hi
`),
    [],
  );
});

test('workflow-level write-all is flagged', () => {
  assert.deepEqual(
    rules(`
on: push
permissions: write-all
jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - run: echo hi
`),
    ['workflow-write'],
  );
});

test('a job that reads CF_API_TOKEN without an environment is flagged', () => {
  assert.deepEqual(
    rules(`
on: push
permissions:
  contents: read
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - run: echo \${{ secrets.CF_API_TOKEN }}
`),
    ['environment'],
  );
});

test('a caller job that sets environment: next to uses: is flagged', () => {
  // GitHub fails such a workflow at startup, with no jobs.
  assert.deepEqual(
    rules(`
on: push
permissions:
  contents: read
jobs:
  publish:
    environment: production
    uses: ./.github/workflows/template.yaml
    secrets:
      cf_api_token: \${{ secrets.CF_API_TOKEN }}
`),
    ['caller-environment'],
  );
});

test('the reusable template passes when its job sets the environment', () => {
  assert.deepEqual(
    rules(`
on:
  workflow_call:
    secrets:
      cf_api_token:
        required: false
permissions:
  contents: read
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production
    steps:
      - run: echo \${{ secrets.cf_api_token }}
`),
    [],
  );
});

test('a reusable workflow job that reads the token without an environment is flagged', () => {
  assert.deepEqual(
    rules(`
on:
  workflow_call:
    secrets:
      cf_api_token:
        required: false
permissions:
  contents: read
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - run: echo \${{ secrets.cf_api_token }}
`),
    ['environment'],
  );
});

test('pull_request_target is flagged', () => {
  assert.deepEqual(
    rules(`
on:
  pull_request_target:
    types: [opened]
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo hi
`),
    ['pull-request-target'],
  );
});

test('inline (flow-style) jobs are refused rather than skipped', () => {
  assert.deepEqual(
    rules(`
on: push
permissions:
  contents: read
jobs: { test: { runs-on: ubuntu-latest } }
`),
    ['unsupported-layout'],
  );
});

test('every workflow in this repository passes', () => {
  const dir = fileURLToPath(new URL('../workflows/', import.meta.url));
  assert.deepEqual(lintWorkflows(dir), []);
});
