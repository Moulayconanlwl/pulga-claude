# Plan: {{what this achieves, in one line}}

For a coding agent working on `{{repo}}`. Read `AGENTS.md` first: everything in it applies. Line numbers are
from `origin/main` at `{{commit}}`. If they moved, find the code by name.

## Ground rules for this job

- A new worktree per PR from `origin/main`, never the owner's own install folder:
  `git worktree add ../{{repo}}-{{name}} -b {{type}}/{{name}} origin/main`.
- One full test run at a time. Run the tests you touch, then the full suite once.
- Production is read-only for you: no data writes, no secrets, no deploys until the owner says merge for that
  PR. Never print a secret.
- {{Read-only tools you may use freely, e.g. the probe: `<command>`}}

## What's wrong (or what's missing)

| # | What users see | Where | Cause found |
|---|---|---|---|
| 1 | {{symptom, with ids or examples}} | {{file:function}} | {{root cause, not a guess}} |

Working as intended, leave alone: {{things that look like bugs but aren't}}.

## PR 1: `{{type}}/{{name}}` {{(urgent, ship alone) if so}}

1. **{{step}}**: {{exact change, naming files and functions}}.
2. **Tests** ({{test file}}, fakes, no network):
   - {{input}} gives {{expected}};
   - {{the old behavior still holds for}} {{case}}.
   Break the code on purpose once and watch each test fail.
3. **Done when:** {{observable result}}; all checks pass; the PR says what was tried and what the probe or tests
   showed; one review is addressed.

## PR 2: `{{type}}/{{name}}`

…

## Not for you (the owner does these)

- {{Refunds, account settings, secrets, DNS, provider dashboards}}, with the exact steps.
- Merging each PR, which unlocks its deploy.

## Order and reporting

{{PR 1 now, alone; PR 2 and 3 after it, in either order.}} For each PR, report the link, what the tests or probe
showed, each review finding and what was done about it, and what waits on the owner.
