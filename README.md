# pulga-claude

Agent skills for building products with Claude. The first one, **pulga**, takes you from "I want to build X" to
paying users, one phase at a time. At every decision it shows only the options worth taking and recommends one.
It checks each phase's gates before moving on, and it carries the lessons of a real product build, so you don't
pay for the same mistakes. A local web panel lets you set up and watch the whole thing.

![The pulga panel: the phase track, the current phase, what's next and what waits on you](docs/panel-overview.png)

## Why

Building a product with an AI agent is fast, and the expensive mistakes come just as fast: prices changed six
times in four weeks, billing built for a payment provider that never approved the account, ten review rounds on
one pull request, ads that ran with no way to see a conversion, workers left on old code after a migration. pulga
is that experience turned into a sequence of decisions and checks. Every trap is listed with what happened, what
it cost and the rule that prevents it ([lessons](skills/pulga/references/lessons.md)), and every rule is built
into a phase.

## What it does

pulga runs eleven phases. Each one has decisions (with best-practice options and a recommendation that adapts to
your earlier answers), gates that must pass with evidence, and traps to avoid.

| # | Phase | What gets decided or proven |
|---|---|---|
| 0 | Intake | one-liner, buyer, the core loop, what v1 leaves out, competitors, the first fifty people to reach |
| 1 | Money model | price unit, free tier, plans, payment provider (approved *before* any billing code) |
| 2 | Stack & hosting | backend, frontend, database, work model, app host, workers, Postgres host, files, email, AI, domain, each with its cost |
| 3 | Risk spike | every outside dependency probed from the production host; every slow approval started |
| 4 | Foundation | rules file for agents, one-command checks, CI proven to run, append-only migrations |
| 5 | Core loop | real input to real output, cost per unit measured, timeouts, untrusted input fenced, failures classified |
| 6 | Accounts & trust | sign-in, every row owned and scoped, headers, sealed secrets, legal pages |
| 7 | Production | domain, deploys on merge for every service, backups restored once, admin, alerts, budgets |
| 8 | Billing | one price source, verified idempotent webhooks plus a reconcile sweep, your failures refunded |
| 9 | Launch | landing page with real output, the funnel measured, one channel first, a sample before every batch |
| 10 | Operate | the weekly review: cost per unit, failures, funnel, and each lesson written back into the rules |

It adapts to the product type: web app, mobile app (PWA first), API or agent tool (REST plus MCP), or local tool
(CLI or desktop). Steps that don't apply disappear.

![Decisions: options worth taking, the recommended one marked](docs/panel-decisions.png)

## Install

**As a Claude Code plugin**

```text
/plugin marketplace add Moulayconanlwl/pulga-claude
/plugin install pulga@pulga-claude
```

**Or copy the skill** into your user or project skills folder:

```bash
git clone https://github.com/Moulayconanlwl/pulga-claude
cp -r pulga-claude/skills/pulga ~/.claude/skills/          # or <your project>/.claude/skills/
```

It needs Node 20 or newer and nothing else: no dependencies, no build step. Other agents that read `SKILL.md`
folders can use it the same way, and the CLI works on its own.

## Use

In your product's folder, ask Claude:

```text
/pulga build a tool that turns emailed receipts into a monthly expense report for freelancers
```

(With the plugin, the command is `/pulga:pulga`. Plain requests like "help me build…" also work.) Claude drafts
the brief, asks a few questions at a time with the recommended answer first, records every decision in
`.pulga/state.json`, does the work of each phase, and lists what only you can do: create accounts, enter payment
details, set secrets, merge, deploy. Next session, say "where are we?" and it picks up from the state file.

Commit `.pulga/state.json`. It is the plan and the decision log, and it holds no secrets.

## The panel

```bash
node skills/pulga/panel/server.mjs --dir <your product>     # http://127.0.0.1:4777
```

Or ask Claude to "open the pulga panel".

| Page | What it's for |
|---|---|
| Overview | the phase track, the current phase, what's next, tasks that wait on you, health, margin, spend |
| Plan | every phase with its gates (tick them, add evidence) and the product's details |
| Decisions | every decision with its options; click to choose, add a reason, reopen |
| Stack | the services your choices imply: status, plan, monthly cost, and which env names are set or missing |
| Monitor | health endpoints, the repository, pull requests with their CI state, recent CI runs |
| Money | price, units, cost per unit and fees, giving margin, break-even users, spend against budget |
| Lessons | every trap with what happened and what it cost, and the practices worth keeping |
| Log | everything decided, checked and noted |

The panel listens on 127.0.0.1 only and answers only its own host name. It accepts writes only as JSON from its
own page, and it never reads an env value into the page, only whether each name has one. It and the CLI write
the same file under a lock with revision checks, so neither overwrites a change it hasn't seen.

## Try it

```bash
npm run demo                      # a sample project in ./demo, five phases in
npm run panel -- --dir demo
node skills/pulga/scripts/pulga.mjs status --dir demo
```

## The CLI

`node skills/pulga/scripts/pulga.mjs help` lists everything. The main commands are `status`, `phase`, `ask` (open
decisions as question-tool JSON), `decide`, `check`, `advance`, `task`, `service`, `health`, `econ`, `env`,
`lessons`, `export` (writes `.pulga/PLAN.md`) and `panel`.

## Repository

```text
skills/pulga/
  SKILL.md                 how the agent runs each session and each phase
  playbook/playbook.mjs    the single source of phases, decisions, options, gates, lessons and practices
  references/              how to run each phase, plus generated decision tables, gates and traps
  scripts/                 the CLI and its state, view and monitor libraries
  panel/                   the local server and the page (plain JS and CSS)
  templates/               AGENTS.md, plan, pull request and CI templates for your product
tools/                     docs generator and demo
tests/                     node:test suites
```

Contributions are welcome. Read [AGENTS.md](AGENTS.md) first: the playbook is the source of truth, ids never
change, lessons must be real, and `npm test` plus `npm run docs:check` must pass.

## License

MIT
