# Phase 10: Operate

Run the product every week: costs, failures and the funnel, with every lesson written back into the rules so no
agent or person repeats it. This phase never really ends. Passing its gates once means the routine exists.

## The weekly review (30 minutes)

1. **Numbers:** visits, sign-ups, first results, payments, cancellations. Compare them with the 30-day metric
   from intake.
2. **Cost per unit**, measured from last week's jobs, against the price. Name the top cost driver. Update
   `pulga econ --cost`.
3. **Failures by reason**, last seven days. Each of yours gets a fix or a refund. A new outside failure gets a
   probe run and a clean refusal.
4. **Requests:** what users asked for, and how many asked. The next three features come from this list and the
   funnel, each citing its evidence.
5. **One lesson** into AGENTS.md under "Mistakes made before", in one or two lines: what happened and the rule.
   Run `pulga log` with the week's numbers.

## Lifecycle emails

Three to start, each sent at most once per user, at most one email a day, with one-click unsubscribe: a welcome
that points to the first result, the first result itself, and the limit reached (with the trial or upgrade). Send
them from the marketing subdomain through a scheduled sweep that records what was sent. None go to users from
before the feature existed.

## Keeping the agent cheap

- Memory and notes hold decisions, preferences and pointers. Git and the PRs are the changelog. Keep the memory
  index under thirty lines.
- Plans for multi-PR work live in files with "done when" per PR. Delete or archive them once they're done.
- Remove each worktree after its PR merges, and deploy only from a clean checkout of `main`.

## Incidents

Run the probe, classify the failure (yours or theirs), stop the bleeding (kill switch or maintenance mode), refund
what was yours, fix it in a PR, then add the lesson. Tell affected users in plain words what happened and what
you did.

<!-- pulga:generated:start (from playbook/playbook.mjs by tools/build-docs.mjs; edit the playbook, then run npm run docs) -->

## Decisions

### How often do you review the numbers?

`ops.cadence`: Costs and failures drift quietly; a fixed review catches them while they are small.

| Option | What it is | Pick it when |
|---|---|---|
| **Weekly, 30 minutes** (recommended) <br>`weekly` | Cost per unit, failures by reason, the funnel, and one lesson into AGENTS.md. | The default. |
| **Monthly** <br>`monthly` | A longer review once a month. | Stable products with few changes. |

### Which automatic emails go to users?

`ops.lifecycle`: A welcome, the first result and the limit reached are where sign-ups turn into payers.

Applies only for a web app, mobile app, API or agent tool.

| Option | What it is | Pick it when |
|---|---|---|
| **Welcome, first result, limit** (recommended) <br>`three` | Three emails, each sent once, at most one a day, with one-click unsubscribe. | Once sign-ups arrive daily. |
| **None yet** <br>`none` | Only sign-in and receipts. | Before the first 50 users. |

## Gates

The phase is done when every gate that applies is checked, with evidence.

- [ ] `ops.cost`: Cost per unit measured from real data, compared with the price, and the top cost driver named. *Verify:* Economics page updated with the measured number.
- [ ] `ops.failures`: The last seven days of failures are classified; yours are fixed or refunded. *Verify:* A short list in the log.
- [ ] `ops.retro`: New lessons are appended to AGENTS.md under "Mistakes made before". *Verify:* The diff is in a PR.
- [ ] `ops.memory`: Agent memory and notes hold decisions and pointers only: no changelogs. *Verify:* Memory index under 30 lines.
- [ ] `ops.roadmap`: The next three features come from user requests and funnel data, not guesses. *Verify:* Each feature cites its evidence.

## Traps from a real build

- **Agent memory became a changelog.** Memory and notes hold decisions, preferences and pointers. Git and the PRs are the changelog. ([what happened](lessons.md#memory-bloat))

<!-- pulga:generated:end -->
