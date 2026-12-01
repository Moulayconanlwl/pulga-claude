import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { parseEnvNames, resolveEnvFile, health } from '../skills/pulga/scripts/lib/monitor.mjs';

test('env names: only names with a value count', () => {
  const names = parseEnvNames([
    'A=1',
    'export B="two"',
    "C='three'",
    'EMPTY=',
    'QUOTED_EMPTY=""',
    'COMMENT_ONLY= # nothing',
    '# HIDDEN=1',
    '  SPACED = x ',
    'bad line',
  ].join('\r\n'));
  assert.deepEqual([...names].sort(), ['A', 'B', 'C', 'SPACED']);
});

test('env file paths: relative to the project, ~ to the home folder', () => {
  assert.equal(resolveEnvFile('/proj', '.env'), path.resolve('/proj', '.env'));
  assert.equal(resolveEnvFile('/proj', '~/.config/app/prod.env'), path.join(os.homedir(), '.config', 'app', 'prod.env'));
  assert.equal(resolveEnvFile('/proj', ''), path.resolve('/proj', '.env'));
});

test('health checks report status and give up on a server that never answers', async () => {
  const sockets = new Set();
  const server = http.createServer((req, res) => {
    if (req.url === '/ok') return res.end('ok');
    if (req.url === '/down') {
      res.statusCode = 503;
      return res.end('no');
    }
    // /hang: never answer
  });
  server.on('connection', (s) => sockets.add(s));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const started = Date.now();
  const [ok, down, hang] = await health([{ name: 'ok', url: `${base}/ok` }, { name: 'down', url: `${base}/down` }, { name: 'hang', url: `${base}/hang` }], 800);
  assert.equal(ok.ok, true);
  assert.equal(ok.status, 200);
  assert.equal(down.ok, false);
  assert.equal(down.status, 503);
  assert.equal(hang.ok, false);
  assert.match(hang.error, /no answer/);
  assert.ok(Date.now() - started < 5000, 'the timeout did not fire');
  for (const s of sockets) s.destroy();
  server.close();
});
