// The playbook: every phase, decision, gate, lesson and principle pulga walks through.
//
// It is the single source of truth. The CLI (scripts/pulga.mjs), the panel (panel/) and the generated
// parts of references/*.md all read it, and tests/playbook.test.mjs keeps them in step.
//
// Shapes
//   phase     { id, n, title, goal, decisions[], gates[] }
//   decision  { id, short (<= 12 chars), question, why, options[2..4], recommend?, types?, requires? }
//   option    { id, label (<= 5 words), summary, when, service? }
//   service   { name, category, url, env[] }       env holds variable NAMES only, never values
//   gate      { id, label, how, types?, requires? }
//   recommend [{ if?: { decisionId: [optionIds] }, pick }]   first matching rule wins; a rule without `if` is the default
//   types     product types the item applies to (absent = all)
//   requires  { decisionId: [optionIds] }: applies only when each named decision is undecided or one of those options
//   lesson    { id, phase, title, seen, cost, rule }  a trap: what happened in a real build and the rule that prevents it
//   principle { id, phase, title, text }               what worked and is worth keeping

export const VERSION = 1;

export const TYPES = ['web-app', 'mobile-app', 'api', 'local-tool'];

const HOSTED = ['web-app', 'mobile-app', 'api'];

export const PHASES = [
  {
    id: 'intake',
    n: 0,
    title: 'Intake',
    goal: `Say what we are building, for whom, what it leaves out, and who will hear about it first.`,
    decisions: [
      {
        id: 'product.type',
        short: 'Type',
        question: `What kind of product is it?`,
        why: `The type decides which later steps apply: hosting, accounts, app stores, packaging.`,
        recommend: [{ pick: 'web-app' }],
        options: [
          { id: 'web-app', label: 'Web app (SaaS)', summary: `People sign in on a website and use it; you host it.`, when: `Most products, and the default when unsure: easiest to ship, update and charge for.` },
          { id: 'mobile-app', label: 'Mobile app', summary: `Phone-first. Ship an installable web app (PWA) first, store apps later.`, when: `The camera, location, offline use or push notifications are the core.` },
          { id: 'api', label: 'API or agent tool', summary: `Developers or AI agents call it: REST API, MCP server, SDK.`, when: `The buyers are developers, or other software calls it.` },
          { id: 'local-tool', label: 'Local tool (CLI/desktop)', summary: `Runs on the user's machine: no hosting, no accounts.`, when: `Data must stay local, or it is a power-user tool.` },
        ],
      },
      {
        id: 'product.ai',
        short: 'AI',
        question: `Does the core loop call an AI model?`,
        why: `AI adds a per-use cost, untrusted output and spending caps; those steps only apply if it does.`,
        options: [
          { id: 'yes', label: 'Yes, AI in the loop', summary: `A model reads input or writes output on every use.`, when: `The product's value comes from the model's work.` },
          { id: 'no', label: 'No AI', summary: `Plain code; AI at most for building it.`, when: `The product works without a model.` },
        ],
      },
    ],
    gates: [
      { id: 'intake.one-liner', label: `One sentence says who it is for, their pain and the outcome.`, how: `Saved as the product's one-liner; a stranger understands it without jargon.` },
      { id: 'intake.buyer', label: `Who pays, and what they pay today for the alternative.`, how: `A named buyer type and a price they already pay (tool, freelancer, their own time).` },
      { id: 'intake.loop', label: `The core loop users pay for, in at most five steps.`, how: `Written in the plan: input, what happens, output, how they use it, why they come back.` },
      { id: 'intake.not-v1', label: `A written list of what v1 will NOT do.`, how: `At least five things, in the plan. Requests for them go to a later list.` },
      { id: 'intake.competitors', label: `Three competitors: what they charge, and per what unit.`, how: `A small table: name, plans, unit (per seat, minute, output), what they do badly.` },
      { id: 'intake.people', label: `Fifty named people, or places where buyers gather, for outreach.`, how: `A list in the repo or a sheet. Distribution starts now, not after the build.` },
      { id: 'intake.metric', label: `The one number that says it works in 30 days.`, how: `For example "10 paying users" or "40% use it again in week 2", written down.` },
    ],
  },
  {
    id: 'money',
    n: 1,
    title: 'Money model',
    goal: `Decide how it makes money before writing code: the unit, the free tier, the plans, the payment provider.`,
    decisions: [
      {
        id: 'pricing.unit',
        short: 'Price unit',
        question: `What unit do you charge for?`,
        why: `The unit has to track your cost per use, or heavy users sink the margin.`,
        recommend: [{ if: { 'product.ai': ['no'] }, pick: 'flat' }, { pick: 'per-outcome' }],
        options: [
          { id: 'per-outcome', label: 'Per outcome', summary: `Plans include N results (reports, videos, exports); packs top up.`, when: `Each use has a real cost (AI, compute). Buyers understand it at a glance.` },
          { id: 'per-seat', label: 'Per seat', summary: `A price per user per month.`, when: `Team tools whose value grows with the number of people.` },
          { id: 'metered', label: 'Metered usage', summary: `Per minute, token or call, billed after use.`, when: `Developer APIs where buyers expect it. Hard for consumers to predict.` },
          { id: 'flat', label: 'Flat subscription', summary: `One price, fair-use limits.`, when: `Almost no cost per use (no AI or heavy compute).` },
        ],
      },
      {
        id: 'pricing.free',
        short: 'Free tier',
        question: `What can people do for free?`,
        why: `Free use sells the product but costs money per user; it has to be capped and cheap.`,
        recommend: [{ pick: 'small-allowance' }],
        options: [
          { id: 'small-allowance', label: 'Small monthly allowance', summary: `For example 3 results a month: enough to see a real result, with a capped cost.`, when: `Cost per use is small and one result sells the product.` },
          { id: 'card-trial', label: 'Card-required trial', summary: `7 days of the paid plan with a card up front; paid only after a real charge.`, when: `Each use is expensive, or the value takes days to show.` },
          { id: 'none', label: 'No free use', summary: `A demo video and a refund policy instead.`, when: `B2B with sales calls, or each use costs dollars.` },
        ],
      },
      {
        id: 'pricing.plans',
        short: 'Plans',
        question: `How many plans?`,
        why: `Every extra plan is more copy, more limits to enforce and more support questions.`,
        recommend: [{ pick: 'three' }],
        options: [
          { id: 'three', label: 'Free, Pro, Team', summary: `Three plans; the middle one is the one you sell.`, when: `The default for subscriptions.` },
          { id: 'one', label: 'One paid plan', summary: `The simplest pricing page.`, when: `A narrow audience, or validating demand first.` },
          { id: 'packs', label: 'Credit packs only', summary: `Pay as you go, no subscription.`, when: `Occasional use. Add plans next to it later.` },
        ],
      },
      {
        id: 'payments.provider',
        short: 'Payments',
        question: `Who takes the payments?`,
        why: `Approval time decides when you can earn. A merchant of record also handles sales tax and VAT for you.`,
        recommend: [{ pick: 'mor-instant' }],
        options: [
          { id: 'mor-instant', label: 'Instant merchant of record', summary: `Gumroad, Lemon Squeezy or Polar: hosted checkout, they handle VAT and sales tax. Gumroad sells the day you sign up.`, when: `Solo founder or no company yet, and you want money this week. Fees are higher.`, service: { name: 'Gumroad / Lemon Squeezy / Polar', category: 'payments', url: 'https://gumroad.com', env: ['PAYMENTS_API_KEY', 'PAYMENTS_WEBHOOK_SECRET'] } },
          { id: 'paddle', label: 'Paddle', summary: `Merchant of record with lower fees and a full billing API; reviews your live site, pricing and legal pages before going live.`, when: `Once a live site exists. Plan for a review of days to weeks.`, service: { name: 'Paddle', category: 'payments', url: 'https://www.paddle.com', env: ['PADDLE_API_KEY', 'PADDLE_WEBHOOK_SECRET', 'PADDLE_CLIENT_TOKEN'] } },
          { id: 'stripe', label: 'Stripe', summary: `The best API and low base fees, but you are the seller: tax registration is yours (Stripe Tax helps).`, when: `You have a company and an accountant, or you sell B2B.`, service: { name: 'Stripe', category: 'payments', url: 'https://stripe.com', env: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'] } },
        ],
      },
    ],
    gates: [
      { id: 'money.cost-model', label: `Cost per unit estimated: AI, compute, storage and payment fees.`, how: `A table in the plan, replaced by measured numbers once the core loop runs. The panel's Economics page holds the result.` },
      { id: 'money.margin', label: `A margin target, and the free tier's monthly cost per user, written down.`, how: `Economics page filled in: margin per paying user and the free tier's cost at your expected sign-ups.` },
      { id: 'money.one-source', label: `Prices and limits defined once, in one place the page, server and emails all read.`, how: `One module or table; grep shows no other hard-coded price.` },
      { id: 'money.provider-live', label: `The payment account is approved and can take a real payment, before any billing code.`, how: `A real test purchase went through (refund it after).` },
      { id: 'money.refunds', label: `Refund policy written: failures on your side give the unit back automatically.`, how: `A refunds page draft and a line in the plan for the failure classes (built in the core loop).` },
    ],
  },
  {
    id: 'stack',
    n: 2,
    title: 'Stack & hosting',
    goal: `Choose the development stack and where production runs, with each choice's monthly cost at 0, 100 and 1,000 users.`,
    decisions: [
      {
        id: 'stack.backend',
        short: 'Backend',
        question: `What runs the backend?`,
        why: `Pick the language with the best libraries for the core loop; everything else is plumbing.`,
        recommend: [{ if: { 'product.ai': ['no'] }, pick: 'node' }, { pick: 'python' }],
        options: [
          { id: 'python', label: 'Python + FastAPI', summary: `Type-checked with pyright, ruff for lint and format, pytest.`, when: `AI, data, media or scraping: Python has the libraries.` },
          { id: 'node', label: 'TypeScript + Node', summary: `Hono or Fastify, one language front to back, vitest.`, when: `Mostly CRUD and integrations, or a JS-only team.` },
          { id: 'fullstack', label: 'Full-stack framework', summary: `Next.js or TanStack Start: pages and API in one app.`, when: `Content- and search-heavy sites with light backend work.` },
        ],
      },
      {
        id: 'stack.frontend',
        short: 'Frontend',
        question: `What builds the interface?`,
        why: `An app behind sign-in and public pages that must rank have different needs.`,
        recommend: [{ if: { 'product.type': ['api', 'local-tool'] }, pick: 'none' }, { if: { 'stack.backend': ['fullstack'] }, pick: 'ssr' }, { pick: 'react-vite' }],
        options: [
          { id: 'react-vite', label: 'React + Vite + TS', summary: `A single-page app served by your API: Tailwind, shadcn/ui, one store. Public pages pre-rendered at build.`, when: `App-like products behind sign-in.` },
          { id: 'ssr', label: 'Server-rendered framework', summary: `Next.js or TanStack Start, every page rendered on the server.`, when: `Public content pages matter as much as the app.` },
          { id: 'html', label: 'Plain HTML templates', summary: `Server templates, htmx for interaction, no build step.`, when: `Internal tools and admin-only screens.` },
          { id: 'none', label: 'No UI', summary: `API or CLI only, plus a docs page. A local dashboard can come later.`, when: `APIs and local tools.` },
        ],
      },
      {
        id: 'stack.db',
        short: 'Database',
        question: `Which database?`,
        why: `State shared across runs lives in a database with migrations, never in ad-hoc files.`,
        recommend: [{ if: { 'product.type': ['local-tool'] }, pick: 'sqlite' }, { pick: 'postgres' }],
        options: [
          { id: 'postgres', label: 'Postgres', summary: `Managed Postgres, append-only migrations, every row owned by a user.`, when: `Hosted multi-user products.` },
          { id: 'postgres-sqlite', label: 'Postgres + SQLite local', summary: `One db interface over both: hosted runs Postgres; a local mode and fast tests run SQLite. A test checks both schemas match.`, when: `You keep a local mode for power users, scripts or agents.` },
          { id: 'sqlite', label: 'SQLite', summary: `One file, zero operations, WAL mode.`, when: `Single-user local tools, or one small server.` },
        ],
      },
      {
        id: 'stack.mobile',
        short: 'Mobile',
        question: `How does it reach phones?`,
        why: `Store review, a Mac for iOS builds and store fees all wait behind native apps; a PWA ships today.`,
        types: ['mobile-app'],
        recommend: [{ pick: 'pwa' }],
        options: [
          { id: 'pwa', label: 'PWA first', summary: `Installable web app: manifest, service worker, web push. One codebase, no store review.`, when: `The default until a native-only feature is the core.` },
          { id: 'capacitor', label: 'Capacitor wrap', summary: `The same web app inside store apps, with native plugins.`, when: `You need store presence or a native API. Plan for store rules and cloud builds without a Mac.` },
          { id: 'expo', label: 'React Native (Expo)', summary: `Native UI from React; cloud builds.`, when: `Native feel and performance matter from day one.` },
          { id: 'native', label: 'Swift + Kotlin', summary: `Two native codebases.`, when: `Heavy device work: camera pipelines, AR, background audio.` },
        ],
      },
      {
        id: 'stack.api-surface',
        short: 'API surface',
        question: `How do developers and agents call it?`,
        why: `Agents are buyers too. Per-request pricing bills an agent for polling, so price per outcome.`,
        types: ['api'],
        recommend: [{ pick: 'rest-mcp' }],
        options: [
          { id: 'rest-mcp', label: 'REST + MCP server', summary: `Personal access tokens (only a hash stored), per-token rate limits, and an MCP server over the same code.`, when: `The default: works for developers and AI agents.` },
          { id: 'rest', label: 'REST only', summary: `An OpenAPI-described REST API with tokens.`, when: `Integrations only, no agent use expected.` },
          { id: 'rest-sdk', label: 'REST + generated SDKs', summary: `SDKs generated from the OpenAPI spec.`, when: `Many developer users in several languages.` },
        ],
      },
      {
        id: 'stack.distribution',
        short: 'Distribution',
        question: `How do users install it?`,
        why: `Installation is the first experience of a local tool, and code signing takes time.`,
        types: ['local-tool'],
        recommend: [{ pick: 'registry' }],
        options: [
          { id: 'registry', label: 'Package registry', summary: `pip, npm, cargo or Homebrew; CLI first, optional dashboard on 127.0.0.1.`, when: `Developers and power users.` },
          { id: 'desktop', label: 'Desktop app', summary: `Tauri (small) or Electron, signed per OS, auto-update.`, when: `Non-technical users.` },
        ],
      },
      {
        id: 'arch.work',
        short: 'Work model',
        question: `Does the core work finish within a web request?`,
        why: `Long work inside a request times out, can't be cancelled and dies with every deploy.`,
        recommend: [{ if: { 'product.ai': ['yes'] }, pick: 'queue' }, { pick: 'request' }],
        options: [
          { id: 'request', label: 'Inside the request', summary: `Each action finishes in a few seconds.`, when: `CRUD, quick lookups, short model calls.` },
          { id: 'queue', label: 'Job queue + workers', summary: `A jobs table: claimed atomically, heartbeat, time limit, its own log, cancel kills the process tree.`, when: `Anything long, heavy, GPU-bound or dependent on slow third parties.` },
        ],
      },
      {
        id: 'host.api',
        short: 'App host',
        question: `Where does the app and API run?`,
        why: `Deploy on push, TLS and logs out of the box; free tiers have limits that take sites down.`,
        types: HOSTED,
        recommend: [{ if: { 'stack.backend': ['fullstack'] }, pick: 'vercel' }, { pick: 'render' }],
        options: [
          { id: 'render', label: 'Render', summary: `Deploys from Git, managed TLS, cron jobs and workers. The free tier sleeps and blocks outbound SMTP: use a paid instance in production.`, when: `The default for a Python or Node API serving its own page.`, service: { name: 'Render', category: 'hosting', url: 'https://render.com', env: ['DATABASE_URL', 'PUBLIC_URL', 'SESSION_SECRET'] } },
          { id: 'fly', label: 'Fly.io', summary: `Containers in many regions, more control, more to manage.`, when: `Multi-region or custom Docker needs.`, service: { name: 'Fly.io', category: 'hosting', url: 'https://fly.io', env: ['DATABASE_URL', 'PUBLIC_URL', 'SESSION_SECRET'] } },
          { id: 'cloudflare', label: 'Cloudflare Workers', summary: `TypeScript at the edge, very cheap at scale; no long CPU work or native binaries.`, when: `TypeScript-only APIs and sites.`, service: { name: 'Cloudflare Workers', category: 'hosting', url: 'https://workers.cloudflare.com', env: ['DATABASE_URL', 'SESSION_SECRET'] } },
          { id: 'vercel', label: 'Vercel', summary: `The smoothest home for Next.js front ends; long jobs go elsewhere.`, when: `A server-rendered framework front end.`, service: { name: 'Vercel', category: 'hosting', url: 'https://vercel.com', env: ['DATABASE_URL', 'SESSION_SECRET'] } },
        ],
      },
      {
        id: 'host.jobs',
        short: 'Workers',
        question: `Where do background jobs run?`,
        why: `Jobs need their own scaling, timeouts and, often, GPUs; billing per second keeps idle cheap.`,
        requires: { 'arch.work': ['queue'] },
        recommend: [{ if: { 'stack.backend': ['node', 'fullstack'] }, pick: 'same-host' }, { pick: 'modal' }],
        options: [
          { id: 'modal', label: 'Modal', summary: `Python functions as serverless containers billed per second, GPUs on demand, cron, a free monthly credit.`, when: `Python jobs, GPU work, spiky load.`, service: { name: 'Modal', category: 'jobs', url: 'https://modal.com', env: ['MODAL_TOKEN_ID', 'MODAL_TOKEN_SECRET'] } },
          { id: 'same-host', label: 'Worker on the app host', summary: `A second service on the same platform, reading the same jobs table.`, when: `Light CPU jobs and steady load.` },
          { id: 'runpod', label: 'RunPod serverless', summary: `Cheaper GPUs, more setup.`, when: `GPU-heavy work at volume.`, service: { name: 'RunPod', category: 'jobs', url: 'https://www.runpod.io', env: ['RUNPOD_API_KEY'] } },
        ],
      },
      {
        id: 'host.db',
        short: 'DB host',
        question: `Who hosts Postgres?`,
        why: `Backups, branching and what happens when a free limit is hit.`,
        requires: { 'stack.db': ['postgres', 'postgres-sqlite'] },
        types: HOSTED,
        recommend: [{ pick: 'neon' }],
        options: [
          { id: 'neon', label: 'Neon', summary: `Serverless Postgres that scales to zero, with branches. The free plan caps compute hours, and frequent crons keep it awake: go paid once real users exist.`, when: `The default for a new product.`, service: { name: 'Neon', category: 'database', url: 'https://neon.com', env: ['DATABASE_URL'] } },
          { id: 'supabase', label: 'Supabase', summary: `Postgres with auth, storage and realtime bundled; more lock-in.`, when: `You want auth and storage from the same vendor.`, service: { name: 'Supabase', category: 'database', url: 'https://supabase.com', env: ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_KEY'] } },
          { id: 'host-pg', label: "The app host's Postgres", summary: `Managed Postgres next to the app (Render, Fly, Railway).`, when: `You want a single vendor and bill.` },
        ],
      },
      {
        id: 'host.storage',
        short: 'Files',
        question: `Where do user files and generated files live?`,
        why: `Disk on an app server disappears on deploy and can't be shared between instances.`,
        types: HOSTED,
        recommend: [{ pick: 'r2' }],
        options: [
          { id: 'r2', label: 'Cloudflare R2', summary: `S3 API, no egress fees, signed links, a free 10 GB to start.`, when: `Uploads or generated files people download.`, service: { name: 'Cloudflare R2', category: 'storage', url: 'https://www.cloudflare.com/developer-platform/products/r2/', env: ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'] } },
          { id: 's3', label: 'AWS S3', summary: `The standard object store; downloads are billed per GB.`, when: `You are on AWS already.`, service: { name: 'AWS S3', category: 'storage', url: 'https://aws.amazon.com/s3/', env: ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'S3_BUCKET'] } },
          { id: 'none', label: 'No file storage', summary: `Nothing large to keep.`, when: `Text and numbers only.` },
        ],
      },
      {
        id: 'host.email',
        short: 'Email',
        question: `What sends email?`,
        why: `Sign-in codes must always arrive; a campaign must never use up their quota.`,
        types: HOSTED,
        recommend: [{ pick: 'resend' }],
        options: [
          { id: 'resend', label: 'Resend (HTTP API)', summary: `Send through the HTTP API, not SMTP (relays can rewrite headers). The free plan's small daily cap is shared with sign-in mail: upgrade before any campaign.`, when: `The default.`, service: { name: 'Resend', category: 'email', url: 'https://resend.com', env: ['RESEND_API_KEY', 'MAIL_FROM'] } },
          { id: 'postmark', label: 'Postmark', summary: `Strong deliverability, transactional and broadcast mail kept in separate streams.`, when: `Sign-in and receipts matter most.`, service: { name: 'Postmark', category: 'email', url: 'https://postmarkapp.com', env: ['POSTMARK_TOKEN', 'MAIL_FROM'] } },
          { id: 'ses', label: 'Amazon SES', summary: `The cheapest at volume; starts in a sandbox until AWS grants production access.`, when: `High volume and AWS experience.`, service: { name: 'Amazon SES', category: 'email', url: 'https://aws.amazon.com/ses/', env: ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'MAIL_FROM'] } },
        ],
      },
      {
        id: 'host.ai',
        short: 'AI provider',
        question: `Which AI provider runs the model calls?`,
        why: `Structured output, vision, prompt caching and per-token prices decide quality and margin.`,
        requires: { 'product.ai': ['yes'] },
        recommend: [{ pick: 'claude-api' }],
        options: [
          { id: 'claude-api', label: 'Claude API', summary: `Structured outputs, vision, prompt caching; tiers from small to top model (Haiku, Sonnet, Opus).`, when: `The default.`, service: { name: 'Anthropic API', category: 'ai', url: 'https://console.anthropic.com', env: ['ANTHROPIC_API_KEY'] } },
          { id: 'interface', label: 'Provider interface', summary: `One ask() over several providers, chosen by configuration; users may bring their own key (stored encrypted).`, when: `You need a fallback provider or bring-your-own-key.`, service: { name: 'AI providers', category: 'ai', url: 'https://console.anthropic.com', env: ['ANTHROPIC_API_KEY', 'ENCRYPTION_KEY'] } },
          { id: 'local-models', label: 'Local models', summary: `Ollama or llama.cpp on your machine or GPU.`, when: `Privacy-bound or offline products; development.` },
        ],
      },
      {
        id: 'host.dns',
        short: 'Domain',
        question: `Where do the domain and DNS live?`,
        why: `Mail authentication, the canonical host and a proxy in front of the app all start here.`,
        types: HOSTED,
        recommend: [{ pick: 'cloudflare' }],
        options: [
          { id: 'cloudflare', label: 'Cloudflare', summary: `Registrar at cost, fast DNS, optional proxy and cache in front of the app.`, when: `The default.`, service: { name: 'Cloudflare', category: 'domain', url: 'https://dash.cloudflare.com', env: [] } },
          { id: 'registrar', label: "Your registrar's DNS", summary: `Keep DNS where the domain was bought.`, when: `One simple site.` },
        ],
      },
    ],
    gates: [
      { id: 'stack.costed', label: `Every choice written with its monthly cost at 0, 100 and 1,000 users.`, how: `The Stack page lists each service with its plan and monthly cost.` },
      { id: 'stack.limits', label: `Each free tier's limit that can take the site down is written next to it.`, how: `For example: sleeps after idle, compute-hour cap, daily email cap, blocked SMTP.` },
      { id: 'stack.accounts', label: `Accounts exist at each provider, with spend limits or alerts where offered.`, how: `An owner task per provider; the Stack page shows each one as sandbox or live.` },
      { id: 'stack.secrets', label: `One env file outside the repo holds the secrets; hosts get them from it; values are never printed.`, how: `The panel's env file points at it and shows every required name as present.` },
    ],
  },
  {
    id: 'risks',
    n: 3,
    title: 'Risk spike',
    goal: `Prove the riskiest outside dependencies work from where production will run, and start every slow approval now.`,
    decisions: [
      {
        id: 'risks.probe',
        short: 'Probe',
        question: `Where do the risk probes run?`,
        why: `Your laptop has a home IP and open ports; cloud servers get bot checks, blocked ports and other quotas.`,
        recommend: [{ if: { 'product.type': ['local-tool'] }, pick: 'user-machines' }, { pick: 'production-host' }],
        options: [
          { id: 'production-host', label: 'From the production host', summary: `A read-only probe function deployed where the app runs, rerunnable any time.`, when: `Anything hosted. The default.` },
          { id: 'user-machines', label: "On users' machine types", summary: `Clean VMs or machines for each OS you support.`, when: `Local tools.` },
        ],
      },
    ],
    gates: [
      { id: 'risks.list', label: `The top outside dependencies are listed, with what happens if each refuses or changes.`, how: `A table in the plan: dependency, what breaks, likelihood, fallback.` },
      { id: 'risks.probed', label: `Each one probed from the production host: IP blocks, bot checks, outbound ports, quotas.`, how: `The probe's output is pasted in the plan; the probe stays in the repo.` },
      { id: 'risks.reviews', label: `Every slow approval started: payment review, OAuth verification, platform API audits, app stores.`, how: `An owner task for each, with the date it was submitted.` },
      { id: 'risks.fallbacks', label: `Each risk has a fallback, or a clean refusal that tells the user and doesn't charge them.`, how: `Written per row of the risk table.` },
      { id: 'risks.rights', label: `Rights to the content and data you process are checked, and the terms say what users may submit.`, how: `A paragraph in the plan, later in the terms.` },
    ],
  },
  {
    id: 'foundation',
    n: 4,
    title: 'Foundation',
    goal: `A repository an agent can work in safely: a rules file, one-command checks, CI that provably runs, migrations.`,
    decisions: [
      {
        id: 'arch.core',
        short: 'Core shape',
        question: `How is the core code shaped?`,
        why: `UI, API, CLI and agents should call the same functions, so each feature is built once and tested once.`,
        recommend: [{ pick: 'library-cli' }],
        options: [
          { id: 'library-cli', label: 'Core library + CLI', summary: `One module per stage; one entry file parses flags and exits; the UI, API and agents call the same functions.`, when: `The default: scripts and agents can drive it, and tests are easy.` },
          { id: 'handlers', label: 'Logic in handlers', summary: `Code lives in the web routes.`, when: `Throwaway prototypes only.` },
        ],
      },
      {
        id: 'repo.ci',
        short: 'CI',
        question: `Where do the checks run on every pull request?`,
        why: `Checks nobody runs don't exist. CI must provably run, and never on the machine people work on.`,
        recommend: [{ pick: 'hosted' }],
        options: [
          { id: 'hosted', label: 'GitHub Actions', summary: `Runs on every PR. Free for public repos; private repos get a monthly allowance, so check billing works first.`, when: `The default.` },
          { id: 'local-gate', label: 'Local check script', summary: `One command runs every check before a PR, enforced by a pre-push hook.`, when: `Hosted CI isn't available. Never a runner on a daily machine.` },
        ],
      },
      {
        id: 'repo.review',
        short: 'Review',
        question: `How is each pull request reviewed?`,
        why: `Review catches real bugs in one pass; looping until "clean" burns tokens on polish.`,
        recommend: [{ pick: 'one-pass' }],
        options: [
          { id: 'one-pass', label: 'One review per PR', summary: `One AI review; fix only critical findings (data loss, cross-user leaks, security, crashes, wrong results); note the rest.`, when: `The default.` },
          { id: 'bot-plus-one', label: 'Review bot + one pass', summary: `A hosted review app on every push, plus your one pass.`, when: `Several contributors, or a budget for a review service.` },
          { id: 'until-clean', label: 'Review until clean', summary: `Repeat until a review finds nothing.`, when: `Security-critical code only: payments, auth, encryption.` },
        ],
      },
    ],
    gates: [
      { id: 'foundation.repo', label: `Private repo, protected main, branches named <type>/<name>, changes only through PRs.`, how: `Branch protection on; a CI check rejects other branch names.` },
      { id: 'foundation.rules', label: `AGENTS.md from the template (commands, architecture, rules, mistakes) and a CLAUDE.md that imports it.`, how: `templates/AGENTS.md filled in for this repo.` },
      { id: 'foundation.checks', label: `Lint, format, type check and tests each run with one command and pass.`, how: `The commands are at the top of AGENTS.md.` },
      { id: 'foundation.ci-proven', label: `CI is proven to run: one check failed on purpose and went red.`, how: `Link to the red run in the log.` },
      { id: 'foundation.migrations', label: `Append-only migrations, and the app refuses a database newer than its code.`, how: `A test that a newer schema version is refused.` },
      { id: 'foundation.lockfiles', label: `Dependency lockfiles committed, and installs use them.`, how: `requirements.lock / package-lock.json etc. in git; CI installs with them.` },
      { id: 'foundation.ignore', label: `.gitignore covers env files, build output, caches, venvs and node_modules; .env.example lists names only.`, how: `git status is clean after a full build and test run.` },
    ],
  },
  {
    id: 'core',
    n: 5,
    title: 'Core loop',
    goal: `The one thing users pay for, end to end, on real inputs, with its cost measured and its failures classified.`,
    decisions: [
      {
        id: 'ai.models',
        short: 'Model tiers',
        question: `How are models chosen per step?`,
        why: `The top model can be ten times the price of a mid model doing the same job.`,
        requires: { 'product.ai': ['yes'] },
        recommend: [{ pick: 'cheapest-passing' }],
        options: [
          { id: 'cheapest-passing', label: 'Cheapest that passes', summary: `A 20-50 case eval set from real inputs; the smallest model that passes it, per step; the top model only where it measurably wins.`, when: `The default.` },
          { id: 'one-mid', label: 'One mid model', summary: `One model everywhere, revisited with data.`, when: `Very early, small volume.` },
          { id: 'top', label: 'Top model everywhere', summary: `Best quality, highest bill.`, when: `A prototype or demo only.` },
        ],
      },
      {
        id: 'ai.caps',
        short: 'AI caps',
        question: `How is AI spending capped?`,
        why: `One runaway loop or abusive free user can spend a month's budget in an hour.`,
        requires: { 'product.ai': ['yes'] },
        types: HOSTED,
        recommend: [{ pick: 'reserve-settle' }],
        options: [
          { id: 'reserve-settle', label: 'Reserve, then settle', summary: `Before each call, reserve its maximum cost against per-job and per-user-month caps; after, record the real cost. Money as whole integers.`, when: `Any product with free or paying users.` },
          { id: 'provider-alert', label: 'Provider budget alert', summary: `A spending alert at the provider; no per-user cap.`, when: `Internal tools with no outside users.` },
        ],
      },
      {
        id: 'core.failures',
        short: 'Failures',
        question: `Who pays for a failed attempt?`,
        why: `Charging users for your outages costs trust and hours of manual refunds.`,
        recommend: [{ pick: 'classified' }],
        options: [
          { id: 'classified', label: "User's vs ours", summary: `Refused (unsupported input, outside outage, our bug) is free and explained in words; only real attempts count.`, when: `The default.` },
          { id: 'all-count', label: 'Every attempt counts', summary: `Simple, and refunds are done by hand.`, when: `Never by choice.` },
        ],
      },
    ],
    gates: [
      { id: 'core.e2e', label: `One real input becomes real output, end to end, through the real interface.`, how: `Done in the browser or CLI as a user would; a screenshot or output in the log.` },
      { id: 'core.real-inputs', label: `Checked on at least five different real inputs, not one.`, how: `List them in the PR; include an ugly one.` },
      { id: 'core.metering', label: `Cost per unit recorded per run (AI dollars, compute seconds, bytes stored) and visible.`, how: `Columns on the run or job; the Economics page uses the measured number.` },
      { id: 'core.timeouts', label: `Every subprocess, network and AI call has a timeout; streamed reads have a watchdog.`, how: `grep for calls without one comes back empty; a test makes one hang.` },
      { id: 'core.untrusted', label: `Untrusted text is fenced in prompts, models that read it have no tools, and AI output is validated in code.`, how: `A test feeds text that tries to close the fence; a validator clamps every field.`, requires: { 'product.ai': ['yes'] } },
      { id: 'core.enforced', label: `Every rule that matters is enforced in code, not only stated in a prompt or the docs.`, how: `For each prompt rule, point to the line of code that checks it.` },
      { id: 'core.tests-fail', label: `Each new test was seen failing once by breaking the code on purpose.`, how: `Say which line you broke in the PR.` },
      { id: 'core.shown', label: `Real output shown to five people from the intake list, and their words saved.`, how: `Quotes in the log or plan.` },
    ],
  },
  {
    id: 'trust',
    n: 6,
    title: 'Accounts & trust',
    goal: `Sign-in, every row scoped to its owner, safe headers, secrets sealed, and the legal pages.`,
    decisions: [
      {
        id: 'auth.method',
        short: 'Sign-in',
        question: `How do people sign in?`,
        why: `Passwords are a liability. Email codes and Google cover nearly everyone.`,
        recommend: [{ if: { 'product.type': ['local-tool'] }, pick: 'none' }, { pick: 'code-google' }],
        options: [
          { id: 'code-google', label: 'Email code + Google', summary: `A 6-digit code (and link) by email, plus Google sign-in; your own sessions; no passwords.`, when: `The default for hosted products.`, service: { name: 'Google OAuth', category: 'auth', url: 'https://console.cloud.google.com/apis/credentials', env: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'] } },
          { id: 'provider', label: 'Auth provider', summary: `Clerk, Auth0 or Supabase Auth: fastest to add; priced per user; lock-in.`, when: `Teams, SSO or organizations are needed now.`, service: { name: 'Auth provider', category: 'auth', url: 'https://clerk.com', env: ['AUTH_SECRET_KEY', 'AUTH_PUBLISHABLE_KEY'] } },
          { id: 'none', label: 'No accounts', summary: `Local only: the server binds 127.0.0.1 and checks Host and Origin.`, when: `Local tools.` },
        ],
      },
      {
        id: 'auth.sessions',
        short: 'Sessions',
        question: `How are sessions carried?`,
        why: `Cookies need CSRF protection; tokens need hashing and rotation.`,
        requires: { 'auth.method': ['code-google', 'provider'] },
        recommend: [{ if: { 'product.type': ['api'] }, pick: 'tokens' }, { pick: 'cookie' }],
        options: [
          { id: 'cookie', label: 'HttpOnly cookie + CSRF', summary: `Secure, SameSite=Lax cookie; a CSRF token derived from the session; Origin checked on every write.`, when: `Browsers.` },
          { id: 'tokens', label: 'Bearer tokens', summary: `Personal access tokens or OAuth; only a hash is stored; shown once.`, when: `APIs, agents and mobile clients.` },
        ],
      },
      {
        id: 'legal.pages',
        short: 'Legal',
        question: `How are the terms, privacy and refund pages written?`,
        why: `Payment providers and app stores review them, and they must match what the product does with data.`,
        types: HOSTED,
        recommend: [{ pick: 'templated' }],
        options: [
          { id: 'templated', label: 'Template, then review', summary: `Written for your actual data uses; the seller's identity comes from configuration, not code; updated with each new use of data.`, when: `The default for a small product.` },
          { id: 'lawyer', label: 'Lawyer-drafted', summary: `Reviewed by counsel.`, when: `Sensitive data, B2B contracts or regulated markets.` },
        ],
      },
    ],
    gates: [
      { id: 'trust.scoped', label: `Every row has an owner, every query filters by it, and a two-user test per query proves no cross-user reads or writes.`, how: `A test fixture with two users; each new query gets a test.`, types: HOSTED },
      { id: 'trust.origin', label: `Writes need the site's own Origin (and a CSRF token when signed in); only your host names are answered.`, how: `Tests send a foreign Origin and a foreign Host and get refused.` },
      { id: 'trust.rate-limits', label: `Rate limits on sign-in, sign-up and every expensive action.`, how: `Per client and per account; a test trips each.`, types: HOSTED },
      { id: 'trust.headers', label: `CSP without inline scripts, nosniff, no framing, no-referrer; request bodies size-capped.`, how: `Check the response headers of the live page.` },
      { id: 'trust.links', label: `Emailed sign-in links open a page that asks first: a GET never uses up a token (mail scanners open links).`, how: `A test that a GET on the link leaves it valid.`, requires: { 'auth.method': ['code-google'] } },
      { id: 'trust.secrets', label: `User secrets (tokens, API keys) are encrypted at rest with a master key from env, and never logged or echoed.`, how: `grep the logs for a test secret; it never appears.` },
      { id: 'trust.legal', label: `Terms, privacy and refunds live; a terms checkbox at sign-up; account deletion deletes the user's rows and files.`, how: `Delete a test account and check the database and the bucket.`, types: HOSTED },
      { id: 'trust.untrusted-ui', label: `Untrusted text is rendered as text only, and links only open http(s) URLs.`, how: `A test fails if the UI code uses innerHTML or dangerouslySetInnerHTML.` },
    ],
  },
  {
    id: 'production',
    n: 7,
    title: 'Production',
    goal: `Real infrastructure you can leave alone: domain, deploys on merge, backups, an admin view, alerts and budgets.`,
    decisions: [
      {
        id: 'ops.deploy',
        short: 'Deploys',
        question: `How does a merge reach production?`,
        why: `A service left on old code after a migration stops working silently.`,
        recommend: [{ pick: 'on-merge' }],
        options: [
          { id: 'on-merge', label: 'Every service on merge', summary: `API, workers and crons redeploy from main automatically; migrations run once; old code refuses a newer schema.`, when: `The default.` },
          { id: 'one-command', label: 'One deploy command', summary: `A single script deploys everything; every PR's checklist says to run it.`, when: `When automatic deploys can't reach a service.` },
        ],
      },
      {
        id: 'ops.monitoring',
        short: 'Monitoring',
        question: `How will you know something broke?`,
        why: `Unattended products break at night. You need the failure reason and its cost, not just "500".`,
        recommend: [{ pick: 'admin-alerts' }],
        options: [
          { id: 'admin-alerts', label: 'Admin page + alerts', summary: `Your own admin: users, work, failures by reason, cost per unit against price, a kill switch and a maintenance mode; email or push alerts.`, when: `The default from day one.` },
          { id: 'tracker', label: 'Admin + error tracker', summary: `The same, plus Sentry and an uptime checker.`, when: `When traffic grows past what you can read daily.`, service: { name: 'Sentry', category: 'monitoring', url: 'https://sentry.io', env: ['SENTRY_DSN'] } },
        ],
      },
      {
        id: 'ops.backups',
        short: 'Backups',
        question: `How is the data backed up?`,
        why: `A backup you have never restored is a hope, not a backup.`,
        types: HOSTED,
        recommend: [{ pick: 'provider-restore' }],
        options: [
          { id: 'provider-restore', label: 'Provider restore + drill', summary: `The host's point-in-time restore, proven once by restoring to a branch or copy.`, when: `The default.` },
          { id: 'dumps', label: 'Nightly dumps', summary: `pg_dump to object storage on a schedule; you own the restore.`, when: `Your host has no point-in-time restore.` },
        ],
      },
    ],
    gates: [
      { id: 'prod.domain', label: `Custom domain over HTTPS, one canonical host (www redirects), the app answers only its own host.`, how: `curl the other host names and see the redirect or refusal.`, types: HOSTED },
      { id: 'prod.deploys', label: `A merge reaches every service with no manual step (or the one command ran), checked after a migration.`, how: `Merge a migration, then confirm every service reports the new schema version.`, types: HOSTED },
      { id: 'prod.health', label: `Each service has a health endpoint, watched in the pulga panel.`, how: `Monitor page shows every endpoint green.`, types: HOSTED },
      { id: 'prod.backups', label: `One restore was done from backup.`, how: `Date and what was restored, in the log.`, types: HOSTED },
      { id: 'prod.admin', label: `Admin view: users, work, failures by reason, cost per unit against price, kill switch, maintenance mode.`, how: `Admin-only (a 404 for everyone else); each action is logged.`, types: HOSTED },
      { id: 'prod.alerts', label: `Alerts for failure spikes, spend over budget and a provider out of credit.`, how: `Trigger each once in a test.`, types: HOSTED },
      { id: 'prod.budgets', label: `Spend limits or alerts are set at every paid provider.`, how: `An owner task per provider, checked off in the Stack page.`, types: HOSTED },
      { id: 'prod.paid-critical', label: `Anything whose suspension takes the site down is on a paid plan once real users exist.`, how: `Each free-tier limit from the stack step is resolved or accepted in writing.`, types: HOSTED },
      { id: 'prod.env', label: `Every required env var name is listed per service and present.`, how: `The Stack page shows no missing names.`, types: HOSTED },
      { id: 'prod.release', label: `Releases are versioned, signed where the OS expects it, and install cleanly on a fresh machine.`, how: `Install from the registry or download on a clean VM per OS.`, types: ['local-tool'] },
      { id: 'prod.pwa', label: `Installable PWA: manifest, icons, service worker, push; installed and tested on iOS and Android.`, how: `Install from the browser on both phones and receive a push.`, types: ['mobile-app'] },
    ],
  },
  {
    id: 'billing',
    n: 8,
    title: 'Billing',
    goal: `Take money safely: verified webhooks, a reconcile sweep, one price source, failures on your side refunded.`,
    decisions: [
      {
        id: 'billing.trial',
        short: 'Trial',
        question: `Is there a trial of the paid plan?`,
        why: `A card trial converts better than free-only, but it must only count once a real charge is seen.`,
        recommend: [{ if: { 'pricing.free': ['none'] }, pick: 'none' }, { pick: 'card-7' }],
        options: [
          { id: 'card-7', label: '7-day card trial', summary: `The paid plan for 7 days, card up front; paid status only after a real charge arrives.`, when: `The default once checkout works.` },
          { id: 'none', label: 'No trial', summary: `The free allowance is the trial.`, when: `The free allowance already shows the value.` },
        ],
      },
      {
        id: 'billing.sync',
        short: 'Sync',
        question: `How does the app learn about payments?`,
        why: `Webhooks get lost or are never registered; customers then pay and get nothing.`,
        recommend: [{ pick: 'webhook-reconcile' }],
        options: [
          { id: 'webhook-reconcile', label: 'Webhooks + reconcile', summary: `A webhook is a prompt (signature checked, idempotent); a scheduled sweep reconciles every subscription from the provider's API.`, when: `Always.` },
          { id: 'webhook-only', label: 'Webhooks only', summary: `Trust each webhook as the record.`, when: `Never: one missed event loses a customer silently.` },
        ],
      },
      {
        id: 'billing.yearly',
        short: 'Yearly',
        question: `When do yearly plans appear?`,
        why: `Yearly brings cash up front, but doubles the prices and edge cases to test.`,
        recommend: [{ pick: 'after-monthly' }],
        options: [
          { id: 'after-monthly', label: 'After monthly works', summary: `Add yearly (about two months free) once monthly checkout is proven.`, when: `The default.` },
          { id: 'at-launch', label: 'At launch', summary: `Both from day one.`, when: `A launch offer that depends on it.` },
        ],
      },
    ],
    gates: [
      { id: 'billing.real-purchase', label: `A real purchase with a real card went end to end (checkout, webhook, plan active), then was refunded.`, how: `Date and amount in the log.` },
      { id: 'billing.webhook', label: `Webhook signatures are verified and events are idempotent (a replay changes nothing).`, how: `A test replays an event and sends one with a bad signature.` },
      { id: 'billing.reconcile', label: `A dropped webhook is caught by the sweep.`, how: `Skip one event in a test; the sweep fixes the plan.` },
      { id: 'billing.cancel', label: `Cancel, failed payment and refund paths downgrade correctly.`, how: `Each tested with the provider's test mode or a fake.` },
      { id: 'billing.ours-free', label: `Work that fails on your side gives its unit back automatically.`, how: `A test of a refused job: nothing counted.` },
      { id: 'billing.one-source', label: `The pricing page, the server and the emails read prices and limits from one source.`, how: `Change a price in one place; every surface shows it.` },
      { id: 'billing.grandfather', label: `A price change keeps existing members on their price.`, how: `Tested, and written on the pricing page.` },
    ],
  },
  {
    id: 'launch',
    n: 9,
    title: 'Launch',
    goal: `Get the first users with real output, measured from visit to payment, without burning money.`,
    decisions: [
      {
        id: 'launch.channel',
        short: 'Channel',
        question: `Which channel comes first?`,
        why: `One channel done well beats five done badly; paid ads without tracking teach nothing.`,
        recommend: [{ pick: 'outreach' }],
        options: [
          { id: 'outreach', label: 'Direct outreach', summary: `Personal emails or DMs to 50-200 ideal users, each with a result made for them; one follow-up; an opt-out line.`, when: `The default first channel.` },
          { id: 'communities', label: 'Communities + launch sites', summary: `Product Hunt, directories, niche forums and Discords; answer every comment.`, when: `The buyers gather in known places.` },
          { id: 'search', label: 'Search pages', summary: `Pre-rendered pages per use case, competitor and keyword. Slow, then it compounds.`, when: `People already search for the problem.` },
          { id: 'ads', label: 'Paid ads', summary: `Only after conversion tracking is proven and a customer's value is known.`, when: `A proven funnel and a margin that pays for clicks.` },
        ],
      },
      {
        id: 'launch.analytics',
        short: 'Analytics',
        question: `How is the funnel measured?`,
        why: `You can't improve what you can't see, and consent banners cost conversions.`,
        recommend: [{ if: { 'launch.channel': ['ads'] }, pick: 'ad-platform' }, { pick: 'first-party' }],
        options: [
          { id: 'first-party', label: 'Cookieless first-party', summary: `Your own hit counter or a Plausible-style tool; sign-up to payment counted in your database. No consent banner.`, when: `The default.` },
          { id: 'ad-platform', label: 'Ad platform tags + consent', summary: `GA4 or ad pixels with a consent banner, or server-side conversion uploads.`, when: `Paid ads need conversions reported.` },
        ],
      },
      {
        id: 'launch.content',
        short: 'Content',
        question: `What do posts, videos and ads show?`,
        why: `Buyers trust what the product really makes.`,
        recommend: [{ pick: 'real-output' }],
        options: [
          { id: 'real-output', label: 'Real output', summary: `Screen recordings and real results, with one sample approved before any batch.`, when: `Always the base.` },
          { id: 'motion-template', label: 'Templated motion', summary: `Animated text and synthetic voice; cheap to batch.`, when: `Only as a frame around real output.` },
        ],
      },
    ],
    gates: [
      { id: 'launch.landing', label: `The landing page says the outcome in one line, shows real output, and has one call to action; public pages are pre-rendered.`, how: `View the page source: the text is in the HTML.` },
      { id: 'launch.phone', label: `Sign-up and the core loop work on a phone.`, how: `Done on a real phone, not only a resized window.` },
      { id: 'launch.funnel', label: `The funnel is measured: visit, sign-up, first result, payment.`, how: `Four numbers for last week on the admin page.` },
      { id: 'launch.sample-first', label: `One sample of every campaign (email, post, video, ad) approved before the batch.`, how: `The approved sample is linked in the log.` },
      { id: 'launch.mail-domain', label: `Marketing mail comes from its own subdomain with SPF, DKIM, DMARC and one-click unsubscribe.`, how: `A test send lands in the inbox with all three passing.`, types: HOSTED },
      { id: 'launch.ads-guard', label: `Ads: a test conversion recorded first, auto-applied recommendations off, networks chosen, daily cap, a day-30 keep-or-kill rule.`, how: `Each item checked in the ad account before the first dollar.`, requires: { 'launch.channel': ['ads'] } },
    ],
  },
  {
    id: 'operate',
    n: 10,
    title: 'Operate',
    goal: `Run it every week: costs, failures, funnel, and every lesson written back into the rules.`,
    decisions: [
      {
        id: 'ops.cadence',
        short: 'Cadence',
        question: `How often do you review the numbers?`,
        why: `Costs and failures drift quietly; a fixed review catches them while they are small.`,
        recommend: [{ pick: 'weekly' }],
        options: [
          { id: 'weekly', label: 'Weekly, 30 minutes', summary: `Cost per unit, failures by reason, the funnel, and one lesson into AGENTS.md.`, when: `The default.` },
          { id: 'monthly', label: 'Monthly', summary: `A longer review once a month.`, when: `Stable products with few changes.` },
        ],
      },
      {
        id: 'ops.lifecycle',
        short: 'Lifecycle',
        question: `Which automatic emails go to users?`,
        why: `A welcome, the first result and the limit reached are where sign-ups turn into payers.`,
        types: HOSTED,
        recommend: [{ pick: 'three' }],
        options: [
          { id: 'three', label: 'Welcome, first result, limit', summary: `Three emails, each sent once, at most one a day, with one-click unsubscribe.`, when: `Once sign-ups arrive daily.` },
          { id: 'none', label: 'None yet', summary: `Only sign-in and receipts.`, when: `Before the first 50 users.` },
        ],
      },
    ],
    gates: [
      { id: 'ops.cost', label: `Cost per unit measured from real data, compared with the price, and the top cost driver named.`, how: `Economics page updated with the measured number.` },
      { id: 'ops.failures', label: `The last seven days of failures are classified; yours are fixed or refunded.`, how: `A short list in the log.` },
      { id: 'ops.retro', label: `New lessons are appended to AGENTS.md under "Mistakes made before".`, how: `The diff is in a PR.` },
      { id: 'ops.memory', label: `Agent memory and notes hold decisions and pointers only: no changelogs.`, how: `Memory index under 30 lines.` },
      { id: 'ops.roadmap', label: `The next three features come from user requests and funnel data, not guesses.`, how: `Each feature cites its evidence.` },
    ],
  },
];

export const LESSONS = [
  { id: 'scope-flip-flop', phase: 'intake', title: `A product decision reversed three times`, seen: `Branding on free-plan output went end card, then watermark, then no watermark, then a text line, each one a merged PR.`, cost: `Four PRs, copy and FAQ rewritten each time, and users confused by the changes.`, rule: `Decide anything users see with a mockup and a written reason, record it in the decision log, and reopen it only with new data.` },
  { id: 'features-before-users', phase: 'intake', title: `About 95 PRs before the first public launch`, seen: `Admin pages, a design system, search pages and an agent API all shipped before the first launch post. Eighteen days in there were 13 trials and no money collected yet.`, cost: `Weeks of building without feedback on what people would pay for.`, rule: `Start distribution in week one: fifty names at intake, real output shown to five of them during the core loop, launch as soon as the loop works.` },
  { id: 'pricing-churn', phase: 'money', title: `Prices changed six times in four weeks`, seen: `The free tier went 3 a month, 2 a month, 3 a month, 2 a week, 3 a month; the main plan went $19, $13, $13.99, $12, $19. None of it came from a written cost model.`, cost: `About ten PRs, with the pricing page, FAQ, emails, community posts and the payment catalog redone each time, and early buyers locked in at the lowest price.`, rule: `Write the cost model first, set prices once from it, keep them in one constant, change them at most monthly, and keep existing members on their price.` },
  { id: 'billing-before-approval', phase: 'money', title: `Billing built for a provider that never went live`, seen: `Four PRs integrated a payment provider (sandbox catalog, webhooks, IP allowlist, live readiness) while its live review was still pending. A second provider with instant hosted checkout went live first and took every sale.`, cost: `Four PRs and their reviews, and a sandbox catalog that drifted out of date.`, rule: `Get a payment account approved and able to take a real payment before writing billing code. Start with hosted checkout; add the cheaper provider when revenue justifies it.` },
  { id: 'integration-churn', phase: 'stack', title: `One feature integrated three times`, seen: `Social posting was built on the platforms' own APIs (app audits, tiny default quotas, private-only posts until audited), then through one aggregator, then through another, which stayed.`, cost: `Three integrations, two thrown away, and weeks waiting on audits.`, rule: `For anything behind a platform review, start with a provider whose apps are already approved, and apply for your own approvals in week one, in parallel.` },
  { id: 'email-quota', phase: 'stack', title: `A campaign used up the sign-in emails`, seen: `The free email plan's 100-a-day cap was shared by sign-in codes and a marketing send; the campaign used the quota and blocked sign-ins. The free app host blocked outbound SMTP, so a relay had to be built, and the email provider's SMTP relay rewrote a header (two PRs to find).`, cost: `Users unable to sign in for the day, a relay service, and two PRs.`, rule: `Send through the provider's HTTP API, put marketing mail on its own subdomain, and move to a paid plan before any campaign.` },
  { id: 'datacenter-blocks', phase: 'risks', title: `Sources that refuse cloud servers`, seen: `A major content site answered the cloud workers with a bot check (fixed over four PRs with tokens and cookies). Another refused every automated read; it had been listed as supported, then had to be removed.`, cost: `Failed jobs, refunds, apology emails, and copy changed everywhere the site was named.`, rule: `Probe every outside source from the production host before building on it or announcing it, and keep the read-only probe to rerun when it breaks.` },
  { id: 'platform-reviews', phase: 'risks', title: `Platform reviews that take weeks`, seen: `Messaging webhooks delivered nothing until the app passed review for advanced access; video uploads stayed private until an API audit; a new app-store developer account needs a closed test with 12 testers for 14 days.`, cost: `Features built, then unusable for weeks.`, rule: `List every review, audit and verification on day one, start them in week one, and build behind a switch until approved.` },
  { id: 'review-loops', phase: 'foundation', title: `Ten AI review rounds on one PR`, seen: `Local AI reviews were looped "until clean": ten rounds on one PR, six on another, and a third hit the usage limit at round ten.`, cost: `Most of a day's token budget spent on polish nobody could see.`, rule: `One review per PR. Fix only critical findings (data loss, cross-user leaks, security holes, crashes of unattended work, wrong results); note the rest in the PR and move on.` },
  { id: 'ci-never-ran', phase: 'foundation', title: `CI silently ran nothing on seven PRs`, seen: `One unquoted colon made the workflow YAML invalid, so CI ran nothing on seven stacked PRs, and nobody noticed because nothing went red.`, cost: `Seven PRs merged on local checks alone, and a fix merged forward into every branch.`, rule: `Prove CI runs: make one check fail on purpose and watch it go red. Keep a test that parses the workflow files.` },
  { id: 'ci-on-daily-machine', phase: 'foundation', title: `CI moved onto the owner's everyday computer`, seen: `Hosted CI was blocked by billing, so CI moved to a self-hosted runner on the owner's daily PC; together with the agent's own parallel test runs, memory hit 99%.`, cost: `A frozen workstation, then the runner removed and CI gone altogether.`, rule: `Never run CI runners on the machine people work on. Locally, one full test run at a time, targeted tests first.` },
  { id: 'stacked-prs', phase: 'foundation', title: `Deep PR stacks`, seen: `Nine stacked PRs each needed retargeting on merge, and one closed itself when its base branch was deleted.`, cost: `A lost PR reopened by hand, and slow merges.`, rule: `Stack at most two PRs, and never delete a branch other PRs are based on.` },
  { id: 'worktree-sprawl', phase: 'foundation', title: `Thirty leftover worktrees`, seen: `One worktree per PR was right, but none were removed: about thirty folders piled up next to the repo, and a deploy nearly went out from one holding uncommitted work.`, cost: `Disk space, confusion over which folder deploys, and a near-miss.`, rule: `One worktree per PR from origin/main; remove it after merge; deploy only from a clean checkout of main.` },
  { id: 'heavy-imports', phase: 'foundation', title: `A heavy import slowed every start`, seen: `An SDK imported at module level added about five seconds to every command and made a test time out.`, cost: `A slow CLI and flaky tests until it was found.`, rule: `Import heavy libraries where they are used, and keep a test that a plain start doesn't load them.` },
  { id: 'model-cost', phase: 'core', title: `The top model made most of the AI bill`, seen: `The most capable model was 83% of AI spend. Moved to a mid model, results held; the small model on the free plan cost about 13 times less per call ($0.003 against $0.039) and made the same choice two times in three.`, cost: `Weeks of top-model prices for mid-model work.`, rule: `Build an eval set from real inputs, use the cheapest model that passes it per step, and keep the top model for steps where it measurably wins.` },
  { id: 'failed-work-charged', phase: 'core', title: `Users paid for the service's own failures`, seen: `Work that failed because of an outside outage or the service's own bug still used the user's credits; refunds and apology emails were done by hand.`, cost: `Hours of manual refunds and trust lost with early users.`, rule: `From day one, split failures into the user's (counted) and ours (refused cleanly, free, explained in words).` },
  { id: 'prompt-only-rules', phase: 'core', title: `The model ignored a rule stated only in the prompt`, seen: `A small model ignored the output-length rule, and nothing in code checked it.`, cost: `Bad output shipped until a validator was added.`, rule: `Everything the prompt asks that matters is also checked in code; AI output is parsed, clamped and validated before use.` },
  { id: 'silent-degrade', phase: 'core', title: `A failing input degraded output silently`, seen: `One input signal failed to download and the work carried on without it, producing worse results that nobody noticed.`, cost: `A stretch of lower-quality output.`, rule: `Fail loudly and retry rather than quietly produce worse output.` },
  { id: 'one-sample-heuristic', phase: 'core', title: `A heuristic tuned on one example`, seen: `A detection heuristic was tuned on a few frames of one source and assumed one layout per source; real sources switch layouts midway.`, cost: `Wrong output on other sources until it was rebuilt per segment.`, rule: `Check every heuristic on several real inputs, and decide per item, not per source.` },
  { id: 'tools-with-untrusted-text', phase: 'core', title: `An AI with tools read strangers' text`, seen: `The model that read untrusted text also had web tools: a prompt-injection path to reading local files and sending them out.`, cost: `A security hole, closed before anyone used it.`, rule: `A model that reads untrusted text gets no tools, and the text goes inside a fence it can't close.` },
  { id: 'no-timeouts', phase: 'core', title: `One hung call froze everything`, seen: `Calls without timeouts let one hung subprocess freeze the unattended worker, and a timeout placed after a blocking read loop could never fire.`, cost: `Stuck workers until someone noticed.`, rule: `Every subprocess, network and AI call has a timeout, and streamed reads get a watchdog that kills the process.` },
  { id: 'deploy-drift', phase: 'production', title: `Workers kept old code after a migration`, seen: `The API redeployed on merge but the workers were deployed by hand; after a merge with a migration they refused the newer schema, and no job ran until someone deployed them.`, cost: `Background work stopped, and a manual fix after several merges.`, rule: `Every service redeploys from main on merge, or one deploy command runs every time. Old code refuses a newer schema, so it fails loudly instead of corrupting data.` },
  { id: 'gpu-idle', phase: 'production', title: `Idle GPUs were most of the GPU bill`, seen: `Containers kept warm between calls cost more than the work. The popular GPU type sometimes waited 13 minutes for capacity. Measured per job, the cheapest old GPU won ($0.0085 against $0.0116) though slower, and a 3-4x faster batched mode silently dropped most of the output under noise.`, cost: `Several PRs of cost cuts after the bills arrived.`, rule: `Benchmark cost per job on real inputs, check the output and not just the speed, keep idle time short, and list fallback hardware.` },
  { id: 'db-kept-awake', phase: 'production', title: `A cron kept the serverless database awake`, seen: `A 10-minute check opened a database connection on every run, so the scale-to-zero Postgres never slept and hit its free plan's compute-hour cap, which would have suspended the site.`, cost: `A near outage and a rushed upgrade decision.`, rule: `Gate crons with a cheap check that doesn't touch the database, and move anything whose suspension takes the site down to a paid plan once real users exist.` },
  { id: 'owner-only-steps', phase: 'production', title: `Finished work waiting on steps only the owner could do`, seen: `Creating cloud secrets, writing to the production database, deploying and merging were refused to the agent, correctly, so finished PRs waited without a clear list of what the owner had to do.`, cost: `Idle finished work and repeated back-and-forth.`, rule: `Every plan lists the owner-only steps up front with the exact command or script, and every PR says what the owner does after merging.` },
  { id: 'webhook-trust', phase: 'billing', title: `Paying customers who never reached the app`, seen: `The payment provider's webhooks were never registered, so 13 trial sign-ups never reached the app until a reconcile sweep was built.`, cost: `Customers without their plan for days, and purchases matched to accounts by hand.`, rule: `A webhook is only a prompt. Reconcile from the provider's API on a schedule, make every event idempotent, and test with a real purchase.` },
  { id: 'copy-drift', phase: 'launch', title: `The site promised what the code didn't do`, seen: `The landing page promised a style on every output that only some got; trial emails promised a feature to a plan that later lost it; the privacy policy said "no marketing emails" while campaigns went out.`, cost: `Rushed fixes to code or copy, and broken promises to trial users.`, rule: `Copy reads from the same constants as code, features not built yet say Soon, and the legal pages change with every new use of data.` },
  { id: 'ads-blind', phase: 'launch', title: `Ads ran with no way to see conversions`, seen: `A search campaign spent its test budget (53 clicks) with zero conversions recorded because the conversion upload was never mapped. Auto-applied recommendations added broad keywords that took all early spend, and the display network was on although the plan said search only.`, cost: `The whole test budget, with nothing learned.`, rule: `Record one test conversion before any spend. Turn off auto-applied recommendations, choose networks explicitly, cap the daily spend, and write the day-30 keep-or-kill rule first.` },
  { id: 'built-then-rejected', phase: 'launch', title: `Full builds rejected on first view`, seen: `A redesigned onboarding flow, a week of promo videos and a promo template were each built in full, then rejected the first time the owner saw them.`, cost: `Days of building and rendering thrown away.`, rule: `Show two or three cheap mockups first, let the user pick, then build once. One sample before any batch.` },
  { id: 'template-content', phase: 'launch', title: `Promo videos without the real product`, seen: `Videos of animated text over a synthetic voice were rejected, while every competitor ad that worked showed real product output.`, cost: `Several rounds of production with nothing usable.`, rule: `Marketing shows the real product doing the real job; templates only frame real footage.` },
  { id: 'memory-bloat', phase: 'operate', title: `Agent memory became a changelog`, seen: `The agent's project notes grew into a 140-line log of every PR, loaded at the start of every session.`, cost: `Thousands of tokens per session re-reading history git already holds.`, rule: `Memory and notes hold decisions, preferences and pointers. Git and the PRs are the changelog.` },
];

export const PRINCIPLES = [
  { id: 'rules-file', phase: 'foundation', title: `A rules file agents read first`, text: `AGENTS.md holds the commands, an architecture table, the rules and a "Mistakes made before" list, and CLAUDE.md imports it. Every lesson ends up there, so no agent repeats it.` },
  { id: 'plan-files', phase: 'foundation', title: `Precise plan files for multi-PR work`, text: `A plan names files and functions, says what failed and why, gives each PR a "done when", and lists what only the owner does. Plans written this way were carried out in one pass.` },
  { id: 'one-pr-one-change', phase: 'foundation', title: `One PR per change`, text: `Branch <type>/<name> from main, checks green, one review, the owner says merge, deploy, then verify on the live site.` },
  { id: 'core-library', phase: 'foundation', title: `One core, many doors`, text: `One module per stage and one entry file that parses flags and exits. The UI, API, CLI and agents call the same functions, and every feature has a UI control and a CLI or API path.` },
  { id: 'two-databases', phase: 'foundation', title: `One database interface, two engines`, text: `Postgres in production and SQLite locally and in tests, behind one interface, with append-only migrations on both and a test that both end with the same tables.` },
  { id: 'owner-scoped', phase: 'trust', title: `Every row belongs to someone`, text: `A connection is one user's, every query filters by its owner, and each query has a two-user test.` },
  { id: 'atomic-claims', phase: 'core', title: `Claim before work`, text: `Anything that picks work claims it in a transaction or advisory lock, so overlapping runs never do the same item twice. An upload is claimed before it is sent and never retried automatically once it may have started.` },
  { id: 'job-queue', phase: 'core', title: `Long work runs as jobs`, text: `Claimed atomically, with a heartbeat, a time limit, its own log, and a cancel that kills the whole process tree.` },
  { id: 'spend-caps', phase: 'core', title: `AI spend reserved before each call`, text: `Each call reserves its maximum cost against per-job and per-user-month caps and settles to the real cost after, with money in whole integers (nanodollars), never floats.` },
  { id: 'probe', phase: 'risks', title: `A read-only production probe`, text: `One command runs an outside call from the production host with verbose output and changes nothing. It answers "is it them or us?" in minutes whenever a source breaks.` },
  { id: 'admin-metering', phase: 'production', title: `Metering and an admin from day one`, text: `Each job records worker seconds, GPU seconds, AI cost and bytes stored. The admin page shows cost per unit against the price, failures by reason, a kill switch and a maintenance mode.` },
  { id: 'secrets-one-file', phase: 'stack', title: `Secrets in one file outside the repo`, text: `One local env file holds every secret, small scripts turn it into each host's settings, and values are never printed or committed.` },
  { id: 'pwa-first', phase: 'stack', title: `PWA before store apps`, text: `Mobile starts as an installable web app with push. Store apps come only when a native feature is needed.` },
  { id: 'agent-door', phase: 'stack', title: `A door for agents`, text: `An MCP server with personal access tokens (only hashes stored) lets agents use the product, priced per outcome and never per request.` },
  { id: 'prerender', phase: 'launch', title: `Public pages pre-rendered`, text: `Search engines and AI crawlers read the text in the HTML, so every public page is pre-rendered.` },
  { id: 'design-tokens', phase: 'foundation', title: `One identity in tokens`, text: `CSS variables for one accent used as a marker, light and dark. Motion under 300 ms using transform and opacity only, reduced motion respected, a CSP with no inline scripts and no third-party fonts.` },
  { id: 'untrusted-ui', phase: 'trust', title: `Untrusted text stays text`, text: `The UI renders strangers' text as text only, a test fails on innerHTML, and links open only http(s) URLs.` },
];

/** Every decision with its phase id, in playbook order. */
export const DECISIONS = PHASES.flatMap((p) => p.decisions.map((d) => ({ ...d, phase: p.id })));

/** Every gate with its phase id, in playbook order. */
export const GATES = PHASES.flatMap((p) => p.gates.map((g) => ({ ...g, phase: p.id })));

export const PLAYBOOK = { version: VERSION, types: TYPES, phases: PHASES, lessons: LESSONS, principles: PRINCIPLES };
