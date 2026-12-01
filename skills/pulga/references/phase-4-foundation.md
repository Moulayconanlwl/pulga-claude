# Phase 4: Foundation

A repository an agent can work in safely for months. It has a rules file every agent reads first, one command
per check, CI that provably runs, migrations that only append, and a shape where each feature is built once and
reached from the UI, the API, the CLI and agents.

## How to run it

1. **Repository.** Private, `main` protected, changes only through pull requests, branch names
   `<type>/<short-name>` (`feat/`, `fix/`, `refactor/`, `test/`). Creating the GitHub repository is outward-facing:
   ask first, then `gh repo create <name> --private`. Run `gh repo set-default` so `gh` never targets a fork's
   upstream by mistake.
2. **Rules file.** Copy `templates/AGENTS.md` into the repo root and fill in every `{{...}}`. Add `CLAUDE.md`
   containing `@AGENTS.md`. Fill the architecture table even while it is short. The "Mistakes made before"
   section starts with the lessons that apply to this product, and grows.
3. **Skeleton** shaped as a core library plus thin doors (`arch.core library-cli`):
   - one module per stage of the core loop; one entry file that parses flags, sets up logging and exits;
   - the web API and any agent server call the same functions;
   - one place for prices and limits (named in the money phase);
   - a `db` module that is the only code touching the database, with a `MIGRATIONS` list that only grows and a
     check that refuses a database newer than the code.
4. **Checks.** Lint, format, type check and tests, each one command, written at the top of AGENTS.md. Python:
   `ruff check .`, `ruff format --check .`, `pyright`, `pytest -q`. TypeScript: the type check (`tsc --noEmit` or
   the build), the linter, `vitest run`. Lockfiles are committed and installs use them.
5. **CI.** Adapt `templates/ci.yml`. Then **prove it runs**: push a branch with a deliberately failing test, see it
   go red, and record the run's link with `pulga check foundation.ci-proven --note <link>`. On a private repo,
   check that Actions billing works first.
6. **Ignore and secrets.** `.gitignore` covers env files, build output, caches, venvs and `node_modules`.
   `.env.example` lists names only.
7. **Design tokens** (if there's a UI): one CSS file of variables for colors (one accent used as a marker), type,
   radii and motion. Show two or three directions as cheap mockups first, and let the user pick.

## The working loop from here on

Every change follows `references/working-with-claude.md`: one PR per change, checks green, one review, fix only
critical findings, the user says merge, deploy, then verify live. For anything spanning several PRs, write a
plan file first (`templates/plan.md`).

<!-- pulga:generated:start (from playbook/playbook.mjs by tools/build-docs.mjs; edit the playbook, then run npm run docs) -->

## Decisions

### How is the core code shaped?

`arch.core`: UI, API, CLI and agents should call the same functions, so each feature is built once and tested once.

| Option | What it is | Pick it when |
|---|---|---|
| **Core library + CLI** (recommended) <br>`library-cli` | One module per stage; one entry file parses flags and exits; the UI, API and agents call the same functions. | The default: scripts and agents can drive it, and tests are easy. |
| **Logic in handlers** <br>`handlers` | Code lives in the web routes. | Throwaway prototypes only. |

### Where do the checks run on every pull request?

`repo.ci`: Checks nobody runs don't exist. CI must provably run, and never on the machine people work on.

| Option | What it is | Pick it when |
|---|---|---|
| **GitHub Actions** (recommended) <br>`hosted` | Runs on every PR. Free for public repos; private repos get a monthly allowance, so check billing works first. | The default. |
| **Local check script** <br>`local-gate` | One command runs every check before a PR, enforced by a pre-push hook. | Hosted CI isn't available. Never a runner on a daily machine. |

### How is each pull request reviewed?

`repo.review`: Review catches real bugs in one pass; looping until "clean" burns tokens on polish.

| Option | What it is | Pick it when |
|---|---|---|
| **One review per PR** (recommended) <br>`one-pass` | One AI review; fix only critical findings (data loss, cross-user leaks, security, crashes, wrong results); note the rest. | The default. |
| **Review bot + one pass** <br>`bot-plus-one` | A hosted review app on every push, plus your one pass. | Several contributors, or a budget for a review service. |
| **Review until clean** <br>`until-clean` | Repeat until a review finds nothing. | Security-critical code only: payments, auth, encryption. |

## Gates

The phase is done when every gate that applies is checked, with evidence.

- [ ] `foundation.repo`: Private repo, protected main, branches named <type>/<name>, changes only through PRs. *Verify:* Branch protection on; a CI check rejects other branch names.
- [ ] `foundation.rules`: AGENTS.md from the template (commands, architecture, rules, mistakes) and a CLAUDE.md that imports it. *Verify:* templates/AGENTS.md filled in for this repo.
- [ ] `foundation.checks`: Lint, format, type check and tests each run with one command and pass. *Verify:* The commands are at the top of AGENTS.md.
- [ ] `foundation.ci-proven`: CI is proven to run: one check failed on purpose and went red. *Verify:* Link to the red run in the log.
- [ ] `foundation.migrations`: Append-only migrations, and the app refuses a database newer than its code. *Verify:* A test that a newer schema version is refused.
- [ ] `foundation.lockfiles`: Dependency lockfiles committed, and installs use them. *Verify:* requirements.lock / package-lock.json etc. in git; CI installs with them.
- [ ] `foundation.ignore`: .gitignore covers env files, build output, caches, venvs and node_modules; .env.example lists names only. *Verify:* git status is clean after a full build and test run.

## Traps from a real build

- **Ten AI review rounds on one PR.** One review per PR. Fix only critical findings (data loss, cross-user leaks, security holes, crashes of unattended work, wrong results); note the rest in the PR and move on. ([what happened](lessons.md#review-loops))
- **CI silently ran nothing on seven PRs.** Prove CI runs: make one check fail on purpose and watch it go red. Keep a test that parses the workflow files. ([what happened](lessons.md#ci-never-ran))
- **CI moved onto the owner's everyday computer.** Never run CI runners on the machine people work on. Locally, one full test run at a time, targeted tests first. ([what happened](lessons.md#ci-on-daily-machine))
- **Deep PR stacks.** Stack at most two PRs, and never delete a branch other PRs are based on. ([what happened](lessons.md#stacked-prs))
- **Thirty leftover worktrees.** One worktree per PR from origin/main; remove it after merge; deploy only from a clean checkout of main. ([what happened](lessons.md#worktree-sprawl))
- **A heavy import slowed every start.** Import heavy libraries where they are used, and keep a test that a plain start doesn't load them. ([what happened](lessons.md#heavy-imports))

## Keep doing

- **A rules file agents read first.** AGENTS.md holds the commands, an architecture table, the rules and a "Mistakes made before" list, and CLAUDE.md imports it. Every lesson ends up there, so no agent repeats it.
- **Precise plan files for multi-PR work.** A plan names files and functions, says what failed and why, gives each PR a "done when", and lists what only the owner does. Plans written this way were carried out in one pass.
- **One PR per change.** Branch <type>/<name> from main, checks green, one review, the owner says merge, deploy, then verify on the live site.
- **One core, many doors.** One module per stage and one entry file that parses flags and exits. The UI, API, CLI and agents call the same functions, and every feature has a UI control and a CLI or API path.
- **One database interface, two engines.** Postgres in production and SQLite locally and in tests, behind one interface, with append-only migrations on both and a test that both end with the same tables.
- **One identity in tokens.** CSS variables for one accent used as a marker, light and dark. Motion under 300 ms using transform and opacity only, reduced motion respected, a CSP with no inline scripts and no third-party fonts.

<!-- pulga:generated:end -->
