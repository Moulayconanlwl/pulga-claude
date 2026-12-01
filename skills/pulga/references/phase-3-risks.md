# Phase 3: Risk spike

Before building on an outside dependency, prove it works from where production runs. A laptop has a home IP,
open ports and no quotas; cloud servers get bot checks, blocked SMTP, rate limits and app reviews. This phase is
where weeks are saved: a dependency that refuses you is found in an afternoon, not after launch.

## How to run it

1. **List the dependencies** in `docs/risks.md`, one row each:

   | Dependency | What we need from it | How it can refuse | Probe result | Fallback |
   |---|---|---|---|---|
   | Content site X | read public pages | bot check on datacenter IPs | ... | refuse cleanly, free |
   | Email provider | send sign-in codes | daily cap, blocked SMTP port | ... | HTTP API |
   | Platform Y API | post on behalf of users | app review, quota, private-only until audited | ... | aggregator with approved apps |

2. **Write a probe**: a small read-only command, deployed on the production host, that calls each dependency the
   way the product will, with verbose output and timings. It changes nothing and stores nothing. Keep it in the
   repo (`probe/`) and document how to run it in AGENTS.md. It will be needed again every time something breaks,
   to answer "is it them or us?" in minutes.
3. **Run it and paste the output** into the risk table.
4. **Start every slow approval today**, each as an owner task with its date: the payment provider's live review,
   OAuth verification for sensitive scopes, platform API audits and advanced-access reviews, app-store developer
   accounts (new ones can require a closed test with real testers for weeks), and sender-domain warm-up.
5. **Decide each fallback**: an approved aggregator, a second provider, or a clean refusal that tells the user
   what happened and doesn't charge them.
6. **Check the rights** to what users will submit, and what the terms must say about it.

## When a probe fails

Stop and tell the user before building around it. The options are to drop that dependency from v1, use the
fallback, or pay for a workaround (proxies, a different provider). It is the user's call because it changes the
scope or the cost. Record it with `pulga log` and in `docs/risks.md`.

<!-- pulga:generated:start (from playbook/playbook.mjs by tools/build-docs.mjs; edit the playbook, then run npm run docs) -->

## Decisions

### Where do the risk probes run?

`risks.probe`: Your laptop has a home IP and open ports; cloud servers get bot checks, blocked ports and other quotas.

| Option | What it is | Pick it when |
|---|---|---|
| **From the production host** (recommended) <br>`production-host` | A read-only probe function deployed where the app runs, rerunnable any time. | Anything hosted. The default. |
| **On users' machine types** <br>`user-machines` | Clean VMs or machines for each OS you support. | Local tools. |

Recommended instead: **On users' machine types** when `product.type` is `local-tool`.

## Gates

The phase is done when every gate that applies is checked, with evidence.

- [ ] `risks.list`: The top outside dependencies are listed, with what happens if each refuses or changes. *Verify:* A table in the plan: dependency, what breaks, likelihood, fallback.
- [ ] `risks.probed`: Each one probed from the production host: IP blocks, bot checks, outbound ports, quotas. *Verify:* The probe's output is pasted in the plan; the probe stays in the repo.
- [ ] `risks.reviews`: Every slow approval started: payment review, OAuth verification, platform API audits, app stores. *Verify:* An owner task for each, with the date it was submitted.
- [ ] `risks.fallbacks`: Each risk has a fallback, or a clean refusal that tells the user and doesn't charge them. *Verify:* Written per row of the risk table.
- [ ] `risks.rights`: Rights to the content and data you process are checked, and the terms say what users may submit. *Verify:* A paragraph in the plan, later in the terms.

## Traps from a real build

- **Sources that refuse cloud servers.** Probe every outside source from the production host before building on it or announcing it, and keep the read-only probe to rerun when it breaks. ([what happened](lessons.md#datacenter-blocks))
- **Platform reviews that take weeks.** List every review, audit and verification on day one, start them in week one, and build behind a switch until approved. ([what happened](lessons.md#platform-reviews))

## Keep doing

- **A read-only production probe.** One command runs an outside call from the production host with verbose output and changes nothing. It answers "is it them or us?" in minutes whenever a source breaks.

<!-- pulga:generated:end -->
