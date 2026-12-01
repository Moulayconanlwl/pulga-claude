# Product types

The playbook adapts to the product type chosen at intake (`product.type`). Decisions and gates that don't apply
are hidden in the CLI and the panel. Here is what changes for each type, and what to watch for.

## Web app (SaaS), `web-app`

The full playbook. The common shape: an API serving its own single-page app, a job queue for anything slow,
Postgres, object storage, transactional email, a merchant of record, and an admin page. The phases are written
with this type in mind.

## Mobile app, `mobile-app`

- **Stack:** `stack.mobile` appears. The recommendation is a PWA first: a manifest, icons, a network-first service
  worker and web push. It installs from the browser, updates instantly and needs no store review.
- **Store apps later:** wrap the same web app with Capacitor when a native API or store presence is needed. Plan
  for:
  - store rules on payments (digital goods bought inside the app may have to use in-app purchase);
  - rules on downloading third-party media, and requirements for "native enough" functionality;
  - a Mac or a cloud build service for iOS;
  - new Android developer accounts needing a closed test with real testers for two weeks before production.
  Start those accounts in the risk phase.
- **Production:** the `prod.pwa` gate means installing it on a real iPhone and a real Android phone, and
  receiving a push on each.

## API or agent tool, `api`

- **Stack:** `stack.api-surface` appears. The recommendation is REST plus an MCP server over the same code.
- **Tokens:** personal access tokens with a recognizable prefix and enough random bits, stored only as SHA-256,
  shown once, and revocable. Rate limits per token. Refuse any request carrying a browser Origin on token routes.
- **Sessions:** `auth.sessions` recommends bearer tokens.
- **Pricing:** per outcome, never per request. An agent polling `get_job` every minute would otherwise pay for
  waiting.
- **Docs:** an OpenAPI description, examples for every call, and the MCP tool list with what each costs.

## Local tool (CLI or desktop), `local-tool`

- **No hosting, no accounts:** host, email, DNS, legal, billing infrastructure and most production gates are
  hidden. `auth.method` recommends no accounts: a local web UI binds `127.0.0.1` and checks Host and Origin like
  the pulga panel does.
- **Stack:** `stack.distribution` appears. Use a package registry for developers, or a signed desktop app
  (Tauri or Electron) for everyone else. Code signing takes time and money on each OS: start it in the risk
  phase.
- **Database:** SQLite (one file, WAL mode, migrations still append-only).
- **Production:** `prod.release` means versioned releases, signed where the OS expects it, and installed on a
  clean machine for each OS you support.
- **Money:** if it's sold, a merchant of record with license keys works well: verify the key online once, then
  cache it.

## Something else

Choosing "Something else" for the type records your description and shows every decision and gate. Skip what
doesn't fit with a note: `pulga advance --force --note "<why>"` keeps the reason in the log.
