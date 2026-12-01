# Phase 0: Intake

Turn "I want to build X" into a brief someone else could build from, in one short round with the user. Nothing
is coded in this phase. It takes minutes, and it decides what everything after it builds.

## How to run it

1. **Draft before you ask.** From the user's first message, draft the one-liner, the buyer, the core loop and a
   "not in v1" list yourself. Show the draft and ask the user to correct it. People correct a draft quickly but
   struggle with blank questions.
2. **Ask the two decisions** (`pulga ask intake`): the product type and whether AI is in the loop. They decide
   which later steps apply.
3. **Research the competitors** if you can search the web: three of them, their pricing pages, and the unit
   they charge per. Cite the links. If you can't search, ask the user for three names.
4. **Ask for the people.** The user names fifty people, or the places their buyers gather (forums, communities,
   newsletters, directories). This is the start of distribution, in week one and not after the build.
5. **Write `docs/product.md`** in the product's repo with the sections below, then save the short fields with
   `pulga product --one-liner ... --buyer ... --metric ...`.
6. **Check each gate** with its evidence, for example
   `pulga check intake.loop --note "docs/product.md#core-loop"`, then `pulga advance`.

`docs/product.md` holds:

- **One-liner:** who it is for, their pain and the outcome, in plain words.
- **Buyer:** who pays, and what they pay today for the alternative (a tool, a freelancer, their own hours).
- **Core loop:** at most five steps: input, what happens, output, how they use it, why they come back.
- **Not in v1:** at least five things. New ideas go to a "later" list, not into v1.
- **Competitors:** name, plans, unit, what they do badly, link.
- **First fifty:** names or places, and how you will reach them.
- **30-day metric:** the one number that says it works.

## Keep it cheap

- Intake gets one round of questions. Draft everything else and let the user fix it.
- Don't design screens, pick a stack or name the company here. Each comes later, when it can be decided with
  facts.
- If the user already has code, intake still happens: five minutes on what it is for saves days of building the
  wrong thing. Then use `pulga goto <phase>` and audit the earlier gates (see the skill's "Adopting a project").

<!-- pulga:generated:start (from playbook/playbook.mjs by tools/build-docs.mjs; edit the playbook, then run npm run docs) -->

## Decisions

### What kind of product is it?

`product.type`: The type decides which later steps apply: hosting, accounts, app stores, packaging.

| Option | What it is | Pick it when |
|---|---|---|
| **Web app (SaaS)** (recommended) <br>`web-app` | People sign in on a website and use it; you host it. | Most products, and the default when unsure: easiest to ship, update and charge for. |
| **Mobile app** <br>`mobile-app` | Phone-first. Ship an installable web app (PWA) first, store apps later. | The camera, location, offline use or push notifications are the core. |
| **API or agent tool** <br>`api` | Developers or AI agents call it: REST API, MCP server, SDK. | The buyers are developers, or other software calls it. |
| **Local tool (CLI/desktop)** <br>`local-tool` | Runs on the user's machine: no hosting, no accounts. | Data must stay local, or it is a power-user tool. |

### Does the core loop call an AI model?

`product.ai`: AI adds a per-use cost, untrusted output and spending caps; those steps only apply if it does.

| Option | What it is | Pick it when |
|---|---|---|
| **Yes, AI in the loop** <br>`yes` | A model reads input or writes output on every use. | The product's value comes from the model's work. |
| **No AI** <br>`no` | Plain code; AI at most for building it. | The product works without a model. |

No default: this one is the user's call.

## Gates

The phase is done when every gate that applies is checked, with evidence.

- [ ] `intake.one-liner`: One sentence says who it is for, their pain and the outcome. *Verify:* Saved as the product's one-liner; a stranger understands it without jargon.
- [ ] `intake.buyer`: Who pays, and what they pay today for the alternative. *Verify:* A named buyer type and a price they already pay (tool, freelancer, their own time).
- [ ] `intake.loop`: The core loop users pay for, in at most five steps. *Verify:* Written in the plan: input, what happens, output, how they use it, why they come back.
- [ ] `intake.not-v1`: A written list of what v1 will NOT do. *Verify:* At least five things, in the plan. Requests for them go to a later list.
- [ ] `intake.competitors`: Three competitors: what they charge, and per what unit. *Verify:* A small table: name, plans, unit (per seat, minute, output), what they do badly.
- [ ] `intake.people`: Fifty named people, or places where buyers gather, for outreach. *Verify:* A list in the repo or a sheet. Distribution starts now, not after the build.
- [ ] `intake.metric`: The one number that says it works in 30 days. *Verify:* For example "10 paying users" or "40% use it again in week 2", written down.

## Traps from a real build

- **A product decision reversed three times.** Decide anything users see with a mockup and a written reason, record it in the decision log, and reopen it only with new data. ([what happened](lessons.md#scope-flip-flop))
- **About 95 PRs before the first public launch.** Start distribution in week one: fifty names at intake, real output shown to five of them during the core loop, launch as soon as the loop works. ([what happened](lessons.md#features-before-users))

<!-- pulga:generated:end -->
