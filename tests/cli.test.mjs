import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'pulga', 'scripts', 'pulga.mjs');

function pulga(cwd, ...args) {
  return new Promise((resolve) => {
    execFile(process.execPath, [CLI, ...args], { cwd, timeout: 20000 }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code ?? 1 : 0, stdout, stderr });
    });
  });
}

test('a first session: init, decide, check, status, ask, advance', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pulga-cli-'));
  assert.equal((await pulga(dir, 'status')).code, 1, 'status without a project should fail');
  assert.equal((await pulga(dir, 'init', '--name', 'Cli Test', '--one-liner', 'Testing the CLI')).code, 0);
  assert.equal((await pulga(dir, 'decide', 'product.type', 'api')).code, 0);
  assert.equal((await pulga(dir, 'check', 'intake.loop', '--note', 'docs/product.md')).code, 0);

  const status = await pulga(dir, 'status');
  assert.match(status.stdout, /Cli Test - Testing the CLI/);
  assert.match(status.stdout, /product\.ai: Does the core loop call an AI model\?/);
  assert.doesNotMatch(status.stdout, /intake\.loop/);

  const blocked = await pulga(dir, 'advance');
  assert.equal(blocked.code, 2);
  assert.match(blocked.stdout, /intake\.buyer/);

  const ask = JSON.parse((await pulga(dir, 'ask', 'money')).stdout);
  assert.ok(ask.questions.length >= 1 && ask.questions.length <= 4);
  assert.equal(ask.questions.length, ask.ids.length);
  const unit = ask.questions.findIndex((q) => q.header === 'Price unit');
  assert.match(ask.questions[unit].options[0].label, /\(Recommended\)$/);
  assert.equal(ask.ids[unit].options[0], 'per-outcome');

  const bad = await pulga(dir, 'decide', 'pricing.unit', 'free-money');
  assert.equal(bad.code, 1);
  assert.match(bad.stderr, /not an option/);

  const sub = path.join(dir, 'src', 'deep');
  await fs.mkdir(sub, { recursive: true });
  assert.match((await pulga(sub, 'status')).stdout, /Cli Test/, 'status should find the project from a subfolder');
});

test('export writes a readable plan and refuses nothing it needs', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pulga-cli-'));
  await pulga(dir, 'init', '--name', 'Export Test');
  await pulga(dir, 'decide', 'product.type', 'web-app', '--note', 'pipes | in notes');
  await pulga(dir, 'task', 'add', 'Create', 'the', 'Neon', 'account', '--owner', 'user');
  assert.equal((await pulga(dir, 'export')).code, 0);
  const md = await fs.readFile(path.join(dir, '.pulga', 'PLAN.md'), 'utf8');
  assert.match(md, /^# Export Test/);
  assert.match(md, /\| What kind of product is it\? \| Web app \(SaaS\) \| pipes \\\| in notes \|/);
  assert.match(md, /- \[ \] #1 \(owner\) Create the Neon account/);
});
