import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DECISIONS } from '../skills/pulga/playbook/playbook.mjs';
import { blank, apply } from '../skills/pulga/scripts/lib/state.mjs';
import { recommended, applies, economics, services, view } from '../skills/pulga/scripts/lib/view.mjs';
import { demoState } from '../tools/demo.mjs';

const decision = (id) => DECISIONS.find((d) => d.id === id);

test('recommendations follow earlier answers', () => {
  assert.equal(recommended(decision('pricing.unit'), {}), 'per-outcome');
  assert.equal(recommended(decision('pricing.unit'), { 'product.ai': 'no' }), 'flat');
  assert.equal(recommended(decision('stack.db'), { 'product.type': 'local-tool' }), 'sqlite');
  assert.equal(recommended(decision('host.api'), { 'stack.backend': 'fullstack' }), 'vercel');
  assert.equal(recommended(decision('product.ai'), {}), null);
});

test('conditions hide items only once the answer rules them out', () => {
  const jobs = decision('host.jobs');
  assert.equal(applies(jobs, {}), true);
  assert.equal(applies(jobs, { 'arch.work': 'queue' }), true);
  assert.equal(applies(jobs, { 'arch.work': 'request' }), false);
  const api = decision('host.api');
  assert.equal(applies(api, { 'product.type': 'local-tool' }), false);
  assert.equal(applies(api, { 'product.type': 'other' }), true);
});

test('economics: margin, break-even and budget', () => {
  const s = blank({ name: 'x' });
  apply(s, 'econ', { price: 20, units: 100, cost: 0.05, fees: 10, freeUsers: 200, freeUnits: 5 });
  apply(s, 'decide', { id: 'host.api', choice: 'render' });
  apply(s, 'service-set', { id: 'host.api', monthly: 25 });
  apply(s, 'service-set', { id: 'custom.extra', name: 'Old thing', monthly: 1000, status: 'off' });
  apply(s, 'budget', { monthly: 60 });
  const e = economics(s);
  assert.equal(e.net, 18); // 20 less 10% fees
  assert.equal(e.unitCost, 5); // 100 units at $0.05
  assert.equal(e.marginUser, 13);
  assert.equal(e.marginPct, 65);
  assert.equal(e.fixed, 25); // the "off" service is left out
  assert.equal(e.freeCost, 50); // 200 users x 5 units x $0.05
  assert.equal(e.breakEven, 6); // ceil((25 + 50) / 13)
  assert.equal(e.overBudget, true); // 75 > 60
});

test('economics never divides by a non-positive margin', () => {
  const s = blank({ name: 'x' });
  apply(s, 'econ', { price: 5, units: 100, cost: 0.1 });
  const e = economics(s);
  assert.ok(e.marginUser < 0);
  assert.equal(e.breakEven, null);
});

test('services come from chosen options, with the user\'s overrides and custom rows', () => {
  const s = blank({ name: 'x' });
  apply(s, 'decide', { id: 'host.db', choice: 'neon' });
  apply(s, 'decide', { id: 'host.dns', choice: 'registrar' }); // no service for this option
  apply(s, 'service-set', { id: 'host.db', plan: 'Launch', url: 'https://console.neon.tech/app/projects' });
  apply(s, 'service-set', { id: 'custom.sentry', name: 'Sentry', env: 'SENTRY_DSN' });
  const list = services(s);
  assert.deepEqual(list.map((x) => x.id), ['host.db', 'custom.sentry']);
  assert.equal(list[0].name, 'Neon');
  assert.equal(list[0].plan, 'Launch');
  assert.equal(list[0].url, 'https://console.neon.tech/app/projects');
  assert.deepEqual(list[0].env, ['DATABASE_URL']);
});

test('view of the demo: current phase, next actions and tasks', () => {
  const v = view(demoState(new Date('2026-12-01T12:00:00Z')));
  assert.equal(v.current.id, 'core');
  assert.ok(v.next.some((x) => x.kind === 'decide' && x.id === 'ai.models' && x.hint === 'Cheapest that passes'));
  assert.equal(v.tasks.user.length, 2);
  assert.equal(v.phases.filter((p) => p.status === 'done').length, 5);
  assert.ok(v.progress > 0 && v.progress < 100);
});
