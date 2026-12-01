# Phase 2: Stack & hosting

Choose the development stack and where production runs, all at once and with their costs, before writing code.
Every option below is one a real product used or seriously weighed. None is the only good answer, but each
recommended one is a safe default for a small team that wants to ship and then leave it running.

## How to run it

1. **Ask in rounds of up to four** with `pulga ask stack`. It returns the open decisions that apply to this
   product type, in order, with the recommended option first. The recommendation follows earlier answers
   (Python when AI is in the loop, SQLite for a local tool, Vercel for a full-stack framework). Usually three
   rounds: how it's built, where it runs, then email, AI and domain.
2. **Don't ask what is already decided.** If the user said "I only know TypeScript", record `stack.backend node`
   with that note and move on. If one option is clearly right from what you know, state it, record it, and let
   the user object.
3. **Cost each service** at 0, 100 and 1,000 users in `docs/stack.md`, and record each in the panel:
   `pulga service host.api --plan "Starter" --monthly 7 --status planned`. Check current prices on the providers'
   pages (prices change; cite them).
4. **Write each free tier's dangerous limit** next to it: sleeps when idle, compute-hour caps, daily email caps,
   blocked outbound ports, request timeouts. These are the limits that take a site down at the worst moment.
5. **Owner tasks, one per provider:** "Create the <provider> account, set a spend limit or alert, put the keys in
   the secrets file." The agent never creates paid accounts or types payment details.
6. **Pick the secrets file**: one file outside the repo, for example `~/.config/<product>/prod.env`. Run
   `pulga env-file ~/.config/<product>/prod.env`. The Stack page then shows which required names are set,
   without ever reading a value. Hosts get their settings from this file through a small script the user runs.

## How the choices fit together

- **App host + workers + Postgres + object storage + transactional email + domain** covers most products. Keep
  long or heavy work out of web requests from the start (`arch.work queue`): retrofitting a queue later touches
  everything.
- **Local mode is cheap insurance** when the core is a pipeline: the same code runs on SQLite from a CLI, which
  makes tests fast and gives power users and agents a way in (`stack.db postgres-sqlite`).
- **Mobile starts as a PWA**: installable, with push, and no store review. Store apps wait until a native-only
  feature is the core.
- **APIs and agent tools** get tokens that are stored only as hashes, rate limits per token, and an MCP server
  over the same code. Price per outcome.

<!-- pulga:generated:start (from playbook/playbook.mjs by tools/build-docs.mjs; edit the playbook, then run npm run docs) -->

## Decisions

### What runs the backend?

`stack.backend`: Pick the language with the best libraries for the core loop; everything else is plumbing.

| Option | What it is | Pick it when |
|---|---|---|
| **Python + FastAPI** (recommended) <br>`python` | Type-checked with pyright, ruff for lint and format, pytest. | AI, data, media or scraping: Python has the libraries. |
| **TypeScript + Node** <br>`node` | Hono or Fastify, one language front to back, vitest. | Mostly CRUD and integrations, or a JS-only team. |
| **Full-stack framework** <br>`fullstack` | Next.js or TanStack Start: pages and API in one app. | Content- and search-heavy sites with light backend work. |

Recommended instead: **TypeScript + Node** when `product.ai` is `no`.

### What builds the interface?

`stack.frontend`: An app behind sign-in and public pages that must rank have different needs.

| Option | What it is | Pick it when |
|---|---|---|
| **React + Vite + TS** (recommended) <br>`react-vite` | A single-page app served by your API: Tailwind, shadcn/ui, one store. Public pages pre-rendered at build. | App-like products behind sign-in. |
| **Server-rendered framework** <br>`ssr` | Next.js or TanStack Start, every page rendered on the server. | Public content pages matter as much as the app. |
| **Plain HTML templates** <br>`html` | Server templates, htmx for interaction, no build step. | Internal tools and admin-only screens. |
| **No UI** <br>`none` | API or CLI only, plus a docs page. A local dashboard can come later. | APIs and local tools. |

Recommended instead: **No UI** when `product.type` is `api` or `local-tool`.
Recommended instead: **Server-rendered framework** when `stack.backend` is `fullstack`.

### Which database?

`stack.db`: State shared across runs lives in a database with migrations, never in ad-hoc files.

| Option | What it is | Pick it when |
|---|---|---|
| **Postgres** (recommended) <br>`postgres` | Managed Postgres, append-only migrations, every row owned by a user. | Hosted multi-user products. |
| **Postgres + SQLite local** <br>`postgres-sqlite` | One db interface over both: hosted runs Postgres; a local mode and fast tests run SQLite. A test checks both schemas match. | You keep a local mode for power users, scripts or agents. |
| **SQLite** <br>`sqlite` | One file, zero operations, WAL mode. | Single-user local tools, or one small server. |

Recommended instead: **SQLite** when `product.type` is `local-tool`.

### How does it reach phones?

`stack.mobile`: Store review, a Mac for iOS builds and store fees all wait behind native apps; a PWA ships today.

Applies only for a mobile app.

| Option | What it is | Pick it when |
|---|---|---|
| **PWA first** (recommended) <br>`pwa` | Installable web app: manifest, service worker, web push. One codebase, no store review. | The default until a native-only feature is the core. |
| **Capacitor wrap** <br>`capacitor` | The same web app inside store apps, with native plugins. | You need store presence or a native API. Plan for store rules and cloud builds without a Mac. |
| **React Native (Expo)** <br>`expo` | Native UI from React; cloud builds. | Native feel and performance matter from day one. |
| **Swift + Kotlin** <br>`native` | Two native codebases. | Heavy device work: camera pipelines, AR, background audio. |

### How do developers and agents call it?

`stack.api-surface`: Agents are buyers too. Per-request pricing bills an agent for polling, so price per outcome.

Applies only for a API or agent tool.

| Option | What it is | Pick it when |
|---|---|---|
| **REST + MCP server** (recommended) <br>`rest-mcp` | Personal access tokens (only a hash stored), per-token rate limits, and an MCP server over the same code. | The default: works for developers and AI agents. |
| **REST only** <br>`rest` | An OpenAPI-described REST API with tokens. | Integrations only, no agent use expected. |
| **REST + generated SDKs** <br>`rest-sdk` | SDKs generated from the OpenAPI spec. | Many developer users in several languages. |

### How do users install it?

`stack.distribution`: Installation is the first experience of a local tool, and code signing takes time.

Applies only for a local tool.

| Option | What it is | Pick it when |
|---|---|---|
| **Package registry** (recommended) <br>`registry` | pip, npm, cargo or Homebrew; CLI first, optional dashboard on 127.0.0.1. | Developers and power users. |
| **Desktop app** <br>`desktop` | Tauri (small) or Electron, signed per OS, auto-update. | Non-technical users. |

### Does the core work finish within a web request?

`arch.work`: Long work inside a request times out, can't be cancelled and dies with every deploy.

| Option | What it is | Pick it when |
|---|---|---|
| **Inside the request** (recommended) <br>`request` | Each action finishes in a few seconds. | CRUD, quick lookups, short model calls. |
| **Job queue + workers** <br>`queue` | A jobs table: claimed atomically, heartbeat, time limit, its own log, cancel kills the process tree. | Anything long, heavy, GPU-bound or dependent on slow third parties. |

Recommended instead: **Job queue + workers** when `product.ai` is `yes`.

### Where does the app and API run?

`host.api`: Deploy on push, TLS and logs out of the box; free tiers have limits that take sites down.

Applies only for a web app, mobile app, API or agent tool.

| Option | What it is | Pick it when |
|---|---|---|
| **Render** (recommended) <br>`render` | Deploys from Git, managed TLS, cron jobs and workers. The free tier sleeps and blocks outbound SMTP: use a paid instance in production. | The default for a Python or Node API serving its own page. |
| **Fly.io** <br>`fly` | Containers in many regions, more control, more to manage. | Multi-region or custom Docker needs. |
| **Cloudflare Workers** <br>`cloudflare` | TypeScript at the edge, very cheap at scale; no long CPU work or native binaries. | TypeScript-only APIs and sites. |
| **Vercel** <br>`vercel` | The smoothest home for Next.js front ends; long jobs go elsewhere. | A server-rendered framework front end. |

Recommended instead: **Vercel** when `stack.backend` is `fullstack`.

### Where do background jobs run?

`host.jobs`: Jobs need their own scaling, timeouts and, often, GPUs; billing per second keeps idle cheap.

Applies only when `arch.work` is `queue`.

| Option | What it is | Pick it when |
|---|---|---|
| **Modal** (recommended) <br>`modal` | Python functions as serverless containers billed per second, GPUs on demand, cron, a free monthly credit. | Python jobs, GPU work, spiky load. |
| **Worker on the app host** <br>`same-host` | A second service on the same platform, reading the same jobs table. | Light CPU jobs and steady load. |
| **RunPod serverless** <br>`runpod` | Cheaper GPUs, more setup. | GPU-heavy work at volume. |

Recommended instead: **Worker on the app host** when `stack.backend` is `node` or `fullstack`.

### Who hosts Postgres?

`host.db`: Backups, branching and what happens when a free limit is hit.

Applies only for a web app, mobile app, API or agent tool; only when `stack.db` is `postgres` or `postgres-sqlite`.

| Option | What it is | Pick it when |
|---|---|---|
| **Neon** (recommended) <br>`neon` | Serverless Postgres that scales to zero, with branches. The free plan caps compute hours, and frequent crons keep it awake: go paid once real users exist. | The default for a new product. |
| **Supabase** <br>`supabase` | Postgres with auth, storage and realtime bundled; more lock-in. | You want auth and storage from the same vendor. |
| **The app host's Postgres** <br>`host-pg` | Managed Postgres next to the app (Render, Fly, Railway). | You want a single vendor and bill. |

### Where do user files and generated files live?

`host.storage`: Disk on an app server disappears on deploy and can't be shared between instances.

Applies only for a web app, mobile app, API or agent tool.

| Option | What it is | Pick it when |
|---|---|---|
| **Cloudflare R2** (recommended) <br>`r2` | S3 API, no egress fees, signed links, a free 10 GB to start. | Uploads or generated files people download. |
| **AWS S3** <br>`s3` | The standard object store; downloads are billed per GB. | You are on AWS already. |
| **No file storage** <br>`none` | Nothing large to keep. | Text and numbers only. |

### What sends email?

`host.email`: Sign-in codes must always arrive; a campaign must never use up their quota.

Applies only for a web app, mobile app, API or agent tool.

| Option | What it is | Pick it when |
|---|---|---|
| **Resend (HTTP API)** (recommended) <br>`resend` | Send through the HTTP API, not SMTP (relays can rewrite headers). The free plan's small daily cap is shared with sign-in mail: upgrade before any campaign. | The default. |
| **Postmark** <br>`postmark` | Strong deliverability, transactional and broadcast mail kept in separate streams. | Sign-in and receipts matter most. |
| **Amazon SES** <br>`ses` | The cheapest at volume; starts in a sandbox until AWS grants production access. | High volume and AWS experience. |

### Which AI provider runs the model calls?

`host.ai`: Structured output, vision, prompt caching and per-token prices decide quality and margin.

Applies only when `product.ai` is `yes`.

| Option | What it is | Pick it when |
|---|---|---|
| **Claude API** (recommended) <br>`claude-api` | Structured outputs, vision, prompt caching; tiers from small to top model (Haiku, Sonnet, Opus). | The default. |
| **Provider interface** <br>`interface` | One ask() over several providers, chosen by configuration; users may bring their own key (stored encrypted). | You need a fallback provider or bring-your-own-key. |
| **Local models** <br>`local-models` | Ollama or llama.cpp on your machine or GPU. | Privacy-bound or offline products; development. |

### Where do the domain and DNS live?

`host.dns`: Mail authentication, the canonical host and a proxy in front of the app all start here.

Applies only for a web app, mobile app, API or agent tool.

| Option | What it is | Pick it when |
|---|---|---|
| **Cloudflare** (recommended) <br>`cloudflare` | Registrar at cost, fast DNS, optional proxy and cache in front of the app. | The default. |
| **Your registrar's DNS** <br>`registrar` | Keep DNS where the domain was bought. | One simple site. |

## Gates

The phase is done when every gate that applies is checked, with evidence.

- [ ] `stack.costed`: Every choice written with its monthly cost at 0, 100 and 1,000 users. *Verify:* The Stack page lists each service with its plan and monthly cost.
- [ ] `stack.limits`: Each free tier's limit that can take the site down is written next to it. *Verify:* For example: sleeps after idle, compute-hour cap, daily email cap, blocked SMTP.
- [ ] `stack.accounts`: Accounts exist at each provider, with spend limits or alerts where offered. *Verify:* An owner task per provider; the Stack page shows each one as sandbox or live.
- [ ] `stack.secrets`: One env file outside the repo holds the secrets; hosts get them from it; values are never printed. *Verify:* The panel's env file points at it and shows every required name as present.

## Traps from a real build

- **One feature integrated three times.** For anything behind a platform review, start with a provider whose apps are already approved, and apply for your own approvals in week one, in parallel. ([what happened](lessons.md#integration-churn))
- **A campaign used up the sign-in emails.** Send through the provider's HTTP API, put marketing mail on its own subdomain, and move to a paid plan before any campaign. ([what happened](lessons.md#email-quota))

## Keep doing

- **Secrets in one file outside the repo.** One local env file holds every secret, small scripts turn it into each host's settings, and values are never printed or committed.
- **PWA before store apps.** Mobile starts as an installable web app with push. Store apps come only when a native feature is needed.
- **A door for agents.** An MCP server with personal access tokens (only hashes stored) lets agents use the product, priced per outcome and never per request.

<!-- pulga:generated:end -->
