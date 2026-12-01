# Phase 7: Production

Infrastructure you can leave alone for a week. Every service updates on merge, every failure has a reason and a
cost you can see, and nothing on a free plan can take the site down without anyone knowing.

## How to run it

1. **Domain.** Apex and `www`, one canonical host (the other redirects), HTTPS everywhere. The app answers only
   its own host names. Transactional mail comes from a domain with SPF, DKIM and DMARC.
2. **Deploys on merge, every service.** The API, workers, scheduled jobs and the site all deploy from `main`
   automatically. Migrations run once (a release step, or at startup under a lock), and code older than the
   database refuses to run. If a service can't auto-deploy, keep one deploy command and put it in every PR's
   checklist. After the first merge that adds a migration, check every service reports the new schema.
3. **Health endpoints** return the version and schema number. Add each one to the panel:
   `pulga health add api https://<host>/health`.
4. **Backups.** Turn on the provider's point-in-time restore, then restore once to a branch or copy to prove it
   works. Log the date.
5. **Admin page** (admins listed in an env var, a 404 for everyone else): users, jobs, failures grouped by reason,
   cost per unit against the price, a kill switch that stops new work, a maintenance mode that keeps running jobs
   going, suspending a user. Every admin action is logged.
6. **Alerts** from a scheduled sweep, each kind at most once a day: a failure-rate spike, spend over budget, a
   provider out of credit or refusing, the queue stuck. Send them by email or push to the admins.
7. **Budgets.** A spend limit or alert at every paid provider, set by the user, one owner task each.
8. **Paid where it matters.** Once real users exist, anything whose suspension takes the site down (database,
   app host, email) moves to a paid plan. A scheduled job that touches a scale-to-zero database on every run keeps
   it awake, so gate it with a cheap check.
9. **Owner-only steps.** Deploying secrets, writing to the production database and changing DNS belong to the
   user. Hand them the exact command or script, and list what they do after each merge in the PR.

## Cost cuts, when the bills arrive

Measure first: a baseline of cost per job by component (AI by model, compute, storage, idle). Then one PR per
cut, each measured against the baseline. GPU and container idle time often costs more than the work itself. The
fastest hardware is rarely the cheapest per job, and a faster mode can quietly drop output, so check results, not
just speed.

<!-- pulga:generated:start (from playbook/playbook.mjs by tools/build-docs.mjs; edit the playbook, then run npm run docs) -->

## Decisions

### How does a merge reach production?

`ops.deploy`: A service left on old code after a migration stops working silently.

| Option | What it is | Pick it when |
|---|---|---|
| **Every service on merge** (recommended) <br>`on-merge` | API, workers and crons redeploy from main automatically; migrations run once; old code refuses a newer schema. | The default. |
| **One deploy command** <br>`one-command` | A single script deploys everything; every PR's checklist says to run it. | When automatic deploys can't reach a service. |

### How will you know something broke?

`ops.monitoring`: Unattended products break at night. You need the failure reason and its cost, not just "500".

| Option | What it is | Pick it when |
|---|---|---|
| **Admin page + alerts** (recommended) <br>`admin-alerts` | Your own admin: users, work, failures by reason, cost per unit against price, a kill switch and a maintenance mode; email or push alerts. | The default from day one. |
| **Admin + error tracker** <br>`tracker` | The same, plus Sentry and an uptime checker. | When traffic grows past what you can read daily. |

### How is the data backed up?

`ops.backups`: A backup you have never restored is a hope, not a backup.

Applies only for a web app, mobile app, API or agent tool.

| Option | What it is | Pick it when |
|---|---|---|
| **Provider restore + drill** (recommended) <br>`provider-restore` | The host's point-in-time restore, proven once by restoring to a branch or copy. | The default. |
| **Nightly dumps** <br>`dumps` | pg_dump to object storage on a schedule; you own the restore. | Your host has no point-in-time restore. |

## Gates

The phase is done when every gate that applies is checked, with evidence.

- [ ] `prod.domain`: Custom domain over HTTPS, one canonical host (www redirects), the app answers only its own host. *Verify:* curl the other host names and see the redirect or refusal. (only for a web app, mobile app, API or agent tool)
- [ ] `prod.deploys`: A merge reaches every service with no manual step (or the one command ran), checked after a migration. *Verify:* Merge a migration, then confirm every service reports the new schema version. (only for a web app, mobile app, API or agent tool)
- [ ] `prod.health`: Each service has a health endpoint, watched in the pulga panel. *Verify:* Monitor page shows every endpoint green. (only for a web app, mobile app, API or agent tool)
- [ ] `prod.backups`: One restore was done from backup. *Verify:* Date and what was restored, in the log. (only for a web app, mobile app, API or agent tool)
- [ ] `prod.admin`: Admin view: users, work, failures by reason, cost per unit against price, kill switch, maintenance mode. *Verify:* Admin-only (a 404 for everyone else); each action is logged. (only for a web app, mobile app, API or agent tool)
- [ ] `prod.alerts`: Alerts for failure spikes, spend over budget and a provider out of credit. *Verify:* Trigger each once in a test. (only for a web app, mobile app, API or agent tool)
- [ ] `prod.budgets`: Spend limits or alerts are set at every paid provider. *Verify:* An owner task per provider, checked off in the Stack page. (only for a web app, mobile app, API or agent tool)
- [ ] `prod.paid-critical`: Anything whose suspension takes the site down is on a paid plan once real users exist. *Verify:* Each free-tier limit from the stack step is resolved or accepted in writing. (only for a web app, mobile app, API or agent tool)
- [ ] `prod.env`: Every required env var name is listed per service and present. *Verify:* The Stack page shows no missing names. (only for a web app, mobile app, API or agent tool)
- [ ] `prod.release`: Releases are versioned, signed where the OS expects it, and install cleanly on a fresh machine. *Verify:* Install from the registry or download on a clean VM per OS. (only for a local tool)
- [ ] `prod.pwa`: Installable PWA: manifest, icons, service worker, push; installed and tested on iOS and Android. *Verify:* Install from the browser on both phones and receive a push. (only for a mobile app)

## Traps from a real build

- **Workers kept old code after a migration.** Every service redeploys from main on merge, or one deploy command runs every time. Old code refuses a newer schema, so it fails loudly instead of corrupting data. ([what happened](lessons.md#deploy-drift))
- **Idle GPUs were most of the GPU bill.** Benchmark cost per job on real inputs, check the output and not just the speed, keep idle time short, and list fallback hardware. ([what happened](lessons.md#gpu-idle))
- **A cron kept the serverless database awake.** Gate crons with a cheap check that doesn't touch the database, and move anything whose suspension takes the site down to a paid plan once real users exist. ([what happened](lessons.md#db-kept-awake))
- **Finished work waiting on steps only the owner could do.** Every plan lists the owner-only steps up front with the exact command or script, and every PR says what the owner does after merging. ([what happened](lessons.md#owner-only-steps))

## Keep doing

- **Metering and an admin from day one.** Each job records worker seconds, GPU seconds, AI cost and bytes stored. The admin page shows cost per unit against the price, failures by reason, a kill switch and a maintenance mode.

<!-- pulga:generated:end -->
