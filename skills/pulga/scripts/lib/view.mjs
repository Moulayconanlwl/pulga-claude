// What the state means: which items apply, what is recommended, what blocks a phase, the economics.
// Pure functions of (state, playbook), shared by the CLI and the panel so both always agree.

import { PHASES, DECISIONS, LESSONS, PRINCIPLES } from '../../playbook/playbook.mjs';

/** decision id -> chosen option id */
export function answersOf(state) {
  const out = {};
  for (const [id, d] of Object.entries(state.decisions ?? {})) out[id] = d.choice;
  return out;
}

/**
 * Whether a decision or gate applies, given the answers so far. An undecided condition counts as met, so
 * nothing disappears before the question that would rule it out has been answered.
 */
export function applies(item, answers) {
  const type = answers['product.type'];
  if (item.types && type && type !== 'other' && !item.types.includes(type)) return false;
  for (const [id, allowed] of Object.entries(item.requires ?? {})) {
    const a = answers[id];
    if (a !== undefined && !allowed.includes(a)) return false;
  }
  return true;
}

/** The recommended option id for a decision under the current answers, or null when it is the user's call. */
export function recommended(decision, answers) {
  for (const rule of decision.recommend ?? []) {
    if (!rule.if || Object.entries(rule.if).every(([id, ok]) => ok.includes(answers[id]))) return rule.pick;
  }
  return null;
}

/** Open applicable decisions and gates of a phase. */
export function blockers(state, phase) {
  const answers = answersOf(state);
  const open = [];
  for (const d of phase.decisions) {
    if (applies(d, answers) && !state.decisions?.[d.id]) open.push({ kind: 'decision', id: d.id, text: d.question });
  }
  for (const g of phase.gates) {
    if (applies(g, answers) && !state.gates?.[g.id]?.done) open.push({ kind: 'gate', id: g.id, text: g.label });
  }
  return open;
}

export function optionLabel(decision, choice, note) {
  if (choice === 'other') return note ? `Other: ${note}` : 'Other';
  return decision.options.find((o) => o.id === choice)?.label ?? choice;
}

export function phaseView(state, phase) {
  const answers = answersOf(state);
  const decisions = phase.decisions.filter((d) => applies(d, answers)).map((d) => {
    const chosen = state.decisions?.[d.id];
    const rec = recommended(d, answers);
    return {
      id: d.id,
      short: d.short,
      question: d.question,
      choice: chosen?.choice ?? null,
      choiceLabel: chosen ? optionLabel(d, chosen.choice, chosen.note) : null,
      note: chosen?.note ?? '',
      recommended: rec,
      recommendedLabel: rec ? optionLabel(d, rec) : null,
    };
  });
  const gates = phase.gates.filter((g) => applies(g, answers)).map((g) => ({
    id: g.id,
    label: g.label,
    how: g.how,
    done: !!state.gates?.[g.id]?.done,
    note: state.gates?.[g.id]?.note ?? '',
  }));
  const passed = state.passed?.[phase.id];
  const status = passed ? (passed.forced ? 'skipped' : 'done') : phase.id === state.phase ? 'current' : 'upcoming';
  const decided = decisions.filter((d) => d.choice).length;
  const checked = gates.filter((g) => g.done).length;
  return {
    id: phase.id,
    n: phase.n,
    title: phase.title,
    goal: phase.goal,
    status,
    decisions,
    gates,
    counts: { decided, decisions: decisions.length, checked, gates: gates.length },
    done: decided + checked,
    total: decisions.length + gates.length,
    lessons: LESSONS.filter((l) => l.phase === phase.id).map((l) => l.id),
    principles: PRINCIPLES.filter((p) => p.phase === phase.id).map((p) => p.id),
  };
}

export function economics(state, serviceList = services(state)) {
  const e = state.economics ?? {};
  const has = (k) => typeof e[k] === 'number';
  const price = has('price') ? e.price : null;
  const units = has('units') ? e.units : null;
  const cost = has('cost') ? e.cost : null;
  const fees = has('fees') ? e.fees : 0;
  const freeUsers = has('freeUsers') ? e.freeUsers : 0;
  const freeUnits = has('freeUnits') ? e.freeUnits : 0;
  const fixed = serviceList.filter((s) => s.status !== 'off').reduce((sum, s) => sum + (s.monthly || 0), 0);
  const freeCost = cost !== null ? freeUsers * freeUnits * cost : null;
  let net = null, unitCost = null, marginUser = null, marginPct = null, breakEven = null;
  if (price !== null) {
    net = price * (1 - fees / 100);
    if (cost !== null && units !== null) {
      unitCost = cost * units;
      marginUser = net - unitCost;
      marginPct = price > 0 ? (marginUser / price) * 100 : null;
      breakEven = marginUser > 0 ? Math.ceil((fixed + (freeCost ?? 0)) / marginUser) : null;
    }
  }
  const budget = typeof state.budget?.monthly === 'number' ? state.budget.monthly : null;
  const spend = fixed + (freeCost ?? 0);
  return {
    price, units, cost, fees, freeUsers, freeUnits,
    net, unitCost, marginUser, marginPct, freeCost, fixed, spend, breakEven, budget,
    overBudget: budget !== null && spend > budget,
    complete: price !== null && units !== null && cost !== null,
  };
}

/** Services implied by the chosen options, merged with what the user recorded, then custom services. */
export function services(state) {
  const answers = answersOf(state);
  const out = [];
  for (const d of DECISIONS) {
    const choice = answers[d.id];
    if (!choice || !applies(d, answers)) continue;
    const option = d.options.find((o) => o.id === choice);
    if (!option?.service) continue;
    out.push(serviceRow(d.id, d.id, option.service, state.services?.[d.id]));
  }
  for (const [id, saved] of Object.entries(state.services ?? {})) {
    if (id.startsWith('custom.')) out.push(serviceRow(id, null, {}, saved));
  }
  return out;
}

function serviceRow(id, from, base, saved = {}) {
  return {
    id,
    from,
    name: saved.name ?? base.name ?? id,
    category: saved.category ?? base.category ?? 'other',
    url: saved.url ?? base.url ?? '',
    env: saved.env ?? base.env ?? [],
    status: saved.status ?? 'planned',
    plan: saved.plan ?? '',
    monthly: saved.monthly ?? 0,
    notes: saved.notes ?? '',
  };
}

/** Everything the panel and `pulga status` show, computed once. */
export function view(state) {
  const phases = PHASES.map((p) => phaseView(state, p));
  const current = phases.find((p) => p.id === state.phase);
  const list = services(state);
  const next = [];
  for (const d of current.decisions) if (!d.choice) next.push({ kind: 'decide', id: d.id, text: d.question, hint: d.recommendedLabel });
  for (const g of current.gates) if (!g.done) next.push({ kind: 'check', id: g.id, text: g.label, hint: g.how });
  const open = (owner) => state.tasks.filter((t) => !t.done && t.owner === owner);
  const done = phases.reduce((s, p) => s + p.done, 0);
  const total = phases.reduce((s, p) => s + p.total, 0);
  return {
    phases,
    current,
    next,
    tasks: { user: open('user'), claude: open('claude') },
    services: list,
    economics: economics(state, list),
    progress: total ? Math.round((done / total) * 100) : 0,
    answers: answersOf(state),
  };
}
