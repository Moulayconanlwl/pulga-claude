// The project's build state: .pulga/state.json in the product's repository.
//
// One small JSON document, kept in git next to the code it describes. Two writers can touch it (the agent
// through the CLI, the person through the panel), so every write:
//   - holds a lock file (created with O_EXCL; a lock older than STALE_MS is taken over),
//   - re-reads the file inside the lock and checks the revision the writer last saw (expectRev),
//   - applies the change to a copy, validates it, bumps `rev`, and replaces the file atomically
//     (write a temp file, then rename), retrying the rename when Windows or a sync client holds the file.
// A crash mid-write leaves the old file whole; two writers can never overwrite each other unseen.

import { promises as fs, existsSync } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { PHASES, DECISIONS, GATES } from '../../playbook/playbook.mjs';
import { applies, blockers, answersOf } from './view.mjs';

export const SCHEMA = 1;
export const DIR = '.pulga';
export const STALE_MS = 30_000;
const LOCK_WAIT_MS = 5_000;
const LOG_KEEP = 500;

export class PulgaError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.code = code;
    Object.assign(this, extra);
  }
}

export const stateFile = (dir) => path.join(dir, DIR, 'state.json');

/** The nearest folder at or above `start` that holds .pulga/state.json, or null. */
export function findProject(start) {
  let dir = path.resolve(start);
  for (;;) {
    if (existsSync(stateFile(dir))) return dir;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

/** Reads the state, or null when the project has none. Throws on a damaged or newer file. */
export async function load(dir) {
  let text;
  try {
    text = await fs.readFile(stateFile(dir), 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
  let state;
  try {
    state = JSON.parse(text);
  } catch {
    throw new PulgaError('corrupt', `${stateFile(dir)} is not valid JSON; fix it or restore it from git`);
  }
  if (typeof state !== 'object' || state === null || typeof state.schema !== 'number') {
    throw new PulgaError('corrupt', `${stateFile(dir)} is not a pulga state file`);
  }
  if (state.schema > SCHEMA) {
    throw new PulgaError('newer', `${stateFile(dir)} was written by a newer pulga (schema ${state.schema}); update the skill`);
  }
  return state;
}

export function blank({ name, oneLiner = '', phase = 'intake', now = new Date() }) {
  const at = now.toISOString();
  return {
    schema: SCHEMA,
    rev: 1,
    created: at,
    updated: at,
    product: { name: text(name, 80, 'name', true), oneLiner: text(oneLiner, 300, 'one-liner'), buyer: '', metric: '' },
    phase: phaseId(phase),
    passed: {},
    decisions: {},
    gates: {},
    tasks: [],
    nextTask: 1,
    services: {},
    health: [],
    economics: {},
    budget: {},
    envFile: '.env',
    log: [{ at, kind: 'init', text: `Project "${name}" started at phase ${phaseId(phase)}` }],
  };
}

/** Creates .pulga/state.json; refuses when one exists. */
export async function create(dir, product) {
  await fs.mkdir(path.join(dir, DIR), { recursive: true });
  return withLock(dir, async () => {
    if (existsSync(stateFile(dir))) throw new PulgaError('exists', `${stateFile(dir)} already exists`);
    const state = blank(product);
    await writeAtomic(path.join(dir, DIR, '.gitignore'), 'state.lock\n*.tmp\n');
    await writeAtomic(stateFile(dir), serialize(state));
    return state;
  });
}

/**
 * Applies one action under the lock. `expectRev`, when given, must equal the file's revision: a writer that
 * read an older state gets a 'conflict' error carrying the current state instead of overwriting it.
 */
export async function mutate(dir, action, args = {}, { expectRev, now = new Date() } = {}) {
  return withLock(dir, async () => {
    const current = await load(dir);
    if (!current) throw new PulgaError('missing', `no pulga project in ${dir}; run "pulga init" first`);
    if (expectRev !== undefined && expectRev !== current.rev) {
      throw new PulgaError('conflict', `the state changed (revision ${current.rev}, you had ${expectRev})`, { state: current });
    }
    const next = structuredClone(current);
    apply(next, action, args, now);
    next.rev = current.rev + 1;
    next.updated = now.toISOString();
    await writeAtomic(stateFile(dir), serialize(next));
    return next;
  });
}

export const ACTIONS = [
  'product', 'decide', 'undecide', 'check', 'uncheck', 'advance', 'goto',
  'task-add', 'task-done', 'task-remove', 'service-set', 'service-remove',
  'health-add', 'health-remove', 'econ', 'budget', 'env-file', 'log',
];

const SERVICE_STATUS = ['planned', 'sandbox', 'live', 'off'];
const OWNERS = ['user', 'claude'];
const ECON_FIELDS = ['price', 'units', 'cost', 'fees', 'freeUsers', 'freeUnits'];

/** Applies an action to `state` in place. Throws PulgaError('invalid' | 'blocked' | 'unknown', ...) and changes nothing visible then: callers pass a copy. */
export function apply(state, action, args, now = new Date()) {
  const at = now.toISOString();
  const note = (kind, line) => {
    state.log.push({ at, kind, text: line });
    if (state.log.length > LOG_KEEP) state.log.splice(0, state.log.length - LOG_KEEP);
  };
  switch (action) {
    case 'product': {
      for (const [key, max] of [['name', 80], ['oneLiner', 300], ['buyer', 300], ['metric', 200]]) {
        if (args[key] !== undefined) state.product[key] = text(args[key], max, key, key === 'name');
      }
      note('product', `Product details updated`);
      return;
    }
    case 'decide': {
      const d = decision(args.id);
      const choice = String(args.choice ?? '');
      if (choice !== 'other' && !d.options.some((o) => o.id === choice)) {
        throw new PulgaError('invalid', `"${choice}" is not an option of ${d.id} (options: ${d.options.map((o) => o.id).join(', ')}, other)`);
      }
      const why = text(args.note ?? '', 2000, 'note');
      if (choice === 'other' && why.length < 3) throw new PulgaError('invalid', `choosing "other" needs a note saying what was chosen`);
      state.decisions[d.id] = { choice, note: why, at };
      const label = choice === 'other' ? `other: ${why}` : d.options.find((o) => o.id === choice).label;
      note('decide', `${d.id} = ${label}`);
      return;
    }
    case 'undecide': {
      const d = decision(args.id);
      delete state.decisions[d.id];
      note('decide', `${d.id} reopened`);
      return;
    }
    case 'check':
    case 'uncheck': {
      const g = gate(args.id);
      if (action === 'check') {
        state.gates[g.id] = { done: true, note: text(args.note ?? '', 2000, 'note'), at };
        note('gate', `Checked: ${g.label}`);
      } else {
        delete state.gates[g.id];
        note('gate', `Unchecked: ${g.label}`);
      }
      return;
    }
    case 'advance': {
      const index = PHASES.findIndex((p) => p.id === state.phase);
      const phase = PHASES[index];
      const open = blockers(state, phase);
      const force = args.force === true;
      const why = text(args.note ?? '', 2000, 'note');
      if (open.length && !force) {
        throw new PulgaError('blocked', `${phase.title} has ${open.length} open item(s)`, { blockers: open });
      }
      if (open.length && why.length < 3) throw new PulgaError('invalid', `skipping open items needs a note saying why`);
      state.passed[phase.id] = { at, forced: open.length > 0, note: why };
      if (index < PHASES.length - 1) state.phase = PHASES[index + 1].id;
      note('phase', open.length ? `${phase.title} passed with ${open.length} open item(s): ${why}` : `${phase.title} passed`);
      return;
    }
    case 'goto': {
      state.phase = phaseId(args.phase);
      note('phase', `Moved to ${PHASES.find((p) => p.id === state.phase).title}`);
      return;
    }
    case 'task-add': {
      const owner = args.owner ?? 'claude';
      if (!OWNERS.includes(owner)) throw new PulgaError('invalid', `owner must be one of ${OWNERS.join(', ')}`);
      const task = { id: state.nextTask++, text: text(args.text, 500, 'task', true), owner, phase: args.phase ? phaseId(args.phase) : state.phase, done: false, at };
      state.tasks.push(task);
      note('task', `Task #${task.id} (${owner}): ${task.text}`);
      return;
    }
    case 'task-done':
    case 'task-remove': {
      const id = Number(args.id);
      const index = state.tasks.findIndex((t) => t.id === id);
      if (index < 0) throw new PulgaError('invalid', `no task #${args.id}`);
      const task = state.tasks[index];
      if (action === 'task-remove') {
        state.tasks.splice(index, 1);
        note('task', `Task #${id} removed`);
      } else {
        task.done = args.done !== false;
        task.doneAt = task.done ? at : undefined;
        note('task', `Task #${id} ${task.done ? 'done' : 'reopened'}: ${task.text}`);
      }
      return;
    }
    case 'service-set': {
      const id = serviceId(args.id);
      const s = { ...(state.services[id] ?? {}) };
      if (args.name !== undefined) s.name = text(args.name, 80, 'name', true);
      if (args.category !== undefined) s.category = text(args.category, 40, 'category');
      if (args.status !== undefined) {
        if (!SERVICE_STATUS.includes(args.status)) throw new PulgaError('invalid', `status must be one of ${SERVICE_STATUS.join(', ')}`);
        s.status = args.status;
      }
      if (args.plan !== undefined) s.plan = text(args.plan, 80, 'plan');
      if (args.monthly !== undefined) s.monthly = amount(args.monthly, 'monthly');
      if (args.url !== undefined) s.url = args.url === '' ? '' : httpUrl(args.url);
      if (args.env !== undefined) s.env = envNames(args.env);
      if (args.notes !== undefined) s.notes = text(args.notes, 1000, 'notes');
      if (id.startsWith('custom.') && !s.name) throw new PulgaError('invalid', `a custom service needs a name`);
      state.services[id] = s;
      note('service', `Service ${s.name ?? id} updated`);
      return;
    }
    case 'service-remove': {
      const id = serviceId(args.id);
      delete state.services[id];
      note('service', `Service ${id} reset`);
      return;
    }
    case 'health-add': {
      const name = text(args.name, 60, 'name', true);
      const url = httpUrl(args.url);
      const existing = state.health.find((h) => h.name === name);
      if (existing) existing.url = url;
      else {
        if (state.health.length >= 20) throw new PulgaError('invalid', `at most 20 health checks`);
        state.health.push({ name, url });
      }
      note('health', `Health check ${name}: ${url}`);
      return;
    }
    case 'health-remove': {
      const before = state.health.length;
      state.health = state.health.filter((h) => h.name !== args.name);
      if (state.health.length === before) throw new PulgaError('invalid', `no health check named "${args.name}"`);
      note('health', `Health check ${args.name} removed`);
      return;
    }
    case 'econ': {
      for (const key of ECON_FIELDS) {
        if (args[key] === undefined) continue;
        if (args[key] === null || args[key] === '') delete state.economics[key];
        else state.economics[key] = amount(args[key], key, key === 'fees' ? 100 : 1e9);
      }
      note('econ', `Economics updated`);
      return;
    }
    case 'budget': {
      if (args.monthly === null || args.monthly === '') delete state.budget.monthly;
      else state.budget.monthly = amount(args.monthly, 'monthly budget');
      note('econ', `Monthly budget: ${state.budget.monthly ?? 'none'}`);
      return;
    }
    case 'env-file': {
      const file = text(args.path, 500, 'path', true);
      if (/[\0\n\r]/.test(file)) throw new PulgaError('invalid', `bad path`);
      state.envFile = file;
      note('env', `Env file: ${file}`);
      return;
    }
    case 'log': {
      note('note', text(args.text, 2000, 'text', true));
      return;
    }
    default:
      throw new PulgaError('unknown', `unknown action "${action}"`);
  }
}

// ---------- validation helpers ----------

function text(value, max, field, required = false) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') throw new PulgaError('invalid', `${field} must be text`);
  // Control characters other than newline and tab are refused: they hide text in terminals and logs.
  if (/[\u0000-\u0008\u000b-\u001f\u007f]/.test(value)) throw new PulgaError('invalid', `${field} contains control characters`);
  const v = value.trim();
  if (required && !v) throw new PulgaError('invalid', `${field} is required`);
  if (v.length > max) throw new PulgaError('invalid', `${field} is longer than ${max} characters`);
  return v;
}

function amount(value, field, max = 1e9) {
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(n) || n < 0 || n > max) throw new PulgaError('invalid', `${field} must be a number from 0 to ${max}`);
  return n;
}

function httpUrl(value) {
  const v = text(value, 2000, 'url', true);
  let u;
  try {
    u = new URL(v);
  } catch {
    throw new PulgaError('invalid', `"${v}" is not a URL`);
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new PulgaError('invalid', `only http(s) URLs are allowed`);
  if (u.username || u.password) throw new PulgaError('invalid', `URLs with credentials are not stored`);
  return u.toString();
}

function envNames(value) {
  const list = Array.isArray(value) ? value : String(value).split(',');
  const names = [...new Set(list.map((s) => String(s).trim()).filter(Boolean))];
  for (const n of names) {
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,99}$/.test(n)) throw new PulgaError('invalid', `"${n}" is not an environment variable name`);
  }
  if (names.length > 40) throw new PulgaError('invalid', `at most 40 variable names per service`);
  return names;
}

function phaseId(id) {
  if (!PHASES.some((p) => p.id === id)) throw new PulgaError('invalid', `unknown phase "${id}" (phases: ${PHASES.map((p) => p.id).join(', ')})`);
  return id;
}

function decision(id) {
  const d = DECISIONS.find((x) => x.id === id);
  if (!d) throw new PulgaError('invalid', `unknown decision "${id}"`);
  return d;
}

function gate(id) {
  const g = GATES.find((x) => x.id === id);
  if (!g) throw new PulgaError('invalid', `unknown gate "${id}"`);
  return g;
}

function serviceId(id) {
  const v = String(id ?? '');
  if (DECISIONS.some((d) => d.id === v)) return v;
  if (/^custom\.[a-z0-9][a-z0-9-]{0,40}$/.test(v)) return v;
  throw new PulgaError('invalid', `service id must be a decision id (e.g. host.api) or custom.<name> in lowercase`);
}

// ---------- files ----------

export function serialize(state) {
  return JSON.stringify(state, null, 2) + '\n';
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function writeAtomic(file, content) {
  const tmp = `${file}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tmp, content, 'utf8');
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(tmp, file);
      return;
    } catch (e) {
      // Windows refuses to replace a file another process (antivirus, a sync client, an editor) holds open for a moment.
      if (attempt >= 20 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) {
        await fs.rm(tmp, { force: true });
        throw e;
      }
      await sleep(15 * (attempt + 1));
    }
  }
}

export async function withLock(dir, fn) {
  const lock = path.join(dir, DIR, 'state.lock');
  const deadline = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    try {
      const handle = await fs.open(lock, 'wx');
      await handle.writeFile(`${process.pid} ${new Date().toISOString()}\n`);
      await handle.close();
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      try {
        const st = await fs.stat(lock);
        if (Date.now() - st.mtimeMs > STALE_MS) {
          await fs.rm(lock, { force: true });
          continue;
        }
      } catch {
        continue; // released between our open and stat
      }
      if (Date.now() > deadline) throw new PulgaError('locked', `the state is locked by another writer (${lock}); try again`);
      await sleep(20);
    }
  }
  try {
    return await fn();
  } finally {
    await fs.rm(lock, { force: true });
  }
}

export { answersOf, applies };
