#!/usr/bin/env node
// pulga: the command line the skill (and you) use to read and change a project's build state.
// No dependencies; Node 20+. Run `node pulga.mjs help`.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PHASES, DECISIONS, GATES, LESSONS, PRINCIPLES } from '../playbook/playbook.mjs';
import { create, load, mutate, findProject, PulgaError, DIR, writeAtomic } from './lib/state.mjs';
import { view, recommended, answersOf, applies, optionLabel, phaseView } from './lib/view.mjs';
import { envPresence } from './lib/monitor.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

const HELP = `pulga: step-by-step product build state

  init --name <name> [--one-liner <text>] [--phase <id>]   start a project in the current folder
  status [--json]                                           where the build stands and what is next
  phase [<id>] [--json]                                     a phase's decisions, gates and traps
  ask [<phase>]                                             open decisions as question-tool JSON (max 4)
  decide <decision> <option|other> [--note <text>]          record a decision
  undecide <decision>                                       reopen a decision
  check <gate> [--note <evidence>]  |  uncheck <gate>       tick or untick a gate
  advance [--force --note <why>]                            go to the next phase (all gates must pass)
  goto <phase>                                              jump to a phase (adopting an existing project)
  product [--name] [--one-liner] [--buyer] [--metric]       edit the product's details
  task add <text> [--owner user|claude] [--phase <id>]      add a task (owner user = only the person can do it)
  task done <n> | task undo <n> | task rm <n> | tasks        manage tasks
  service <id> [--name --status planned|sandbox|live|off --plan --monthly <n> --url --env A,B --notes]
                                                            record a service (id: a decision id or custom.<name>)
  service rm <id>                                           reset a service
  health add <name> <url> | health rm <name>                endpoints the panel watches
  econ [--price --units --cost --fees --free-users --free-units]   unit economics inputs
  budget <monthly>                                          monthly spending budget
  env-file <path>  |  env                                   where secrets live; which required names are set
  log <text>                                                add a note to the log
  lessons [--phase <id>] [--keep]                           traps (or principles worth keeping)
  export                                                    write .pulga/PLAN.md for people to read
  panel [--port <n>]                                        start the web panel on 127.0.0.1

  --dir <path>  use that project instead of the nearest .pulga above the current folder`;

function parse(argv) {
  const pos = [];
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) opt[key] = true;
      else {
        opt[key] = next;
        i++;
      }
    } else pos.push(a);
  }
  return { pos, opt };
}

function out(line = '') {
  process.stdout.write(line + '\n');
}

function money(n) {
  if (n === null || n === undefined) return '?';
  return `$${n.toFixed(n !== 0 && Math.abs(n) < 1 ? 4 : 2)}`;
}

async function projectDir(opt, { mustExist = true } = {}) {
  if (opt.dir) return path.resolve(String(opt.dir));
  const found = findProject(process.cwd());
  if (found) return found;
  if (mustExist) throw new PulgaError('missing', `no .pulga project here or above; run "pulga init --name <name>" in the product's folder`);
  return process.cwd();
}

async function current(opt) {
  const dir = await projectDir(opt);
  const state = await load(dir);
  if (!state) throw new PulgaError('missing', `no pulga project in ${dir}`);
  return { dir, state };
}

async function act(opt, action, args) {
  const dir = await projectDir(opt);
  return mutate(dir, action, args);
}

function statusText(state, dir) {
  const v = view(state);
  const a = v.answers;
  const lines = [];
  lines.push(`${state.product.name}${state.product.oneLiner ? ` - ${state.product.oneLiner}` : ''}`);
  const type = a['product.type'] ? optionLabel(DECISIONS.find((d) => d.id === 'product.type'), a['product.type'], state.decisions['product.type'].note) : 'type not chosen';
  lines.push(`${type} | AI: ${a['product.ai'] ?? '?'} | overall ${v.progress}% | rev ${state.rev}`);
  const c = v.current;
  lines.push('');
  lines.push(`Phase ${c.n}/${PHASES.length - 1} ${c.title}: ${c.goal}`);
  lines.push(`  decisions ${c.counts.decided}/${c.counts.decisions}, gates ${c.counts.checked}/${c.counts.gates}`);
  const decide = v.next.filter((x) => x.kind === 'decide');
  const check = v.next.filter((x) => x.kind === 'check');
  if (decide.length) {
    lines.push('Open decisions:');
    for (const d of decide) lines.push(`  ${d.id}: ${d.text}${d.hint ? ` (recommended: ${d.hint})` : ''}`);
  }
  if (check.length) {
    lines.push('Open gates:');
    for (const g of check) lines.push(`  ${g.id}: ${g.text}`);
  }
  if (!decide.length && !check.length) lines.push(`All done here: run "pulga advance".`);
  if (v.tasks.user.length) {
    lines.push('Waiting on the person:');
    for (const t of v.tasks.user) lines.push(`  #${t.id} ${t.text}`);
  }
  if (v.tasks.claude.length) {
    lines.push('Agent tasks:');
    for (const t of v.tasks.claude) lines.push(`  #${t.id} ${t.text}`);
  }
  const e = v.economics;
  if (e.complete) {
    lines.push(`Economics: ${money(e.marginUser)} margin per paying user (${e.marginPct?.toFixed(0)}%), break-even ${e.breakEven ?? 'never'} paying users, spend ${money(e.spend)}/month${e.budget !== null ? ` of ${money(e.budget)}` : ''}`);
  }
  lines.push(`Project: ${dir}`);
  return lines.join('\n');
}

function phaseText(state, phase) {
  const answers = answersOf(state);
  const pv = phaseView(state, phase);
  const lines = [`Phase ${phase.n} ${phase.title} [${pv.status}]: ${phase.goal}`, ''];
  const decisions = phase.decisions.filter((d) => applies(d, answers));
  if (decisions.length) lines.push('DECISIONS (* recommended, > chosen)');
  for (const d of decisions) {
    const rec = recommended(d, answers);
    const chosen = state.decisions[d.id];
    lines.push(`- ${d.id}: ${d.question}`);
    lines.push(`  why: ${d.why}`);
    for (const o of d.options) {
      const mark = chosen?.choice === o.id ? '>' : o.id === rec ? '*' : ' ';
      lines.push(`  ${mark} ${o.id}: ${o.label}. ${o.summary} When: ${o.when}`);
    }
    if (chosen?.choice === 'other') lines.push(`  > other: ${chosen.note}`);
    else if (chosen?.note) lines.push(`    note: ${chosen.note}`);
  }
  const gates = phase.gates.filter((g) => applies(g, answers));
  if (gates.length) lines.push('', 'GATES ([x] done)');
  for (const g of gates) {
    const done = state.gates[g.id]?.done;
    lines.push(`[${done ? 'x' : ' '}] ${g.id}: ${g.label}`);
    lines.push(`    verify: ${g.how}${done && state.gates[g.id].note ? ` | evidence: ${state.gates[g.id].note}` : ''}`);
  }
  const traps = LESSONS.filter((l) => l.phase === phase.id);
  if (traps.length) lines.push('', 'TRAPS (from a real build)');
  for (const l of traps) lines.push(`- ${l.title}: ${l.rule}`);
  const keep = PRINCIPLES.filter((p) => p.phase === phase.id);
  if (keep.length) lines.push('', 'KEEP DOING');
  for (const p of keep) lines.push(`- ${p.title}: ${p.text}`);
  lines.push('', `More: references/phase-${phase.n}-${phase.id}.md`);
  return lines.join('\n');
}

/** Up to four open decisions, shaped for a multiple-choice question tool (recommended option first). */
function askJson(state, phase) {
  const answers = answersOf(state);
  const open = phase.decisions.filter((d) => applies(d, answers) && !state.decisions[d.id]).slice(0, 4);
  const questions = [];
  const ids = [];
  for (const d of open) {
    const rec = recommended(d, answers);
    const ordered = rec ? [d.options.find((o) => o.id === rec), ...d.options.filter((o) => o.id !== rec)] : d.options;
    questions.push({
      question: d.question,
      header: d.short,
      multiSelect: false,
      options: ordered.map((o) => ({ label: o.id === rec ? `${o.label} (Recommended)` : o.label, description: `${o.summary} Pick when: ${o.when}` })),
    });
    ids.push({ decision: d.id, options: ordered.map((o) => o.id) });
  }
  return { phase: phase.id, questions, ids };
}

function exportMarkdown(state) {
  const v = view(state);
  const L = [];
  L.push(`# ${state.product.name}`, '');
  if (state.product.oneLiner) L.push(`> ${state.product.oneLiner}`, '');
  if (state.product.buyer) L.push(`**Buyer:** ${state.product.buyer}  `);
  if (state.product.metric) L.push(`**30-day metric:** ${state.product.metric}  `);
  L.push(`**Current phase:** ${v.current.n} ${v.current.title} (${v.progress}% of the playbook done)`, '');
  L.push(`Generated by pulga from \`.pulga/state.json\` (revision ${state.rev}). Edit through the panel or the CLI, not here.`, '');
  for (const p of v.phases) {
    if (!p.total) continue;
    L.push(`## ${p.n}. ${p.title} (${p.status})`, '', p.goal, '');
    if (p.decisions.length) {
      L.push('| Decision | Choice | Note |', '|---|---|---|');
      for (const d of p.decisions) L.push(`| ${d.question} | ${d.choiceLabel ?? '_open_'}${d.recommendedLabel && d.choice !== d.recommended ? ` (recommended: ${d.recommendedLabel})` : ''} | ${(d.choice === 'other' ? '' : d.note).replace(/\|/g, '\\|').replace(/\n/g, ' ')} |`);
      L.push('');
    }
    for (const g of p.gates) L.push(`- [${g.done ? 'x' : ' '}] ${g.label}${g.note ? ` (${g.note.replace(/\n/g, ' ')})` : ''}`);
    L.push('');
  }
  if (v.services.length) {
    L.push('## Services', '', '| Service | Status | Plan | $/month | Env names |', '|---|---|---|---|---|');
    for (const s of v.services) L.push(`| ${s.name} | ${s.status} | ${s.plan || '-'} | ${s.monthly} | ${s.env.join(', ') || '-'} |`);
    L.push('');
  }
  const open = state.tasks.filter((t) => !t.done);
  if (open.length) {
    L.push('## Open tasks', '');
    for (const t of open) L.push(`- [ ] #${t.id} (${t.owner === 'user' ? 'owner' : 'agent'}) ${t.text}`);
    L.push('');
  }
  const e = v.economics;
  if (e.complete) {
    L.push('## Unit economics', '');
    L.push(`- Price ${money(e.price)} per paying user per month, ${e.units} units used, ${money(e.cost)} cost per unit, ${e.fees}% payment fees`);
    L.push(`- Margin ${money(e.marginUser)} per paying user (${e.marginPct?.toFixed(1)}%)`);
    L.push(`- Fixed ${money(e.fixed)}/month, free tier ${money(e.freeCost)}/month, break-even at ${e.breakEven ?? 'never (no margin)'} paying users`, '');
  }
  return L.join('\n');
}

async function main(argv) {
  const { pos, opt } = parse(argv);
  const cmd = pos.shift() ?? 'status';
  switch (cmd) {
    case 'help':
    case '-h':
      out(HELP);
      return;
    case 'init': {
      if (!opt.name || opt.name === true) throw new PulgaError('invalid', 'init needs --name <name>');
      const dir = opt.dir ? path.resolve(String(opt.dir)) : process.cwd();
      const state = await create(dir, { name: String(opt.name), oneLiner: opt.oneLiner ? String(opt.oneLiner) : '', phase: opt.phase ? String(opt.phase) : 'intake' });
      out(`Started "${state.product.name}" in ${path.join(dir, DIR)} at phase ${state.phase}.`);
      out(`Commit .pulga/state.json with the code; it is the plan and the decision log.`);
      return;
    }
    case 'status': {
      const { dir, state } = await current(opt);
      if (opt.json) out(JSON.stringify({ state, view: view(state) }, null, 2));
      else out(statusText(state, dir));
      return;
    }
    case 'phase': {
      const { state } = await current(opt);
      const phase = PHASES.find((p) => p.id === (pos[0] ?? state.phase));
      if (!phase) throw new PulgaError('invalid', `unknown phase "${pos[0]}"`);
      if (opt.json) out(JSON.stringify(phaseView(state, phase), null, 2));
      else out(phaseText(state, phase));
      return;
    }
    case 'ask': {
      const { state } = await current(opt);
      const phase = PHASES.find((p) => p.id === (pos[0] ?? state.phase));
      if (!phase) throw new PulgaError('invalid', `unknown phase "${pos[0]}"`);
      out(JSON.stringify(askJson(state, phase), null, 2));
      return;
    }
    case 'decide': {
      if (pos.length < 2) throw new PulgaError('invalid', 'decide <decision> <option|other> [--note <text>]');
      const s = await act(opt, 'decide', { id: pos[0], choice: pos[1], note: opt.note === true ? '' : opt.note });
      const d = DECISIONS.find((x) => x.id === pos[0]);
      out(`${pos[0]} = ${optionLabel(d, s.decisions[pos[0]].choice, s.decisions[pos[0]].note)}`);
      return;
    }
    case 'undecide':
      await act(opt, 'undecide', { id: pos[0] });
      out(`${pos[0]} reopened`);
      return;
    case 'check':
    case 'uncheck': {
      await act(opt, cmd, { id: pos[0], note: opt.note === true ? '' : opt.note });
      out(`${cmd === 'check' ? 'Checked' : 'Unchecked'}: ${GATES.find((g) => g.id === pos[0]).label}`);
      return;
    }
    case 'advance': {
      try {
        const s = await act(opt, 'advance', { force: opt.force === true, note: typeof opt.note === 'string' ? opt.note : '' });
        const p = PHASES.find((x) => x.id === s.phase);
        out(`Now at phase ${p.n} ${p.title}: ${p.goal}`);
      } catch (e) {
        if (e.code !== 'blocked') throw e;
        out(`Not yet. ${e.message}:`);
        for (const b of e.blockers) out(`  ${b.kind} ${b.id}: ${b.text}`);
        out(`Finish them, or run "pulga advance --force --note <why>" to pass with them open.`);
        process.exitCode = 2;
      }
      return;
    }
    case 'goto': {
      const s = await act(opt, 'goto', { phase: pos[0] });
      out(`Now at phase ${PHASES.find((p) => p.id === s.phase).title}`);
      return;
    }
    case 'product': {
      await act(opt, 'product', { name: str(opt.name), oneLiner: str(opt.oneLiner), buyer: str(opt.buyer), metric: str(opt.metric) });
      out('Product updated');
      return;
    }
    case 'tasks': {
      const { state } = await current(opt);
      const open = state.tasks.filter((t) => !t.done);
      if (!open.length) out('No open tasks.');
      for (const t of open) out(`#${t.id} [${t.owner}] (${t.phase}) ${t.text}`);
      return;
    }
    case 'task': {
      const sub = pos.shift();
      if (sub === 'add') {
        const s = await act(opt, 'task-add', { text: pos.join(' '), owner: str(opt.owner) ?? 'claude', phase: str(opt.phase) });
        out(`Task #${s.nextTask - 1} added`);
      } else if (sub === 'done' || sub === 'undo') {
        await act(opt, 'task-done', { id: pos[0], done: sub === 'done' });
        out(`Task #${pos[0]} ${sub === 'done' ? 'done' : 'reopened'}`);
      } else if (sub === 'rm') {
        await act(opt, 'task-remove', { id: pos[0] });
        out(`Task #${pos[0]} removed`);
      } else throw new PulgaError('invalid', 'task add|done|undo|rm');
      return;
    }
    case 'service': {
      if (pos[0] === 'rm') {
        await act(opt, 'service-remove', { id: pos[1] });
        out(`Service ${pos[1]} reset`);
        return;
      }
      const args = { id: pos[0] };
      for (const k of ['name', 'category', 'status', 'plan', 'monthly', 'url', 'env', 'notes']) if (opt[k] !== undefined) args[k] = opt[k] === true ? '' : opt[k];
      await act(opt, 'service-set', args);
      out(`Service ${pos[0]} saved`);
      return;
    }
    case 'health': {
      const sub = pos.shift();
      if (sub === 'add') await act(opt, 'health-add', { name: pos[0], url: pos[1] });
      else if (sub === 'rm') await act(opt, 'health-remove', { name: pos[0] });
      else throw new PulgaError('invalid', 'health add <name> <url> | health rm <name>');
      out('Health checks saved');
      return;
    }
    case 'econ': {
      const map = { price: 'price', units: 'units', cost: 'cost', fees: 'fees', freeUsers: 'freeUsers', freeUnits: 'freeUnits' };
      const args = {};
      for (const [flag, key] of Object.entries(map)) if (opt[flag] !== undefined) args[key] = opt[flag];
      const s = await act(opt, 'econ', args);
      const e = view(s).economics;
      out(e.complete ? `Margin ${money(e.marginUser)} per paying user (${e.marginPct?.toFixed(1)}%), break-even ${e.breakEven ?? 'never'} paying users` : 'Saved. Set --price, --units and --cost to see the margin.');
      return;
    }
    case 'budget':
      await act(opt, 'budget', { monthly: pos[0] });
      out(`Budget saved`);
      return;
    case 'env-file':
      await act(opt, 'env-file', { path: pos[0] });
      out(`Env file set to ${pos[0]}`);
      return;
    case 'env': {
      const { dir, state } = await current(opt);
      const names = [...new Set(view(state).services.flatMap((s) => s.env))];
      const r = await envPresence(dir, state.envFile, names);
      out(r.found ? `Env file ${r.file}` : `Env file ${r.file} not found`);
      for (const [n, ok] of Object.entries(r.names)) out(`  ${ok ? 'set    ' : 'MISSING'} ${n}`);
      if (!names.length) out('  No services with env names yet.');
      return;
    }
    case 'log':
      await act(opt, 'log', { text: pos.join(' ') });
      out('Logged');
      return;
    case 'lessons': {
      const list = opt.keep ? PRINCIPLES : LESSONS;
      for (const l of list.filter((x) => !opt.phase || x.phase === opt.phase)) {
        if (opt.keep) out(`- [${l.phase}] ${l.title}: ${l.text}`);
        else out(`- [${l.phase}] ${l.title}\n  seen: ${l.seen}\n  cost: ${l.cost}\n  rule: ${l.rule}`);
      }
      return;
    }
    case 'export': {
      const { dir, state } = await current(opt);
      const file = path.join(dir, DIR, 'PLAN.md');
      await writeAtomic(file, exportMarkdown(state) + '\n');
      out(`Wrote ${file}`);
      return;
    }
    case 'panel': {
      const dir = await projectDir(opt, { mustExist: false });
      const { start } = await import(pathToFileURL(path.join(HERE, '..', 'panel', 'server.mjs')).href);
      await start({ dir, port: opt.port ? Number(opt.port) : undefined });
      return;
    }
    default:
      throw new PulgaError('invalid', `unknown command "${cmd}". Run "pulga help".`);
  }
}

function str(v) {
  return v === undefined ? undefined : v === true ? '' : String(v);
}

export { exportMarkdown, askJson, statusText };

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  main(process.argv.slice(2)).catch((e) => {
    if (e instanceof PulgaError) {
      process.stderr.write(`pulga: ${e.message}\n`);
      process.exitCode = 1;
    } else {
      process.stderr.write(`pulga: unexpected error: ${e.stack ?? e}\n`);
      process.exitCode = 3;
    }
  });
}

export { main };
