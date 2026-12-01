# Phase 6: Accounts & trust

Sign-in, every row scoped to its owner, safe headers, sealed secrets and the legal pages. Do it before real users
arrive: retrofitting ownership onto every table and query later is one of the most expensive changes there is.

## How to run it

1. **Ownership first.** Every table gets an owner (`user_id`, with cascading delete). The database module opens a
   connection *as* a user, and every query filters by that user, joins included. A write that names a row by id
   must also match the owner, so another user's id changes nothing. Each query gets a test with two users that
   proves neither can read or change the other's rows. The only exceptions are the job queue's claim functions
   and sign-in itself, and they are listed in AGENTS.md.
2. **Sign-in** (`auth.method code-google`):
   - email code: 6 digits, a 15-minute life, single use, only the newest one valid, a few wrong tries use it up;
   - the emailed link opens a page that asks before signing in (a POST), because mail scanners open every link
     and a GET must never use the token up;
   - Google sign-in with `state` (and PKCE), one user per email however they sign in;
   - sessions are random tokens stored only as SHA-256 hashes; the cookie is `HttpOnly; Secure; SameSite=Lax`;
   - the CSRF token is derived from the session (an HMAC), sent in a header on every write, and checked together
     with the Origin;
   - rate limits per client and per email address on sign-in, sign-up and every expensive action.
3. **Headers on every response:** a CSP without inline scripts, `X-Content-Type-Options: nosniff`, no framing,
   `Referrer-Policy: no-referrer`. Request bodies are size-capped. Only your own host names are answered.
4. **Secrets users give you** (API keys, OAuth tokens) are encrypted with AES-256-GCM, with the owner and kind as
   associated data, under a master key from the environment. They are decrypted only in the process that uses
   them, and never logged, echoed or put in error messages.
5. **Untrusted text in the UI** is rendered as text only. Add a test that fails if the UI code uses `innerHTML` or
   `dangerouslySetInnerHTML`, and open only `http(s)` links.
6. **Legal pages:** terms (what users may submit, takedown contact), privacy (what you collect, every processor:
   host, database, email, AI, payments, analytics), refunds. The seller's identity comes from configuration, not
   code. A terms checkbox at sign-up records when it was accepted. Account deletion removes the user's rows and
   files. Update the privacy page with every new use of data, marketing emails included.

<!-- pulga:generated:start (from playbook/playbook.mjs by tools/build-docs.mjs; edit the playbook, then run npm run docs) -->

## Decisions

### How do people sign in?

`auth.method`: Passwords are a liability. Email codes and Google cover nearly everyone.

| Option | What it is | Pick it when |
|---|---|---|
| **Email code + Google** (recommended) <br>`code-google` | A 6-digit code (and link) by email, plus Google sign-in; your own sessions; no passwords. | The default for hosted products. |
| **Auth provider** <br>`provider` | Clerk, Auth0 or Supabase Auth: fastest to add; priced per user; lock-in. | Teams, SSO or organizations are needed now. |
| **No accounts** <br>`none` | Local only: the server binds 127.0.0.1 and checks Host and Origin. | Local tools. |

Recommended instead: **No accounts** when `product.type` is `local-tool`.

### How are sessions carried?

`auth.sessions`: Cookies need CSRF protection; tokens need hashing and rotation.

Applies only when `auth.method` is `code-google` or `provider`.

| Option | What it is | Pick it when |
|---|---|---|
| **HttpOnly cookie + CSRF** (recommended) <br>`cookie` | Secure, SameSite=Lax cookie; a CSRF token derived from the session; Origin checked on every write. | Browsers. |
| **Bearer tokens** <br>`tokens` | Personal access tokens or OAuth; only a hash is stored; shown once. | APIs, agents and mobile clients. |

Recommended instead: **Bearer tokens** when `product.type` is `api`.

### How are the terms, privacy and refund pages written?

`legal.pages`: Payment providers and app stores review them, and they must match what the product does with data.

Applies only for a web app, mobile app, API or agent tool.

| Option | What it is | Pick it when |
|---|---|---|
| **Template, then review** (recommended) <br>`templated` | Written for your actual data uses; the seller's identity comes from configuration, not code; updated with each new use of data. | The default for a small product. |
| **Lawyer-drafted** <br>`lawyer` | Reviewed by counsel. | Sensitive data, B2B contracts or regulated markets. |

## Gates

The phase is done when every gate that applies is checked, with evidence.

- [ ] `trust.scoped`: Every row has an owner, every query filters by it, and a two-user test per query proves no cross-user reads or writes. *Verify:* A test fixture with two users; each new query gets a test. (only for a web app, mobile app, API or agent tool)
- [ ] `trust.origin`: Writes need the site's own Origin (and a CSRF token when signed in); only your host names are answered. *Verify:* Tests send a foreign Origin and a foreign Host and get refused.
- [ ] `trust.rate-limits`: Rate limits on sign-in, sign-up and every expensive action. *Verify:* Per client and per account; a test trips each. (only for a web app, mobile app, API or agent tool)
- [ ] `trust.headers`: CSP without inline scripts, nosniff, no framing, no-referrer; request bodies size-capped. *Verify:* Check the response headers of the live page.
- [ ] `trust.links`: Emailed sign-in links open a page that asks first: a GET never uses up a token (mail scanners open links). *Verify:* A test that a GET on the link leaves it valid. (only when `auth.method` is `code-google`)
- [ ] `trust.secrets`: User secrets (tokens, API keys) are encrypted at rest with a master key from env, and never logged or echoed. *Verify:* grep the logs for a test secret; it never appears.
- [ ] `trust.legal`: Terms, privacy and refunds live; a terms checkbox at sign-up; account deletion deletes the user's rows and files. *Verify:* Delete a test account and check the database and the bucket. (only for a web app, mobile app, API or agent tool)
- [ ] `trust.untrusted-ui`: Untrusted text is rendered as text only, and links only open http(s) URLs. *Verify:* A test fails if the UI code uses innerHTML or dangerouslySetInnerHTML.

## Keep doing

- **Every row belongs to someone.** A connection is one user's, every query filters by its owner, and each query has a two-user test.
- **Untrusted text stays text.** The UI renders strangers' text as text only, a test fails on innerHTML, and links open only http(s) URLs.

<!-- pulga:generated:end -->
