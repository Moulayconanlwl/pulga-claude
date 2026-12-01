import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHASES, DECISIONS, GATES, LESSONS, PRINCIPLES, TYPES } from '../skills/pulga/playbook/playbook.mjs';
import { plan } from '../tools/build-docs.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = path.join(ROOT, 'skills', 'pulga');

const unique = (list, what) => {
  const seen = new Set();
  for (const id of list) {
    assert.ok(!seen.has(id), `duplicate ${what} id: ${id}`);
    seen.add(id);
  }
};

test('ids are unique and well formed', () => {
  unique(PHASES.map((p) => p.id), 'phase');
  unique([...DECISIONS.map((d) => d.id), ...GATES.map((g) => g.id)], 'decision/gate');
  unique(LESSONS.map((l) => l.id), 'lesson');
  unique(PRINCIPLES.map((p) => p.id), 'principle');
  for (const id of [...DECISIONS, ...GATES].map((x) => x.id)) assert.match(id, /^[a-z]+\.[a-z0-9-]+$/, id);
  PHASES.forEach((p, i) => assert.equal(p.n, i, `phase ${p.id} is numbered ${p.n}, expected ${i}`));
});

test('every decision fits a multiple-choice question', () => {
  for (const d of DECISIONS) {
    assert.ok(d.short.length <= 12, `${d.id}: short label "${d.short}" is over 12 characters`);
    assert.ok(d.options.length >= 2 && d.options.length <= 4, `${d.id}: needs 2-4 options, has ${d.options.length}`);
    unique(d.options.map((o) => o.id), `${d.id} option`);
    for (const o of d.options) {
      assert.ok(o.label.split(/\s+/).length <= 5, `${d.id}.${o.id}: label over 5 words`);
      assert.ok(o.id !== 'other', `${d.id}: "other" is reserved for the user's own answer`);
      assert.ok(o.summary && o.when, `${d.id}.${o.id}: needs a summary and a "when"`);
    }
  }
});

test('recommendations, conditions and types point at things that exist', () => {
  const byId = new Map(DECISIONS.map((d) => [d.id, d]));
  const checkCondition = (where, map) => {
    for (const [id, allowed] of Object.entries(map)) {
      const d = byId.get(id);
      assert.ok(d, `${where}: refers to unknown decision ${id}`);
      for (const a of allowed) assert.ok(d.options.some((o) => o.id === a), `${where}: ${id} has no option ${a}`);
    }
  };
  for (const d of DECISIONS) {
    const rules = d.recommend ?? [];
    assert.ok(rules.filter((r) => !r.if).length <= 1, `${d.id}: more than one default recommendation`);
    const def = rules.findIndex((r) => !r.if);
    if (def >= 0) assert.equal(def, rules.length - 1, `${d.id}: the default rule must come last or it hides the others`);
    for (const r of rules) {
      assert.ok(d.options.some((o) => o.id === r.pick), `${d.id}: recommends unknown option ${r.pick}`);
      if (r.if) checkCondition(`${d.id} recommend`, r.if);
    }
  }
  for (const item of [...DECISIONS, ...GATES]) {
    if (item.requires) checkCondition(`${item.id} requires`, item.requires);
    for (const t of item.types ?? []) assert.ok(TYPES.includes(t), `${item.id}: unknown type ${t}`);
  }
});

test('lessons and principles are complete and belong to a phase', () => {
  const phases = new Set(PHASES.map((p) => p.id));
  for (const l of LESSONS) {
    assert.ok(phases.has(l.phase), `${l.id}: unknown phase ${l.phase}`);
    for (const k of ['title', 'seen', 'cost', 'rule']) assert.ok(l[k]?.length > 10, `${l.id}: ${k} is missing or too short`);
  }
  for (const p of PRINCIPLES) assert.ok(phases.has(p.phase) && p.text.length > 20, `${p.id}: incomplete`);
});

test('services list env var names only', () => {
  for (const d of DECISIONS) {
    for (const o of d.options) {
      if (!o.service) continue;
      assert.ok(o.service.name && o.service.category, `${d.id}.${o.id}: service needs a name and category`);
      assert.match(o.service.url, /^https:\/\//, `${d.id}.${o.id}: service url must be https`);
      for (const n of o.service.env) assert.match(n, /^[A-Z][A-Z0-9_]*$/, `${d.id}.${o.id}: env name ${n}`);
    }
  }
});

test('the generated docs match the playbook', async () => {
  for (const { file, expected, actual } of await plan()) {
    assert.equal(actual.replace(/\r\n/g, '\n'), expected.replace(/\r\n/g, '\n'), `${path.relative(ROOT, file)} is out of date: run npm run docs`);
  }
});

test('every reference and template the skill points to exists', async () => {
  const skill = await fs.readFile(path.join(SKILL, 'SKILL.md'), 'utf8');
  for (const m of skill.matchAll(/`((?:references|templates)\/[a-z0-9.-]+)`/g)) {
    assert.ok(existsSync(path.join(SKILL, m[1])), `SKILL.md points to missing ${m[1]}`);
  }
  for (const p of PHASES) assert.ok(existsSync(path.join(SKILL, 'references', `phase-${p.n}-${p.id}.md`)), `missing reference for ${p.id}`);
});

test('SKILL.md frontmatter is valid', async () => {
  const text = (await fs.readFile(path.join(SKILL, 'SKILL.md'), 'utf8')).replace(/\r\n/g, '\n');
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  assert.ok(m, 'frontmatter missing');
  assert.match(m[1], /^name: pulga$/m);
  const desc = /description: >-\n((?:  .*\n?)+)/.exec(m[1] + '\n')?.[1].replace(/\n\s*/g, ' ').trim();
  assert.ok(desc, 'description missing');
  assert.ok(desc.length <= 1024, `description is ${desc.length} characters (max 1024)`);
  assert.ok(!/[<>]/.test(desc), 'description must not contain angle brackets');
  assert.ok(text.split('\n').length <= 250, 'SKILL.md is over 250 lines: move detail into references/');
});

test('the plugin manifests parse and agree', async () => {
  const market = JSON.parse(await fs.readFile(path.join(ROOT, '.claude-plugin', 'marketplace.json'), 'utf8'));
  const plugin = JSON.parse(await fs.readFile(path.join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.equal(market.plugins[0].name, plugin.name);
  assert.equal(market.plugins[0].source, './');
  const pkg = JSON.parse(await fs.readFile(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.version, plugin.version, 'package.json and plugin.json versions differ');
  assert.equal(pkg.dependencies, undefined, 'no runtime dependencies allowed');
});
