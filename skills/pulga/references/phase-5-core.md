# Phase 5: Core loop

Build the one thing users pay for, end to end, on real inputs, then harden it. Measure its cost from the first
real run, and decide from day one which failures are the user's and which are yours.

## How to run it

1. **Walking skeleton first.** The thinnest version that takes a real input to a real output through the real
   interface. No settings, no polish. Then one PR at a time to make each stage good.
2. **Real inputs, several of them.** Collect at least five real examples, including an ugly one. Every heuristic
   gets checked against all of them, not tuned on one.
3. **Long work runs as jobs** (if `arch.work queue`). Each job has an owner, a status, a claim, a heartbeat, a
   time limit, its own log, and a cancel that kills the process tree. Claim atomically: on Postgres
   `UPDATE jobs SET status='running', claimed_by=? WHERE id = (SELECT id FROM jobs WHERE status='queued' ORDER BY
   id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING ...`; on SQLite, `BEGIN IMMEDIATE`. A worker that finds a job with
   a stale heartbeat takes it over.
4. **Timeouts everywhere.** Every subprocess, HTTP call and AI call gets a timeout. A streamed read gets a
   watchdog timer that kills the process, because a timeout placed after a blocking read loop never fires.
5. **Failure classes.** Two kinds of error from the start:
   - *Refused*: unsupported input, an outside outage, your own breakage. Free for the user, explained in plain
     words, nothing counted.
   - *Failed*: a real attempt that didn't produce a result for a reason in the user's control. Counted.
   Stored with the job, shown in words and never as a stack trace or raw provider answer (strip headers).
6. **Metering.** Each job stores its AI cost, compute seconds and bytes stored. Update `pulga econ --cost` with the
   measured cost per unit as soon as there are ten real runs.
7. **Show it to five people** from the intake list. Save their words. This is distribution, not polish.

## If AI is in the loop

- **One call wrapper** that every model call goes through: a timeout, structured output (a schema), a reserved
  maximum cost against per-job and per-user-month caps before sending, the real cost settled after, and money as
  integers (nanodollars).
- **Untrusted text** (user input, scraped pages, transcripts, chat) goes inside a fenced block the text can't
  close: strip or escape the closing tag. A model that reads it gets **no tools** at all.
- **Validate everything the model returns** in code: parse, clamp numbers, cap string lengths, check ids exist.
  Every rule in the prompt that matters has a line of code enforcing it.
- **Eval set before choosing models**: 20-50 real cases with what a good answer must satisfy, plus a script that
  prints the pass rate and cost per case for each model. Use the cheapest model that passes for each step.
- Import heavy SDKs where they are used, not at module level.

<!-- pulga:generated:start (from playbook/playbook.mjs by tools/build-docs.mjs; edit the playbook, then run npm run docs) -->

## Decisions

### How are models chosen per step?

`ai.models`: The top model can be ten times the price of a mid model doing the same job.

Applies only when `product.ai` is `yes`.

| Option | What it is | Pick it when |
|---|---|---|
| **Cheapest that passes** (recommended) <br>`cheapest-passing` | A 20-50 case eval set from real inputs; the smallest model that passes it, per step; the top model only where it measurably wins. | The default. |
| **One mid model** <br>`one-mid` | One model everywhere, revisited with data. | Very early, small volume. |
| **Top model everywhere** <br>`top` | Best quality, highest bill. | A prototype or demo only. |

### How is AI spending capped?

`ai.caps`: One runaway loop or abusive free user can spend a month's budget in an hour.

Applies only for a web app, mobile app, API or agent tool; only when `product.ai` is `yes`.

| Option | What it is | Pick it when |
|---|---|---|
| **Reserve, then settle** (recommended) <br>`reserve-settle` | Before each call, reserve its maximum cost against per-job and per-user-month caps; after, record the real cost. Money as whole integers. | Any product with free or paying users. |
| **Provider budget alert** <br>`provider-alert` | A spending alert at the provider; no per-user cap. | Internal tools with no outside users. |

### Who pays for a failed attempt?

`core.failures`: Charging users for your outages costs trust and hours of manual refunds.

| Option | What it is | Pick it when |
|---|---|---|
| **User's vs ours** (recommended) <br>`classified` | Refused (unsupported input, outside outage, our bug) is free and explained in words; only real attempts count. | The default. |
| **Every attempt counts** <br>`all-count` | Simple, and refunds are done by hand. | Never by choice. |

## Gates

The phase is done when every gate that applies is checked, with evidence.

- [ ] `core.e2e`: One real input becomes real output, end to end, through the real interface. *Verify:* Done in the browser or CLI as a user would; a screenshot or output in the log.
- [ ] `core.real-inputs`: Checked on at least five different real inputs, not one. *Verify:* List them in the PR; include an ugly one.
- [ ] `core.metering`: Cost per unit recorded per run (AI dollars, compute seconds, bytes stored) and visible. *Verify:* Columns on the run or job; the Economics page uses the measured number.
- [ ] `core.timeouts`: Every subprocess, network and AI call has a timeout; streamed reads have a watchdog. *Verify:* grep for calls without one comes back empty; a test makes one hang.
- [ ] `core.untrusted`: Untrusted text is fenced in prompts, models that read it have no tools, and AI output is validated in code. *Verify:* A test feeds text that tries to close the fence; a validator clamps every field. (only when `product.ai` is `yes`)
- [ ] `core.enforced`: Every rule that matters is enforced in code, not only stated in a prompt or the docs. *Verify:* For each prompt rule, point to the line of code that checks it.
- [ ] `core.tests-fail`: Each new test was seen failing once by breaking the code on purpose. *Verify:* Say which line you broke in the PR.
- [ ] `core.shown`: Real output shown to five people from the intake list, and their words saved. *Verify:* Quotes in the log or plan.

## Traps from a real build

- **The top model made most of the AI bill.** Build an eval set from real inputs, use the cheapest model that passes it per step, and keep the top model for steps where it measurably wins. ([what happened](lessons.md#model-cost))
- **Users paid for the service's own failures.** From day one, split failures into the user's (counted) and ours (refused cleanly, free, explained in words). ([what happened](lessons.md#failed-work-charged))
- **The model ignored a rule stated only in the prompt.** Everything the prompt asks that matters is also checked in code; AI output is parsed, clamped and validated before use. ([what happened](lessons.md#prompt-only-rules))
- **A failing input degraded output silently.** Fail loudly and retry rather than quietly produce worse output. ([what happened](lessons.md#silent-degrade))
- **A heuristic tuned on one example.** Check every heuristic on several real inputs, and decide per item, not per source. ([what happened](lessons.md#one-sample-heuristic))
- **An AI with tools read strangers' text.** A model that reads untrusted text gets no tools, and the text goes inside a fence it can't close. ([what happened](lessons.md#tools-with-untrusted-text))
- **One hung call froze everything.** Every subprocess, network and AI call has a timeout, and streamed reads get a watchdog that kills the process. ([what happened](lessons.md#no-timeouts))

## Keep doing

- **Claim before work.** Anything that picks work claims it in a transaction or advisory lock, so overlapping runs never do the same item twice. An upload is claimed before it is sent and never retried automatically once it may have started.
- **Long work runs as jobs.** Claimed atomically, with a heartbeat, a time limit, its own log, and a cancel that kills the whole process tree.
- **AI spend reserved before each call.** Each call reserves its maximum cost against per-job and per-user-month caps and settles to the real cost after, with money in whole integers (nanodollars), never floats.

<!-- pulga:generated:end -->
