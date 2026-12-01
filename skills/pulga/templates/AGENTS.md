# AGENTS.md

Instructions for coding agents working on {{product}}. Read this before changing anything. `CLAUDE.md` contains
only `@AGENTS.md`.

{{product}} {{one sentence: who it is for and what it does}}. It runs unattended, so treat every change as
production code: it has to survive crashes, hangs, hostile input and weeks without anyone watching.

## Commands

```bash
{{install command, using the lockfile}}
{{lint}}                 # must pass
{{format check}}         # must pass
{{type check}}           # must pass
{{tests}}                # must pass
{{run locally}}
{{deploy, if it isn't automatic on merge}}
```

A change is done when every check above passes, it went up as a pull request, CI is green, one review was
addressed (critical findings fixed, the rest answered in the PR), the owner said merge, every service got the new
code, and the change was verified on the live product. Changes to the UI also need a look in a browser.

## Architecture

`{{core package}}/` has one module per stage of the core loop. `{{entry file}}` is the only place that parses
flags, sets up logging and exits. The web API, the CLI and agents call the same functions.

| Module | Job |
|---|---|
| `{{entry}}` | flags, logging, exit codes; calls the core |
| `{{db}}` | the only code that touches the database: migrations, queries, claims |
| `{{plans}}` | every plan's price, limits and provider ids: the one source for page, server and emails |
| `{{api}}` | the HTTP API: sessions, CSRF, rate limits, the page's only door to data |
| `{{jobs}}` | the job queue: claim, heartbeat, time limit, per-job log, cancel |
| `{{stage modules…}}` | one per stage of the core loop |

| Data | Where it lives |
|---|---|
| State shared across runs | the database only, through `{{db}}` |
| User files and generated files | object storage under `users/<id>/`, read through signed links |
| Per-job working files | a scratch folder per job, safe to delete, written atomically |
| Secrets | the hosts' settings, filled from one env file outside the repo; never in the repo, logs or the database |
| The build plan and decisions | `.pulga/state.json` (through the pulga CLI or panel) |

## Rules

### State
- Never add a JSON file or any other ad-hoc file for state shared across runs: a crash mid-write corrupts it, and
  two runs overwrite each other. Add a table or a column.
- Schema changes are append-only migrations. Never edit a shipped migration. Code refuses a database newer than
  itself.
- Every row belongs to a user. Every query filters by its owner, and a write that names a row by id also matches
  the owner. Each new query gets a two-user test.
- Anything that picks work claims it atomically (a transaction or advisory lock), so two runs never do the same
  item twice.

### Outside calls
- Every subprocess, network call and AI call has a timeout. Streamed reads get a watchdog that kills the process.
- Outside APIs change without notice: fail loudly (an error the job records, a logged warning), never silently.
- Post and publish only through official APIs, never by automating a website. Claim each upload before sending
  it, and never retry one automatically once it may have started.

### Untrusted input
Everything from users, scraped pages, transcripts and **everything an AI returns** comes from strangers.
- In prompts, untrusted text goes inside a fence it can't close. A model that reads untrusted text gets no tools.
- AI output is validated in code before use: numbers parsed and clamped, strings capped, ids checked. Every rule a
  prompt states that matters is also enforced in code.
- Untrusted text never reaches a shell. File names are slugged. The UI renders it as text only (a test fails on
  `innerHTML`), and links open only http(s) URLs.

### Money
- Prices and limits come only from `{{plans}}`.
- AI spend is reserved before each call against per-job and per-user-month caps and settled after. Money is whole
  integers (for example nanodollars), never floats.
- Failures on our side are refused, free and explained in words. Only real attempts count.
- Webhooks are prompts. A scheduled sweep reconciles every subscription from the provider's API.

### Errors and logging
- Library code raises the project's own error type for expected failures. Only `{{entry}}` exits the process.
- One bad item never stops a batch: catch it, log it with its traceback, record it.
- Log with the project's logger, never print. Never log secrets, tokens or full provider answers (strip headers).

### Code
- Every feature gets a UI control and a CLI or API path.
- Type hints and strict type checking everywhere. Silence the checker only for wrong third-party types, with the
  reason on the same line.
- New logic gets a test that uses fakes instead of the network, and each test was seen failing once. Never test
  wording, constants, or that a fake returns what it was given.
- Import heavy libraries where they are used, not at module level.
- New dependency: add it, regenerate the lockfile, and say why in the commit.
- Branch names are `<type>/<short-name>` in lowercase: `feat/`, `fix/`, `refactor/`, `test/`.
- Never commit env files, build caches, virtualenvs, `node_modules`, credentials or tokens.

### Working
- One PR per change. One review per PR: fix critical findings (data loss, cross-user leaks, security, crashes,
  wrong results), note the rest.
- At most two PRs stacked. Never delete a branch other PRs are based on. Remove each worktree after merge.
- One full test run at a time on a developer's machine.
- Mockups before building anything visible. One sample before any batch of emails, posts or videos.
- Owner-only: merging, deploying, production data, secrets, spending, public posts. Hand over exact commands.

## Mistakes made before (don't repeat them)

{{Start with the pulga lessons that apply (`pulga lessons`), one line each. Add every new one as it happens:
what went wrong, then the rule.}}
