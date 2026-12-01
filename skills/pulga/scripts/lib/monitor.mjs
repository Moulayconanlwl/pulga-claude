// Read-only looks at the project: health endpoints, git, pull requests and CI, and which env names are set.
// Every outside call has a timeout; commands run with execFile (no shell) and fixed arguments; env values are
// never returned, only whether each name has one.

import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function run(cmd, args, { cwd, timeout = 8000 } = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { cwd, timeout, windowsHide: true, maxBuffer: 2 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err && err.code === 'ENOENT') return resolve({ ok: false, missing: true, stdout: '', stderr: '' });
      if (err) return resolve({ ok: false, timedOut: !!err.killed, stdout: String(stdout ?? ''), stderr: String(stderr ?? err.message) });
      resolve({ ok: true, stdout: String(stdout), stderr: String(stderr) });
    });
  });
}

export function resolveEnvFile(dir, envFile) {
  const f = envFile || '.env';
  const expanded = f === '~' || f.startsWith('~/') || f.startsWith('~\\') ? path.join(os.homedir(), f.slice(1)) : f;
  return path.resolve(dir, expanded);
}

/** Names that have a non-empty value in a dotenv-style file. */
export function parseEnvNames(text) {
  const names = new Set();
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    let v = m[2].trim();
    if (v.startsWith('#')) v = '';
    if (v.length >= 2 && ((v[0] === '"' && v.at(-1) === '"') || (v[0] === "'" && v.at(-1) === "'"))) v = v.slice(1, -1);
    if (v) names.add(m[1]);
  }
  return names;
}

export async function envPresence(dir, envFile, wanted) {
  const file = resolveEnvFile(dir, envFile);
  let text;
  try {
    text = await fs.readFile(file, 'utf8');
  } catch {
    return { file, found: false, names: Object.fromEntries(wanted.map((n) => [n, false])) };
  }
  const set = parseEnvNames(text);
  return { file, found: true, names: Object.fromEntries(wanted.map((n) => [n, set.has(n)])) };
}

export async function health(list, timeout = 5000) {
  return Promise.all(
    list.map(async ({ name, url }) => {
      const started = performance.now();
      const ms = () => Math.round(performance.now() - started);
      try {
        const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(timeout), headers: { 'user-agent': 'pulga-panel' } });
        await res.body?.cancel().catch(() => {});
        return { name, url, ok: res.status >= 200 && res.status < 400, status: res.status, ms: ms() };
      } catch (e) {
        const error = e.name === 'TimeoutError' || e.name === 'AbortError' ? `no answer in ${timeout / 1000} s` : (e.cause?.code ?? e.message);
        return { name, url, ok: false, status: null, ms: ms(), error: String(error).slice(0, 200) };
      }
    }),
  );
}

export async function git(dir) {
  const st = await run('git', ['-C', dir, 'status', '--porcelain=v1', '--branch'], { timeout: 5000 });
  if (!st.ok) return { available: false, error: st.missing ? 'git is not installed' : 'not a git repository' };
  const lines = st.stdout.split('\n').filter(Boolean);
  const head = lines[0] ?? '';
  const m = /^## (?:No commits yet on )?([^.\s]+)(?:\.\.\.(\S+))?(?: \[(.*)\])?/.exec(head);
  const tracking = m?.[3] ?? '';
  const ahead = Number(/ahead (\d+)/.exec(tracking)?.[1] ?? 0);
  const behind = Number(/behind (\d+)/.exec(tracking)?.[1] ?? 0);
  const log = await run('git', ['-C', dir, 'log', '-8', '--pretty=format:%h%x09%cr%x09%s'], { timeout: 5000 });
  const commits = log.ok
    ? log.stdout.split('\n').filter(Boolean).map((l) => {
        const [hash, when, ...rest] = l.split('\t');
        return { hash, when, subject: rest.join('\t') };
      })
    : [];
  return { available: true, branch: m?.[1] ?? '?', upstream: m?.[2] ?? null, ahead, behind, dirty: lines.length - 1, commits };
}

function checksOf(rollup) {
  if (!Array.isArray(rollup) || rollup.length === 0) return 'none';
  let pending = false;
  for (const c of rollup) {
    const conclusion = String(c.conclusion ?? c.state ?? '').toUpperCase();
    const status = String(c.status ?? '').toUpperCase();
    if (['FAILURE', 'ERROR', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE'].includes(conclusion)) return 'failing';
    if (['IN_PROGRESS', 'QUEUED', 'PENDING', 'WAITING', 'REQUESTED'].includes(status) || conclusion === 'PENDING' || conclusion === 'EXPECTED') pending = true;
  }
  return pending ? 'pending' : 'passing';
}

export async function pullRequests(dir) {
  const r = await run('gh', ['pr', 'list', '--state', 'open', '--limit', '10', '--json', 'number,title,headRefName,url,isDraft,updatedAt,statusCheckRollup'], { cwd: dir, timeout: 12000 });
  if (r.missing) return { available: false, error: 'Install the GitHub CLI (gh) and sign in to see pull requests here.' };
  if (!r.ok) return { available: false, error: (r.stderr.split('\n').find(Boolean) ?? 'gh failed').slice(0, 200) };
  try {
    const list = JSON.parse(r.stdout).map((p) => ({ number: p.number, title: p.title, branch: p.headRefName, url: p.url, draft: p.isDraft, updated: p.updatedAt, checks: checksOf(p.statusCheckRollup) }));
    return { available: true, list };
  } catch {
    return { available: false, error: 'unexpected answer from gh' };
  }
}

export async function mainRuns(dir) {
  const r = await run('gh', ['run', 'list', '--limit', '5', '--json', 'displayTitle,status,conclusion,headBranch,url,createdAt,workflowName'], { cwd: dir, timeout: 12000 });
  if (!r.ok) return { available: false };
  try {
    return { available: true, list: JSON.parse(r.stdout).map((x) => ({ title: x.displayTitle, workflow: x.workflowName, branch: x.headBranch, status: x.status, conclusion: x.conclusion, url: x.url, created: x.createdAt })) };
  } catch {
    return { available: false };
  }
}
