# Phase 8: Billing

Take money without losing customers or charging them for your failures. The payment account was approved in the
money phase. Now wire it so that one missed webhook, one replayed event or one price change can't break anyone's
plan.

## How to run it

1. **Plans from one source.** The module named in the money phase holds every plan: price, included units,
   limits and the provider's price ids. The pricing page, the server's limits and the emails all read it.
   A grep for a hard-coded price finds nothing else.
2. **Checkout.** Use the provider's hosted checkout or overlay, carrying your user id in its custom data (signed,
   if the provider passes it through the buyer's browser). Allow its scripts and frames in the CSP for the
   pricing page only.
3. **Webhooks are a prompt.** Verify the signature against the raw body, store each event id with a unique
   constraint (a replay changes nothing), then fetch the subscription's current state from the provider's API
   before changing the plan. Handle created, updated, cancelled, payment failed and refunded.
4. **Reconcile on a schedule.** An hourly sweep lists the provider's subscriptions and fixes any plan that
   disagrees. Test it by skipping one webhook on purpose. This is what catches webhooks that were never
   registered.
5. **Trials count only after a real charge.** A trialing user gets the paid plan; once the trial ends, they stay
   on it only when a charge has actually arrived.
6. **Credits as a ledger.** Packs, gifts and refunds are rows that are only ever added, the balance is their sum,
   and a refund never pushes a balance below zero.
7. **Your failures are free.** A job refused for a reason on your side gives its unit back automatically.
8. **Grandfathering.** Each subscription keeps the price it was bought at. A price change applies to new buyers,
   and the pricing page says so.
9. **One real purchase.** With a real card, go from checkout to webhook to plan active, then cancel, then refund.
   Log the date. Sandbox tests come first, but they don't replace this.
10. **Self-service.** Account → Billing opens the provider's customer portal to change card, plan or cancel.

<!-- pulga:generated:start (from playbook/playbook.mjs by tools/build-docs.mjs; edit the playbook, then run npm run docs) -->

## Decisions

### Is there a trial of the paid plan?

`billing.trial`: A card trial converts better than free-only, but it must only count once a real charge is seen.

| Option | What it is | Pick it when |
|---|---|---|
| **7-day card trial** (recommended) <br>`card-7` | The paid plan for 7 days, card up front; paid status only after a real charge arrives. | The default once checkout works. |
| **No trial** <br>`none` | The free allowance is the trial. | The free allowance already shows the value. |

Recommended instead: **No trial** when `pricing.free` is `none`.

### How does the app learn about payments?

`billing.sync`: Webhooks get lost or are never registered; customers then pay and get nothing.

| Option | What it is | Pick it when |
|---|---|---|
| **Webhooks + reconcile** (recommended) <br>`webhook-reconcile` | A webhook is a prompt (signature checked, idempotent); a scheduled sweep reconciles every subscription from the provider's API. | Always. |
| **Webhooks only** <br>`webhook-only` | Trust each webhook as the record. | Never: one missed event loses a customer silently. |

### When do yearly plans appear?

`billing.yearly`: Yearly brings cash up front, but doubles the prices and edge cases to test.

| Option | What it is | Pick it when |
|---|---|---|
| **After monthly works** (recommended) <br>`after-monthly` | Add yearly (about two months free) once monthly checkout is proven. | The default. |
| **At launch** <br>`at-launch` | Both from day one. | A launch offer that depends on it. |

## Gates

The phase is done when every gate that applies is checked, with evidence.

- [ ] `billing.real-purchase`: A real purchase with a real card went end to end (checkout, webhook, plan active), then was refunded. *Verify:* Date and amount in the log.
- [ ] `billing.webhook`: Webhook signatures are verified and events are idempotent (a replay changes nothing). *Verify:* A test replays an event and sends one with a bad signature.
- [ ] `billing.reconcile`: A dropped webhook is caught by the sweep. *Verify:* Skip one event in a test; the sweep fixes the plan.
- [ ] `billing.cancel`: Cancel, failed payment and refund paths downgrade correctly. *Verify:* Each tested with the provider's test mode or a fake.
- [ ] `billing.ours-free`: Work that fails on your side gives its unit back automatically. *Verify:* A test of a refused job: nothing counted.
- [ ] `billing.one-source`: The pricing page, the server and the emails read prices and limits from one source. *Verify:* Change a price in one place; every surface shows it.
- [ ] `billing.grandfather`: A price change keeps existing members on their price. *Verify:* Tested, and written on the pricing page.

## Traps from a real build

- **Paying customers who never reached the app.** A webhook is only a prompt. Reconcile from the provider's API on a schedule, make every event idempotent, and test with a real purchase. ([what happened](lessons.md#webhook-trust))

<!-- pulga:generated:end -->
