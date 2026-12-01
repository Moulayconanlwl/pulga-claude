# AGENTS.md

Instructions for agents (and people) changing this repository. `CLAUDE.md` contains only `@AGENTS.md`.

pulga-claude is a collection of agent skills. Its first skill, `pulga`, walks a user from a product idea to
paying users, phase by phase. A local web panel sets up and monitors the build. It is installed by other people
into their own projects, so everything here must work with no dependencies, on Windows, macOS and Linux, with
Node 20+.

## Commands

```bash
npm test                 # node --test (every tests/*.test.mjs): must pass
npm run docs             # regenerate the generated parts of skills/pulga/references/
npm run docs:check       # fails if they're out of date (CI runs it)
npm run demo             # make ./demo, a sample project, and print the panel command
npm run panel -- --dir demo   # the panel on http://127.0.0.1:4777
```

A change is done when `npm test` and `npm run docs:check` pass, the panel was looked at in a browser if its files
changed, and it went up as a pull request with CI green.

## Layout

| Path | Job |
|---|---|
| `.claude-plugin/` | marketplace and plugin manifests: `/plugin marketplace add Moulayconanlwl/pulga-claude` |
| `skills/pulga/SKILL.md` | the conductor: how the agent runs each session and each phase (keep it under 250 lines) |
| `skills/pulga/playbook/playbook.mjs` | **the single source of truth**: phases, decisions, options, gates, lessons, principles |
| `skills/pulga/references/` | how to run each phase (hand-written prose) plus generated sections; `lessons.md` is generated whole |
| `skills/pulga/scripts/pulga.mjs` | the CLI; `scripts/lib/state.mjs` (locked, atomic, versioned writes), `view.mjs` (pure: applicability, recommendations, economics), `monitor.mjs` (read-only checks with timeouts) |
| `skills/pulga/panel/` | `server.mjs` (127.0.0.1 only) and `web/` (plain ES module + CSS, no build step) |
| `skills/pulga/templates/` | files the skill copies into a user's product: AGENTS.md, plan, PR body, CI |
| `tools/` | `build-docs.mjs` (playbook → references), `demo.mjs` (a sample project) |
| `tests/` | `node:test` suites |

## Rules

- **The playbook is the only source of phases, decisions, options, gates, lessons and principles.** Change it,
  then run `npm run docs`. Never edit text between the `pulga:generated` markers by hand. Tests fail when the docs
  drift, an id is reused, a decision has more than four options or more than one default, a short label is over
  twelve characters, or a recommendation points at an option that doesn't exist.
- **Ids are forever.** Decision, gate and lesson ids are stored in users' `.pulga/state.json`. Never rename or
  reuse one. Retire it by removing it, and the state file keeps the old answer harmlessly.
- **Options are best practices, not catalogs.** Two to four per decision, each with when to pick it. A new option
  needs a reason it beats or complements the existing ones. Claims about third-party services stay general
  (limits that bite, not prices that change), or say where they came from.
- **Lessons are real.** A lesson says what happened, what it cost and the rule. Never invent one. Keep them free
  of names: no products, companies, people or customers.
- **No dependencies.** Node's standard library only, for the CLI, the server, the page and the tests.
- **The state file** is written only through `state.mjs`: under the lock, after a revision check, atomically. A
  schema change bumps `SCHEMA` and adds a migration path in `load`.
- **The panel is a local server that holds a user's plan.** It binds 127.0.0.1 and answers only its own Host.
  Writes need its own Origin and JSON. Bodies are capped. It never returns an env value, only whether a name has
  one. Every outside call has a timeout, and commands run through `execFile` with fixed arguments. The page builds
  DOM with `createElement` and `textContent`: `tests/safety.test.mjs` fails on `innerHTML`, `outerHTML`,
  `insertAdjacentHTML`, `document.write`, `eval` and `new Function`.
- **Panel design:** indigo ink, one cobalt accent for current and recommended, marigold only for "waiting on you".
  System fonts, motion under 300 ms with transform and opacity only, reduced motion respected, readable at 360 px.
- **Tests that can fail.** Each new test is seen failing once by breaking the code it covers.
- Branch names are `<type>/<short-name>`. One change per PR.
