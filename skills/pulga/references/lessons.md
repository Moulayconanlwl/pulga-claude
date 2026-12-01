# Lessons

<!-- Generated from playbook/playbook.mjs by tools/build-docs.mjs. Edit the playbook, then run npm run docs. -->

Everything here happened while one product went from an idea to paying users: one founder, one AI coding agent,
about 140 pull requests in four weeks. Each trap says what happened, what it cost and the rule that would have
prevented it. The rules are built into the phases as gates and recommended options; this page is the evidence.

## Traps

### Phase 0: Intake

<a id="scope-flip-flop"></a>
#### A product decision reversed three times

- **What happened:** Branding on free-plan output went end card, then watermark, then no watermark, then a text line, each one a merged PR.
- **What it cost:** Four PRs, copy and FAQ rewritten each time, and users confused by the changes.
- **Rule:** Decide anything users see with a mockup and a written reason, record it in the decision log, and reopen it only with new data.

<a id="features-before-users"></a>
#### About 95 PRs before the first public launch

- **What happened:** Admin pages, a design system, search pages and an agent API all shipped before the first launch post. Eighteen days in there were 13 trials and no money collected yet.
- **What it cost:** Weeks of building without feedback on what people would pay for.
- **Rule:** Start distribution in week one: fifty names at intake, real output shown to five of them during the core loop, launch as soon as the loop works.

### Phase 1: Money model

<a id="pricing-churn"></a>
#### Prices changed six times in four weeks

- **What happened:** The free tier went 3 a month, 2 a month, 3 a month, 2 a week, 3 a month; the main plan went $19, $13, $13.99, $12, $19. None of it came from a written cost model.
- **What it cost:** About ten PRs, with the pricing page, FAQ, emails, community posts and the payment catalog redone each time, and early buyers locked in at the lowest price.
- **Rule:** Write the cost model first, set prices once from it, keep them in one constant, change them at most monthly, and keep existing members on their price.

<a id="billing-before-approval"></a>
#### Billing built for a provider that never went live

- **What happened:** Four PRs integrated a payment provider (sandbox catalog, webhooks, IP allowlist, live readiness) while its live review was still pending. A second provider with instant hosted checkout went live first and took every sale.
- **What it cost:** Four PRs and their reviews, and a sandbox catalog that drifted out of date.
- **Rule:** Get a payment account approved and able to take a real payment before writing billing code. Start with hosted checkout; add the cheaper provider when revenue justifies it.

### Phase 2: Stack & hosting

<a id="integration-churn"></a>
#### One feature integrated three times

- **What happened:** Social posting was built on the platforms' own APIs (app audits, tiny default quotas, private-only posts until audited), then through one aggregator, then through another, which stayed.
- **What it cost:** Three integrations, two thrown away, and weeks waiting on audits.
- **Rule:** For anything behind a platform review, start with a provider whose apps are already approved, and apply for your own approvals in week one, in parallel.

<a id="email-quota"></a>
#### A campaign used up the sign-in emails

- **What happened:** The free email plan's 100-a-day cap was shared by sign-in codes and a marketing send; the campaign used the quota and blocked sign-ins. The free app host blocked outbound SMTP, so a relay had to be built, and the email provider's SMTP relay rewrote a header (two PRs to find).
- **What it cost:** Users unable to sign in for the day, a relay service, and two PRs.
- **Rule:** Send through the provider's HTTP API, put marketing mail on its own subdomain, and move to a paid plan before any campaign.

### Phase 3: Risk spike

<a id="datacenter-blocks"></a>
#### Sources that refuse cloud servers

- **What happened:** A major content site answered the cloud workers with a bot check (fixed over four PRs with tokens and cookies). Another refused every automated read; it had been listed as supported, then had to be removed.
- **What it cost:** Failed jobs, refunds, apology emails, and copy changed everywhere the site was named.
- **Rule:** Probe every outside source from the production host before building on it or announcing it, and keep the read-only probe to rerun when it breaks.

<a id="platform-reviews"></a>
#### Platform reviews that take weeks

- **What happened:** Messaging webhooks delivered nothing until the app passed review for advanced access; video uploads stayed private until an API audit; a new app-store developer account needs a closed test with 12 testers for 14 days.
- **What it cost:** Features built, then unusable for weeks.
- **Rule:** List every review, audit and verification on day one, start them in week one, and build behind a switch until approved.

### Phase 4: Foundation

<a id="review-loops"></a>
#### Ten AI review rounds on one PR

- **What happened:** Local AI reviews were looped "until clean": ten rounds on one PR, six on another, and a third hit the usage limit at round ten.
- **What it cost:** Most of a day's token budget spent on polish nobody could see.
- **Rule:** One review per PR. Fix only critical findings (data loss, cross-user leaks, security holes, crashes of unattended work, wrong results); note the rest in the PR and move on.

<a id="ci-never-ran"></a>
#### CI silently ran nothing on seven PRs

- **What happened:** One unquoted colon made the workflow YAML invalid, so CI ran nothing on seven stacked PRs, and nobody noticed because nothing went red.
- **What it cost:** Seven PRs merged on local checks alone, and a fix merged forward into every branch.
- **Rule:** Prove CI runs: make one check fail on purpose and watch it go red. Keep a test that parses the workflow files.

<a id="ci-on-daily-machine"></a>
#### CI moved onto the owner's everyday computer

- **What happened:** Hosted CI was blocked by billing, so CI moved to a self-hosted runner on the owner's daily PC; together with the agent's own parallel test runs, memory hit 99%.
- **What it cost:** A frozen workstation, then the runner removed and CI gone altogether.
- **Rule:** Never run CI runners on the machine people work on. Locally, one full test run at a time, targeted tests first.

<a id="stacked-prs"></a>
#### Deep PR stacks

- **What happened:** Nine stacked PRs each needed retargeting on merge, and one closed itself when its base branch was deleted.
- **What it cost:** A lost PR reopened by hand, and slow merges.
- **Rule:** Stack at most two PRs, and never delete a branch other PRs are based on.

<a id="worktree-sprawl"></a>
#### Thirty leftover worktrees

- **What happened:** One worktree per PR was right, but none were removed: about thirty folders piled up next to the repo, and a deploy nearly went out from one holding uncommitted work.
- **What it cost:** Disk space, confusion over which folder deploys, and a near-miss.
- **Rule:** One worktree per PR from origin/main; remove it after merge; deploy only from a clean checkout of main.

<a id="heavy-imports"></a>
#### A heavy import slowed every start

- **What happened:** An SDK imported at module level added about five seconds to every command and made a test time out.
- **What it cost:** A slow CLI and flaky tests until it was found.
- **Rule:** Import heavy libraries where they are used, and keep a test that a plain start doesn't load them.

### Phase 5: Core loop

<a id="model-cost"></a>
#### The top model made most of the AI bill

- **What happened:** The most capable model was 83% of AI spend. Moved to a mid model, results held; the small model on the free plan cost about 13 times less per call ($0.003 against $0.039) and made the same choice two times in three.
- **What it cost:** Weeks of top-model prices for mid-model work.
- **Rule:** Build an eval set from real inputs, use the cheapest model that passes it per step, and keep the top model for steps where it measurably wins.

<a id="failed-work-charged"></a>
#### Users paid for the service's own failures

- **What happened:** Work that failed because of an outside outage or the service's own bug still used the user's credits; refunds and apology emails were done by hand.
- **What it cost:** Hours of manual refunds and trust lost with early users.
- **Rule:** From day one, split failures into the user's (counted) and ours (refused cleanly, free, explained in words).

<a id="prompt-only-rules"></a>
#### The model ignored a rule stated only in the prompt

- **What happened:** A small model ignored the output-length rule, and nothing in code checked it.
- **What it cost:** Bad output shipped until a validator was added.
- **Rule:** Everything the prompt asks that matters is also checked in code; AI output is parsed, clamped and validated before use.

<a id="silent-degrade"></a>
#### A failing input degraded output silently

- **What happened:** One input signal failed to download and the work carried on without it, producing worse results that nobody noticed.
- **What it cost:** A stretch of lower-quality output.
- **Rule:** Fail loudly and retry rather than quietly produce worse output.

<a id="one-sample-heuristic"></a>
#### A heuristic tuned on one example

- **What happened:** A detection heuristic was tuned on a few frames of one source and assumed one layout per source; real sources switch layouts midway.
- **What it cost:** Wrong output on other sources until it was rebuilt per segment.
- **Rule:** Check every heuristic on several real inputs, and decide per item, not per source.

<a id="tools-with-untrusted-text"></a>
#### An AI with tools read strangers' text

- **What happened:** The model that read untrusted text also had web tools: a prompt-injection path to reading local files and sending them out.
- **What it cost:** A security hole, closed before anyone used it.
- **Rule:** A model that reads untrusted text gets no tools, and the text goes inside a fence it can't close.

<a id="no-timeouts"></a>
#### One hung call froze everything

- **What happened:** Calls without timeouts let one hung subprocess freeze the unattended worker, and a timeout placed after a blocking read loop could never fire.
- **What it cost:** Stuck workers until someone noticed.
- **Rule:** Every subprocess, network and AI call has a timeout, and streamed reads get a watchdog that kills the process.

### Phase 7: Production

<a id="deploy-drift"></a>
#### Workers kept old code after a migration

- **What happened:** The API redeployed on merge but the workers were deployed by hand; after a merge with a migration they refused the newer schema, and no job ran until someone deployed them.
- **What it cost:** Background work stopped, and a manual fix after several merges.
- **Rule:** Every service redeploys from main on merge, or one deploy command runs every time. Old code refuses a newer schema, so it fails loudly instead of corrupting data.

<a id="gpu-idle"></a>
#### Idle GPUs were most of the GPU bill

- **What happened:** Containers kept warm between calls cost more than the work. The popular GPU type sometimes waited 13 minutes for capacity. Measured per job, the cheapest old GPU won ($0.0085 against $0.0116) though slower, and a 3-4x faster batched mode silently dropped most of the output under noise.
- **What it cost:** Several PRs of cost cuts after the bills arrived.
- **Rule:** Benchmark cost per job on real inputs, check the output and not just the speed, keep idle time short, and list fallback hardware.

<a id="db-kept-awake"></a>
#### A cron kept the serverless database awake

- **What happened:** A 10-minute check opened a database connection on every run, so the scale-to-zero Postgres never slept and hit its free plan's compute-hour cap, which would have suspended the site.
- **What it cost:** A near outage and a rushed upgrade decision.
- **Rule:** Gate crons with a cheap check that doesn't touch the database, and move anything whose suspension takes the site down to a paid plan once real users exist.

<a id="owner-only-steps"></a>
#### Finished work waiting on steps only the owner could do

- **What happened:** Creating cloud secrets, writing to the production database, deploying and merging were refused to the agent, correctly, so finished PRs waited without a clear list of what the owner had to do.
- **What it cost:** Idle finished work and repeated back-and-forth.
- **Rule:** Every plan lists the owner-only steps up front with the exact command or script, and every PR says what the owner does after merging.

### Phase 8: Billing

<a id="webhook-trust"></a>
#### Paying customers who never reached the app

- **What happened:** The payment provider's webhooks were never registered, so 13 trial sign-ups never reached the app until a reconcile sweep was built.
- **What it cost:** Customers without their plan for days, and purchases matched to accounts by hand.
- **Rule:** A webhook is only a prompt. Reconcile from the provider's API on a schedule, make every event idempotent, and test with a real purchase.

### Phase 9: Launch

<a id="copy-drift"></a>
#### The site promised what the code didn't do

- **What happened:** The landing page promised a style on every output that only some got; trial emails promised a feature to a plan that later lost it; the privacy policy said "no marketing emails" while campaigns went out.
- **What it cost:** Rushed fixes to code or copy, and broken promises to trial users.
- **Rule:** Copy reads from the same constants as code, features not built yet say Soon, and the legal pages change with every new use of data.

<a id="ads-blind"></a>
#### Ads ran with no way to see conversions

- **What happened:** A search campaign spent its test budget (53 clicks) with zero conversions recorded because the conversion upload was never mapped. Auto-applied recommendations added broad keywords that took all early spend, and the display network was on although the plan said search only.
- **What it cost:** The whole test budget, with nothing learned.
- **Rule:** Record one test conversion before any spend. Turn off auto-applied recommendations, choose networks explicitly, cap the daily spend, and write the day-30 keep-or-kill rule first.

<a id="built-then-rejected"></a>
#### Full builds rejected on first view

- **What happened:** A redesigned onboarding flow, a week of promo videos and a promo template were each built in full, then rejected the first time the owner saw them.
- **What it cost:** Days of building and rendering thrown away.
- **Rule:** Show two or three cheap mockups first, let the user pick, then build once. One sample before any batch.

<a id="template-content"></a>
#### Promo videos without the real product

- **What happened:** Videos of animated text over a synthetic voice were rejected, while every competitor ad that worked showed real product output.
- **What it cost:** Several rounds of production with nothing usable.
- **Rule:** Marketing shows the real product doing the real job; templates only frame real footage.

### Phase 10: Operate

<a id="memory-bloat"></a>
#### Agent memory became a changelog

- **What happened:** The agent's project notes grew into a 140-line log of every PR, loaded at the start of every session.
- **What it cost:** Thousands of tokens per session re-reading history git already holds.
- **Rule:** Memory and notes hold decisions, preferences and pointers. Git and the PRs are the changelog.

## Keep doing

What worked by the end, and is worth setting up from the start.

### Phase 2: Stack & hosting

<a id="keep-secrets-one-file"></a>
- **Secrets in one file outside the repo.** One local env file holds every secret, small scripts turn it into each host's settings, and values are never printed or committed.
<a id="keep-pwa-first"></a>
- **PWA before store apps.** Mobile starts as an installable web app with push. Store apps come only when a native feature is needed.
<a id="keep-agent-door"></a>
- **A door for agents.** An MCP server with personal access tokens (only hashes stored) lets agents use the product, priced per outcome and never per request.

### Phase 3: Risk spike

<a id="keep-probe"></a>
- **A read-only production probe.** One command runs an outside call from the production host with verbose output and changes nothing. It answers "is it them or us?" in minutes whenever a source breaks.

### Phase 4: Foundation

<a id="keep-rules-file"></a>
- **A rules file agents read first.** AGENTS.md holds the commands, an architecture table, the rules and a "Mistakes made before" list, and CLAUDE.md imports it. Every lesson ends up there, so no agent repeats it.
<a id="keep-plan-files"></a>
- **Precise plan files for multi-PR work.** A plan names files and functions, says what failed and why, gives each PR a "done when", and lists what only the owner does. Plans written this way were carried out in one pass.
<a id="keep-one-pr-one-change"></a>
- **One PR per change.** Branch <type>/<name> from main, checks green, one review, the owner says merge, deploy, then verify on the live site.
<a id="keep-core-library"></a>
- **One core, many doors.** One module per stage and one entry file that parses flags and exits. The UI, API, CLI and agents call the same functions, and every feature has a UI control and a CLI or API path.
<a id="keep-two-databases"></a>
- **One database interface, two engines.** Postgres in production and SQLite locally and in tests, behind one interface, with append-only migrations on both and a test that both end with the same tables.
<a id="keep-design-tokens"></a>
- **One identity in tokens.** CSS variables for one accent used as a marker, light and dark. Motion under 300 ms using transform and opacity only, reduced motion respected, a CSP with no inline scripts and no third-party fonts.

### Phase 5: Core loop

<a id="keep-atomic-claims"></a>
- **Claim before work.** Anything that picks work claims it in a transaction or advisory lock, so overlapping runs never do the same item twice. An upload is claimed before it is sent and never retried automatically once it may have started.
<a id="keep-job-queue"></a>
- **Long work runs as jobs.** Claimed atomically, with a heartbeat, a time limit, its own log, and a cancel that kills the whole process tree.
<a id="keep-spend-caps"></a>
- **AI spend reserved before each call.** Each call reserves its maximum cost against per-job and per-user-month caps and settles to the real cost after, with money in whole integers (nanodollars), never floats.

### Phase 6: Accounts & trust

<a id="keep-owner-scoped"></a>
- **Every row belongs to someone.** A connection is one user's, every query filters by its owner, and each query has a two-user test.
<a id="keep-untrusted-ui"></a>
- **Untrusted text stays text.** The UI renders strangers' text as text only, a test fails on innerHTML, and links open only http(s) URLs.

### Phase 7: Production

<a id="keep-admin-metering"></a>
- **Metering and an admin from day one.** Each job records worker seconds, GPU seconds, AI cost and bytes stored. The admin page shows cost per unit against the price, failures by reason, a kill switch and a maintenance mode.

### Phase 9: Launch

<a id="keep-prerender"></a>
- **Public pages pre-rendered.** Search engines and AI crawlers read the text in the HTML, so every public page is pre-rendered.

