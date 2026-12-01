# Phase 1: Money model

Decide how the product makes money before any code exists: the unit you charge for, what is free, how many
plans, and who takes the payments. Prices set without a cost model get changed again and again, and every change
touches code, copy, emails and early buyers.

## How to run it

1. **Write the cost model** for one unit (one report, one video, one export, one seat-month):

   | Cost | How to estimate it now | How to measure it later |
   |---|---|---|
   | AI | (input tokens × input price + output tokens × output price) per call × calls per unit | the provider's usage per call, stored per job |
   | Compute | seconds per unit × the host's per-second rate (GPU or CPU) | worker and GPU seconds stored per job |
   | Storage and bandwidth | GB per unit × months kept × price | bytes stored per job |
   | Payment fees | the provider's % of the price | the provider's reports |

   Prices change: check the providers' pricing pages (search the web if you can, and cite them).
   Record the result with `pulga econ --cost <per unit> --fees <percent>`.

2. **Show two or three price options** in a small table: plan, price, units included, margin per paying user,
   and the free tier's monthly cost at the expected sign-ups. Use `pulga econ --price ... --units ...
   --free-users ... --free-units ...` and read the margin back. Anchor prices to what the buyer pays today for
   the alternative (from intake), not to your costs alone.
3. **Ask the decisions** with `pulga ask money` and record them.
4. **Create the payment account now.** Add an owner task (`pulga task add "Create the <provider> account and
   make a real test purchase" --owner user`). Approval can take days; billing code waits until a real purchase
   works.
5. **Write `docs/pricing.md`**: the plans table, the cost model, the refund rule ("failures on our side give the
   unit back"), and the change rule: prices change at most monthly, and existing members keep theirs.
6. Name the single place prices will live in code (for example `app/plans.py` or `src/plans.ts`). The foundation
   phase creates it, and every surface reads from it.

## Rules of thumb

- Charge per outcome when each use costs you something (AI, compute). Per-request pricing bills agents for
  polling and scares consumers.
- A free allowance must show a real result. If one result costs more than a few cents, use a card-required
  trial instead.
- Three plans at most to start. The middle plan is the one you sell; the top one makes it look reasonable.
- Before launch, decide the launch offer (if any) and when it ends. Write it down, so it doesn't turn into a
  fifth price change.

<!-- pulga:generated:start (from playbook/playbook.mjs by tools/build-docs.mjs; edit the playbook, then run npm run docs) -->

## Decisions

### What unit do you charge for?

`pricing.unit`: The unit has to track your cost per use, or heavy users sink the margin.

| Option | What it is | Pick it when |
|---|---|---|
| **Per outcome** (recommended) <br>`per-outcome` | Plans include N results (reports, videos, exports); packs top up. | Each use has a real cost (AI, compute). Buyers understand it at a glance. |
| **Per seat** <br>`per-seat` | A price per user per month. | Team tools whose value grows with the number of people. |
| **Metered usage** <br>`metered` | Per minute, token or call, billed after use. | Developer APIs where buyers expect it. Hard for consumers to predict. |
| **Flat subscription** <br>`flat` | One price, fair-use limits. | Almost no cost per use (no AI or heavy compute). |

Recommended instead: **Flat subscription** when `product.ai` is `no`.

### What can people do for free?

`pricing.free`: Free use sells the product but costs money per user; it has to be capped and cheap.

| Option | What it is | Pick it when |
|---|---|---|
| **Small monthly allowance** (recommended) <br>`small-allowance` | For example 3 results a month: enough to see a real result, with a capped cost. | Cost per use is small and one result sells the product. |
| **Card-required trial** <br>`card-trial` | 7 days of the paid plan with a card up front; paid only after a real charge. | Each use is expensive, or the value takes days to show. |
| **No free use** <br>`none` | A demo video and a refund policy instead. | B2B with sales calls, or each use costs dollars. |

### How many plans?

`pricing.plans`: Every extra plan is more copy, more limits to enforce and more support questions.

| Option | What it is | Pick it when |
|---|---|---|
| **Free, Pro, Team** (recommended) <br>`three` | Three plans; the middle one is the one you sell. | The default for subscriptions. |
| **One paid plan** <br>`one` | The simplest pricing page. | A narrow audience, or validating demand first. |
| **Credit packs only** <br>`packs` | Pay as you go, no subscription. | Occasional use. Add plans next to it later. |

### Who takes the payments?

`payments.provider`: Approval time decides when you can earn. A merchant of record also handles sales tax and VAT for you.

| Option | What it is | Pick it when |
|---|---|---|
| **Instant merchant of record** (recommended) <br>`mor-instant` | Gumroad, Lemon Squeezy or Polar: hosted checkout, they handle VAT and sales tax. Gumroad sells the day you sign up. | Solo founder or no company yet, and you want money this week. Fees are higher. |
| **Paddle** <br>`paddle` | Merchant of record with lower fees and a full billing API; reviews your live site, pricing and legal pages before going live. | Once a live site exists. Plan for a review of days to weeks. |
| **Stripe** <br>`stripe` | The best API and low base fees, but you are the seller: tax registration is yours (Stripe Tax helps). | You have a company and an accountant, or you sell B2B. |

## Gates

The phase is done when every gate that applies is checked, with evidence.

- [ ] `money.cost-model`: Cost per unit estimated: AI, compute, storage and payment fees. *Verify:* A table in the plan, replaced by measured numbers once the core loop runs. The panel's Economics page holds the result.
- [ ] `money.margin`: A margin target, and the free tier's monthly cost per user, written down. *Verify:* Economics page filled in: margin per paying user and the free tier's cost at your expected sign-ups.
- [ ] `money.one-source`: Prices and limits defined once, in one place the page, server and emails all read. *Verify:* One module or table; grep shows no other hard-coded price.
- [ ] `money.provider-live`: The payment account is approved and can take a real payment, before any billing code. *Verify:* A real test purchase went through (refund it after).
- [ ] `money.refunds`: Refund policy written: failures on your side give the unit back automatically. *Verify:* A refunds page draft and a line in the plan for the failure classes (built in the core loop).

## Traps from a real build

- **Prices changed six times in four weeks.** Write the cost model first, set prices once from it, keep them in one constant, change them at most monthly, and keep existing members on their price. ([what happened](lessons.md#pricing-churn))
- **Billing built for a provider that never went live.** Get a payment account approved and able to take a real payment before writing billing code. Start with hosted checkout; add the cheaper provider when revenue justifies it. ([what happened](lessons.md#billing-before-approval))

<!-- pulga:generated:end -->
