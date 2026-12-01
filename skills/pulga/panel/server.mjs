#!/usr/bin/env node
// The pulga panel: a local web page to set up and monitor a product build.
//
//   node panel/server.mjs [--dir <project>] [--port 4777]
//
// It listens on 127.0.0.1 only and answers only its own host name (no DNS rebinding), takes writes only as
// JSON from its own page's Origin, caps request bodies, and serves a fixed list of files under a strict CSP.
// The page never sees a secret: the env check returns only whether each required name has a value.

import http from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLAYBOOK } from '../playbook/playbook.mjs';
import { load, mutate, create, findProject, PulgaError, ACTIONS } from '../scripts/lib/state.mjs';
import { view } from '../scripts/lib/view.mjs';
import * as monitor from '../scripts/lib/monitor.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(HERE, 'web');
export const DEFAULT_PORT = 4777;
const MAX_BODY = 64 * 1024;
const MONITOR_TTL_MS = 10_000;

const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/app.css': ['app.css', 'text/css; charset=utf-8'],
  '/icon.svg': ['icon.svg', 'image/svg+xml'],
};

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

const STATUS = { invalid: 400, unknown: 400, missing: 404, exists: 409, conflict: 409, blocked: 409, locked: 503, corrupt: 500, newer: 500 };

export function createServer({ dir }) {
  let port = 0;
  let monitorCache = null;
  const files = new Map();

  const hosts = () => new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  const origins = () => new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`]);

  function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
    const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
    res.writeHead(status, {
      'Content-Type': type,
      'Content-Security-Policy': CSP,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Cache-Control': 'no-store',
      ...extra,
    });
    res.end(data);
  }

  async function readBody(req) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      const onData = (c) => {
        size += c.length;
        if (size > MAX_BODY) {
          // Stop keeping it, drain the rest so the 413 can still be sent, then refuse.
          req.off('data', onData);
          req.resume();
          reject(new PulgaError('too-large', 'request body too large'));
        } else chunks.push(c);
      };
      req.on('data', onData);
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  async function projectState() {
    const found = findProject(dir) ?? dir;
    return { dir: found, state: await load(found) };
  }

  async function runMonitor(fresh) {
    if (!fresh && monitorCache && Date.now() - monitorCache.at < MONITOR_TTL_MS) return monitorCache.data;
    const { dir: root, state } = await projectState();
    const names = state ? [...new Set(view(state).services.flatMap((s) => s.env))] : [];
    const [health, git, prs, runs, env] = await Promise.all([
      monitor.health(state?.health ?? []),
      monitor.git(root),
      monitor.pullRequests(root),
      monitor.mainRuns(root),
      state ? monitor.envPresence(root, state.envFile, names) : null,
    ]);
    const data = { at: new Date().toISOString(), health, git, prs, runs, env };
    monitorCache = { at: Date.now(), data };
    return data;
  }

  async function handle(req, res) {
    if (!hosts().has(String(req.headers.host ?? '').toLowerCase())) return send(res, 421, { error: 'host', message: 'unknown host' });
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);

    if (req.method === 'GET' || req.method === 'HEAD') {
      const file = FILES[url.pathname];
      if (file) {
        if (!files.has(file[0])) files.set(file[0], await fs.readFile(path.join(WEB, file[0])));
        return send(res, 200, req.method === 'HEAD' ? '' : files.get(file[0]), file[1]);
      }
      if (url.pathname === '/api/playbook') return send(res, 200, PLAYBOOK);
      if (url.pathname === '/api/state') {
        const { dir: root, state } = await projectState();
        if (!state) return send(res, 200, { dir: root, state: null });
        const etag = `"rev-${state.rev}"`;
        if (req.headers['if-none-match'] === etag) return send(res, 304, '', 'text/plain', { ETag: etag });
        return send(res, 200, { dir: root, state, view: view(state) }, undefined, { ETag: etag });
      }
      if (url.pathname === '/api/monitor') return send(res, 200, await runMonitor(url.searchParams.get('fresh') === '1'));
      return send(res, 404, { error: 'missing', message: 'not found' });
    }

    if (req.method !== 'POST') return send(res, 405, { error: 'method', message: 'method not allowed' }, undefined, { Allow: 'GET, HEAD, POST' });
    // Writes only from this page: same Origin, JSON body (a cross-site form can't send JSON without a preflight).
    if (!origins().has(String(req.headers.origin ?? ''))) return send(res, 403, { error: 'origin', message: 'writes are accepted only from the panel page' });
    if (!String(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) return send(res, 415, { error: 'type', message: 'send JSON' });
    const site = req.headers['sec-fetch-site'];
    if (site && site !== 'same-origin') return send(res, 403, { error: 'origin', message: 'cross-site request refused' });

    let body;
    try {
      body = JSON.parse(await readBody(req));
    } catch (e) {
      if (e.code === 'too-large') return send(res, 413, { error: 'too-large', message: e.message }, undefined, { Connection: 'close' });
      return send(res, 400, { error: 'invalid', message: 'body is not JSON' });
    }
    if (typeof body !== 'object' || body === null) return send(res, 400, { error: 'invalid', message: 'body must be an object' });

    if (url.pathname === '/api/init') {
      const root = findProject(dir) ?? dir;
      const state = await create(root, { name: body.name, oneLiner: body.oneLiner ?? '' });
      return send(res, 200, { dir: root, state, view: view(state) });
    }
    if (url.pathname === '/api/action') {
      if (!ACTIONS.includes(body.action)) return send(res, 400, { error: 'unknown', message: `unknown action "${body.action}"` });
      if (!Number.isInteger(body.rev)) return send(res, 400, { error: 'invalid', message: 'rev (the revision you last saw) is required' });
      const root = findProject(dir) ?? dir;
      const state = await mutate(root, body.action, body.args ?? {}, { expectRev: body.rev });
      monitorCache = null;
      return send(res, 200, { dir: root, state, view: view(state) });
    }
    return send(res, 404, { error: 'missing', message: 'not found' });
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      if (e instanceof PulgaError) {
        const extra = {};
        if (e.blockers) extra.blockers = e.blockers;
        if (e.state) Object.assign(extra, { state: e.state, view: view(e.state) });
        return send(res, STATUS[e.code] ?? 400, { error: e.code, message: e.message, ...extra });
      }
      process.stderr.write(`pulga panel: ${e.stack ?? e}\n`);
      if (!res.headersSent) send(res, 500, { error: 'server', message: 'unexpected error; see the panel terminal' });
    });
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 10_000;
  server.on('listening', () => {
    port = server.address().port;
  });
  return server;
}

/** Starts the panel on the first free port from `port` (up to ten tries). */
export async function start({ dir = process.cwd(), port = DEFAULT_PORT, quiet = false } = {}) {
  const root = path.resolve(dir);
  for (let attempt = 0; attempt < 10; attempt++) {
    const server = createServer({ dir: root });
    const tryPort = port === 0 ? 0 : port + attempt;
    const ok = await new Promise((resolve, reject) => {
      server.once('error', (e) => (e.code === 'EADDRINUSE' ? resolve(false) : reject(e)));
      server.listen(tryPort, '127.0.0.1', () => resolve(true));
    });
    if (ok) {
      const url = `http://127.0.0.1:${server.address().port}`;
      if (!quiet) {
        process.stdout.write(`Pulga panel: ${url}\n`);
        process.stdout.write(`Project: ${findProject(root) ?? `${root} (no .pulga yet: start one from the page)`}\n`);
      }
      return { server, url };
    }
  }
  throw new Error(`no free port from ${port} to ${port + 9}`);
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const args = process.argv.slice(2);
  const get = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  };
  start({ dir: get('--dir') ?? process.cwd(), port: get('--port') ? Number(get('--port')) : DEFAULT_PORT }).catch((e) => {
    process.stderr.write(`pulga panel: ${e.message}\n`);
    process.exitCode = 1;
  });
}
