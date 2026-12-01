// The pulga panel page. Plain ES module, no build step, no dependencies.
// Everything shown comes from .pulga/state.json through the panel server; text is always inserted as text
// (createElement + textContent), never parsed as HTML, and links open only http(s) URLs.

const ROUTES = [
  ['overview', 'Overview'],
  ['plan', 'Plan'],
  ['decisions', 'Decisions'],
  ['stack', 'Stack'],
  ['monitor', 'Monitor'],
  ['money', 'Money'],
  ['lessons', 'Lessons'],
  ['log', 'Log'],
];

const app = {
  playbook: null,
  data: null, // { dir, state, view }
  monitor: null,
  monitorLoading: false,
  monitorFailed: false,
  online: true,
  deferred: false,
  drawn: false,
  ui: { openPhases: new Set(), decisionPhase: 'current', openOnly: false, lessonTab: 'traps', lessonPhase: 'all', skipNote: '' },
};

// ---------- DOM helpers ----------

function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'value') el.value = value;
    else if (key === 'checked') el.checked = !!value;
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

function svg(tag, attrs, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs ?? {})) if (v !== undefined && v !== null) el.setAttribute(k, String(v));
  for (const c of children.flat()) if (c) el.append(c instanceof Node ? c : String(c));
  return el;
}

function safeUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

function extLink(url, label) {
  const href = safeUrl(url);
  if (!href) return h('span', { text: label });
  return h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, label);
}

const money = (n, digits) => (n === null || n === undefined || Number.isNaN(n) ? '–' : `$${Number(n).toFixed(digits ?? (n !== 0 && Math.abs(n) < 1 ? 4 : 2))}`);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many ?? one + 's'}`;

function ago(iso) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
}

function toast(message, kind = 'info') {
  const box = document.getElementById('toasts');
  const item = h('div', { class: `toast toast-${kind}` }, message);
  box.append(item);
  setTimeout(() => item.remove(), kind === 'error' ? 7000 : 3500);
}

// ---------- server ----------

async function api(path, options = {}) {
  const res = await fetch(path, { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers ?? {}) } });
  if (res.status === 304) return { status: 304 };
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = { error: 'server', message: `the panel server answered ${res.status}` };
  }
  return { status: res.status, ok: res.ok, body };
}

async function act(action, args = {}) {
  if (!app.data?.state) return false;
  let r;
  try {
    r = await api('/api/action', { method: 'POST', body: JSON.stringify({ action, args, rev: app.data.state.rev }) });
  } catch {
    setOnline(false);
    toast('The panel server is not answering. Is it still running?', 'error');
    return false;
  }
  if (r.ok) {
    app.data = r.body;
    render();
    return true;
  }
  if (r.body?.error === 'conflict') {
    app.data = { dir: app.data.dir, state: r.body.state, view: r.body.view };
    render();
    toast('Someone else changed the plan a moment ago. You are seeing the latest version; try again.', 'error');
    return false;
  }
  if (r.body?.error === 'blocked') {
    toast(`${r.body.message}. Finish them or pass with a note.`, 'error');
    return false;
  }
  toast(r.body?.message ?? 'That did not work.', 'error');
  return false;
}

function setOnline(value) {
  if (app.online === value) return;
  app.online = value;
  renderSide();
}

async function refresh() {
  try {
    const etag = app.data?.state ? `"rev-${app.data.state.rev}"` : undefined;
    const r = await api('/api/state', etag ? { headers: { 'If-None-Match': etag } } : {});
    setOnline(true);
    if (r.status === 304) return;
    if (!r.ok) return;
    app.data = r.body;
    render();
  } catch {
    setOnline(false);
  }
}

async function loadMonitor(fresh = false) {
  if (app.monitorLoading || !app.data?.state) return;
  app.monitorLoading = true;
  if (fresh) render();
  try {
    const r = await api(`/api/monitor${fresh ? '?fresh=1' : ''}`);
    if (r.ok) {
      app.monitor = r.body;
      app.monitorFailed = false;
    } else app.monitorFailed = true;
  } catch {
    app.monitorFailed = true;
    setOnline(false);
  } finally {
    app.monitorLoading = false;
    render();
  }
}

// ---------- rendering ----------

function route() {
  const hash = location.hash.replace(/^#\/?/, '').split('/')[0];
  return ROUTES.some(([id]) => id === hash) ? hash : 'overview';
}

function editing() {
  const el = document.activeElement;
  return !!el && document.getElementById('main').contains(el) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) && el.type !== 'checkbox' && el.type !== 'radio';
}

function render() {
  // Never pull the page out from under someone typing: re-render when they leave the field.
  if (editing()) {
    app.deferred = true;
    return;
  }
  app.deferred = false;
  renderSide();
  const main = document.getElementById('main');
  const y = window.scrollY;
  if (!app.data) {
    main.replaceChildren(h('p', { class: 'loading' }, 'Loading the project…'));
    return;
  }
  if (!app.data.state) {
    main.replaceChildren(viewSetup());
    return;
  }
  const views = { overview: viewOverview, plan: viewPlan, decisions: viewDecisions, stack: viewStack, monitor: viewMonitor, money: viewMoney, lessons: viewLessons, log: viewLog };
  main.replaceChildren(views[route()]());
  window.scrollTo(0, y);
}

function renderSide() {
  const side = document.getElementById('side');
  const current = route();
  const state = app.data?.state;
  const v = app.data?.view;
  const badge = (id) => {
    if (!v) return null;
    if (id === 'decisions') {
      const n = v.current.decisions.filter((d) => !d.choice).length;
      return n ? h('span', { class: 'count', 'aria-label': `${n} open` }, String(n)) : null;
    }
    if (id === 'overview' && v.tasks.user.length) return h('span', { class: 'count count-you', 'aria-label': `${v.tasks.user.length} waiting on you` }, String(v.tasks.user.length));
    return null;
  };
  side.replaceChildren(
    h('a', { class: 'brand', href: '#overview' }, h('img', { src: '/icon.svg', alt: '', width: 28, height: 28 }), h('span', {}, 'pulga')),
    h('nav', { class: 'nav' }, ROUTES.map(([id, label]) => h('a', { href: `#${id}`, class: 'nav-item', 'aria-current': id === current ? 'page' : null }, h('span', {}, label), badge(id)))),
    h('div', { class: 'side-foot' },
      state ? h('p', { class: 'side-project', title: app.data.dir }, state.product.name) : null,
      h('p', { class: `conn ${app.online ? 'conn-on' : 'conn-off'}` }, app.online ? (state ? `Saved, revision ${state.rev}` : 'Connected') : 'Panel server not answering'),
    ),
  );
}

function header(title, lede) {
  return h('header', { class: 'view-head' }, h('h1', {}, title), lede ? h('p', { class: 'lede' }, lede) : null);
}

function phaseById(id) {
  return app.data.view.phases.find((p) => p.id === id);
}

function nextPhaseTitle() {
  const v = app.data.view;
  const i = v.phases.findIndex((p) => p.id === v.current.id);
  return v.phases[i + 1]?.title ?? null;
}

// ---------- setup (no project yet) ----------

function viewSetup() {
  const name = h('input', { id: 'setup-name', required: true, maxlength: 80, autocomplete: 'off', placeholder: 'e.g. Tidy Invoices' });
  const line = h('input', { id: 'setup-line', maxlength: 300, autocomplete: 'off', placeholder: 'Who it is for, their pain, the outcome' });
  const form = h('form', {
    class: 'setup',
    onsubmit: async (e) => {
      e.preventDefault();
      const r = await api('/api/init', { method: 'POST', body: JSON.stringify({ name: name.value, oneLiner: line.value }) });
      if (r.ok) {
        app.data = r.body;
        location.hash = '#overview';
        render();
      } else toast(r.body?.message ?? 'Could not start the project', 'error');
    },
  },
    h('h1', {}, 'Start a product here'),
    h('p', { class: 'lede' }, 'pulga keeps the plan in ', h('code', {}, '.pulga/state.json'), ' inside this folder, next to the code. Commit it: it is the decision log.'),
    h('p', { class: 'path' }, app.data.dir),
    h('label', { for: 'setup-name' }, 'Product name'), name,
    h('label', { for: 'setup-line' }, 'One sentence (optional)'), line,
    h('button', { class: 'btn btn-primary', type: 'submit' }, 'Start project'),
    h('p', { class: 'hint' }, 'Or ask your agent: "use pulga to build …" and it will start the project and walk you through it.'),
  );
  return form;
}

// ---------- overview ----------

function jumpTrack(v) {
  const n = v.phases.length;
  const W = 1100, base = 92, step = (W - 80) / (n - 1);
  const x = (i) => 40 + i * step;
  const cur = v.phases.findIndex((p) => p.id === v.current.id);
  const arcs = [];
  for (let i = 0; i < n - 1; i++) {
    const kind = i < cur ? 'done' : i === cur ? 'next' : 'ahead';
    const peak = 30 + (i % 2) * 10;
    arcs.push(svg('path', { d: `M ${x(i)} ${base} Q ${(x(i) + x(i + 1)) / 2} ${peak} ${x(i + 1)} ${base}`, class: `arc arc-${kind}`, pathLength: 100 }));
  }
  const dots = v.phases.map((p, i) => {
    const kind = p.status === 'current' ? 'current' : p.status === 'done' ? 'done' : p.status === 'skipped' ? 'skipped' : 'ahead';
    const g = svg('a', { href: '#plan', class: `stop stop-${kind}`, 'aria-label': `${p.n}. ${p.title}: ${p.status}` },
      kind === 'current' ? svg('circle', { cx: x(i), cy: base, r: 13, class: 'ring' }) : null,
      svg('circle', { cx: x(i), cy: base, r: 7, class: 'dot' }),
      svg('text', { x: x(i), y: base + 30, 'text-anchor': 'middle', class: 'stop-label' }, p.title),
    );
    g.addEventListener('click', () => app.ui.openPhases.add(p.id));
    return g;
  });
  const track = svg('svg', { viewBox: `0 0 ${W} 132`, class: `track${app.drawn ? '' : ' track-draw'}`, role: 'img', 'aria-label': `Phase ${v.current.n} of ${n - 1}: ${v.current.title}` }, arcs, dots);
  app.drawn = true;
  const list = h('ol', { class: 'track-list' }, v.phases.map((p) => h('li', { class: `tl tl-${p.status}` }, h('span', { class: 'tl-n' }, String(p.n)), p.title)));
  return h('div', { class: 'track-wrap' }, track, list);
}

function viewOverview() {
  const { state, view: v } = app.data;
  const c = v.current;
  const open = v.next;
  const nextTitle = nextPhaseTitle();
  const blockers = open.length;

  const advance = h('button', {
    class: 'btn btn-primary',
    disabled: blockers > 0 || (c.status !== 'current') ? true : null,
    onclick: () => act('advance', {}),
  }, nextTitle ? `Advance to ${nextTitle}` : 'Mark the playbook done');

  const nextList = open.length
    ? h('ul', { class: 'next' }, open.map((item) => {
        if (item.kind === 'check') {
          const id = `n-${item.id}`;
          return h('li', { class: 'next-item' },
            h('input', { type: 'checkbox', id, onchange: (e) => e.target.checked && act('check', { id: item.id }) }),
            h('label', { for: id }, item.text, h('span', { class: 'hint block' }, item.hint)));
        }
        return h('li', { class: 'next-item next-decide' },
          h('span', { class: 'mark-q', 'aria-hidden': 'true' }, '?'),
          h('a', { href: '#decisions', onclick: () => { app.ui.decisionPhase = 'current'; } }, item.text),
          item.hint ? h('span', { class: 'hint block' }, `Recommended: ${item.hint}`) : null);
      }))
    : h('p', { class: 'empty' }, nextTitle ? `Everything in ${c.title} is done. Advance when you are ready.` : 'The whole playbook is done. Keep the weekly review going.');

  const e = v.economics;
  const healthSummary = () => {
    if (!state.health.length) return h('p', { class: 'hint' }, 'No endpoints watched yet. Add them on the Monitor page.');
    if (!app.monitor) return h('p', { class: 'hint' }, app.monitorLoading ? 'Checking…' : 'Not checked yet.');
    const up = app.monitor.health.filter((x) => x.ok).length;
    return h('p', { class: up === app.monitor.health.length ? 'stat-ok' : 'stat-bad' }, `${up} of ${app.monitor.health.length} endpoints answering`);
  };

  return h('div', { class: 'view' },
    h('header', { class: 'hero' },
      h('h1', { class: 'product' }, state.product.name),
      state.product.oneLiner ? h('p', { class: 'lede' }, state.product.oneLiner) : h('p', { class: 'lede muted' }, 'No one-line description yet. Add one on the Plan page.'),
      h('p', { class: 'facts' },
        factChip('Type', v.phases[0].decisions.find((d) => d.id === 'product.type')?.choiceLabel),
        factChip('AI', v.phases[0].decisions.find((d) => d.id === 'product.ai')?.choiceLabel),
        h('span', { class: 'fact' }, `${v.progress}% of the playbook done`)),
    ),
    jumpTrack(v),
    h('section', { class: 'now' },
      h('div', { class: 'now-text' },
        h('p', { class: 'now-step' }, `Phase ${c.n} of ${v.phases.length - 1}`),
        h('h2', {}, c.title),
        h('p', {}, c.goal),
        h('p', { class: 'hint' }, `${c.counts.decided} of ${c.counts.decisions} decisions made, ${c.counts.checked} of ${c.counts.gates} gates passed`)),
      h('div', { class: 'now-actions' }, advance, blockers ? h('p', { class: 'hint' }, `${plural(blockers, 'item')} left in this phase`) : null),
    ),
    h('div', { class: 'cols' },
      h('section', { class: 'panel' }, h('h2', {}, 'Next up'), nextList),
      h('section', { class: 'panel' }, h('h2', {}, 'Tasks'), taskBlock(v)),
    ),
    h('div', { class: 'cols cols-3' },
      h('section', { class: 'mini' }, h('h3', {}, h('a', { href: '#monitor' }, 'Health')), healthSummary()),
      h('section', { class: 'mini' }, h('h3', {}, h('a', { href: '#money' }, 'Margin')),
        e.complete ? h('p', { class: e.marginUser > 0 ? 'stat-ok' : 'stat-bad' }, `${money(e.marginUser, 2)} per paying user (${e.marginPct?.toFixed(0)}%)`) : h('p', { class: 'hint' }, 'Fill in price, units and cost on the Money page.')),
      h('section', { class: 'mini' }, h('h3', {}, h('a', { href: '#stack' }, 'Monthly spend')),
        h('p', { class: e.overBudget ? 'stat-bad' : '' }, `${money(e.spend, 2)}${e.budget !== null ? ` of ${money(e.budget, 2)} budget` : ''}`)),
    ),
  );
}

function factChip(label, value) {
  return h('span', { class: `fact${value ? '' : ' fact-open'}` }, `${label}: ${value ?? 'not chosen'}`);
}

function taskBlock(v) {
  const row = (t) => {
    const id = `t-${t.id}`;
    return h('li', { class: `task task-${t.owner}` },
      h('input', { type: 'checkbox', id, onchange: () => act('task-done', { id: t.id, done: true }) }),
      h('label', { for: id }, t.text),
      h('button', { class: 'btn-icon', type: 'button', 'aria-label': `Remove task ${t.id}`, title: 'Remove', onclick: () => act('task-remove', { id: t.id }) }, '×'));
  };
  const text = h('input', { 'aria-label': 'New task', placeholder: 'Add a task', maxlength: 500 });
  const owner = h('select', { 'aria-label': 'Who does it' }, h('option', { value: 'user' }, 'You'), h('option', { value: 'claude' }, 'Agent'));
  return h('div', {},
    v.tasks.user.length ? h('div', { class: 'you' }, h('h3', {}, 'Waiting on you'), h('ul', { class: 'tasks' }, v.tasks.user.map(row))) : null,
    v.tasks.claude.length ? h('div', {}, h('h3', {}, 'For the agent'), h('ul', { class: 'tasks' }, v.tasks.claude.map(row))) : null,
    !v.tasks.user.length && !v.tasks.claude.length ? h('p', { class: 'empty' }, 'No open tasks.') : null,
    h('form', { class: 'inline', onsubmit: async (e) => { e.preventDefault(); if (text.value.trim() && await act('task-add', { text: text.value, owner: owner.value })) text.value = ''; } },
      text, owner, h('button', { class: 'btn', type: 'submit' }, 'Add')),
  );
}

// ---------- plan ----------

function viewPlan() {
  const { state, view: v } = app.data;
  if (!app.ui.openPhases.size) app.ui.openPhases.add(v.current.id);
  const lessons = new Map(app.playbook.lessons.map((l) => [l.id, l]));
  const product = productForm(state);
  return h('div', { class: 'view' },
    header('Plan', 'Every phase in order, with its gates. A phase is done when its decisions are made and its gates pass.'),
    product,
    v.phases.map((p) => {
      const statusText = { done: 'Done', current: 'Current', upcoming: 'Upcoming', skipped: 'Passed with open items' }[p.status];
      const details = h('details', { class: `phase phase-${p.status}`, id: `p-${p.id}`, open: app.ui.openPhases.has(p.id) },
        h('summary', {},
          h('span', { class: 'phase-n' }, String(p.n)),
          h('span', { class: 'phase-title' }, p.title),
          h('span', { class: `status status-${p.status}` }, statusText),
          h('span', { class: 'phase-count' }, `${p.counts.checked}/${p.counts.gates} gates`)),
        h('p', { class: 'phase-goal' }, p.goal),
        p.gates.length ? h('ul', { class: 'gates' }, p.gates.map((g) => gateRow(g))) : null,
        p.decisions.length ? h('div', { class: 'phase-decisions' }, h('h3', {}, 'Decisions'),
          h('ul', {}, p.decisions.map((d) => h('li', {}, h('span', {}, d.question), ' ', d.choiceLabel ? h('strong', {}, d.choiceLabel) : h('a', { href: '#decisions', onclick: () => { app.ui.decisionPhase = p.id; } }, 'Open'))))) : null,
        p.lessons.length ? h('details', { class: 'traps' }, h('summary', {}, `Traps from a real build (${p.lessons.length})`),
          h('ul', {}, p.lessons.map((id) => h('li', {}, h('strong', {}, lessons.get(id).title), ' ', lessons.get(id).rule)))) : null,
        p.status === 'current' ? advanceBlock(p) : null,
      );
      details.addEventListener('toggle', () => (details.open ? app.ui.openPhases.add(p.id) : app.ui.openPhases.delete(p.id)));
      return details;
    }),
  );
}

function productForm(state) {
  const field = (key, label, max, placeholder) => {
    const id = `prod-${key}`;
    return h('div', { class: 'field' }, h('label', { for: id }, label),
      h('input', { id, value: state.product[key] ?? '', maxlength: max, placeholder, onchange: (e) => act('product', { [key]: e.target.value }) }));
  };
  return h('section', { class: 'panel product-form' },
    h('h2', {}, 'The product'),
    h('div', { class: 'grid-2' },
      field('name', 'Name', 80, ''),
      field('oneLiner', 'One sentence', 300, 'Who it is for, their pain, the outcome'),
      field('buyer', 'Who pays, and what they pay today', 300, 'e.g. freelance designers, $30/month for X'),
      field('metric', 'The number that says it works in 30 days', 200, 'e.g. 10 paying users')));
}

function gateRow(g) {
  const id = `g-${g.id}`;
  return h('li', { class: `gate${g.done ? ' gate-done' : ''}` },
    h('input', { type: 'checkbox', id, checked: g.done, onchange: (e) => act(e.target.checked ? 'check' : 'uncheck', { id: g.id }) }),
    h('div', {},
      h('label', { for: id }, g.label),
      h('p', { class: 'hint' }, 'Verify: ', g.how),
      g.done ? h('input', { class: 'evidence', 'aria-label': `Evidence for ${g.label}`, placeholder: 'Evidence: a link, a command, a date', value: g.note, maxlength: 2000, onchange: (e) => act('check', { id: g.id, note: e.target.value }) }) : null));
}

function advanceBlock(p) {
  const open = p.decisions.filter((d) => !d.choice).length + p.gates.filter((g) => !g.done).length;
  const next = nextPhaseTitle();
  if (!open) return h('div', { class: 'advance' }, h('button', { class: 'btn btn-primary', onclick: () => act('advance', {}) }, next ? `Advance to ${next}` : 'Mark the playbook done'));
  const note = h('input', { 'aria-label': 'Why pass with open items', placeholder: 'Why move on with these open?', maxlength: 2000, value: app.ui.skipNote, oninput: (e) => { app.ui.skipNote = e.target.value; } });
  return h('div', { class: 'advance' },
    h('p', { class: 'hint' }, `${plural(open, 'item')} still open. Gates exist because skipping them cost a real project time and money.`),
    h('form', { class: 'inline', onsubmit: async (e) => { e.preventDefault(); if (await act('advance', { force: true, note: note.value })) app.ui.skipNote = ''; } },
      note, h('button', { class: 'btn', type: 'submit' }, 'Pass with open items')));
}

// ---------- decisions ----------

function viewDecisions() {
  const { state, view: v } = app.data;
  const book = app.playbook;
  const which = app.ui.decisionPhase === 'current' ? v.current.id : app.ui.decisionPhase;
  const phases = which === 'all' ? v.phases : v.phases.filter((p) => p.id === which);
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Phase' },
    [['current', `Current (${v.current.title})`], ['all', 'All phases'], ...v.phases.filter((p) => p.decisions.length).map((p) => [p.id, p.title])].map(([id, label]) => {
      const p = v.phases.find((x) => x.id === id);
      const openCount = p ? p.decisions.filter((d) => !d.choice).length : 0;
      return h('button', { class: 'chip', type: 'button', 'aria-pressed': String(app.ui.decisionPhase === id), onclick: () => { app.ui.decisionPhase = id; render(); } }, label, openCount ? h('span', { class: 'chip-count' }, String(openCount)) : null);
    }),
  );
  const toggleId = 'open-only';
  const toggle = h('label', { class: 'switch', for: toggleId }, h('input', { type: 'checkbox', id: toggleId, checked: app.ui.openOnly, onchange: (e) => { app.ui.openOnly = e.target.checked; render(); } }), 'Only open decisions');

  const blocks = [];
  for (const p of phases) {
    const full = book.phases.find((x) => x.id === p.id);
    const visible = p.decisions.filter((d) => !app.ui.openOnly || !d.choice);
    if (!visible.length) continue;
    blocks.push(h('h2', { class: 'group' }, `${p.n}. ${p.title}`));
    for (const d of visible) blocks.push(decisionCard(full.decisions.find((x) => x.id === d.id), d, state));
  }
  return h('div', { class: 'view' },
    header('Decisions', 'Each one lists only the options worth taking. The recommended one is marked; it adapts to what you chose before.'),
    h('div', { class: 'filters' }, chips, toggle),
    blocks.length ? blocks : h('p', { class: 'empty' }, app.ui.openOnly ? 'No open decisions here.' : 'No decisions in this phase.'),
  );
}

function decisionCard(d, dv, state) {
  const name = `d-${d.id}`;
  const chosen = state.decisions[d.id];
  const otherText = h('input', { class: 'other-text', 'aria-label': `Your own answer for: ${d.question}`, placeholder: 'What did you choose instead?', maxlength: 2000, value: chosen?.choice === 'other' ? chosen.note : '', onchange: (e) => e.target.value.trim() && act('decide', { id: d.id, choice: 'other', note: e.target.value }) });
  const options = [...d.options].sort((a, b) => (a.id === dv.recommended ? -1 : b.id === dv.recommended ? 1 : 0));
  return h('article', { class: `decision${dv.choice ? ' decision-made' : ''}`, id: name },
    h('header', {},
      h('h3', {}, d.question),
      h('p', { class: 'why' }, d.why),
      h('code', { class: 'id' }, d.id)),
    h('fieldset', { class: 'options' },
      h('legend', { class: 'sr' }, d.question),
      options.map((o) => {
        const id = `${name}-${o.id}`;
        return h('div', { class: `option${dv.choice === o.id ? ' option-chosen' : ''}${dv.recommended === o.id ? ' option-rec' : ''}` },
          h('input', { type: 'radio', name, id, value: o.id, checked: dv.choice === o.id, onchange: () => act('decide', { id: d.id, choice: o.id, note: chosen?.choice === 'other' ? '' : chosen?.note ?? '' }) }),
          h('label', { for: id },
            h('span', { class: 'option-label' }, o.label, dv.recommended === o.id ? h('span', { class: 'rec' }, 'Recommended') : null),
            h('span', { class: 'option-summary' }, o.summary),
            h('span', { class: 'option-when' }, 'Pick when: ', o.when)));
      }),
      h('div', { class: `option option-other${dv.choice === 'other' ? ' option-chosen' : ''}` },
        h('input', { type: 'radio', name, id: `${name}-other`, checked: dv.choice === 'other', onchange: () => otherText.focus() }),
        h('label', { for: `${name}-other` }, h('span', { class: 'option-label' }, 'Something else'), otherText)),
    ),
    dv.choice && dv.choice !== 'other'
      ? h('div', { class: 'decision-foot' },
          h('input', { class: 'note', 'aria-label': `Why this choice: ${d.question}`, placeholder: 'Why this choice (optional, saved in the log)', value: dv.note, maxlength: 2000, onchange: (e) => act('decide', { id: d.id, choice: dv.choice, note: e.target.value }) }),
          h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => act('undecide', { id: d.id }) }, 'Reopen'))
      : null,
  );
}

// ---------- stack ----------

function viewStack() {
  const { state, view: v } = app.data;
  const env = app.monitor?.env;
  if (!app.monitor && !app.monitorLoading && !app.monitorFailed) loadMonitor();
  const rows = v.services.map((s) => {
    const patch = (field) => (e) => act('service-set', { id: s.id, [field]: field === 'monthly' ? Number(e.target.value || 0) : e.target.value });
    return h('tr', {},
      h('th', { scope: 'row' }, extLink(s.url, s.name), h('span', { class: 'hint block' }, s.category)),
      h('td', {}, h('select', { 'aria-label': `Status of ${s.name}`, onchange: patch('status') }, ['planned', 'sandbox', 'live', 'off'].map((x) => h('option', { value: x, selected: s.status === x ? true : null }, x[0].toUpperCase() + x.slice(1))))),
      h('td', {}, h('input', { 'aria-label': `Plan of ${s.name}`, value: s.plan, placeholder: 'Free, Starter…', maxlength: 80, onchange: patch('plan') })),
      h('td', { class: 'num' }, h('input', { type: 'number', min: 0, step: '0.01', 'aria-label': `Monthly cost of ${s.name} in dollars`, value: String(s.monthly), onchange: patch('monthly') })),
      h('td', {}, s.env.length ? h('ul', { class: 'envs' }, s.env.map((n) => {
        const set = env?.names?.[n];
        return h('li', { class: `env ${set === true ? 'env-set' : set === false ? 'env-missing' : ''}`, title: set === true ? 'Has a value' : set === false ? 'Missing' : 'Not checked' }, n);
      })) : h('span', { class: 'hint' }, '–')),
      h('td', {}, s.id.startsWith('custom.') ? h('button', { class: 'btn-icon', type: 'button', 'aria-label': `Remove ${s.name}`, title: 'Remove', onclick: () => act('service-remove', { id: s.id }) }, '×') : null),
    );
  });
  const name = h('input', { 'aria-label': 'Service name', placeholder: 'Service name', maxlength: 80, required: true });
  const category = h('input', { 'aria-label': 'Category', placeholder: 'Category', maxlength: 40 });
  const cost = h('input', { type: 'number', min: 0, step: '0.01', 'aria-label': 'Monthly cost in dollars', placeholder: '$/month' });
  const envPath = h('input', { id: 'env-file', value: state.envFile, maxlength: 500, onchange: (e) => act('env-file', { path: e.target.value }) });
  const missing = env ? Object.values(env.names).filter((x) => !x).length : null;
  return h('div', { class: 'view' },
    header('Stack', 'The services your choices imply, plus any you add. Track each from planned to live, with its cost and the env names it needs.'),
    v.services.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
          h('thead', {}, h('tr', {}, ['Service', 'Status', 'Plan', '$/month', 'Env names', ''].map((x) => h('th', { scope: 'col' }, x)))),
          h('tbody', {}, rows),
          h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, 'Fixed per month'), h('td', {}), h('td', {}), h('td', { class: 'num' }, money(v.economics.fixed, 2)), h('td', { colspan: 2 }, v.economics.budget !== null ? `Budget ${money(v.economics.budget, 2)}` : '')))))
      : h('p', { class: 'empty' }, 'No services yet. They appear as you make the stack decisions, or add one below.'),
    h('form', { class: 'inline add-service', onsubmit: async (e) => {
      e.preventDefault();
      const slug = name.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'service';
      if (await act('service-set', { id: `custom.${slug}`, name: name.value, category: category.value, monthly: Number(cost.value || 0) })) { name.value = ''; category.value = ''; cost.value = ''; }
    } }, name, category, cost, h('button', { class: 'btn', type: 'submit' }, 'Add service')),
    h('section', { class: 'panel' },
      h('h2', {}, 'Secrets'),
      h('p', {}, 'Point this at the env file that holds your secrets (keep it outside the repo). The page never reads a value: it only learns whether each name has one.'),
      h('div', { class: 'field' }, h('label', { for: 'env-file' }, 'Env file (relative to the project, or ~/…)'), envPath),
      env ? h('p', { class: env.found ? (missing ? 'stat-bad' : 'stat-ok') : 'stat-bad' }, env.found ? (missing ? `${plural(missing, 'name')} missing in ${env.file}` : `Every required name is set in ${env.file}`) : `${env.file} was not found`) : h('p', { class: 'hint' }, app.monitorLoading ? 'Checking…' : ''),
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => loadMonitor(true) }, 'Check again')),
  );
}

// ---------- monitor ----------

function viewMonitor() {
  const { state } = app.data;
  if (!app.monitor && !app.monitorLoading && !app.monitorFailed) loadMonitor();
  const m = app.monitor;
  const name = h('input', { 'aria-label': 'Endpoint name', placeholder: 'Name, e.g. API', maxlength: 60, required: true });
  const url = h('input', { 'aria-label': 'Endpoint URL', placeholder: 'https://…/health', maxlength: 2000, required: true, type: 'url' });
  const healthRows = state.health.map((hc) => {
    const r = m?.health.find((x) => x.name === hc.name);
    const status = !r ? 'unknown' : r.ok ? 'up' : 'down';
    return h('tr', {},
      h('th', { scope: 'row' }, h('span', { class: `dot dot-${status}`, 'aria-hidden': 'true' }), hc.name),
      h('td', { class: 'url' }, extLink(hc.url, hc.url)),
      h('td', {}, r ? (r.status ?? r.error) : '–'),
      h('td', { class: 'num' }, r ? `${r.ms} ms` : ''),
      h('td', {}, h('button', { class: 'btn-icon', type: 'button', 'aria-label': `Stop watching ${hc.name}`, title: 'Remove', onclick: () => act('health-remove', { name: hc.name }) }, '×')));
  });
  const git = m?.git;
  const prs = m?.prs;
  const runs = m?.runs;
  return h('div', { class: 'view' },
    h('header', { class: 'view-head view-head-row' },
      h('div', {}, h('h1', {}, 'Monitor'), h('p', { class: 'lede' }, 'Live endpoints, the repository, pull requests and CI. Read-only, every check with a timeout.')),
      h('div', { class: 'head-actions' }, h('button', { class: 'btn', type: 'button', disabled: app.monitorLoading ? true : null, onclick: () => loadMonitor(true) }, app.monitorLoading ? 'Checking…' : 'Check now'), m ? h('p', { class: 'hint' }, `Checked ${ago(m.at)}`) : null)),
    h('section', { class: 'panel' },
      h('h2', {}, 'Endpoints'),
      state.health.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'table' }, h('tbody', {}, healthRows))) : h('p', { class: 'empty' }, 'Add the health URL of each service (API, worker, site) to watch it.'),
      h('form', { class: 'inline', onsubmit: async (e) => { e.preventDefault(); if (await act('health-add', { name: name.value, url: url.value })) { name.value = ''; url.value = ''; loadMonitor(true); } } }, name, url, h('button', { class: 'btn', type: 'submit' }, 'Watch'))),
    h('div', { class: 'cols' },
      h('section', { class: 'panel' },
        h('h2', {}, 'Repository'),
        !git ? h('p', { class: 'hint' }, 'Checking…')
          : !git.available ? h('p', { class: 'hint' }, git.error)
          : h('div', {},
              h('p', {}, 'On ', h('code', {}, git.branch), git.upstream ? [' tracking ', h('code', {}, git.upstream)] : ' (no upstream)'),
              h('p', { class: git.dirty ? 'stat-warn' : 'stat-ok' }, git.dirty ? `${plural(git.dirty, 'uncommitted change')}` : 'Clean working tree'),
              git.ahead || git.behind ? h('p', { class: 'stat-warn' }, `${git.ahead} ahead, ${git.behind} behind`) : null,
              h('ul', { class: 'commits' }, git.commits.map((c) => h('li', {}, h('code', {}, c.hash), h('span', {}, c.subject), h('span', { class: 'hint' }, c.when)))))),
      h('section', { class: 'panel' },
        h('h2', {}, 'Pull requests'),
        !prs ? h('p', { class: 'hint' }, 'Checking…')
          : !prs.available ? h('p', { class: 'hint' }, prs.error, '. Install and sign in to the GitHub CLI to see PRs here.')
          : prs.list.length ? h('ul', { class: 'prs' }, prs.list.map((p) => h('li', {}, h('span', { class: `checks checks-${p.checks}`, title: `Checks: ${p.checks}` }, { passing: 'Passing', failing: 'Failing', pending: 'Running', none: 'No checks' }[p.checks]), extLink(p.url, `#${p.number} ${p.title}`), p.draft ? h('span', { class: 'hint' }, ' draft') : null)))
          : h('p', { class: 'empty' }, 'No open pull requests.'),
        runs?.available && runs.list.length ? h('div', {}, h('h3', {}, 'Recent CI runs'), h('ul', { class: 'prs' }, runs.list.map((r) => {
          const kind = r.status !== 'completed' ? 'pending' : r.conclusion === 'success' ? 'passing' : r.conclusion === 'skipped' ? 'none' : 'failing';
          return h('li', {}, h('span', { class: `checks checks-${kind}` }, r.status !== 'completed' ? 'Running' : r.conclusion), extLink(r.url, `${r.workflow}: ${r.title}`), h('span', { class: 'hint' }, ` ${r.branch}`));
        }))) : null),
    ),
  );
}

// ---------- money ----------

function viewMoney() {
  const { state, view: v } = app.data;
  const e = v.economics;
  const input = (key, label, hint, opts = {}) => {
    const id = `econ-${key}`;
    return h('div', { class: 'field' },
      h('label', { for: id }, label),
      h('input', { id, type: 'number', min: 0, step: opts.step ?? 'any', value: state.economics[key] ?? '', placeholder: opts.placeholder ?? '', onchange: (ev) => act('econ', { [key]: ev.target.value === '' ? null : Number(ev.target.value) }) }),
      hint ? h('p', { class: 'hint' }, hint) : null);
  };
  const budgetId = 'econ-budget';
  const spendPct = e.budget ? Math.min(100, (e.spend / e.budget) * 100) : null;
  return h('div', { class: 'view' },
    header('Money', 'What one paying user earns you, what free users cost, and when the product pays for itself. Replace estimates with measured numbers as soon as the core loop runs.'),
    h('div', { class: 'cols money' },
      h('section', { class: 'panel' },
        h('h2', {}, 'Inputs'),
        input('price', 'Price per paying user per month ($)', 'Your main plan.', { step: '0.01' }),
        input('units', 'Units a paying user uses per month', 'Results, videos, reports: your pricing unit. Use the average, not the plan limit.'),
        input('cost', 'Cost per unit ($)', 'AI + compute + storage for one unit. Measured, once you can.', { step: '0.0001' }),
        input('fees', 'Payment fees (%)', 'Your provider\'s percentage, including tax handling.', { step: '0.1' }),
        input('freeUsers', 'Free users per month', null),
        input('freeUnits', 'Units per free user per month', null),
        h('div', { class: 'field' }, h('label', { for: budgetId }, 'Monthly budget ($)'),
          h('input', { id: budgetId, type: 'number', min: 0, step: '1', value: state.budget.monthly ?? '', onchange: (ev) => act('budget', { monthly: ev.target.value === '' ? null : Number(ev.target.value) }) }))),
      h('section', { class: 'panel results' },
        h('h2', {}, 'Results'),
        e.complete
          ? h('dl', {},
              h('div', {}, h('dt', {}, 'Margin per paying user'), h('dd', { class: e.marginUser > 0 ? 'big' : 'big stat-bad' }, money(e.marginUser, 2))),
              h('div', {}, h('dt', {}, 'Gross margin'), h('dd', { class: 'big' }, `${e.marginPct?.toFixed(1)}%`)),
              h('div', {}, h('dt', {}, 'Paying users to break even'), h('dd', { class: 'big' }, e.breakEven === null ? 'Never at this price' : String(e.breakEven))),
              h('div', {}, h('dt', {}, 'After fees'), h('dd', {}, money(e.net, 2))),
              h('div', {}, h('dt', {}, 'Units cost per paying user'), h('dd', {}, money(e.unitCost, 2))))
          : h('p', { class: 'empty' }, 'Enter the price, units and cost per unit to see the margin.'),
        h('h3', {}, 'Monthly spend'),
        h('p', {}, `${money(e.fixed, 2)} services + ${money(e.freeCost ?? 0, 2)} free tier = `, h('strong', {}, money(e.spend, 2))),
        spendPct !== null ? h('div', { class: `bar${e.overBudget ? ' bar-over' : ''}`, role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(spendPct), 'aria-label': 'Spend against budget' }, h('span', { class: `bar-fill bar-w${Math.round(spendPct / 5) * 5}` })) : null,
        e.budget !== null ? h('p', { class: e.overBudget ? 'stat-bad' : 'hint' }, e.overBudget ? `Over the ${money(e.budget, 2)} budget` : `Within the ${money(e.budget, 2)} budget`) : h('p', { class: 'hint' }, 'Set a budget to see spend against it.'),
      ),
    ),
  );
}

// ---------- lessons ----------

function viewLessons() {
  const book = app.playbook;
  const tab = app.ui.lessonTab;
  const phaseFilter = app.ui.lessonPhase;
  const list = (tab === 'traps' ? book.lessons : book.principles).filter((l) => phaseFilter === 'all' || l.phase === phaseFilter);
  const phaseTitle = (id) => book.phases.find((p) => p.id === id)?.title ?? id;
  const select = h('select', { 'aria-label': 'Phase', onchange: (e) => { app.ui.lessonPhase = e.target.value; render(); } },
    h('option', { value: 'all', selected: phaseFilter === 'all' ? true : null }, 'All phases'),
    book.phases.map((p) => h('option', { value: p.id, selected: phaseFilter === p.id ? true : null }, `${p.n}. ${p.title}`)));
  return h('div', { class: 'view' },
    header('Lessons', 'What went wrong in a real product build, what it cost, and the rule that prevents it. Plus what worked and is worth keeping.'),
    h('div', { class: 'filters' },
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Kind' },
        h('button', { class: 'chip', type: 'button', 'aria-pressed': String(tab === 'traps'), onclick: () => { app.ui.lessonTab = 'traps'; render(); } }, `Traps (${book.lessons.length})`),
        h('button', { class: 'chip', type: 'button', 'aria-pressed': String(tab === 'keep'), onclick: () => { app.ui.lessonTab = 'keep'; render(); } }, `Keep doing (${book.principles.length})`)),
      select),
    h('div', { class: 'lessons' }, list.map((l) => tab === 'traps'
      ? h('article', { class: 'lesson', id: `l-${l.id}` },
          h('p', { class: 'lesson-phase' }, phaseTitle(l.phase)),
          h('h2', {}, l.title),
          h('p', { class: 'rule' }, l.rule),
          h('div', { class: 'lesson-story' }, h('p', {}, h('strong', {}, 'What happened. '), l.seen), h('p', {}, h('strong', {}, 'What it cost. '), l.cost)))
      : h('article', { class: 'lesson lesson-keep', id: `k-${l.id}` },
          h('p', { class: 'lesson-phase' }, phaseTitle(l.phase)),
          h('h2', {}, l.title),
          h('p', {}, l.text)))),
  );
}

// ---------- log ----------

function viewLog() {
  const { state } = app.data;
  const text = h('input', { 'aria-label': 'Note', placeholder: 'Write a note: a decision, a number, a link', maxlength: 2000 });
  const byDay = new Map();
  for (const entry of [...state.log].reverse()) {
    const day = new Date(entry.at).toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(entry);
  }
  return h('div', { class: 'view' },
    header('Log', 'Everything decided, checked and noted, newest first. It lives in the state file, so it is in git too.'),
    h('form', { class: 'inline', onsubmit: async (e) => { e.preventDefault(); if (text.value.trim() && await act('log', { text: text.value })) text.value = ''; } }, text, h('button', { class: 'btn', type: 'submit' }, 'Add note')),
    [...byDay].map(([day, entries]) => h('section', { class: 'log-day' }, h('h2', {}, day),
      h('ol', { class: 'log' }, entries.map((x) => h('li', { class: `log-${x.kind}` },
        h('time', { datetime: x.at }, new Date(x.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })),
        h('span', { class: 'kind' }, x.kind),
        h('span', {}, x.text)))))),
  );
}

// ---------- start ----------

async function boot() {
  try {
    const book = await api('/api/playbook');
    app.playbook = book.body;
  } catch {
    document.getElementById('main').replaceChildren(h('p', { class: 'loading' }, 'The panel server is not answering. Start it again with: node panel/server.mjs'));
    return;
  }
  await refresh();
  if (!app.data) render();
  window.addEventListener('hashchange', () => {
    render();
    document.getElementById('main').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });
  document.getElementById('main').addEventListener('focusout', () => setTimeout(() => app.deferred && render(), 0));
  setInterval(() => {
    if (!document.hidden) refresh();
  }, 3000);
  setInterval(() => {
    if (!document.hidden && app.data?.state && ['overview', 'monitor', 'stack'].includes(route())) loadMonitor();
  }, 60000);
  if (app.data?.state?.health?.length) loadMonitor();
}

boot();
