#!/usr/bin/env node
// Writes the parts of skills/pulga/references/*.md that come from the playbook, so the prose and the data
// can never disagree.
//
//   node tools/build-docs.mjs          rewrite the generated parts
//   node tools/build-docs.mjs --check  exit 1 if any generated part is out of date (CI and tests run this)
//
// In each phase file, everything between the START and END markers is replaced; the prose around them is
// hand-written. references/lessons.md is generated whole.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHASES, LESSONS, PRINCIPLES } from '../skills/pulga/playbook/playbook.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REFS = path.join(ROOT, 'skills', 'pulga', 'references');
export const START = '<!-- pulga:generated:start (from playbook/playbook.mjs by tools/build-docs.mjs; edit the playbook, then run npm run docs) -->';
export const END = '<!-- pulga:generated:end -->';

const TYPE_NAMES = { 'web-app': 'web app', 'mobile-app': 'mobile app', api: 'API or agent tool', 'local-tool': 'local tool' };
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const optionName = (d, id) => d.options.find((o) => o.id === id)?.label ?? id;

function condition(map) {
  return Object.entries(map)
    .map(([id, ok]) => `\`${id}\` is ${ok.map((x) => `\`${x}\``).join(' or ')}`)
    .join(' and ');
}

function scope(item) {
  const parts = [];
  if (item.types) parts.push(`only for a ${item.types.map((t) => TYPE_NAMES[t]).join(', ')}`);
  if (item.requires) parts.push(`only when ${condition(item.requires)}`);
  return parts.length ? parts.join('; ') : '';
}

export function phaseSection(phase) {
  const L = [START, ''];
  if (phase.decisions.length) {
    L.push('## Decisions', '');
    for (const d of phase.decisions) {
      L.push(`### ${d.question}`, '', `\`${d.id}\`: ${d.why}`, '');
      const s = scope(d);
      if (s) L.push(`Applies ${s}.`, '');
      const def = (d.recommend ?? []).find((r) => !r.if)?.pick;
      L.push('| Option | What it is | Pick it when |', '|---|---|---|');
      for (const o of d.options) {
        L.push(`| **${cell(o.label)}**${o.id === def ? ' (recommended)' : ''} <br>\`${o.id}\` | ${cell(o.summary)} | ${cell(o.when)} |`);
      }
      L.push('');
      const conditional = (d.recommend ?? []).filter((r) => r.if);
      for (const r of conditional) L.push(`Recommended instead: **${optionName(d, r.pick)}** when ${condition(r.if)}.`);
      if (!d.recommend?.length) L.push(`No default: this one is the user's call.`);
      if (conditional.length || !d.recommend?.length) L.push('');
    }
  }
  if (phase.gates.length) {
    L.push('## Gates', '', 'The phase is done when every gate that applies is checked, with evidence.', '');
    for (const g of phase.gates) {
      const s = scope(g);
      L.push(`- [ ] \`${g.id}\`: ${g.label} *Verify:* ${g.how}${s ? ` (${s})` : ''}`);
    }
    L.push('');
  }
  const traps = LESSONS.filter((l) => l.phase === phase.id);
  if (traps.length) {
    L.push('## Traps from a real build', '');
    for (const l of traps) L.push(`- **${l.title}.** ${l.rule} ([what happened](lessons.md#${l.id}))`);
    L.push('');
  }
  const keep = PRINCIPLES.filter((p) => p.phase === phase.id);
  if (keep.length) {
    L.push('## Keep doing', '');
    for (const p of keep) L.push(`- **${p.title}.** ${p.text}`);
    L.push('');
  }
  L.push(END);
  return L.join('\n');
}

export function lessonsFile() {
  const L = [
    '# Lessons',
    '',
    '<!-- Generated from playbook/playbook.mjs by tools/build-docs.mjs. Edit the playbook, then run npm run docs. -->',
    '',
    'Everything here happened while one product went from an idea to paying users: one founder, one AI coding agent,',
    'about 140 pull requests in four weeks. Each trap says what happened, what it cost and the rule that would have',
    'prevented it. The rules are built into the phases as gates and recommended options; this page is the evidence.',
    '',
    '## Traps',
    '',
  ];
  for (const phase of PHASES) {
    const list = LESSONS.filter((l) => l.phase === phase.id);
    if (!list.length) continue;
    L.push(`### Phase ${phase.n}: ${phase.title}`, '');
    for (const l of list) {
      L.push(`<a id="${l.id}"></a>`, `#### ${l.title}`, '', `- **What happened:** ${l.seen}`, `- **What it cost:** ${l.cost}`, `- **Rule:** ${l.rule}`, '');
    }
  }
  L.push('## Keep doing', '', 'What worked by the end, and is worth setting up from the start.', '');
  for (const phase of PHASES) {
    const list = PRINCIPLES.filter((p) => p.phase === phase.id);
    if (!list.length) continue;
    L.push(`### Phase ${phase.n}: ${phase.title}`, '');
    for (const p of list) L.push(`<a id="keep-${p.id}"></a>`, `- **${p.title}.** ${p.text}`);
    L.push('');
  }
  return L.join('\n');
}

export function phaseFile(phase) {
  return path.join(REFS, `phase-${phase.n}-${phase.id}.md`);
}

/** Returns [{ file, expected, actual }] for every generated part. */
export async function plan() {
  const out = [];
  for (const phase of PHASES) {
    const file = phaseFile(phase);
    let actual;
    try {
      actual = await fs.readFile(file, 'utf8');
    } catch {
      throw new Error(`${path.relative(ROOT, file)} is missing: write its prose with the START/END markers first`);
    }
    const a = actual.indexOf(START.slice(0, 30));
    const b = actual.indexOf(END);
    if (a < 0 || b < 0 || b < a) throw new Error(`${path.relative(ROOT, file)} has no generated markers`);
    const expected = actual.slice(0, a) + phaseSection(phase) + actual.slice(b + END.length);
    out.push({ file, expected, actual });
  }
  const lessons = path.join(REFS, 'lessons.md');
  let actual = '';
  try {
    actual = await fs.readFile(lessons, 'utf8');
  } catch {}
  out.push({ file: lessons, expected: lessonsFile() + '\n', actual });
  return out;
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const check = process.argv.includes('--check');
  const items = await plan();
  let stale = 0;
  for (const { file, expected, actual } of items) {
    const norm = (s) => s.replace(/\r\n/g, '\n');
    if (norm(expected) === norm(actual)) continue;
    stale++;
    if (check) process.stderr.write(`out of date: ${path.relative(ROOT, file)}\n`);
    else await fs.writeFile(file, norm(expected), 'utf8');
  }
  if (check && stale) {
    process.stderr.write('Run: npm run docs\n');
    process.exitCode = 1;
  } else if (!check) process.stdout.write(stale ? `Updated ${stale} file(s)\n` : 'Docs already up to date\n');
}
