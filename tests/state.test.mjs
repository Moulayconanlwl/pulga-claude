import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { create, load, mutate, findProject, stateFile, STALE_MS, PulgaError } from '../skills/pulga/scripts/lib/state.mjs';

async function project(name = 'Test') {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pulga-'));
  await create(dir, { name });
  return dir;
}

const rejects = (promise, code) => assert.rejects(promise, (e) => e instanceof PulgaError && e.code === code);

test('create writes a valid state and refuses a second one', async () => {
  const dir = await project();
  const s = await load(dir);
  assert.equal(s.product.name, 'Test');
  assert.equal(s.phase, 'intake');
  assert.equal(s.rev, 1);
  await rejects(create(dir, { name: 'Again' }), 'exists');
  assert.equal(await fs.readFile(path.join(dir, '.pulga', '.gitignore'), 'utf8'), 'state.lock\n*.tmp\n');
});

test('findProject walks up from a subfolder', async () => {
  const dir = await project();
  const deep = path.join(dir, 'src', 'a', 'b');
  await fs.mkdir(deep, { recursive: true });
  assert.equal(findProject(deep), dir);
});

test('decide validates the decision, the option and "other"', async () => {
  const dir = await project();
  await rejects(mutate(dir, 'decide', { id: 'nope.nope', choice: 'x' }), 'invalid');
  await rejects(mutate(dir, 'decide', { id: 'product.type', choice: 'spaceship' }), 'invalid');
  await rejects(mutate(dir, 'decide', { id: 'product.type', choice: 'other' }), 'invalid');
  const s = await mutate(dir, 'decide', { id: 'product.type', choice: 'other', note: 'a browser extension' });
  assert.deepEqual({ choice: s.decisions['product.type'].choice, note: s.decisions['product.type'].note }, { choice: 'other', note: 'a browser extension' });
  assert.equal(s.rev, 2);
});

test('a writer with an old revision gets a conflict and the current state, and changes nothing', async () => {
  const dir = await project();
  await mutate(dir, 'log', { text: 'first' }, { expectRev: 1 });
  await assert.rejects(mutate(dir, 'log', { text: 'stale' }, { expectRev: 1 }), (e) => e.code === 'conflict' && e.state.rev === 2);
  const s = await load(dir);
  assert.equal(s.rev, 2);
  assert.ok(!s.log.some((l) => l.text === 'stale'));
});

test('parallel writers never lose an update', async () => {
  const dir = await project();
  await Promise.all(Array.from({ length: 25 }, (_, i) => mutate(dir, 'task-add', { text: `task ${i}` })));
  const s = await load(dir);
  assert.equal(s.tasks.length, 25);
  assert.equal(s.rev, 26);
  assert.equal(new Set(s.tasks.map((t) => t.id)).size, 25);
});

test('a lock left by a crashed writer is taken over once stale, but a fresh one is respected', async () => {
  const dir = await project();
  const lock = path.join(dir, '.pulga', 'state.lock');
  await fs.writeFile(lock, '999999 crashed\n');
  const old = new Date(Date.now() - STALE_MS - 5000);
  await fs.utimes(lock, old, old);
  const s = await mutate(dir, 'log', { text: 'after crash' });
  assert.equal(s.rev, 2);
  await fs.writeFile(lock, '999999 busy\n');
  const started = Date.now();
  await rejects(mutate(dir, 'log', { text: 'blocked' }), 'locked');
  assert.ok(Date.now() - started >= 4000, 'gave up before waiting for the lock');
  await fs.rm(lock);
});

test('advance refuses while applicable items are open, and a forced pass needs a reason', async () => {
  const dir = await project();
  await assert.rejects(mutate(dir, 'advance', {}), (e) => e.code === 'blocked' && e.blockers.some((b) => b.id === 'intake.loop'));
  await rejects(mutate(dir, 'advance', { force: true }), 'invalid');
  const s = await mutate(dir, 'advance', { force: true, note: 'already know all this' });
  assert.equal(s.phase, 'money');
  assert.equal(s.passed.intake.forced, true);
});

test('items that do not apply never block a phase', async () => {
  const dir = await project();
  await mutate(dir, 'decide', { id: 'product.type', choice: 'local-tool' });
  await mutate(dir, 'decide', { id: 'product.ai', choice: 'no' });
  await mutate(dir, 'goto', { phase: 'stack' });
  const answers = {
    'stack.backend': 'node', 'stack.frontend': 'none', 'stack.db': 'sqlite', 'stack.distribution': 'registry', 'arch.work': 'request',
  };
  for (const [id, choice] of Object.entries(answers)) await mutate(dir, 'decide', { id, choice });
  for (const g of ['stack.costed', 'stack.limits', 'stack.accounts', 'stack.secrets']) await mutate(dir, 'check', { id: g });
  // host.api, host.db, host.email, host.ai, host.jobs, stack.mobile... don't apply to a local tool without AI or a queue.
  const s = await mutate(dir, 'advance', {});
  assert.equal(s.phase, 'risks');
  assert.equal(s.passed.stack.forced, false);
});

test('inputs are validated: URLs, env names, numbers, control characters', async () => {
  const dir = await project();
  await rejects(mutate(dir, 'health-add', { name: 'api', url: 'javascript:alert(1)' }), 'invalid');
  await rejects(mutate(dir, 'health-add', { name: 'api', url: 'https://user:pass@example.com/' }), 'invalid');
  await rejects(mutate(dir, 'service-set', { id: 'host.api', env: 'GOOD,BAD-NAME' }), 'invalid');
  await rejects(mutate(dir, 'service-set', { id: '../etc', name: 'x' }), 'invalid');
  await rejects(mutate(dir, 'econ', { price: -5 }), 'invalid');
  await rejects(mutate(dir, 'econ', { fees: 150 }), 'invalid');
  await rejects(mutate(dir, 'log', { text: 'hidden \u001b[31m red' }), 'invalid');
  await rejects(mutate(dir, 'nonsense', {}), 'unknown');
  const s = await mutate(dir, 'service-set', { id: 'host.api', env: ' A_KEY , B_KEY,A_KEY ', monthly: '7.5', status: 'live' });
  assert.deepEqual(s.services['host.api'], { env: ['A_KEY', 'B_KEY'], monthly: 7.5, status: 'live' });
});

test('a damaged or newer state file is refused, not overwritten', async () => {
  const dir = await project();
  await fs.writeFile(stateFile(dir), '{ "schema": 1, "rev": ');
  await rejects(load(dir), 'corrupt');
  await rejects(mutate(dir, 'log', { text: 'x' }), 'corrupt');
  assert.equal(await fs.readFile(stateFile(dir), 'utf8'), '{ "schema": 1, "rev": ');
  await fs.writeFile(stateFile(dir), JSON.stringify({ schema: 99, rev: 1 }));
  await rejects(load(dir), 'newer');
});

test('the log keeps the newest 500 entries', async () => {
  const dir = await project();
  const raw = JSON.parse(await fs.readFile(stateFile(dir), 'utf8'));
  raw.log = Array.from({ length: 500 }, (_, i) => ({ at: new Date().toISOString(), kind: 'note', text: `old ${i}` }));
  await fs.writeFile(stateFile(dir), JSON.stringify(raw));
  const s = await mutate(dir, 'log', { text: 'newest' });
  assert.equal(s.log.length, 500);
  assert.equal(s.log.at(-1).text, 'newest');
  assert.equal(s.log[0].text, 'old 1');
});
