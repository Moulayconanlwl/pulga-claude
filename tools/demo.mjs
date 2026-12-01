#!/usr/bin/env node
// Makes a sample project (a fictional product, five phases in) to try the panel and the CLI on.
//
//   node tools/demo.mjs [folder]        default: ./demo   (refuses to touch a folder that already has .pulga)

import path from 'node:path';
import { promises as fs, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { blank, apply, serialize, writeAtomic, DIR } from '../skills/pulga/scripts/lib/state.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function demoState(now = new Date()) {
  const s = blank({ name: 'Tidy Invoices', oneLiner: 'Freelancers forward receipts by email and get a clean monthly expense report their accountant accepts.', now });
  const day = (n) => new Date(now.getTime() - n * 86400000);
  const step = (daysAgo, action, args) => apply(s, action, args, day(daysAgo));

  step(12, 'product', { buyer: 'Freelance designers and developers; they pay an accountant $40-80 a month and lose an evening to receipts', metric: '10 paying users by day 30' });
  step(12, 'decide', { id: 'product.type', choice: 'web-app' });
  step(12, 'decide', { id: 'product.ai', choice: 'yes', note: 'Reads receipts and line items' });
  for (const g of ['intake.one-liner', 'intake.buyer', 'intake.loop', 'intake.not-v1', 'intake.competitors', 'intake.people', 'intake.metric']) step(12, 'check', { id: g, note: 'docs/product.md' });
  step(12, 'advance', {});

  step(11, 'decide', { id: 'pricing.unit', choice: 'per-outcome', note: '1 unit = 1 receipt read' });
  step(11, 'decide', { id: 'pricing.free', choice: 'small-allowance', note: '20 receipts a month free' });
  step(11, 'decide', { id: 'pricing.plans', choice: 'three' });
  step(11, 'decide', { id: 'payments.provider', choice: 'mor-instant', note: 'Selling as an individual for now' });
  for (const g of ['money.cost-model', 'money.margin', 'money.one-source', 'money.provider-live', 'money.refunds']) step(11, 'check', { id: g, note: 'docs/pricing.md' });
  step(11, 'econ', { price: 12, units: 120, cost: 0.006, fees: 10, freeUsers: 300, freeUnits: 20 });
  step(11, 'budget', { monthly: 120 });
  step(11, 'advance', {});

  const stack = { 'stack.backend': 'python', 'stack.frontend': 'react-vite', 'stack.db': 'postgres', 'arch.work': 'queue', 'host.api': 'render', 'host.jobs': 'modal', 'host.db': 'neon', 'host.storage': 'r2', 'host.email': 'resend', 'host.ai': 'claude-api', 'host.dns': 'cloudflare' };
  for (const [id, choice] of Object.entries(stack)) step(10, 'decide', { id, choice });
  for (const g of ['stack.costed', 'stack.limits', 'stack.accounts', 'stack.secrets']) step(10, 'check', { id: g, note: 'docs/stack.md' });
  step(10, 'service-set', { id: 'host.api', status: 'live', plan: 'Starter', monthly: 7 });
  step(10, 'service-set', { id: 'host.jobs', status: 'live', plan: 'Starter (free credit)', monthly: 0 });
  step(10, 'service-set', { id: 'host.db', status: 'live', plan: 'Launch', monthly: 19 });
  step(10, 'service-set', { id: 'host.storage', status: 'live', plan: 'Free 10 GB', monthly: 0 });
  step(10, 'service-set', { id: 'host.email', status: 'sandbox', plan: 'Free', monthly: 0 });
  step(10, 'service-set', { id: 'host.ai', status: 'live', plan: 'Pay as you go', monthly: 0 });
  step(10, 'service-set', { id: 'host.dns', status: 'live', plan: 'Domain', monthly: 1 });
  step(10, 'service-set', { id: 'payments.provider', status: 'live', plan: 'Per sale', monthly: 0 });
  step(10, 'advance', {});

  step(9, 'decide', { id: 'risks.probe', choice: 'production-host' });
  for (const g of ['risks.list', 'risks.probed', 'risks.reviews', 'risks.fallbacks', 'risks.rights']) step(9, 'check', { id: g, note: 'docs/risks.md' });
  step(9, 'advance', {});

  step(7, 'decide', { id: 'arch.core', choice: 'library-cli' });
  step(7, 'decide', { id: 'repo.ci', choice: 'hosted' });
  step(7, 'decide', { id: 'repo.review', choice: 'one-pass' });
  for (const g of ['foundation.repo', 'foundation.rules', 'foundation.checks', 'foundation.ci-proven', 'foundation.migrations', 'foundation.lockfiles', 'foundation.ignore']) step(7, 'check', { id: g, note: 'PR #3' });
  step(7, 'advance', {});

  step(2, 'decide', { id: 'ai.caps', choice: 'reserve-settle' });
  step(2, 'decide', { id: 'core.failures', choice: 'classified' });
  for (const g of ['core.e2e', 'core.timeouts', 'core.untrusted']) step(2, 'check', { id: g, note: 'PR #9' });
  step(1, 'task-add', { text: 'Upgrade the email plan before the first outreach batch', owner: 'user' });
  step(1, 'task-add', { text: 'Send 5 friends from the list a real report and save what they say', owner: 'user' });
  step(1, 'task-add', { text: 'Build the 30-receipt eval set and compare the small and mid models', owner: 'claude' });
  step(1, 'health-add', { name: 'Website', url: 'https://example.com/' });
  step(0, 'log', { text: 'First real receipt read end to end: 1.9 s, $0.004.' });
  s.rev = 61;
  return s;
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const dir = path.resolve(process.argv[2] ?? path.join(ROOT, 'demo'));
  if (existsSync(path.join(dir, DIR, 'state.json'))) {
    process.stderr.write(`${dir} already has a pulga project; delete ${path.join(dir, DIR)} first\n`);
    process.exit(1);
  }
  await fs.mkdir(path.join(dir, DIR), { recursive: true });
  await writeAtomic(path.join(dir, DIR, 'state.json'), serialize(demoState()));
  // Fake values, so the Stack page shows names as set or missing. Nothing here is a real secret.
  const names = ['DATABASE_URL', 'PUBLIC_URL', 'SESSION_SECRET', 'MODAL_TOKEN_ID', 'MODAL_TOKEN_SECRET', 'R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'ANTHROPIC_API_KEY'];
  await writeAtomic(path.join(dir, '.env'), names.map((n) => `${n}=demo-not-a-secret\n`).join('') + 'RESEND_API_KEY=\n');
  process.stdout.write(`Demo project in ${dir}\nTry: node skills/pulga/scripts/pulga.mjs status --dir "${dir}"\nPanel: node skills/pulga/panel/server.mjs --dir "${dir}"\n`);
}
