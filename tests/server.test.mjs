import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start } from '../skills/pulga/panel/server.mjs';

let dir, server, port, origin;

before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pulga-panel-'));
  ({ server } = await start({ dir, port: 0, quiet: true }));
  port = server.address().port;
  origin = `http://127.0.0.1:${port}`;
});
after(() => server.close());

// A raw request, so tests can send any Host header (fetch won't let us).
function request(method, pathname, { headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: pathname, headers: { host: `127.0.0.1:${port}`, ...headers } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch {}
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

const post = (pathname, data, headers = {}) => request('POST', pathname, { headers: { origin, 'content-type': 'application/json', ...headers }, body: JSON.stringify(data) });

test('serves the page with a strict CSP and no framing', async () => {
  const r = await request('GET', '/');
  assert.equal(r.status, 200);
  assert.match(r.headers['content-security-policy'], /script-src 'self'/);
  assert.doesNotMatch(r.headers['content-security-policy'], /unsafe-inline|unsafe-eval/);
  assert.equal(r.headers['x-frame-options'], 'DENY');
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
});

test('answers only its own host name (no DNS rebinding)', async () => {
  assert.equal((await request('GET', '/api/state', { headers: { host: 'attacker.example' } })).status, 421);
  assert.equal((await request('GET', '/api/state', { headers: { host: `localhost:${port}` } })).status, 200);
});

test('serves only its own files', async () => {
  for (const p of ['/../package.json', '/%2e%2e/package.json', '/server.mjs', '/app.js.map', '/.pulga/state.json']) {
    assert.equal((await request('GET', p)).status, 404, p);
  }
});

test('writes need the page origin, JSON and a small body', async () => {
  assert.equal((await post('/api/init', { name: 'x' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await request('POST', '/api/init', { headers: { 'content-type': 'application/json' }, body: '{"name":"x"}' })).status, 403);
  assert.equal((await request('POST', '/api/init', { headers: { origin, 'content-type': 'text/plain' }, body: '{"name":"x"}' })).status, 415);
  assert.equal((await post('/api/init', { name: 'x' }, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await post('/api/init', { name: 'x'.repeat(70 * 1024) })).status, 413);
});

test('set up a project, then change it with revision checks', async () => {
  const empty = await request('GET', '/api/state');
  assert.equal(empty.json.state, null);

  const made = await post('/api/init', { name: 'Panel Test', oneLiner: 'Testing' });
  assert.equal(made.status, 200);
  const rev = made.json.state.rev;

  const ok = await post('/api/action', { action: 'decide', args: { id: 'product.type', choice: 'api' }, rev });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.state.decisions['product.type'].choice, 'api');

  const stale = await post('/api/action', { action: 'log', args: { text: 'late' }, rev });
  assert.equal(stale.status, 409);
  assert.equal(stale.json.error, 'conflict');
  assert.equal(stale.json.state.rev, rev + 1);

  assert.equal((await post('/api/action', { action: 'log', args: { text: 'no rev' } })).status, 400);
  assert.equal((await post('/api/action', { action: 'eval', args: {}, rev: rev + 1 })).status, 400);

  const blocked = await post('/api/action', { action: 'advance', args: {}, rev: rev + 1 });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.json.error, 'blocked');
  assert.ok(blocked.json.blockers.length > 0);

  const etag = (await request('GET', '/api/state')).headers.etag;
  assert.equal((await request('GET', '/api/state', { headers: { 'if-none-match': etag } })).status, 304);
});

test('the env check says which names are set and never returns a value', async () => {
  const state = (await request('GET', '/api/state')).json.state;
  const r1 = await post('/api/action', { action: 'service-set', args: { id: 'custom.vault', name: 'Vault', env: 'TOP_SECRET,MISSING_ONE' }, rev: state.rev });
  assert.equal(r1.status, 200);
  await fs.writeFile(path.join(dir, '.env'), 'TOP_SECRET="hunter2-value-never-shown"\nMISSING_ONE=\n');
  const m = await request('GET', '/api/monitor?fresh=1');
  assert.equal(m.status, 200);
  assert.deepEqual(m.json.env.names, { TOP_SECRET: true, MISSING_ONE: false });
  assert.ok(!m.text.includes('hunter2'), 'a secret value reached the page');
});
