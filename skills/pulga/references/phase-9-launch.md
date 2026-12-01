# Phase 9: Launch

Get the first users with real output, measured from visit to payment, without burning money. Distribution
started at intake with fifty names and continued in the core loop with five people seeing real results. This
phase turns that into a repeatable channel.

## How to run it

1. **Landing page.** One line saying the outcome. Real output above the fold (a short screen recording or real
   results, never mockups). One call to action that starts the core loop. Pricing, a short FAQ written from real
   questions, and the legal links. Public pages are pre-rendered so search engines and AI crawlers read the text,
   with title, description and Open Graph tags and a sitemap. Check it on a real phone.
2. **Funnel numbers.** Four counts a week: visits, sign-ups, first result, payment. Prefer counting them yourself
   in the database: it needs no cookies and no consent banner.
3. **One channel first** (`pulga ask launch`):
   - *Outreach:* 50-200 ideal users, each with a personal note and a result made for them. Count the cost of
     making those results. One follow-up after 4-6 days and an opt-out line. A daily cap, sending from a
     marketing subdomain that has been warmed up. Track replies.
   - *Communities and launch sites:* real screenshots, a maker comment, and someone answering every comment on
     launch day.
   - *Search pages:* one pre-rendered page per use case, alternative and competitor, each with real content and
     internal links. Slow at first, then it compounds.
   - *Ads:* only when a test conversion has been recorded and you know what a customer is worth.
4. **Sample first, always.** One email, one post, one video or one ad goes to the user for approval before any
   batch is produced. Batches built before approval get thrown away.
5. **Marketing mail** comes from its own subdomain, with SPF, DKIM, DMARC, one-click unsubscribe and the
   `List-Unsubscribe` header, sent through the provider's HTTP API. Sign-in mail keeps its own path and quota.
6. **Copy matches the code.** Features and limits on the site read the same constants as the code. Anything not
   built yet says "Soon". Before a campaign promises something, check that the code does it.

## Ads guardrails

Before the first dollar: a test conversion recorded end to end, auto-applied recommendations off, networks chosen
explicitly (search only, unless you decided otherwise), a daily cap, negative keywords, and a written day-30 rule
(for example "keep only if a paying customer costs under $X"). Check the search terms report daily in week one.

<!-- pulga:generated:start (from playbook/playbook.mjs by tools/build-docs.mjs; edit the playbook, then run npm run docs) -->

## Decisions

### Which channel comes first?

`launch.channel`: One channel done well beats five done badly; paid ads without tracking teach nothing.

| Option | What it is | Pick it when |
|---|---|---|
| **Direct outreach** (recommended) <br>`outreach` | Personal emails or DMs to 50-200 ideal users, each with a result made for them; one follow-up; an opt-out line. | The default first channel. |
| **Communities + launch sites** <br>`communities` | Product Hunt, directories, niche forums and Discords; answer every comment. | The buyers gather in known places. |
| **Search pages** <br>`search` | Pre-rendered pages per use case, competitor and keyword. Slow, then it compounds. | People already search for the problem. |
| **Paid ads** <br>`ads` | Only after conversion tracking is proven and a customer's value is known. | A proven funnel and a margin that pays for clicks. |

### How is the funnel measured?

`launch.analytics`: You can't improve what you can't see, and consent banners cost conversions.

| Option | What it is | Pick it when |
|---|---|---|
| **Cookieless first-party** (recommended) <br>`first-party` | Your own hit counter or a Plausible-style tool; sign-up to payment counted in your database. No consent banner. | The default. |
| **Ad platform tags + consent** <br>`ad-platform` | GA4 or ad pixels with a consent banner, or server-side conversion uploads. | Paid ads need conversions reported. |

Recommended instead: **Ad platform tags + consent** when `launch.channel` is `ads`.

### What do posts, videos and ads show?

`launch.content`: Buyers trust what the product really makes.

| Option | What it is | Pick it when |
|---|---|---|
| **Real output** (recommended) <br>`real-output` | Screen recordings and real results, with one sample approved before any batch. | Always the base. |
| **Templated motion** <br>`motion-template` | Animated text and synthetic voice; cheap to batch. | Only as a frame around real output. |

## Gates

The phase is done when every gate that applies is checked, with evidence.

- [ ] `launch.landing`: The landing page says the outcome in one line, shows real output, and has one call to action; public pages are pre-rendered. *Verify:* View the page source: the text is in the HTML.
- [ ] `launch.phone`: Sign-up and the core loop work on a phone. *Verify:* Done on a real phone, not only a resized window.
- [ ] `launch.funnel`: The funnel is measured: visit, sign-up, first result, payment. *Verify:* Four numbers for last week on the admin page.
- [ ] `launch.sample-first`: One sample of every campaign (email, post, video, ad) approved before the batch. *Verify:* The approved sample is linked in the log.
- [ ] `launch.mail-domain`: Marketing mail comes from its own subdomain with SPF, DKIM, DMARC and one-click unsubscribe. *Verify:* A test send lands in the inbox with all three passing. (only for a web app, mobile app, API or agent tool)
- [ ] `launch.ads-guard`: Ads: a test conversion recorded first, auto-applied recommendations off, networks chosen, daily cap, a day-30 keep-or-kill rule. *Verify:* Each item checked in the ad account before the first dollar. (only when `launch.channel` is `ads`)

## Traps from a real build

- **The site promised what the code didn't do.** Copy reads from the same constants as code, features not built yet say Soon, and the legal pages change with every new use of data. ([what happened](lessons.md#copy-drift))
- **Ads ran with no way to see conversions.** Record one test conversion before any spend. Turn off auto-applied recommendations, choose networks explicitly, cap the daily spend, and write the day-30 keep-or-kill rule first. ([what happened](lessons.md#ads-blind))
- **Full builds rejected on first view.** Show two or three cheap mockups first, let the user pick, then build once. One sample before any batch. ([what happened](lessons.md#built-then-rejected))
- **Promo videos without the real product.** Marketing shows the real product doing the real job; templates only frame real footage. ([what happened](lessons.md#template-content))

## Keep doing

- **Public pages pre-rendered.** Search engines and AI crawlers read the text in the HTML, so every public page is pre-rendered.

<!-- pulga:generated:end -->
