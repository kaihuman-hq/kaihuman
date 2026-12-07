// Deploy-safety rules for .github/workflows (plan H2). Run with: node .github/scripts/lint-workflows.mjs
//
// Workflows are read as text, not parsed as YAML. The rules need only top-level keys, job blocks,
// `uses:` lines and `secrets.` references, so a scanner of this repository's block-style YAML is
// enough, and the gate needs no dependency. Anything the scanner cannot read (flow-style jobs) is
// reported as a violation rather than skipped.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORKFLOWS_DIR = fileURLToPath(new URL('../workflows/', import.meta.url));

// A `#` starts a comment only at the start of a line or after whitespace.
function stripComment(line) {
  if (line.trimStart().startsWith('#')) return '';
  return line.replace(/\s#.*$/, '');
}

// Each entry: its 1-based line, indentation, trimmed text, and whether it sits inside a block
// scalar (`run: |`), where a line is data, not a key.
function scan(text) {
  const entries = [];
  let scalarIndent = null;
  text.split('\n').forEach((raw, i) => {
    const line = stripComment(raw.replace(/\r$/, ''));
    if (line.trim() === '') return;
    const indent = line.length - line.trimStart().length;
    if (scalarIndent !== null) {
      if (indent > scalarIndent) {
        entries.push({ line: i + 1, indent, text: line.trim(), scalar: true });
        return;
      }
      scalarIndent = null;
    }
    entries.push({ line: i + 1, indent, text: line.trim(), scalar: false });
    if (/:\s*[|>][-+0-9]*$/.test(line.trim())) scalarIndent = indent;
  });
  return entries;
}

const isKey = (e, pattern) => !e.scalar && pattern.test(e.text);

// Entries of the block that starts at `index` (the entries indented more than the header).
function blockAfter(entries, index, indent) {
  const body = [];
  for (let i = index + 1; i < entries.length && entries[i].indent > indent; i++) {
    body.push(entries[i]);
  }
  return body;
}

function jobsOf(entries) {
  const start = entries.findIndex((e) => e.indent === 0 && !e.scalar && /^jobs:/.test(e.text));
  if (start === -1) return { error: 'no jobs block' };
  if (entries[start].text !== 'jobs:')
    return { error: 'jobs must be block-style (no inline value)' };

  const jobs = [];
  for (let i = start + 1; i < entries.length && entries[i].indent > 0; i++) {
    const e = entries[i];
    if (e.indent !== 2 || e.scalar) continue;
    if (!/^[\w-]+:$/.test(e.text)) return { error: `job "${e.text}" is not block-style` };
    jobs.push({ name: e.text.slice(0, -1), body: blockAfter(entries, i, 2) });
  }
  return { jobs };
}

export function lintWorkflow(file, text) {
  const entries = scan(text);
  const violations = [];
  const report = (line, rule, message) => violations.push({ file, line, rule, message });

  const { jobs, error } = jobsOf(entries);
  if (error) {
    report(1, 'unsupported-layout', error);
    return violations;
  }

  for (const e of entries) {
    if (/\bpull_request_target\b/.test(e.text)) {
      report(e.line, 'pull-request-target', 'pull_request_target runs with write access on forks');
    }
    if (/\bnpm\s+(?:i|install|add)\b.*\s(?:-g|--global)(?:\s|$)/.test(e.text)) {
      report(e.line, 'global-npm', 'install tools with the pinned lockfile, not npm -g');
    }
  }

  const perms = entries.findIndex(
    (e) => e.indent === 0 && !e.scalar && /^permissions:/.test(e.text),
  );
  if (perms !== -1) {
    const block = entries[perms];
    if (/^permissions:\s*write-all$/.test(block.text)) {
      report(block.line, 'workflow-write', 'grant write permissions per job, not for the workflow');
    }
    for (const e of blockAfter(entries, perms, 0)) {
      if (e.indent === 2 && isKey(e, /^contents:\s*write$/)) {
        report(e.line, 'workflow-write', 'contents: write belongs to the one job that publishes');
      }
    }
  }

  for (const job of jobs) {
    const body = job.body;
    const readsSecret = body.some((e) => /secrets\./i.test(e.text));
    const environment = body.find((e) => e.indent === 4 && isKey(e, /^environment:/));
    const callsWorkflow = body.some((e) => e.indent === 4 && isKey(e, /^uses:/));

    // GitHub rejects the whole workflow (no jobs run) for this shape. The environment belongs to
    // the job inside the reusable workflow that reads the secrets.
    if (callsWorkflow && environment) {
      report(
        environment.line,
        'caller-environment',
        `job "${job.name}" calls a reusable workflow, which cannot take environment:`,
      );
    }

    for (const e of body) {
      if (e.scalar || !/^(?:-\s+)?uses:/.test(e.text)) continue;
      const ref = e.text.replace(/^(?:-\s+)?uses:\s*/, '').replace(/^["']|["']$/g, '');
      const local = ref.startsWith('./');
      if (readsSecret && !local && !/@[0-9a-f]{40}$/.test(ref)) {
        report(e.line, 'pinned-action', `"${ref}" must be pinned to a 40-character commit SHA`);
      }
    }

    if (readsSecret && !environment && !callsWorkflow) {
      const secret = body.find((e) => /secrets\.cf_api_token\b/i.test(e.text));
      if (secret) {
        report(
          secret.line,
          'environment',
          `job "${job.name}" reads the Cloudflare token without environment:`,
        );
      }
    }
  }

  return violations;
}

export function lintWorkflows(dir = WORKFLOWS_DIR) {
  return readdirSync(dir)
    .filter((f) => /\.ya?ml$/.test(f))
    .sort()
    .flatMap((f) => lintWorkflow(f, readFileSync(join(dir, f), 'utf8')));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const violations = lintWorkflows();
  for (const v of violations) console.error(`${v.file}:${v.line}: [${v.rule}] ${v.message}`);
  process.exitCode = violations.length > 0 ? 1 : 0;
}
